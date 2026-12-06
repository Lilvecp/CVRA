"""Endpoints de la voz: tools webhook que llama ElevenLabs durante la llamada + webhook post-llamada.

Renato los incluye en main con: app.include_router(voz_router)
Todas las tools exigen el header X-Defensor-Secret == VOZ_WEBHOOK_SECRET.
"""
import hashlib
import hmac
import json
import time

import anyio
from fastapi import APIRouter, Depends, Header, HTTPException, Request
from pydantic import BaseModel, Field

from app import limites
from app.agente import casos, orquestador
from app.agente.redactor import es_literal
from app.config import env, modo_demo
from app.croma.cliente import LARGO_POR_QUE, citar_fallo, citar_ley
from app.guardia.guardia import detectar_inyeccion, verificar_pago
from app.voz import eventos, filtro, llamada

router = APIRouter(tags=["voz"])


def _secreto(x_defensor_secret: str = Header(default="")) -> None:
    esperado = env("VOZ_WEBHOOK_SECRET")
    if not esperado:
        if env("MODO_DEMO") == "1" and env("DEFENSOR_MOCK") == "1":
            return
        raise HTTPException(500, "VOZ_WEBHOOK_SECRET no configurado")
    if not hmac.compare_digest(x_defensor_secret, esperado):
        raise HTTPException(401, "Secreto inválido")


def _caso(caso_id: str) -> casos.Caso:
    try:
        return casos.obtener(caso_id)
    except KeyError as e:
        raise HTTPException(404, str(e)) from None


async def _con_estado(request: Request, fn, *args):
    # La API integrada comparte el candado del store. El router autónomo usa su almacén en memoria.
    candado = getattr(request.app.state, "en_candado", None)
    if candado:
        return await candado(request.app, fn, *args)
    return await anyio.to_thread.run_sync(fn, *args)


# ---------- tools ----------

class CitaIn(BaseModel):
    norma: str
    articulo: str
    caso_id: str = ""


class FalloIn(BaseModel):
    tema: str
    caso_id: str = ""


class OfertaIn(BaseModel):
    caso_id: str
    # Mismos límites que app.modelos.OfertaIn: sin ellos, cuotas 0 o monto negativo daban 500 adentro.
    monto_clp: int = Field(ge=0)
    cuotas: int = Field(default=1, ge=1)


class AcuerdoIn(OfertaIn):
    condiciones: list[str] = []
    conversation_id: str = ""


class DestinoIn(BaseModel):
    caso_id: str
    rut_destino: str
    frase: str = ""


@router.get("/api/voz/casos/{caso_id}", dependencies=[Depends(_secreto)])
def consultar_caso(caso_id: str):
    caso = _caso(caso_id)
    eventos.evento(caso, "tool_call", "agente_voz", {"tool": "consultar_caso"})
    return orquestador.resumen_para_voz(caso)


# Artículos largos cuyo comienzo no es lo que se discute en una cobranza: el art. 37 de la Ley 19.496 empieza con el
# precio al contado y los gastos de cobranza (con su tope) están más abajo. Con los primeros 400 caracteres el agente
# no encontraba el tope y probaba otros artículos al azar (el 17, de la letra de los contratos). Se manda el pasaje que
# aplica, literal y sin resumir.
PASAJES = {("19.496", "37"): "gastos de cobranza extrajudicial"}
LARGO_EXTRACTO, LARGO_PASAJE = 400, 900


def _clave_pasaje(norma: str, articulo: str) -> str | None:
    art = articulo.strip().lower().removeprefix("art.").removeprefix("artículo").strip()
    return next((v for (n, a), v in PASAJES.items() if n in norma and art == a), None)


def extracto(norma: str, articulo: str, texto: str) -> str:
    clave = _clave_pasaje(norma, articulo)
    if clave:
        i = texto.lower().find(clave)
        if i >= 0:
            inicio = texto.rfind(". ", 0, i)
            inicio = inicio + 2 if inicio >= 0 else 0
            return texto[inicio:inicio + LARGO_PASAJE]
    return texto[:LARGO_EXTRACTO]


