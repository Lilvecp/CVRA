"""POST /api/ocr: sube informe CMF (PDF), DICOM opcional y capturas y devuelve ResultadoOCR. Renato lo incluye en main."""
import anyio
from fastapi import APIRouter, File, UploadFile

from app.ocr.esquema import ResultadoOCR
from app.ocr.mistral_ocr import leer_caso
from app.ocr import demanda, whatsapp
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


# Notificación de demanda (lo que pidió la jueza): plazo para defenderse y derivación a abogado.
# Gasta Mistral OCR: con el módulo de topes de main (app/limites.py, D73) usa el mismo tope que desde-ocr.
try:
    from fastapi import Depends
    from app import limites as _limites
    _TOPE_OCR = [Depends(_limites.OCR)]
except ImportError:  # rama sin app/limites.py
    _TOPE_OCR = []


@router.post("/notificacion", dependencies=_TOPE_OCR)
async def ocr_notificacion(archivo: UploadFile = File(...), deuda_id: str = Form("")):
    """Foto (JPG, PNG, WEBP) o PDF de la notificación, máx 6 MB -> {notificacion, plazos, hallazgo, mensaje}.
    Mistral solo lee el papel; el plazo y la fecha límite los calcula app.ocr.demanda sin LLM."""
    datos = await archivo.read(demanda.MAX_BYTES + 1)
    if len(datos) > demanda.MAX_BYTES:
        raise HTTPException(413, "El archivo supera 6 MB.")
    nombre = archivo.filename or "notificacion"
    try:
        return await anyio.to_thread.run_sync(lambda: demanda.analizar(datos, nombre, deuda_id))
    except demanda.ArchivoIlegible as e:
        raise HTTPException(422, str(e)) from e
    except demanda.ArchivoInvalido as e:
        raise HTTPException(415, str(e)) from e
    except Exception as e:  # noqa: BLE001 — Mistral caído o respuesta ilegible
        raise HTTPException(502, "No pudimos leer la notificación. Prueba con otra foto o súbela en PDF.") from e


# Revisar la simulación antes de firmar (prevención): foto o PDF de la simulación de un crédito o avance.
from app.ocr import simulacion  # noqa: E402


@router.post("/simulacion-credito", dependencies=_TOPE_OCR)
async def ocr_simulacion_credito(archivo: UploadFile = File(...), ingreso_mensual_clp: int | None = Form(None),
                                 cuotas_mensuales_clp: int | None = Form(None)):
    """Foto (JPG, PNG, WEBP) o PDF de la simulación, máx 6 MB -> {simulacion, incoherencias, para_simulador,
    explicacion, explicacion_modelo, ...}. Mistral solo lee; las cuentas y la coherencia son deterministas."""
    datos = await archivo.read(simulacion.MAX_BYTES + 1)
    if len(datos) > simulacion.MAX_BYTES:
        raise HTTPException(413, "El archivo supera 6 MB.")
    nombre = archivo.filename or "simulacion"
    try:
        return await anyio.to_thread.run_sync(
            lambda: simulacion.analizar(datos, nombre, ingreso_mensual_clp, cuotas_mensuales_clp))
    except simulacion.ArchivoIlegible as e:
        raise HTTPException(422, str(e)) from e
    except simulacion.ArchivoInvalido as e:
        raise HTTPException(415, str(e)) from e
    except Exception as e:  # noqa: BLE001 — Mistral caído o respuesta ilegible
        raise HTTPException(502, "No pudimos leer la simulación. Prueba con otra foto o súbela en PDF.") from e


# Revisar el contrato antes de firmar (A-9): hoja resumen de un crédito de consumo. R09 lo evalúa el motor.
from app.ocr import contrato  # noqa: E402


@router.post("/contrato", dependencies=_TOPE_OCR)
async def ocr_contrato(archivo: UploadFile = File(...), ingreso_mensual_clp: int | None = Form(None),
                       cuotas_mensuales_clp: int | None = Form(None)):
    """Foto (JPG, PNG, WEBP) o PDF de la hoja resumen, máx 6 MB -> {hoja, tasa_vs_tmc, hallazgos (R09 del motor),
    para_revisar (seguros y comisiones), para_simulador, simulador, explicacion, ...}. Mistral lee, Inkling (o
    Mistral) ordena; la comparación con la TMC, la coherencia y las cuentas son deterministas."""
    datos = await archivo.read(contrato.MAX_BYTES + 1)
    if len(datos) > contrato.MAX_BYTES:
        raise HTTPException(413, "El archivo supera 6 MB.")
    nombre = archivo.filename or "hoja_resumen"
    try:
        return await anyio.to_thread.run_sync(
            lambda: contrato.analizar(datos, nombre, ingreso_mensual_clp, cuotas_mensuales_clp))
    except contrato.ArchivoIlegible as e:
        raise HTTPException(422, str(e)) from e
    except contrato.ArchivoInvalido as e:
        raise HTTPException(415, str(e)) from e
    except Exception as e:  # noqa: BLE001 — Mistral o Inkling caídos, o respuesta ilegible
        raise HTTPException(502, "No pudimos leer la hoja resumen. Prueba con otra foto o súbela en PDF.") from e


@router.post("", response_model=ResultadoOCR)
async def ocr(informe: UploadFile | None = File(None), capturas: list[UploadFile] = File(default=[]),
              dicom: UploadFile | None = File(None)):
    inf = (await informe.read(), informe.filename or "informe.pdf") if informe else None
    caps = [(await c.read(), c.filename or "captura.png") for c in capturas]
    dic = (await dicom.read(), dicom.filename or "informe_dicom.pdf") if dicom else None
    return await anyio.to_thread.run_sync(leer_caso, inf, caps, dic)
