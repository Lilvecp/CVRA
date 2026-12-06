"""Prevención (D85): el semáforo verde también sirve.

- En el plan con semáforo verde: `prevencion`, cuánto puede sumar en cuotas antes de pasar a amarillo (30%,
  R10) y qué pasa si se atrasa (gastos de cobranza desde los 20 días, art. 37 Ley 19.496).
- POST /api/prevencion/simular-credito: un crédito nuevo (monto, cuotas y valor de la cuota o CAE) → cuota,
  costo total, tasa implícita, si supera la tasa máxima convencional del mes (config/tmc.json, como R09), el
  promedio del mercado para créditos de consumo en cuotas (Banco Central, config/tasas_promedio.json) y el
  semáforo antes y después.

Todo determinista, sin red ni modelo.
"""
from __future__ import annotations

import json
from datetime import date
from decimal import Decimal
from functools import lru_cache
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, model_validator

from app import limites
from app.agente.reglas_adapter import UF_CLP
from app.plan.opciones import NormaRef, Semaforo, _clp, _pct, semaforo
from app.reglas import motor

# --- Simulador -------------------------------------------------------------------


class SimulacionIn(BaseModel):
    monto_clp: int = Field(gt=0, le=1_000_000_000)
    cuotas: int = Field(ge=1, le=120)
    valor_cuota_clp: int | None = Field(default=None, gt=0)
    cae_pct: float | None = Field(default=None, ge=0, le=500, description="CAE anual informada por el banco.")
    ingreso_mensual_clp: int | None = Field(default=None, gt=0)
    cuotas_mensuales_clp: int | None = Field(default=None, ge=0)
    fecha: date | None = None

    @model_validator(mode="after")
    def _cuota_o_cae(self):
        if self.valor_cuota_clp is None and self.cae_pct is None:
            raise ValueError("Indica el valor de la cuota o la CAE.")
        return self


class TasaMaxima(BaseModel):
    tmc_anual_pct: float
    corriente_anual_pct: float
    certificado: str | None
    tramo: str | None


RUTA_PROMEDIO = Path(__file__).resolve().parents[2] / "config" / "tasas_promedio.json"
SERIE_CUOTAS = "F022.CONCUOT.TIP.Z.NO.Z.M"  # tasa promedio, consumo, créditos en cuotas (en pesos)
MESES = ("enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre",
         "noviembre", "diciembre")


class PromedioMercado(BaseModel):
    """Promedio ponderado de lo que prestan los bancos (no la tasa de cada banco ni un techo legal)."""
    pct: float
    mes: str  # AAAA-MM
    mes_texto: str  # "octubre de 2026"
    serie: str
    fuente: str


@lru_cache
def _series_promedio(ruta: Path = RUTA_PROMEDIO) -> dict[str, list[dict]]:
    if not ruta.exists():
        return {}
    datos = json.loads(ruta.read_text(encoding="utf-8"))
    return {s["codigo"]: s["meses"] for s in datos.get("series") or []}


def promedio_mercado(fecha: date, serie: str = SERIE_CUOTAS) -> PromedioMercado | None:
    """El último mes publicado por el Banco Central hasta `fecha` (publica con ~2 meses de rezago)."""
    tope = f"{fecha.year}-{fecha.month:02d}"
    meses = [m for m in _series_promedio().get(serie, []) if m["mes"] <= tope]
    if not meses:
        return None
    m = max(meses, key=lambda x: x["mes"])
    anio, mes = m["mes"].split("-")
    return PromedioMercado(pct=float(m["pct"]), mes=m["mes"], mes_texto=f"{MESES[int(mes) - 1]} de {anio}",
                           serie=serie, fuente="Banco Central de Chile, Base de Datos Estadísticos")


class Simulacion(BaseModel):
    valor_cuota_clp: int
    costo_total_clp: int
    intereses_y_costos_clp: int
    tasa_anual_pct: float  # implícita en la cuota (o la CAE si no hay cuota)
    tasa_maxima: TasaMaxima | None
    supera_tmc: bool | None
    promedio_mercado: PromedioMercado | None = None
    semaforo_antes: Semaforo | None
    semaforo_despues: Semaforo | None
    texto: str
    normas: list[NormaRef]
    tabla: list["FilaTabla"] = []  # tabla de desarrollo (D97): cuota por cuota


