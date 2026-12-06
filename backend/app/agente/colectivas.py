"""Demandas colectivas contra tu acreedor (A-7): juicios colectivos y procedimientos voluntarios colectivos (PVC) del
SERNAC.

La fuente es backend/config/colectivas_sernac.json, versionado: la demo no depende de la red. Ese JSON lo arma
scripts/colectivas_firecrawl.py con Firecrawl sobre el registro "Estado de juicios colectivos y PVC" de sernac.cl y
solo guarda lo que aparece literal en la página (título, proveedor, estado, fecha), con la URL de la ficha del caso.

El calce del nombre del informe con el acreedor es el de canal.py (sin tildes, sin "S.A.", "BancoEstado" = "Banco
Estado"), pero una filial de la marca no calza ("Zurich Santander Seguros" no es Banco Santander, "Falabella Retail"
no es CMR Falabella) ni una palabra genérica sola ("Banco", "Chile"). Los acreedores ficticios de la demo devuelven
una lista vacía. Nunca se promete un monto: el texto solo invita a revisar el caso en el SERNAC.
"""
from __future__ import annotations

import json
import re
from functools import lru_cache

from pydantic import BaseModel

from app.agente.canal import _GENERICAS, _claves, _contiene, _tokens
from app.agente.canal import _FILIALES as _FILIALES_CANAL
from app.config import BACKEND_DIR

RUTA = BACKEND_DIR / "config" / "colectivas_sernac.json"
TIPOS = ("juicio_colectivo", "pvc")
TEXTO = "Podrías tener derecho a una compensación: revisa el caso en el SERNAC."
MAX_POR_ACREEDOR_PLAN = 3

# Además de las filiales de canal.py: la tienda de la marca no es quien da el crédito.
_FILIALES = _FILIALES_CANAL | {"retail", "distribuidora", "comercializadora"}
# PVC que terminó sin acuerdo: no hay compensación que revisar (sigue en el JSON, pero no se muestra).
_SIN_ACUERDO = re.compile(r"^\s*PVC\s+(fallido|fracasado)\s*$", re.I)


class Colectiva(BaseModel):
    """Lo que el plan muestra de un caso colectivo del SERNAC contra un acreedor del informe."""
    acreedor: str  # como aparece en el informe
    tipo: str  # juicio_colectivo | pvc
    titulo: str  # literal del SERNAC
    url_fuente: str  # ficha del caso en sernac.cl
    texto: str = TEXTO


def _coincide(nombre: str, alias: list[str]) -> int:
    """0 si no calza; si calza, un puntaje (más alto = alias más específico). Igual que canal._coincide, con más
    palabras de filial."""
    claves, tokens = _claves(nombre), _tokens(nombre)
    mejor = 0
    for a in alias:
        if claves & _claves(a):
            mejor = max(mejor, 1000)
            continue
        ta = _tokens(a)
        if (ta and not set(ta) <= _GENERICAS and _contiene(tokens, ta)
                and not (set(tokens) - set(ta)) & _FILIALES):
            mejor = max(mejor, len(ta))
    return mejor


@lru_cache(maxsize=1)
def _datos() -> dict:
    try:
        return json.loads(RUTA.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {"ficticios": [], "acreedores": []}


def es_ficticio(acreedor: str) -> bool:
    return any(_coincide(acreedor, [f]) for f in _datos().get("ficticios", []))


def _entrada(acreedor: str) -> dict | None:
    if not (acreedor or "").strip() or es_ficticio(acreedor):
        return None
    candidatos = [(_coincide(acreedor, [e["acreedor"], *e.get("alias", [])]), e)
                  for e in _datos().get("acreedores", [])]
    puntaje, e = max(candidatos, key=lambda c: c[0], default=(0, None))
    return e if puntaje else None


def colectivas(acreedor: str, todas: bool = False) -> list[dict]:
    """Juicios colectivos y PVC del SERNAC contra el acreedor, primero los abiertos. Nunca consulta la red.

    Sin `todas` se omiten los PVC que terminaron sin acuerdo ("PVC fallido", "PVC fracasado"). Lista vacía si el
    acreedor es ficticio, desconocido o una filial de la marca.
    """
    e = _entrada(acreedor)
    if not e:
        return []
    return [{"acreedor": e["acreedor"], **c} for c in e.get("casos", [])
            if todas or not _SIN_ACUERDO.match(c.get("estado") or "")]


DESDE_ANIO_PLAN = 2020  # el plan no muestra casos más antiguos: "podrías tener derecho" no calza con un juicio de 2007
_MATERIA_DEUDA = re.compile(r"COBRANZA|COBRO|CL[AÁ]USULA|CONDICIONES CONTRATADAS|RESTITUCI[OÓ]N|INFORMACI[OÓ]N|GARANT", re.I)


def _anio(c: dict) -> int:
    m = re.search(r"(20\d\d)", c.get("fecha") or "")
    return int(m.group(1)) if m else 0


def _relevantes_plan(nombre: str, casos: list[dict]) -> list[dict]:
    """Para el plan: solo casos desde DESDE_ANIO_PLAN; primero los de deudas (cobranza, cobros, cláusulas), después los
    demás; sin los casos donde el acreedor no es el primer proveedor (p.ej. un evento auspiciado por el banco).
    Dentro de cada grupo, los más recientes primero. El endpoint sigue devolviendo todos."""
    claves = _claves(nombre)

    def principal(c: dict) -> bool:
        primero = re.split(r"\s+-\s+", c.get("proveedor") or "")[0]
        compacto = "".join(_tokens(primero))
        return any(k in compacto for k in claves) if claves else True

    recientes = [c for c in casos if _anio(c) >= DESDE_ANIO_PLAN and principal(c)]
    return sorted(recientes, key=lambda c: (not _MATERIA_DEUDA.search(c.get("materia") or ""), -_anio(c)))


def para_plan(acreedores: list[str]) -> list[Colectiva]:
    """Para el campo `colectivas` del plan: hasta MAX_POR_ACREEDOR_PLAN casos por acreedor del informe, sin repetir."""
    vistos: set[str] = set()
    salida: list[Colectiva] = []
    for nombre in acreedores:
        for c in _relevantes_plan(nombre, colectivas(nombre))[:MAX_POR_ACREEDOR_PLAN]:
            if c["url_fuente"] in vistos:
                continue
            vistos.add(c["url_fuente"])
            salida.append(Colectiva(acreedor=nombre, tipo=c["tipo"], titulo=c["titulo"], url_fuente=c["url_fuente"]))
    return salida
