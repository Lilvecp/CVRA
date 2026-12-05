"""POST /api/ocr: sube informe CMF (PDF) + capturas y devuelve ResultadoOCR. Renato lo incluye en main."""
import anyio
from fastapi import APIRouter, File, UploadFile

from app.ocr.esquema import ResultadoOCR
from app.ocr.mistral_ocr import leer_caso

router = APIRouter(prefix="/api/ocr", tags=["ocr"])


@router.post("", response_model=ResultadoOCR)
async def ocr(informe: UploadFile | None = File(None), capturas: list[UploadFile] = File(default=[])):
    inf = (await informe.read(), informe.filename or "informe.pdf") if informe else None
    caps = [(await c.read(), c.filename or "captura.png") for c in capturas]
    return await anyio.to_thread.run_sync(leer_caso, inf, caps)
