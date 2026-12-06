"""Voz que el juez prueba desde su celular (tarea A-2, D87).

`GET /voz`: página pública (el QR de la mesa). El juez hace de ejecutivo de cobranza y habla con el agente
de voz de Quita desde el navegador; abajo ve lo que hizo el motor en esa misma llamada.

`POST /api/voz/demo/sesion`: crea una copia nueva del caso de demo (el mismo "informe de ejemplo" del front:
Camila S., Comercial Valle Sur, $189.900) con una cuota máxima fija de $40.000 y devuelve el token de
ElevenLabs para esa copia. No recibe ningún caso: no sirve para hablar de otro caso. Tope propio por IP y
global (`limites.VOZ_JUEZ`). Cada prueba tiene su caso, así no se mezclan entre jueces ni tocan `cas_01`.
Son casos de internet (D73): id que no se adivina, fuera de la bandeja y se borran solos a las 24 h.

`GET /api/voz/demo/eventos?caso_id=…`: lo que hizo el motor desde que empezó la llamada, ya resumido para
mostrar (sin transcripción ni RUT completos). Solo responde por casos creados aquí.

`POST /api/voz/demo/resumen?caso_id=…` (T-11): al colgar, 1 o 2 frases de lo que hizo el motor en esa llamada.
Inkling (Velum) las redacta desde los eventos (no desde la transcripción) en menos de 4 s; si no, la plantilla
de app/voz/resumen.py. Lee el store sin el candado global: en main va en RUTAS_CON_RED para no tomarlo
mientras espera a Inkling.
"""
from __future__ import annotations

import time
import uuid
from pathlib import Path

import anyio
import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import FileResponse

from app import limites, puente
from app.agente import casos
from app.agente.casos import clp
from app.config import env, modo_demo
from app.eventos.store import store
from app.modelos import CasoCrear, Evento, Usuario
from app.ocr.mistral_ocr import MARCA_EJEMPLO, leer_caso
from app.voz import llamada, resumen
from app.voz.eventos import sin_ruts
from app.voz.router import _con_estado

router = APIRouter(tags=["voz"])

# Lo que la persona del caso puede pagar al mes: con 3 cuotas ($63.300) se pasa y R11 lo rechaza.
CUOTA_MAX_DEMO = 40_000
NOMBRE_DEMO = "Camila S."  # la misma persona del ejemplo del front (A-16)
# El mismo PDF de ejemplo que manda el front (informe + DICOM): el OCR devuelve el caso simulado, sin Mistral.
_PDF_EJEMPLO = b"%PDF-1.4\n" + MARCA_EJEMPLO + b"\n"
# Casos creados por /voz: caso_id -> instante de creación. Solo de estos se entregan eventos.
_CASOS: dict[str, float] = {}


@router.get("/voz", include_in_schema=False)
def pagina():
    return FileResponse(Path(__file__).parent / "juez.html")


def _voz_lista() -> bool:
    return not modo_demo("ELEVENLABS_API_KEY") and bool(env("ELEVENLABS_AGENT_ID"))


def _crear_caso(trace_id: str) -> tuple[str, casos.Caso]:
    """Con el candado tomado: caso nuevo desde el informe de ejemplo, diagnosticado y marcado de internet."""
    ocr = leer_caso((_PDF_EJEMPLO, "informe_cmf.pdf"), [], (_PDF_EJEMPLO, "dicom.pdf"))
    datos = CasoCrear(usuario=Usuario(nombre=NOMBRE_DEMO, rut="12.345.678-5", telefono="+56900000000"),
                      deudas=puente.deudas_desde_ocr(ocr))
    caso = puente._guardar_ocr(datos, ocr, trace_id)  # purga los de más de 24 h y nunca deja más de 200
    for viejo in [c for c in _CASOS if c not in store.casos]:
        del _CASOS[viejo]
    _CASOS[caso.id] = time.time()
    return caso.id, casos.obtener(caso.id)


@router.post("/api/voz/demo/sesion", dependencies=[Depends(limites.VOZ_JUEZ)])
async def sesion_demo(request: Request) -> dict:
    """Token de un solo uso para hablar con el agente sobre una copia nueva del caso de demo."""
    if env("MODO_DEMO") != "1":
        raise HTTPException(404, "Solo disponible en la demo.")
    if not _voz_lista():
        raise HTTPException(503, "La voz no está disponible en este momento.")
    caso_id, copia = await _con_estado(request, _crear_caso, uuid.uuid4().hex[:16])
    try:
        # Fija la cuota máxima (R11) y pide el token y la URL firmada, sin el candado global (D64).
        s = await anyio.to_thread.run_sync(llamada.sesion_web, copia, CUOTA_MAX_DEMO)
    except httpx.HTTPError:
        raise HTTPException(502, "ElevenLabs no respondió. Prueba de nuevo en unos segundos.") from None
    if s.get("demo") or not s.get("conversation_token"):
        raise HTTPException(503, "La voz no está disponible en este momento.")
    return {"caso_id": caso_id, "conversation_token": s["conversation_token"], "signed_url": s["signed_url"],
            "dynamic_variables": s["dynamic_variables"], "cuota_max_clp": CUOTA_MAX_DEMO}


