"""Transparencia del crédito (D97): lo que se paga de verdad, más allá de la cuota.

Una renegociación suele bajar la cuota alargando el plazo y sumando seguros o comisiones: la persona ve la
cuota y no el costo total. Aquí, para cualquier crédito o repactación (monto, cuotas, cuota y costos fijos):

- `tabla_desarrollo`: cuota por cuota, cuánto es interés, cuánto baja el capital, cuánto son seguros y
  comisiones y cuánto queda debiendo (sistema francés, cuota fija; la última ajusta el saldo a $0).
- `ficha`: cuota, plazo, costo total, cuánto pagas sobre el capital, la tasa de interés (sin seguros ni
  comisiones), la CAE (con todo: tasa mensual equivalente × 12, como la define la CMF) y si el interés pasa la
  tasa máxima convencional del mes (config/tmc.json, la misma tabla de R09). Lo que se compara con la TMC es la
  tasa de interés, no la CAE: la Ley 18.010 limita el interés.
- POST /api/casos/{id}/ofertas/comparar: la contraoferta del acreedor contra lo que se debe legalmente (capital
  + gastos permitidos, `motor.monto_legal_maximo`) y contra la propuesta de Quita, con un veredicto:
  "no_negocies" (deuda posiblemente prescrita), "no_firmes" (interés sobre la TMC o cuota que no cabe en el
  sueldo), "revisa" (paga más que lo que debe) o "conviene". No escribe en el caso ni en la timeline.

Todo determinista, sin red ni modelo.
"""
from __future__ import annotations

from datetime import date
from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app import limites
from app.agente.reglas_adapter import UF_CLP
from app.plan.opciones import _clp, _pct
from app.plan.prevencion import FilaTabla, TasaMaxima, tabla_desarrollo, tasa_mensual_implicita
from app.reglas import motor
from app.eventos.store import NoEncontrado


class Ficha(BaseModel):
    capital_clp: int
    cuotas: int
    valor_cuota_clp: int
    costos_mensuales_clp: int
    costo_total_clp: int
    sobre_capital_clp: int  # lo que pagas por sobre el capital: intereses + seguros y comisiones
    intereses_clp: int
    costos_clp: int
    tasa_mensual_pct: float  # interés, sin seguros ni comisiones
    tasa_anual_pct: float
    cae_pct: float  # con todo
    tasa_maxima: TasaMaxima | None
    supera_tmc: bool | None
    tabla: list[FilaTabla]


def ficha(capital: int, cuotas: int, valor_cuota: int, costos_mensuales: int, hoy: date) -> Ficha:
    """`valor_cuota` es lo que se paga cada mes, con seguros y comisiones incluidos."""
    i = tasa_mensual_implicita(capital, max(0, valor_cuota - costos_mensuales), cuotas)
    cae = tasa_mensual_implicita(capital, valor_cuota, cuotas) * 12 * 100
    anual = i * 12 * 100
    total = valor_cuota * cuotas
    costos = costos_mensuales * cuotas
    tramo = motor.tramo_tmc(hoy, Decimal(capital) / Decimal(UF_CLP)) if cuotas >= 3 else None  # TMC: 90 días o más
    tm = TasaMaxima(tmc_anual_pct=float(tramo["tmc_anual_pct"]), corriente_anual_pct=float(tramo["corriente_anual_pct"]),
                    certificado=tramo.get("certificado"), tramo=tramo.get("literal")) if tramo else None
    return Ficha(
        capital_clp=capital, cuotas=cuotas, valor_cuota_clp=valor_cuota, costos_mensuales_clp=costos_mensuales,
        costo_total_clp=total, sobre_capital_clp=max(0, total - capital), intereses_clp=max(0, total - capital - costos),
        costos_clp=costos, tasa_mensual_pct=round(i * 100, 2), tasa_anual_pct=round(anual, 2), cae_pct=round(cae, 2),
        tasa_maxima=tm, supera_tmc=None if tm is None else round(anual, 2) > tm.tmc_anual_pct,
        # Con descuento (pagas menos que el capital) la tabla amortiza lo que de verdad pagas.
        tabla=tabla_desarrollo(min(capital, (valor_cuota - costos_mensuales) * cuotas), i, cuotas, costos_mensuales, hoy,
                              valor_cuota - costos_mensuales),
    )


# --- Contraoferta -----------------------------------------------------------------


class PropuestaRef(BaseModel):
    cuotas: int = Field(ge=1, le=120)
    cuota_clp: int = Field(gt=0)


class ContraofertaIn(BaseModel):
    deuda_id: str
    cuotas: int = Field(ge=1, le=120)
    valor_cuota_clp: int = Field(gt=0, le=100_000_000, description="Lo que se paga al mes, todo incluido.")
    costos_mensuales_clp: int = Field(default=0, ge=0, description="Seguros y comisiones incluidos en la cuota.")
    propuesta: PropuestaRef | None = Field(default=None, description="La propuesta de Quita, para comparar.")


