"""POST /api/ocr: sube informe CMF (PDF), DICOM opcional y capturas y devuelve ResultadoOCR. Renato lo incluye en main."""
import anyio
from fastapi import APIRouter, File, UploadFile

from app.ocr.esquema import ResultadoOCR
from app.ocr.mistral_ocr import leer_caso
from app.ocr import whatsapp
from fastapi import Form, HTTPException

router = APIRouter(prefix="/api/ocr", tags=["ocr"])


# Historial de WhatsApp con el cobrador (R04/R05).
@router.post("/whatsapp")
async def ocr_whatsapp(archivo: UploadFile = File(...), nombre_cobrador: str | None = Form(None),
                       deuda_id: str = Form(""), acreedor: str = Form("")):
    """Chat exportado de WhatsApp (.txt, máx 2 MB) -> {contactos, mensajes, resumen, hallazgos R04/R05}.
    Parser determinista; las reglas las corre el motor (o el verificador local con los mismos parámetros)."""
    if archivo.filename and not archivo.filename.lower().endswith(".txt"):
        raise HTTPException(415, "Sube el chat exportado de WhatsApp como archivo .txt.")
    datos = await archivo.read(whatsapp.MAX_BYTES + 1)
    if len(datos) > whatsapp.MAX_BYTES:
        raise HTTPException(413, "El archivo supera 2 MB.")
    texto = datos.decode("utf-8-sig", errors="replace")
    resultado = await anyio.to_thread.run_sync(
        lambda: whatsapp.analizar(texto, nombre_cobrador or None, deuda_id, acreedor))
    if not resultado["mensajes"]:
        raise HTTPException(422, "No encontramos mensajes de WhatsApp en el archivo. Exporta el chat sin archivos adjuntos.")
    return resultado


@router.post("", response_model=ResultadoOCR)
async def ocr(informe: UploadFile | None = File(None), capturas: list[UploadFile] = File(default=[]),
              dicom: UploadFile | None = File(None)):
    inf = (await informe.read(), informe.filename or "informe.pdf") if informe else None
    caps = [(await c.read(), c.filename or "captura.png") for c in capturas]
    dic = (await dicom.read(), dicom.filename or "informe_dicom.pdf") if dicom else None
    return await anyio.to_thread.run_sync(leer_caso, inf, caps, dic)