def _cuotas(monto: int, cuotas: int) -> str:
    if cuotas <= 1:
        return f"{clp(monto)} en un pago"
    return f"{clp(monto)} en {cuotas} cuotas de {clp(round(monto / cuotas))}"


def _para_juez(e: Evento) -> dict | None:
    """Un evento de la timeline como lo ve el juez: herramienta, resultado y por qué. Nunca el payload crudo."""
    p = e.payload or {}
    tool = p.get("tool")
    if e.tipo == "llamada_iniciada":
        f = ("info", None, "Llamada abierta", f"Caso de {NOMBRE_DEMO}: la cuota no puede pasar de "
                                               f"{clp(CUOTA_MAX_DEMO)} al mes.")
    elif e.tipo == "tool_call" and tool == "consultar_caso":
        f = ("info", "consultar_caso", "Leyó el caso", "Deuda, hallazgos del motor y techo de negociación.")
    elif e.tipo == "tool_call" and p.get("tipo") == "transcripcion":
        f = ("info", None, "Llamada terminada", "La transcripción quedó en el caso.")
    elif e.tipo == "cita_obtenida":
        f = ("info", "citar_ley", f"{p.get('norma', 'Ley')}, art. {p.get('articulo', '')}".strip(),
             "Buscó el artículo antes de citarlo.")
    elif e.tipo == "oferta_validada" and p.get("ok"):
        f = ("ok", "validar_oferta", "Oferta aprobada", _cuotas(p.get("monto_clp", 0), p.get("cuotas", 1)) + ".")
    elif e.tipo == "oferta_validada":
        regla = "R11" if "R11" in p.get("reglas", []) else "R07"
        f = ("alto", "validar_oferta", f"Oferta rechazada · {regla}",
             " ".join(p.get("motivos") or []) or _cuotas(p.get("monto_clp", 0), p.get("cuotas", 1)) + ".")
    elif e.tipo == "guardia_bloqueo" and tool == "verificar_destino":
        f = ("alto", "verificar_destino", "Pago bloqueado · R08",
             f"La cuenta {p.get('destino') or ''} no es del acreedor del informe. Solo se paga directo al acreedor.")
    elif e.tipo == "guardia_bloqueo" and "filtro_salida" in p:
        f = ("alto", None, "Filtro de salida · R12", "Una frase del agente quedó marcada para revisar.")
    elif e.tipo == "guardia_bloqueo":
        f = ("alto", "registrar_acuerdo", f"Acuerdo rechazado · {p.get('regla', 'R07')}", " ".join(p.get("motivos") or []))
    elif e.tipo == "acuerdo_registrado":
        f = ("ok", "registrar_acuerdo", "Acuerdo registrado",
             _cuotas(p.get("monto_clp", 0), p.get("cuotas", 1)) + ", pagadero solo al acreedor.")
    else:
        return None
    tono, herramienta, titulo, detalle = f
    return {"id": e.id, "hora": e.ts.strftime("%H:%M:%S"), "tono": tono, "herramienta": herramienta,
            "titulo": titulo, "detalle": sin_ruts(" ".join(detalle.split()))}


def _de_la_llamada(caso_id: str) -> tuple[list[Evento], bool]:
    """Los eventos desde la última llamada_iniciada de un caso creado aquí, y si quedó acuerdo."""
    if caso_id not in _CASOS or caso_id not in store.casos:
        raise HTTPException(404, "Esa prueba ya no existe. Vuelve a empezar.")
    try:
        caso = store.caso(caso_id)
        evs = store.timeline(caso)
    except LookupError:  # se borró justo ahora (24 h, D73)
        raise HTTPException(404, "Esa prueba ya no existe. Vuelve a empezar.") from None
    inicio = max((i for i, e in enumerate(evs) if e.tipo == "llamada_iniciada"), default=len(evs))
    return evs[inicio:], bool(caso.acuerdos)


@router.get("/api/voz/demo/eventos", dependencies=[Depends(limites.VOZ_JUEZ_EVENTOS)])
def eventos_demo(caso_id: str) -> dict:
    evs, acuerdo = _de_la_llamada(caso_id)
    return {"eventos": [x for x in map(_para_juez, evs) if x], "acuerdo": acuerdo}


@router.post("/api/voz/demo/resumen", dependencies=[Depends(limites.VOZ_JUEZ_EVENTOS)])
def resumen_demo(caso_id: str) -> dict:
    """{texto, fuente: "inkling" | "plantilla" | None, ms}. Nunca tarda más de ~4 s ni falla por Inkling."""
    evs, _ = _de_la_llamada(caso_id)
    return resumen.resumir(resumen.hechos(evs), clave=caso_id)
