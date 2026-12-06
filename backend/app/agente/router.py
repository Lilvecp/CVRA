"""Endpoints del agente para el front: crear/analizar caso, ver caso, línea de tiempo y documentos.

Rutas bajo /api/agente/ para no chocar con las de Renato (/api/casos). En main no se montan:
allí app/puente.py usa el store de Renato; este router sirve para desarrollo local (dev_andy).
"""
from pathlib import Path

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse, HTMLResponse

from app.agente import casos, orquestador
from app.ocr.mistral_ocr import _mock, _mock_dicom, leer_caso, unir_dicom

router = APIRouter(tags=["agente"])


def _caso(caso_id: str) -> casos.Caso:
    try:
        return casos.obtener(caso_id)
    except KeyError as e:
        raise HTTPException(404, str(e)) from None


def _vista(caso: casos.Caso) -> dict:
    return caso.model_dump(exclude={"eventos"}) | {"plata_defendida": casos.clp(caso.plata_defendida_clp)}


@router.post("/api/agente/casos/demo")
def crear_demo(caso_id: str = "cas_01"):
    """Caso de la demo (fixtures/ocr_mock_andy.json + dicom_mock.json), sin claves. Incluye una deuda de etapa 1."""
    ocr = _mock()
    ocr.deudas = unir_dicom(ocr.deudas, _mock_dicom())
    return _vista(orquestador.analizar(ocr, caso_id=caso_id))


@router.post("/api/agente/casos")
async def crear_caso(informe: UploadFile | None = File(None), capturas: list[UploadFile] = File(default=[]),
                     dicom: UploadFile | None = File(None),
                     nombre: str = Form("Andrés V."), rut: str = Form("12.345.678-5"), telefono: str = Form("")):
    ocr = leer_caso((await informe.read(), informe.filename) if informe else None,
                    [(await c.read(), c.filename) for c in capturas],
                    (await dicom.read(), dicom.filename) if dicom else None)
    return _vista(orquestador.analizar(ocr, casos.Usuario(nombre=nombre, rut=rut, telefono=telefono)))


@router.get("/api/agente/casos/{caso_id}")
def ver_caso(caso_id: str):
    return _vista(_caso(caso_id))


@router.get("/api/agente/casos/{caso_id}/timeline")
def timeline(caso_id: str):
    return [e.model_dump() for e in _caso(caso_id).eventos]


@router.get("/api/agente/casos/{caso_id}/documentos/{doc_id}")
def documento(caso_id: str, doc_id: str, formato: str = "html"):
    doc = next((d for d in _caso(caso_id).documentos if d["id"] == doc_id), None)
    if not doc:
        raise HTTPException(404, "Documento no existe")
    if formato == "pdf" and doc["pdf"]:
        return FileResponse(doc["pdf"], media_type="application/pdf")
    return HTMLResponse(Path(doc["html"]).read_text(encoding="utf-8"))


@router.post("/api/agente/casos/{caso_id}/acuerdos/{acuerdo_id}/documento")
def documento_acuerdo(caso_id: str, acuerdo_id: str, pago: dict | None = None):
    """Lo llama el flujo Payku (Camilo) tras confirmar el pago, para emitir el acuerdo firmado."""
    caso = _caso(caso_id)
    if not any(a["id"] == acuerdo_id for a in caso.acuerdos):
        raise HTTPException(404, "Acuerdo no existe")
    return orquestador.documento_acuerdo(caso, acuerdo_id, pago)


@router.post("/api/agente/casos/{caso_id}/poder-simple")
def poder_simple(caso_id: str, deuda_id: str | None = None, mandatario_nombre: str | None = None,
                 mandatario_rut: str | None = None):
    """Borrador de poder simple (sin firma) para que Quita o el abogado negocien la deuda a nombre de la persona.

    Queda en caso.documentos; se ve en GET /api/agente/casos/{id}/documentos/{doc_id}.
    """
    caso = _caso(caso_id)
    try:
        return orquestador.poder_simple(caso, deuda_id, {"nombre": mandatario_nombre, "rut": mandatario_rut})
    except KeyError as e:
        raise HTTPException(404, str(e)) from None


@router.post("/api/agente/casos/{caso_id}/propuesta-repactacion")
def propuesta_repactacion(caso_id: str, deuda_id: str | None = None, cuotas: int | None = None,
                          cuota_max_clp: int | None = None):
    """Paso 3 de la demo: Quita redacta la propuesta de repactación (documento + texto para WhatsApp o correo)."""
    try:
        return orquestador.propuesta_repactacion(_caso(caso_id), deuda_id, cuotas, cuota_max_clp)
    except ValueError as e:
        raise HTTPException(409, str(e)) from None


from fastapi import Query  # noqa: E402

from app.agente import canal as canal_acreedor  # noqa: E402


@router.get("/api/agente/canal")
def canal_del_acreedor(acreedor: str = Query(..., min_length=1, max_length=200)):
    """Canal oficial del acreedor para enviar la propuesta (config/canales_acreedores.json, sin red), con su fuente.

    Acreedor ficticio o desconocido: canal null y el texto dice que se envíe por el canal del contrato.
    """
    return {"acreedor": acreedor, "canal": canal_acreedor.canal_oficial(acreedor),
            "texto": canal_acreedor.instruccion_envio(acreedor)}


from app.agente import colectivas as colectivas_sernac  # noqa: E402


@router.get("/api/agente/colectivas")
def colectivas_del_acreedor(acreedor: str = Query(..., min_length=1, max_length=200)):
    """Juicios colectivos y PVC del SERNAC contra el acreedor (config/colectivas_sernac.json, sin red), con la URL de
    cada ficha en sernac.cl. Ficticio, desconocido o filial de la marca: lista vacía y sin texto."""
    casos = colectivas_sernac.colectivas(acreedor)
    return {"acreedor": acreedor, "colectivas": casos, "texto": colectivas_sernac.TEXTO if casos else ""}
