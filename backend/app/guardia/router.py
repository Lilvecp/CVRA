"""POST /api/guardia/verificar: corre R08 y R12 antes de crear el pago Payku.
POST /api/guardia/revisar: revisa un aviso o propuesta (R12, sin pago)."""
from fastapi import APIRouter
from pydantic import BaseModel

from app.guardia.guardia import Revision, Veredicto, revisar_propuesta, verificar_pago
from app.ocr.esquema import Deuda

router = APIRouter(prefix="/api/guardia", tags=["guardia"])


class SolicitudVerificacion(BaseModel):
    deuda: Deuda
    rut_destino: str
    textos: list[str] = []


@router.post("/verificar", response_model=Veredicto)
def verificar(s: SolicitudVerificacion) -> Veredicto:
    return verificar_pago(s.deuda, s.rut_destino, s.textos)


class SolicitudRevision(BaseModel):
    texto: str


@router.post("/revisar", response_model=Revision)
def revisar(s: SolicitudRevision) -> Revision:
    return revisar_propuesta(s.texto)
