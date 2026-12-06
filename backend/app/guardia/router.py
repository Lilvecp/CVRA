"""POST /api/guardia/verificar: corre R08 y R12 antes de crear el pago Payku.
POST /api/guardia/revisar: revisa un aviso o mensaje (R12, R08, cobranza ilegal), sin pago.
POST /api/guardia/revisar-link: lee una página con Firecrawl (anti-SSRF) y la revisa igual.
POST /api/guardia/revisar-audio: nota de voz del cobrador → Voxtral (app/audio.py) → la revisa igual (A-5).
GET  /detector: página móvil del detector (QR para el juez). Pensada para ser pública:
     /api/guardia/revisar no guarda el texto, lo corta a 3.000 caracteres y limita peticiones por IP.

Con `?responder=1` (lo manda detector.html) las cuatro revisiones agregan `respuesta`: «Qué responderle» al cobrador,
redactado por Inkling después del veredicto y revisado, o una plantilla fija (app/guardia/respuesta.py, T-10). Sin el
parámetro no cambia nada: el front de Next no espera a Inkling.
"""
import time
from pathlib import Path
from threading import Lock

import anyio
import httpx

from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from starlette.datastructures import UploadFile as ArchivoSubido
from starlette.formparsers import MultiPartException, MultiPartParser

from app import limites
from app.guardia.guardia import MAX_TEXTO, Revision, Veredicto, revisar_propuesta, verificar_pago
from app.guardia.respuesta import redactar_respuesta
from app.ocr.esquema import Deuda

router = APIRouter(tags=["guardia"])

# Agregados desde el arranque del proceso. Ningún dato de la petición se guarda.
_candado_estadisticas = Lock()
_revisiones = 0
_chanta_o_ilegal = 0


@router.get("/api/guardia/estadisticas")
def estadisticas() -> dict[str, int]:
    with _candado_estadisticas:
        return {"revisiones": _revisiones, "chanta_o_ilegal": _chanta_o_ilegal}


def revisar_y_contar(texto: str) -> Revision:
    global _revisiones, _chanta_o_ilegal
    revision = revisar_propuesta(texto)  # el veredicto es siempre del motor; «Qué responderle» va después
    marcada = revision.posible_chanta or any(a.regla.startswith("ILEGAL-") for a in revision.alertas)
    with _candado_estadisticas:
        _revisiones += 1
        _chanta_o_ilegal += int(marcada)
    return revision


class SolicitudVerificacion(BaseModel):
    deuda: Deuda
    rut_destino: str
    textos: list[str] = []


@router.post("/api/guardia/verificar", response_model=Veredicto)
def verificar(s: SolicitudVerificacion) -> Veredicto:
    return verificar_pago(s.deuda, s.rut_destino, s.textos)


class SolicitudRevision(BaseModel):
    texto: str = Field(max_length=MAX_TEXTO * 2)


# «Qué responderle» (T-10): a Inkling solo le llega el veredicto, no el texto. Plazo duro en respuesta.py.
_DOC_RESPONDER = "Agrega `respuesta` (Qué responderle al cobrador). Tarda hasta ~4 s más."


def con_respuesta(r: Revision, responder: bool, inicio: float) -> Revision:
    if responder:
        r.respuesta = redactar_respuesta(r, inicio)
    return r


# Topes por IP y global en app/limites.py (D73). Va en RUTAS_CON_RED (main.py): no toma el candado global
# mientras espera a Inkling.
@router.post("/api/guardia/revisar", response_model=Revision, dependencies=[Depends(limites.TEXTO)])
def revisar(s: SolicitudRevision, responder: bool = Query(False, description=_DOC_RESPONDER)) -> Revision:
    inicio = time.monotonic()
    return con_respuesta(revisar_y_contar(s.texto), responder, inicio)


MAX_FOTO = 6 * 1024 * 1024


