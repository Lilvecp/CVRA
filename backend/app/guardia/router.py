"""POST /api/guardia/verificar: corre R08 y R12 antes de crear el pago Payku.
POST /api/guardia/revisar: revisa un aviso o mensaje (R12, R08, cobranza ilegal), sin pago.
POST /api/guardia/revisar-link: lee una página con Firecrawl (anti-SSRF) y la revisa igual.
GET  /detector: página móvil del detector (QR para el juez). Pensada para ser pública:
     /api/guardia/revisar no guarda el texto, lo corta a 3.000 caracteres y limita peticiones por IP.
"""
import time
from collections import defaultdict, deque
from pathlib import Path

import anyio

from fastapi import APIRouter, File, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from app.guardia.guardia import MAX_TEXTO, Revision, Veredicto, revisar_propuesta, verificar_pago
from app.ocr.esquema import Deuda

router = APIRouter(tags=["guardia"])

LIMITE_POR_MINUTO = 20
_pedidos: dict[str, deque] = defaultdict(deque)


def _limitar(ip: str, limite: int = LIMITE_POR_MINUTO) -> None:
    ahora = time.monotonic()
    q = _pedidos[ip]
    while q and ahora - q[0] > 60:
        q.popleft()
    if len(q) >= limite:
        raise HTTPException(429, "Demasiadas revisiones seguidas. Espera un minuto.")
    q.append(ahora)
    if len(_pedidos) > 5000:  # no crecer sin fin
        _pedidos.clear()


class SolicitudVerificacion(BaseModel):
    deuda: Deuda
    rut_destino: str
    textos: list[str] = []


@router.post("/api/guardia/verificar", response_model=Veredicto)
def verificar(s: SolicitudVerificacion) -> Veredicto:
    return verificar_pago(s.deuda, s.rut_destino, s.textos)


class SolicitudRevision(BaseModel):
    texto: str = Field(max_length=MAX_TEXTO * 2)


@router.post("/api/guardia/revisar", response_model=Revision)
def revisar(s: SolicitudRevision, request: Request) -> Revision:
    _limitar(_ip(request))
    return revisar_propuesta(s.texto)


MAX_FOTO = 6 * 1024 * 1024


def _ip(request: Request) -> str:
    return request.headers.get("x-forwarded-for", "").split(",")[0].strip() or (request.client.host if request.client else "?")


@router.post("/api/guardia/revisar-imagen", response_model=Revision)
async def revisar_imagen(request: Request, foto: UploadFile = File(...)) -> Revision:
    """Foto de un aviso o captura de un mensaje: Mistral OCR saca el texto y se revisa igual. No se guarda."""
    _limitar(_ip(request))
    from app.config import modo_demo
    from app.ocr.mistral_ocr import texto_de_imagen
    if modo_demo("MISTRAL_API_KEY"):
        raise HTTPException(503, "La lectura de fotos necesita la clave de Mistral. Pega el texto del mensaje.")
    contenido = await foto.read(MAX_FOTO + 1)
    if len(contenido) > MAX_FOTO:
        raise HTTPException(413, "La foto pesa más de 6 MB.")
    try:
        texto = await anyio.to_thread.run_sync(texto_de_imagen, contenido, foto.filename or "foto.jpg")
    except Exception as e:  # noqa: BLE001
        raise HTTPException(502, "No pudimos leer la foto. Prueba pegando el texto.") from e
    if not texto:
        raise HTTPException(422, "No encontramos texto en la foto.")
    r = revisar_propuesta(texto)
    r.texto_leido = texto[:600]
    return r


LIMITE_LINKS_GLOBAL_POR_MINUTO = 30


class SolicitudLink(BaseModel):
    url: str = Field(max_length=2048)


@router.post("/api/guardia/revisar-link", response_model=Revision)
def revisar_link(s: SolicitudLink, request: Request) -> Revision:
    """Link de un aviso o página: Firecrawl saca el texto principal y se revisa igual. No se guarda."""
    _limitar(_ip(request))
    # Tope global además del por IP: x-forwarded-for lo puede inventar el cliente y cada link gasta crédito de Firecrawl.
    _limitar("_firecrawl_global", LIMITE_LINKS_GLOBAL_POR_MINUTO)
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
    r = revisar_propuesta(texto)
    r.fuente = url
    r.texto_leido = texto[:600]
    return r


@router.get("/detector", include_in_schema=False)
def detector():
    return FileResponse(Path(__file__).parent / "detector.html")


@router.get("/detector/ejemplo-aviso", include_in_schema=False)
def ejemplo_aviso():
    """Aviso falso marcado como ejemplo, para probar «Pegar link» en la demo (Firecrawl lo lee desde la URL pública)."""
    return FileResponse(Path(__file__).parent / "ejemplo_aviso.html")
