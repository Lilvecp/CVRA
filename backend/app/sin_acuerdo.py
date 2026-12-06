"""Cuando el acreedor no acepta (D105): el estudio no se queda sin salida.

POST /api/casos/{id}/sin-acuerdo  {deuda_id, motivo, monto_clp?, cuotas?}

Registra en la línea de tiempo que no hubo acuerdo y por qué (rechazo, contraoferta, no responde o anuncia
una demanda) y devuelve qué se puede hacer después, todo con el motor y sin LLM:
- contraoferta: se revisa con R07 igual que una oferta propia; si cumple la ley, el estudio puede aceptarla.
- reclamo: la deuda tiene cobros de más o cobranza abusiva (las mismas reglas que arman el reclamo al SERNAC).
- superir: la persona califica para la renegociación de la Ley 20.720 (las mismas cuentas del plan, R10).
"""
from __future__ import annotations

import uuid
from typing import Literal

from fastapi import APIRouter, Header
from pydantic import BaseModel, Field

from app import casos
from app.agente.orquestador import PRESCRITAS, RECLAMABLES
from app.casos import Invalido
from app.modelos import OfertaIn, Validacion
from app.agente.reglas_adapter import UF_CLP
from app.plan.opciones import MORA_ETAPA_1, SUPERIR_MIN_DEUDAS, SUPERIR_MIN_UF

router = APIRouter()

Motivo = Literal["rechazo", "contraoferta", "no_responde", "demanda"]


class SinAcuerdoIn(BaseModel):
    deuda_id: str
    motivo: Motivo
    # Solo con motivo "contraoferta": lo que ofreció el acreedor.
    monto_clp: int | None = Field(default=None, gt=0)
    cuotas: int | None = Field(default=None, ge=1, le=60)


class SinAcuerdo(BaseModel):
    deuda_id: str
    acreedor: str
    motivo: Motivo
    monto_clp: int | None = None
    cuotas: int | None = None
    contraoferta: Validacion | None = Field(default=None, description="R07 sobre la contraoferta del acreedor.")
    reclamo: bool = Field(description="La deuda tiene cobros de más o cobranza abusiva: hay reclamo al SERNAC.")
    superir: bool = Field(description="Califica para la renegociación ante la Superir (Ley 20.720, R10).")


def califica_superir(deudas, prescritas: set[str]) -> bool:
    """Las mismas cuentas que el plan (opciones._superir, Ley 20.720 art. 260): 2 o más deudas no prescritas
    con más de 90 días de mora y, sumadas, sobre 80 UF."""
    hoy = casos.hoy()
    vencidas = [d for d in deudas if d.id not in prescritas and (hoy - d.fecha_vencimiento).days > MORA_ETAPA_1]
    return len(vencidas) >= SUPERIR_MIN_DEUDAS and sum(d.monto_capital_clp for d in vencidas) > SUPERIR_MIN_UF * UF_CLP


@router.post("/api/casos/{caso_id}/sin-acuerdo", status_code=201)
def sin_acuerdo(caso_id: str, datos: SinAcuerdoIn, x_trace_id: str | None = Header(default=None)) -> SinAcuerdo:
    from app.eventos.store import store

    trace_id = x_trace_id or uuid.uuid4().hex[:16]
    caso = store.caso(caso_id)
    if datos.deuda_id not in caso.deudas:
        raise Invalido(f"La deuda {datos.deuda_id} no es de este caso.")
    deuda = store.deudas[datos.deuda_id]
    contraoferta = None
    if datos.motivo == "contraoferta":
        if datos.monto_clp is None:
            raise Invalido("Para registrar una contraoferta falta el monto que ofreció el acreedor.")
        _, contraoferta = casos.validar_oferta(
            store, caso, OfertaIn(deuda_id=deuda.id, monto_clp=datos.monto_clp, cuotas=datos.cuotas or 1), trace_id, "usuario"
        )
    hallazgos = store.hallazgos_de(caso)
    reglas_deuda = {h.regla for h in hallazgos if h.deuda_id == deuda.id}
    prescritas = {h.deuda_id for h in hallazgos if h.regla in PRESCRITAS}
    r = SinAcuerdo(
        deuda_id=deuda.id,
        acreedor=deuda.acreedor,
        motivo=datos.motivo,
        monto_clp=datos.monto_clp if contraoferta else None,
        cuotas=(datos.cuotas or 1) if contraoferta else None,
        contraoferta=contraoferta,
        reclamo=bool(reglas_deuda & RECLAMABLES),
        superir=califica_superir(store.deudas_de(caso), prescritas),
    )
    store.evento(caso, "negociacion_sin_acuerdo", "usuario", trace_id, r.model_dump(mode="json"))
    return r