@router.post("/api/guardia/revisar-imagen", response_model=Revision, dependencies=[Depends(limites.IMAGEN)])
async def revisar_imagen(foto: UploadFile = File(...),
                         responder: bool = Query(False, description=_DOC_RESPONDER)) -> Revision:
    """Foto de un aviso o captura de un mensaje: Mistral OCR saca el texto y se revisa igual. No se guarda."""
    inicio = time.monotonic()
    from app.config import modo_demo
    from app.ocr.mistral_ocr import texto_de_imagen
    if modo_demo("MISTRAL_API_KEY"):
        raise HTTPException(503, "La lectura de fotos necesita la clave de Mistral. Pega el texto del mensaje.")
    contenido = await foto.read(MAX_FOTO + 1)
    if len(contenido) > MAX_FOTO:
        raise HTTPException(413, "La foto pesa más de 6 MB.")
    if not limites.es_imagen(contenido):
        raise HTTPException(415, "Eso no parece una foto. Sube un JPG o PNG, o pega el texto.")
    try:
        texto = await anyio.to_thread.run_sync(texto_de_imagen, contenido, foto.filename or "foto.jpg")
    except Exception as e:  # noqa: BLE001
        raise HTTPException(502, "No pudimos leer la foto. Prueba pegando el texto.") from e
    if not texto:
        raise HTTPException(422, "No encontramos texto en la foto.")
    r = revisar_y_contar(texto)
    r.texto_leido = texto[:600]
    if responder:
        r.respuesta = await anyio.to_thread.run_sync(redactar_respuesta, r, inicio)
    return r


class SolicitudLink(BaseModel):
    url: str = Field(max_length=2048)


# Tope por IP y global propio en app/limites.py (LINK, D78): cada link gasta crédito de Firecrawl.
@router.post("/api/guardia/revisar-link", response_model=Revision, dependencies=[Depends(limites.LINK)])
def revisar_link(s: SolicitudLink, responder: bool = Query(False, description=_DOC_RESPONDER)) -> Revision:
    """Link de un aviso o página: Firecrawl saca el texto principal y se revisa igual. No se guarda."""
    inicio = time.monotonic()
    from app.guardia import firecrawl
    try:
        url = firecrawl.validar_url(s.url)
    except firecrawl.LinkBloqueado as e:
        raise HTTPException(400, str(e)) from e
    except firecrawl.LinkInvalido as e:
        raise HTTPException(422, str(e)) from e
    clave = firecrawl.clave()
    if not clave:
        raise HTTPException(503, "La lectura de links necesita la clave de Firecrawl. Pega el texto del aviso.")
    try:
        texto = firecrawl.leer_link(url, clave)
    except firecrawl.LecturaFallida as e:
        raise HTTPException(502, str(e)) from e
    if not texto:
        raise HTTPException(422, "No encontramos texto en esa página.")
    r = revisar_y_contar(texto)
    r.fuente = url
    r.texto_leido = texto[:600]
    return con_respuesta(r, responder, inicio)


# Nota de voz del cobrador (A-5): los cobradores mandan audios por WhatsApp. Ni el audio ni el texto se guardan.
MAX_NOTA_VOZ = 10 * 1024 * 1024
_HOLGURA_MULTIPART = 64 * 1024  # cabeceras y bordes del multipart, sobre el audio
ERROR_PESO_AUDIO = "La nota de voz pesa más de 10 MB."


class _SubidaDemasiadoGrande(Exception):
    pass


class _FormEnMemoria(MultiPartParser):
    """El parser de Starlette pasa a un archivo temporal en disco todo archivo de más de 1 MB. Aquí el cuerpo
    ya viene acotado (`_cuerpo_acotado`), así que el audio queda siempre en memoria y nunca toca el disco."""
    spool_max_size = MAX_NOTA_VOZ + _HOLGURA_MULTIPART


async def _cuerpo_acotado(request: Request):
    leido = 0
    async for trozo in request.stream():
        leido += len(trozo)
        if leido > MAX_NOTA_VOZ + _HOLGURA_MULTIPART:
            raise _SubidaDemasiadoGrande
        yield trozo


async def _audio_en_memoria(request: Request) -> bytes:
    """Lee el campo `audio` del multipart sin escribir nada a disco. 413 sobre 10 MB."""
    largo = request.headers.get("content-length", "")
    if largo.isdigit() and int(largo) > MAX_NOTA_VOZ + _HOLGURA_MULTIPART:
        raise HTTPException(413, ERROR_PESO_AUDIO)
    if not request.headers.get("content-type", "").lower().startswith("multipart/form-data"):
        raise HTTPException(422, "Sube la nota de voz como archivo (campo «audio»).")
    try:
        form = await _FormEnMemoria(request.headers, _cuerpo_acotado(request), max_files=1, max_fields=4).parse()
    except _SubidaDemasiadoGrande:
        raise HTTPException(413, ERROR_PESO_AUDIO) from None
    except MultiPartException as e:
        raise HTTPException(400, "No pudimos leer la subida. Prueba de nuevo con la nota de voz.") from e
    try:
        archivo = form.get("audio")
        if not isinstance(archivo, ArchivoSubido):
            raise HTTPException(422, "Falta la nota de voz (campo «audio»).")
        return await archivo.read()
    finally:
        await form.close()