class Comparacion(BaseModel):
    veredicto: Literal["no_negocies", "no_firmes", "revisa", "conviene"]
    titulo: str
    motivos: list[str]
    debes_clp: int  # lo que se puede cobrar legalmente: capital + gastos permitidos
    oferta: Ficha
    propuesta: Ficha | None
    pagas_de_mas_vs_propuesta_clp: int | None


def comparar(debes: int, oferta: ContraofertaIn, hoy: date, bloqueada: bool, cuota_max: int | None) -> Comparacion:
    if oferta.costos_mensuales_clp >= oferta.valor_cuota_clp:
        raise ValueError("Los seguros y comisiones no pueden ser toda la cuota.")
    f = ficha(debes, oferta.cuotas, oferta.valor_cuota_clp, oferta.costos_mensuales_clp, hoy)
    p = oferta.propuesta
    fp = ficha(debes, p.cuotas, p.cuota_clp, 0, hoy) if p else None
    de_mas = f.costo_total_clp - fp.costo_total_clp if fp else None

    if bloqueada:
        return Comparacion(
            veredicto="no_negocies", titulo="No firmes nada por esta deuda",
            motivos=["Está posiblemente prescrita: aceptar una repactación es reconocerla y la vuelve a hacer cobrable. "
                     "Habla antes con un abogado."],
            debes_clp=debes, oferta=f, propuesta=fp, pagas_de_mas_vs_propuesta_clp=de_mas)

    no: list[str] = []
    if f.supera_tmc and f.tasa_maxima:
        no.append(f"El interés es {_pct(f.tasa_anual_pct)} anual y la tasa máxima convencional es "
                  f"{_pct(f.tasa_maxima.tmc_anual_pct)} (CMF, art. 6 de la Ley 18.010).")
    if cuota_max and oferta.valor_cuota_clp > cuota_max:
        no.append(f"La cuota de {_clp(oferta.valor_cuota_clp)} no cabe en lo que puedes pagar al mes ({_clp(cuota_max)}).")

    ojo: list[str] = []
    if f.sobre_capital_clp > 0:
        partes = []
        if f.intereses_clp:
            partes.append(f"{_clp(f.intereses_clp)} de intereses")
        if f.costos_clp:
            partes.append(f"{_clp(f.costos_clp)} de seguros y comisiones")
        ojo.append(f"Pagarías {_clp(f.costo_total_clp)} en total por una deuda de {_clp(debes)}: "
                   f"{_clp(f.sobre_capital_clp)} más ({' y '.join(partes)}).")
    if f.costos_clp and f.cae_pct > f.tasa_anual_pct:
        ojo.append(f"Con seguros y comisiones, la CAE es {_pct(f.cae_pct)}, más que la tasa de {_pct(f.tasa_anual_pct)}.")
    if fp and de_mas and de_mas > 0:
        ojo.append(f"Son {_clp(de_mas)} más que la propuesta de Quita"
                   + (f", en {oferta.cuotas - p.cuotas} meses más." if p and oferta.cuotas > p.cuotas else "."))

    if no:
        veredicto, titulo = "no_firmes", "No la firmes así"
    elif ojo:
        veredicto, titulo = "revisa", "Te baja la cuota, pero pagas más"
    else:
        veredicto, titulo = "conviene", "Te conviene"
        if f.costo_total_clp < debes:
            ojo.append(f"Pagas {_clp(f.costo_total_clp)} de los {_clp(debes)} que debes: te perdonan "
                       f"{_clp(debes - f.costo_total_clp)}, sin intereses ni comisiones.")
        else:
            ojo.append(f"Pagas {_clp(f.costo_total_clp)}, lo mismo que debes, sin intereses ni comisiones.")
    return Comparacion(veredicto=veredicto, titulo=titulo, motivos=no + ojo, debes_clp=debes, oferta=f,
                       propuesta=fp, pagas_de_mas_vs_propuesta_clp=de_mas)


router = APIRouter(tags=["transparencia"])


@router.post("/api/casos/{caso_id}/ofertas/comparar", response_model=Comparacion, dependencies=[Depends(limites.PLAN)])
def endpoint_comparar(caso_id: str, oferta: ContraofertaIn) -> Comparacion:
    """Solo lee el caso: el candado global del middleware basta (no está en RUTAS_CON_RED)."""
    from app import puente
    from app.casos import hoy
    from app.main import store

    def hacer() -> Comparacion:
        c = store.caso(caso_id)
        deuda = next((d for d in store.deudas_de(c) if d.id == oferta.deuda_id), None)
        if deuda is None:
            raise NoEncontrado(f"La deuda {oferta.deuda_id} no es de este caso.")
        hallazgos = store.hallazgos_de(c, deuda.id)
        debes = motor.monto_legal_maximo(deuda, hallazgos)
        if c.techo_clp is not None:
            debes = min(debes, c.techo_clp)
        return comparar(debes, oferta, hoy(), bool(motor.bloqueantes(hallazgos)), puente._CUOTA_MAX.get(caso_id))

    try:
        return hacer()
    except NoEncontrado as e:
        raise HTTPException(404, str(e)) from e
    except ValueError as e:
        raise HTTPException(422, str(e)) from e
