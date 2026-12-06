"""Canal oficial del acreedor para enviar la propuesta de repactación (correo, página, teléfono o sucursal virtual).

La fuente es backend/config/canales_acreedores.json, versionado: la demo no depende de la red. Ese JSON lo arma
scripts/canales_firecrawl.py con Firecrawl sobre la web oficial de cada acreedor y solo guarda lo que aparece
literal en la página, con su URL fuente y la fecha de consulta.

Para los acreedores ficticios de la demo (Banco Andino, Tienda Rubí, ...) no hay canal: canal_oficial devuelve None
y instruccion_envio dice que la envíe por el canal de atención que aparece en su contrato.
"""
from __future__ import annotations

import json
import re
import unicodedata
from functools import lru_cache

from app.config import BACKEND_DIR

RUTA = BACKEND_DIR / "config" / "canales_acreedores.json"
TIPOS = ("formulario", "correo", "telefono", "sucursal_virtual")
SIN_CANAL = "Envíala por el canal de atención del acreedor que aparece en tu contrato."

_LEGALES = {"sa", "spa", "ltda", "limitada", "eirl"}
_GENERICAS = {"banco", "de", "del", "la", "el", "chile", "tarjeta", "tienda", "comercial", "cobranzas", "y"}
# Otra persona jurídica de la misma marca ("Santander Consumer Finance", "Itaú Corredores de Seguros"): no es el
# acreedor del canal guardado, así que la marca contenida en el nombre no basta para darle ese canal.
_FILIALES = {"consumer", "finance", "corredora", "corredores", "seguros", "leasing", "factoring", "inversiones",
             "administradora", "agf", "bolsa", "securitizadora", "asesorias", "hipotecaria", "automotriz"}
_ETIQUETA_TIPO = {"formulario": "página", "correo": "correo", "telefono": "teléfono",
                  "sucursal_virtual": "sucursal virtual"}
_PROPOSITO = {"repactacion": "para repactar o renegociar deudas", "reclamos": "de reclamos",
              "atencion": "de atención a clientes"}


def _tokens(nombre: str) -> tuple[str, ...]:
    """Minúsculas, sin tildes ni puntuación y sin sufijos legales ("S.A.", "SpA", "Ltda.")."""
    s = unicodedata.normalize("NFKD", nombre or "").encode("ascii", "ignore").decode().lower()
    s = re.sub(r"\bs\s*\.\s*a\s*\.?(?=\s|$)", " sa ", s)  # "S.A." / "S. A." → sa
    t = [x for x in re.split(r"[^a-z0-9]+", s) if x]
    return tuple(x for x in t if x not in _LEGALES)


def _claves(nombre: str) -> set[str]:
    """Formas compactas del nombre: con y sin "Banco" adelante ("BancoEstado" = "Banco Estado" = "Estado")."""
    t = _tokens(nombre)
    if not t:
        return set()
    claves = {"".join(t)}
    if t[0] == "banco" and len(t) > 1:
        resto = t[1:]
        if resto[0] in ("de", "del") and len(resto) > 1:
            resto = resto[1:]
        claves.add("".join(resto))
    compacta = "".join(t)
    if compacta.startswith("banco") and len(compacta) > 5:
        claves.add(compacta[5:])
    # "Chile" solo no es "Banco de Chile": una clave que es una palabra genérica no identifica a nadie.
    return {c for c in claves if c not in _GENERICAS}


def _contiene(tokens: tuple[str, ...], alias: tuple[str, ...]) -> bool:
    n = len(alias)
    return any(tokens[i:i + n] == alias for i in range(len(tokens) - n + 1))


def _coincide(nombre: str, alias: list[str]) -> int:
    """0 si no calza; si calza, un puntaje (más alto = alias más específico)."""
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


def canal_oficial(acreedor: str) -> dict | None:
    """Canal oficial del acreedor, o None si es ficticio o no lo tenemos. Nunca consulta la red."""
    if not (acreedor or "").strip() or es_ficticio(acreedor):
        return None
    candidatos = [(_coincide(acreedor, [e["acreedor"], *e.get("alias", [])]), e) for e in _datos()["acreedores"]]
    puntaje, e = max(candidatos, key=lambda c: c[0], default=(0, None))
    if not puntaje or e is None:
        return None
    return {"acreedor": e["acreedor"], "tipo": e["tipo"], "valor": e["valor"], "url_fuente": e["url_fuente"],
            "consultado": e["consultado"], "proposito": e.get("proposito", "atencion"), "cita": e.get("cita")}


def _fecha(iso: str) -> str:
    a, m, d = iso.split("-")
    return f"{int(d)}-{int(m)}-{a}"


def instruccion_envio(acreedor: str) -> str:
    """Frase para la propuesta: dónde enviarla, con su fuente. Sin canal conocido, la del contrato.

    Ej.: "Para enviarla, usa el canal oficial de BancoEstado para repactar o renegociar deudas: WhatsApp
    +56 9 5894 2219 (fuente: https://www.bancoestado.cl/..., consultada el 6-12-2026)."
    """
    c = canal_oficial(acreedor)
    if not c:
        return SIN_CANAL
    etiqueta = _ETIQUETA_TIPO[c["tipo"]]
    if c["tipo"] == "telefono" and "whatsapp" in (c.get("cita") or "").lower():
        etiqueta = "WhatsApp"
    proposito = _PROPOSITO.get(c["proposito"], _PROPOSITO["atencion"])
    return (f"Para enviarla, usa el canal oficial de {c['acreedor']} {proposito}: {etiqueta} {c['valor']} "
            f"(fuente: {c['url_fuente']}, consultada el {_fecha(c['consultado'])}).")
