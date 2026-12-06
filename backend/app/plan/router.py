"""POST /api/plan: plan de opciones de la etapa 1 (R10 semáforo, R11 repactación, excesos, Superir, qué no hacer)."""
from datetime import date

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app import limites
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


# Abierta a internet por el front; con explicar=true llama a Mistral. Topes en app/limites.py (D72).
@router.post("", response_model=Plan, dependencies=[Depends(limites.PLAN)])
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
    if s.caso_id:
        # Del plan a la llamada: la cuota que cabe en el sueldo pasa a ser el techo de cuota de la voz (R11).
        rep = next((o for o in p.opciones if o.accion == "repactar" and o.deuda_id == caso.deuda_objetivo), None) \
            or next((o for o in p.opciones if o.accion == "repactar"), None)
        if rep and rep.cuota_max_clp:
            from app.agente.orquestador import fijar_cuota_max
            fijar_cuota_max(caso, rep.cuota_max_clp)
    if s.explicar:
        p.explicacion = explicar(p)
    return p