def _nombre_por_contenido(contenido: bytes) -> str:
    """Nombre para Voxtral según el formato real del audio. El nombre del archivo no sale del servidor:
    el de WhatsApp puede traer el nombre o el teléfono de la persona."""
    c = contenido
    if c.startswith(b"OggS"):
        return "nota.ogg"  # nota de voz de WhatsApp (Opus en Ogg)
    if c.startswith(b"fLaC"):
        return "nota.flac"
    if c.startswith(b"\x1a\x45\xdf\xa3"):
        return "nota.webm"
    if c[:4] == b"RIFF":
        return "nota.wav"
    if c[4:8] == b"ftyp":
        return "nota.m4a"
    return "nota.mp3"


_OPENAPI_AUDIO = {"requestBody": {"required": True, "content": {"multipart/form-data": {"schema": {
    "type": "object", "required": ["audio"], "properties": {"audio": {"type": "string", "format": "binary"}}}}}}}


# Tope por IP y global propio en app/limites.py (AUDIO_DETECTOR): cada audio gasta Voxtral.
@router.post("/api/guardia/revisar-audio", response_model=Revision, openapi_extra=_OPENAPI_AUDIO,
             dependencies=[Depends(limites.AUDIO_DETECTOR)])
async def revisar_audio(request: Request, responder: bool = Query(False, description=_DOC_RESPONDER)) -> Revision:
    """Nota de voz de un cobrador (multipart `audio`): Voxtral la transcribe con la misma función que el audio
    del caso (app/audio.py) y el texto pasa por las mismas reglas. `texto_leido` es la transcripción.
    Ni el audio ni el texto se guardan: el audio se lee en memoria y no se escribe a disco."""
    inicio = time.monotonic()
    from app import audio
    from app.config import modo_demo
    if modo_demo("MISTRAL_API_KEY"):
        raise HTTPException(503, "La lectura de audios necesita la clave de Mistral. Pega el texto.")
    contenido = await _audio_en_memoria(request)
    if len(contenido) > MAX_NOTA_VOZ:
        raise HTTPException(413, ERROR_PESO_AUDIO)
    if not audio.es_audio(contenido):
        raise HTTPException(415, "Eso no parece un audio. Sube la nota de voz: OGG u Opus de WhatsApp, MP3, M4A, "
                                 "WAV, WebM o FLAC.")
    try:
        texto, _ = await anyio.to_thread.run_sync(audio.transcribir, contenido, _nombre_por_contenido(contenido))
    except (httpx.HTTPError, ValueError) as e:
        raise HTTPException(502, "No pudimos escuchar el audio. Prueba de nuevo en un rato o pega el texto.") from e
    if not texto:
        raise HTTPException(422, "No se entendió nada en el audio.")
    r = revisar_y_contar(texto)
    r.texto_leido = texto[:MAX_TEXTO]
    if responder:
        r.respuesta = await anyio.to_thread.run_sync(redactar_respuesta, r, inicio)
    return r


@router.get("/detector", include_in_schema=False)
def detector():
    return FileResponse(Path(__file__).parent / "detector.html")


@router.get("/detector/ejemplo-aviso", include_in_schema=False)
def ejemplo_aviso():
    """Aviso falso marcado como ejemplo, para probar «Pegar link» en la demo (Firecrawl lo lee desde la URL pública)."""
    return FileResponse(Path(__file__).parent / "ejemplo_aviso.html")


@router.get("/detector/ejemplo-nota-voz", include_in_schema=False)
def ejemplo_nota_voz():
    """Nota de voz FICTICIA de un cobrador (voz sintética de ElevenLabs, ~19 s) para probar «Subir nota de voz»:
    embargo hoy, llamar al empleador, transferir a una persona y "limpiar DICOM"."""
    return FileResponse(Path(__file__).parent / "ejemplo_nota_voz.mp3", media_type="audio/mpeg")
