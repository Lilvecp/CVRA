"""Botón "¿Por qué?" (D76): el texto vigente del artículo que respalda cada opción del plan, desde LeyChile
vía Croma, con la caché en disco de Andy (sirve sin internet) y una caché en memoria.

    GET /api/plan/por-que?norma=Ley 19.496&art=37

Solo acepta los artículos que el sistema cita (reglas.yaml y el plan): la ruta queda abierta por el front
y no debe servir para hacerle consultas arbitrarias a Croma. Si Croma no tiene el texto (Código Civil,
Ley 18.092 al 5 dic 2026), responde la referencia sin inventar texto (`disponible: false`).
"""
from __future__ import annotations

import re
import threading
import time

import anyio
import httpx
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel

from app import limites
from app.croma.cliente import LARGO_POR_QUE, citar_ley
from app.reglas.motor import cargar_reglas

router = APIRouter(tags=["plan"])

# Las que cita app/plan/opciones.py, en `normas` y en `normas_ruta` (test_por_que revisa que el plan no
# cite otras: el front vuelve clicables ambas y una norma fuera de esta lista responde 404).
NORMAS_DEL_PLAN = [
    ("Ley 19.496", "37"),
    ("Ley 19.628", "18"),
    ("Ley 20.720", "260"),
    ("Ley 18.092", "98"),
    ("Código Civil", "2518"),
    # NORMAS_RUTA_SUPERIR: qué pasa si no hay acuerdo (liquidación simplificada) y el sueldo protegido.
    ("Ley 20.720", "255"),
    ("Código del Trabajo", "57"),
]
# Las que citan las plantillas de la demanda y la carta de prescripción (qué es la prescripción, que se
# alega, plazos): artículos reales del Código Civil, que la auditoría (D79) exige respaldados.
NORMAS_DE_LOS_DOCUMENTOS = [
    ("Código Civil", "2492"),
    ("Código Civil", "2493"),
    ("Código Civil", "2514"),
    ("Código Civil", "2515"),
    # Alertas (D83): plazo para oponerse a una demanda ejecutiva.
    ("Código de Procedimiento Civil", "459"),
]


def clave(norma: str, art: str) -> tuple[str, str]:
    """("Ley 18.092", "98 y 100") y ("ley 18092", "98") dan la misma clave: ("ley18092", "98")."""
    n = re.sub(r"[^0-9a-záéíóúñ]", "", norma.lower())
    m = re.match(r"\s*(\d+[a-z]?)", art.lower())
    return n, (m.group(1) if m else art.strip().lower())


def _permitidas() -> dict[tuple[str, str], tuple[str, str]]:
    pares = list(NORMAS_DEL_PLAN) + NORMAS_DE_LOS_DOCUMENTOS
    for regla in cargar_reglas().values():
        a = regla.get("articulo") or {}
        if a.get("norma") and a.get("art"):
            pares.append((a["norma"], a["art"]))
    permitidas: dict[tuple[str, str], tuple[str, str]] = {}
    for norma, art in pares:
        permitidas.setdefault(clave(norma, art), (norma, clave(norma, art)[1]))
    return permitidas


PERMITIDAS = _permitidas()
_CACHE: dict[tuple[str, str], "PorQue"] = {}
_LOCK = threading.Lock()
# Si Croma falla, ese artículo no se vuelve a pedir durante un minuto (no se martilla un servicio caído).
_FALLAS: dict[tuple[str, str], float] = {}
ESPERA_TRAS_FALLA_S = 60
# Como mucho 2 consultas a Croma a la vez: no ocupan los hilos que atienden el resto de la API.
_CROMA = anyio.CapacityLimiter(2)


class PorQue(BaseModel):
    norma: str
    articulo: str
    texto: str
    fuente: str
    url: str = ""
    fecha_consulta: str
    disponible: bool  # false: Croma no tiene el texto; se muestra la referencia
    demo: bool = False


def por_que(norma: str, art: str) -> PorQue:
    """Llama a Croma (red): correr sin el candado (D64)."""
    k = clave(norma, art)
    if k not in PERMITIDAS:
        raise KeyError(k)
    with _LOCK:
        if k in _CACHE:
            return _CACHE[k]
        if time.monotonic() - _FALLAS.get(k, -ESPERA_TRAS_FALLA_S) < ESPERA_TRAS_FALLA_S:
            raise httpx.HTTPError("Croma falló hace menos de un minuto")
    nombre, numero = PERMITIDAS[k]
    try:
        cita = citar_ley(nombre, numero, largo=LARGO_POR_QUE)
    except httpx.HTTPError:
        with _LOCK:
            _FALLAS[k] = time.monotonic()
        raise
    r = PorQue(norma=cita.norma, articulo=cita.articulo, texto=cita.texto, fuente=cita.fuente, url=cita.url,
               fecha_consulta=cita.fecha_consulta, disponible=not cita.fuente.startswith("Referencia"),
               demo=cita.demo)
    if not r.demo:  # el texto de demo no se guarda: cuando llegue la clave, se pide el real
        with _LOCK:
            _CACHE[k] = r
    return r


@router.get("/api/plan/por-que", response_model=PorQue, dependencies=[Depends(limites.POR_QUE)])
async def endpoint_por_que(norma: str = Query(max_length=80), art: str = Query(max_length=40)) -> PorQue:
    try:
        return await anyio.to_thread.run_sync(por_que, norma, art, limiter=_CROMA)
    except KeyError:
        raise HTTPException(404, "Ese artículo no está entre los que cita Quita.") from None
    except httpx.HTTPError as e:
        raise HTTPException(502, "No pudimos traer el artículo desde LeyChile. Prueba en un rato.") from e