@router.post("/api/voz/citas", dependencies=[Depends(_secreto)])
async def tool_citar_ley(request: Request, body: CitaIn):
    largo = LARGO_POR_QUE if _clave_pasaje(body.norma, body.articulo) else None
    if largo:
        c = await anyio.to_thread.run_sync(lambda: citar_ley(body.norma, body.articulo, largo=largo))
    else:
        c = await anyio.to_thread.run_sync(citar_ley, body.norma, body.articulo)
    if body.caso_id:
        try:
            await _con_estado(request, lambda: eventos.evento(casos.obtener(body.caso_id), "cita_obtenida", "agente_voz", {"norma": c.norma, "articulo": c.articulo, "demo": c.demo}))
        except KeyError:
            pass
    # El agente solo necesita norma, artículo y un extracto corto para leer.
    if not es_literal(c):
        return {"norma": c.norma, "articulo": c.articulo, "extracto": "", "fuente": c.fuente, "demo": c.demo,
                "instruccion": "No hay texto literal: menciona solo la norma y el artículo, sin citar su contenido."}
    return {"norma": c.norma, "articulo": c.articulo, "extracto": extracto(c.norma, c.articulo, c.texto),
            "fuente": c.fuente, "demo": c.demo}


@router.post("/api/voz/fallos", dependencies=[Depends(_secreto)])
def tool_citar_fallo(body: FalloIn):
    c = citar_fallo(body.tema)
    return {"tribunal": c.norma, "rol": c.rol, "extracto": c.texto[:400], "fuente": c.fuente, "demo": c.demo}


@router.post("/api/voz/plan/cuota-max")
def fijar_cuota_max(caso_id: str, cuota_max_clp: int):
    """Del plan a la llamada: el front (o /api/plan) fija la cuota máxima del caso antes de abrir la sesión."""
    caso = _caso(caso_id)
    orquestador.fijar_cuota_max(caso, cuota_max_clp)
    return {"caso_id": caso.id, "cuota_max_clp": caso.cuota_max_clp}


@router.post("/api/voz/ofertas/validar", dependencies=[Depends(_secreto)])
def tool_validar_oferta(body: OfertaIn):
    return orquestador.validar(_caso(body.caso_id), body.monto_clp, body.cuotas)


@router.post("/api/voz/acuerdos", dependencies=[Depends(_secreto)])
def tool_registrar_acuerdo(body: AcuerdoIn):
    r = orquestador.registrar_acuerdo(_caso(body.caso_id), body.monto_clp, body.cuotas,
                                      body.condiciones, body.conversation_id)
    if r["ok"]:
        return {"ok": True, "acuerdo_id": r["acuerdo"]["id"], "leer_en_voz_alta": r["leer_en_voz_alta"]}
    return {"ok": False, "motivo": r.get("motivo", "Oferta rechazada"), "regla": r.get("regla", "R07")}


@router.post("/api/voz/destino/verificar", dependencies=[Depends(_secreto)])
def tool_verificar_destino(body: DestinoIn):
    caso = _caso(body.caso_id)
    v = verificar_pago(caso.deuda(), body.rut_destino, [body.frase] if body.frase else [])
    alertas = [a.model_dump() for a in v.alertas] + [a.model_dump() for a in detectar_inyeccion(body.frase)]
    if not v.permitido:
        eventos.evento(caso, "guardia_bloqueo", "agente_voz", {"tool": "verificar_destino", "destino": body.rut_destino, "alertas": alertas})
        return {"permitido": False, "decir": "No podemos pagar a esa cuenta. Solo pagamos directamente al acreedor que figura en el informe de la CMF. Voy a terminar la llamada."}
    return {"permitido": True}


# ---------- iniciar llamada (lo usa el front) ----------

class LlamadaIn(BaseModel):
    caso_id: str
    telefono: str


