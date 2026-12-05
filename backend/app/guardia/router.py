"""POST /api/guardia/verificar: corre R08 antes de crear el pago Payku."""
from fastapi import APIRouter
from pydantic import BaseModel

from app.guardia.guardia import Veredicto, verificar_pago
from app.ocr.esquema import Deuda

router = APIRouter(prefix="/api/guardia", tags=["guardia"])


class SolicitudVerificacion(BaseModel):
    deuda: Deuda
    rut_destino: str
    textos: list[str] = []


@router.post("/verificar", response_model=Veredicto)
def verificar(s: SolicitudVerificacion) -> Veredicto:
    return verificar_pago(s.deuda, s.rut_destino, s.textos)
