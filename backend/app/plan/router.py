"""POST /api/plan: plan de opciones de la etapa 1 (R10 semáforo, R11 repactación, excesos, Superir, qué no hacer)."""
from datetime import date

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.agente.reglas_adapter import diagnosticar
from app.ocr.esquema import ResultadoOCR
from app.plan.opciones import Plan, armar_plan, explicar

router = APIRouter(prefix="/api/plan", tags=["plan"])


class SolicitudPlan(BaseModel):
    """Las tres preguntas de la persona + el caso. Sin caso_id ni ocr, usa el caso demo."""
    caso_id: str | None = None
    ocr: ResultadoOCR | None = None
    ingreso_mensual_clp: int | None = None
    cuotas_mensuales_clp: int | None = None
    lo_llaman: bool = False
    explicar: bool = False
    hoy: date | None = None


@router.post("", response_model=Plan)
def plan(s: SolicitudPlan) -> Plan:
    if s.caso_id:
        from app.agente import casos
        try:
            caso = casos.obtener(s.caso_id)
        except Exception as e:  # noqa: BLE001
            raise HTTPException(404, f"Caso {s.caso_id} no existe") from e
        deudas, contactos, hallazgos = caso.deudas, caso.contactos, caso.hallazgos
    else:
        if s.ocr:
            ocr = s.ocr
        else:
            from app.ocr.mistral_ocr import _mock, _mock_dicom, unir_dicom
            ocr = _mock()
            ocr.deudas = unir_dicom(ocr.deudas, _mock_dicom())
        deudas, contactos = ocr.deudas, ocr.contactos
        hallazgos = diagnosticar(deudas, contactos, s.hoy)
    p = armar_plan(deudas, contactos, hallazgos, s.ingreso_mensual_clp, s.cuotas_mensuales_clp, s.hoy)
    if s.explicar:
        p.explicacion = explicar(p)
    return p