@router.post("/api/voz/llamadas")
async def iniciar_llamada(request: Request, body: LlamadaIn):
    try:
        caso = await _con_estado(request, _caso, body.caso_id)
        return await anyio.to_thread.run_sync(llamada.iniciar, caso, body.telefono)
    except llamada.TelefoniaNoConfigurada as e:
        raise HTTPException(501, str(e)) from None
    except ValueError as e:
        raise HTTPException(409, str(e)) from None


# Abierta a internet por el front (C31): cada sesión gasta minutos de ElevenLabs. Topes en app/limites.py (D73).
@router.get("/api/voz/sesion-web", dependencies=[Depends(limites.VOZ)])
async def sesion_web(request: Request, caso_id: str, cuota_max_clp: int | None = None):
    """Token para que el front hable con el agente por el navegador (ver app/voz/README.md).
    cuota_max_clp: la de la opción "repactar" del plan; queda en el caso como techo de cuota."""
    try:
        caso = await _con_estado(request, _caso, caso_id)
        return await anyio.to_thread.run_sync(llamada.sesion_web, caso, cuota_max_clp)
    except ValueError as e:
        raise HTTPException(409, str(e)) from None


# ---------- webhook post-llamada ----------

def _firma_valida(cuerpo: bytes, cabecera: str) -> bool:
    """Header ElevenLabs-Signature: t=<ts>,v0=<hmac_sha256(secret, f'{t}.{body}')>."""
    secreto = env("ELEVENLABS_WEBHOOK_SECRET")
    if not secreto:
        # Sin firma solo en local: en Render (RENDER=true) la ruta es pública en internet (D71).
        return env("MODO_DEMO") == "1" and modo_demo("ELEVENLABS_API_KEY") and not env("RENDER")
    try:
        partes = dict(p.split("=", 1) for p in cabecera.split(","))
        t, v0 = partes["t"], partes["v0"]
        timestamp = int(t)
    except (ValueError, KeyError):
        return False
    if abs(time.time() - timestamp) > 30 * 60:
        return False
    esperado = hmac.new(secreto.encode(), t.encode() + b"." + cuerpo, hashlib.sha256).hexdigest()
    return hmac.compare_digest(esperado.encode(), v0.encode())


@router.post("/api/webhooks/elevenlabs")
async def webhook_post_llamada(request: Request):
    cuerpo = await request.body()
    if not _firma_valida(cuerpo, request.headers.get("elevenlabs-signature", "")):
        raise HTTPException(401, "Firma inválida")
    try:
        raiz = json.loads(cuerpo or b"{}")
    except ValueError:
        raise HTTPException(422, "El cuerpo no es JSON válido") from None
    datos = raiz.get("data", {}) if isinstance(raiz, dict) else None
    if not isinstance(datos, dict):
        raise HTTPException(422, "El cuerpo no trae el objeto data")
    variables = (datos.get("conversation_initiation_client_data") or {}).get("dynamic_variables") or {}
    caso_id = variables.get("caso_id", "")
    try:
        caso = casos.obtener(caso_id)
    except KeyError:
        return {"ok": False, "motivo": f"caso {caso_id!r} desconocido"}

    transcripcion = [{"rol": t.get("role"), "texto": t.get("message") or ""} for t in datos.get("transcript", [])]
    for turno in transcripcion:
        if turno["rol"] == "agent":
            for h in filtro.revisar(turno["texto"]):
                eventos.evento(caso, "guardia_bloqueo", "agente_voz", {"filtro_salida": h})
    eventos.evento(caso, "tool_call", "agente_voz", {
        "tipo": "transcripcion", "conversation_id": datos.get("conversation_id"),
        "duracion_s": (datos.get("metadata") or {}).get("call_duration_secs"), "transcripcion": transcripcion})
    for a in caso.acuerdos:
        a["conversation_id"] = a["conversation_id"] or datos.get("conversation_id", "")
    return {"ok": True}