def cuota_frances(monto: int, tasa_mensual: float, n: int) -> int:
    if tasa_mensual <= 0:
        return -(-monto // n)
    return round(monto * tasa_mensual / (1 - (1 + tasa_mensual) ** -n))


def tasa_mensual_implicita(monto: int, cuota: int, n: int) -> float:
    """Tasa mensual i tal que el valor presente de n cuotas iguales es el monto (bisección)."""
    if cuota * n <= monto:
        return 0.0
    bajo, alto = 0.0, 1.0
    for _ in range(200):
        medio = (bajo + alto) / 2
        if cuota_frances(monto, medio, n) < cuota:  # cuota a esa tasa menor que la real: la tasa es más alta
            bajo = medio
        else:
            alto = medio
    return (bajo + alto) / 2


class FilaTabla(BaseModel):
    numero: int
    fecha: date | None = None
    saldo_inicial_clp: int
    interes_clp: int
    capital_clp: int
    costos_clp: int
    cuota_clp: int
    saldo_final_clp: int


def tabla_desarrollo(monto: int, tasa_mensual: float, cuotas: int, costos_mensuales_clp: int = 0,
                     inicio: date | None = None, cuota_sin_costos: int | None = None) -> list[FilaTabla]:
    """Sistema francés. El capital suma exacto `monto` y el saldo final es $0 (la última cuota ajusta).
    `cuota_sin_costos`: la cuota que ofrecieron (sin seguros ni comisiones), para que la tabla muestre esa cifra
    y no la recalculada con la tasa implícita, que puede diferir en $1 por redondeo."""
    base = cuota_sin_costos or cuota_frances(monto, tasa_mensual, cuotas)
    saldo, filas = monto, []
    for n in range(1, cuotas + 1):
        interes = round(saldo * tasa_mensual)
        capital = saldo if n == cuotas else max(0, min(saldo, base - interes))
        filas.append(FilaTabla(
            numero=n, fecha=motor.sumar_meses(inicio, n) if inicio else None, saldo_inicial_clp=saldo,
            interes_clp=interes, capital_clp=capital, costos_clp=costos_mensuales_clp,
            cuota_clp=interes + capital + costos_mensuales_clp, saldo_final_clp=saldo - capital,
        ))
        saldo -= capital
    return filas


def _num(x: float) -> str:
    return f"{x:.2f}".replace(".", ",")


def simular(s: SimulacionIn, hoy: date) -> Simulacion:
    if s.valor_cuota_clp:
        cuota = s.valor_cuota_clp
        anual = tasa_mensual_implicita(s.monto_clp, cuota, s.cuotas) * 12 * 100
    else:
        anual = float(s.cae_pct)
        cuota = cuota_frances(s.monto_clp, anual / 12 / 100, s.cuotas)
    total = cuota * s.cuotas
    tramo = motor.tramo_tmc(s.fecha or hoy, Decimal(s.monto_clp) / Decimal(UF_CLP))
    tm = TasaMaxima(tmc_anual_pct=float(tramo["tmc_anual_pct"]), corriente_anual_pct=float(tramo["corriente_anual_pct"]),
                    certificado=tramo.get("certificado"), tramo=tramo.get("literal")) if tramo else None
    supera = None if tm is None else round(anual, 2) > tm.tmc_anual_pct
    # Sin cuotas actuales informadas, la carga de hoy es 0 (igual que en "después"): con None el texto fallaba.
    antes = semaforo(s.ingreso_mensual_clp, s.cuotas_mensuales_clp or 0) if s.ingreso_mensual_clp else None
    despues = (semaforo(s.ingreso_mensual_clp, (s.cuotas_mensuales_clp or 0) + cuota)
               if s.ingreso_mensual_clp else None)

    partes = [f"Pagarías {s.cuotas} cuota{'s' if s.cuotas > 1 else ''} de {_clp(cuota)}: {_clp(total)} en total, "
              f"{_clp(total - s.monto_clp)} más de lo que te prestan."]
    origen = "la tasa implícita en la cuota" if s.valor_cuota_clp else "la CAE"
    if tm is None:
        partes.append("No tenemos la tasa máxima convencional para esa fecha: revísala en la CMF.")
    elif supera:
        partes.append(f"Ojo: {origen} es {_num(anual)}% anual y la tasa máxima convencional es {_num(tm.tmc_anual_pct)}% "
                      f"(CMF, certificado {tm.certificado}). El interés no puede superarla (art. 6 de la Ley 18.010): "
                      "pide el desglose de intereses, seguros y comisiones antes de firmar.")
    else:
        partes.append(f"{origen[0].upper() + origen[1:]} es {_num(anual)}% anual, bajo la tasa máxima convencional de "
                      f"{_num(tm.tmc_anual_pct)}% (CMF, certificado {tm.certificado}).")
    prom = promedio_mercado(s.fecha or hoy)
    if prom is not None:
        comparado = ("sobre" if round(anual, 2) > prom.pct else "bajo")
        partes.append(f"Como referencia, los créditos de consumo en cuotas se dieron en promedio a {_num(prom.pct)}% "
                      f"anual en {prom.mes_texto} (Banco Central): este crédito está {comparado} ese promedio.")
    if despues and antes:
        partes.append(f"Tu carga pasaría de {_pct(antes.carga_pct)} a {_pct(despues.carga_pct)} de tu ingreso"
                      + (f": semáforo {despues.nivel}." if despues.nivel != antes.nivel else "."))
    return Simulacion(valor_cuota_clp=cuota, costo_total_clp=total, intereses_y_costos_clp=total - s.monto_clp,
                      tasa_anual_pct=round(anual, 2), tasa_maxima=tm, supera_tmc=supera, promedio_mercado=prom,
                      semaforo_antes=antes,
                      semaforo_despues=despues, texto=" ".join(partes),
                      normas=[NormaRef(norma="Ley 18.010", art="6")],
                      tabla=tabla_desarrollo(s.monto_clp, anual / 12 / 100, s.cuotas, 0, s.fecha or hoy))


router = APIRouter(prefix="/api/prevencion", tags=["prevencion"])


@router.post("/simular-credito", response_model=Simulacion, dependencies=[Depends(limites.TEXTO)])
def endpoint_simular(s: SimulacionIn) -> Simulacion:
    from app.casos import hoy

    try:
        return simular(s, hoy())
    except (ValueError, ZeroDivisionError) as e:
        raise HTTPException(400, str(e)) from e


Simulacion.model_rebuild()
