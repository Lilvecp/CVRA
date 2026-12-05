"""Motor de reglas: Python puro, sin LLM.

Los parámetros, normas y textos viven en reglas.yaml. Aquí solo se evalúan.
El motor nunca dice "prescrita": dice "posiblemente prescrita".
"""

from __future__ import annotations

import calendar
import json
import re
from collections import defaultdict
from collections.abc import Callable, Iterable
from datetime import date, datetime, time
from decimal import ROUND_HALF_UP, Decimal
from functools import lru_cache
from pathlib import Path
from zoneinfo import ZoneInfo

import yaml

from app.modelos import Articulo, Deuda, Hallazgo, Validacion

RUTA_REGLAS = Path(__file__).with_name("reglas.yaml")
RUTA_UF = Path(__file__).resolve().parents[2] / "config" / "uf.json"

DIAS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"]


# --- Carga de datos ----------------------------------------------------------


@lru_cache
def cargar_reglas(ruta: Path = RUTA_REGLAS) -> dict[str, dict]:
    datos = yaml.safe_load(ruta.read_text(encoding="utf-8"))
    return {r["id"]: r for r in datos["reglas"]}


@lru_cache
def valor_uf(ruta: Path = RUTA_UF) -> int:
    return int(json.loads(ruta.read_text(encoding="utf-8"))["valor_clp"])


# --- Utilidades --------------------------------------------------------------


def sumar_meses(d: date, meses: int) -> date:
    total = d.month - 1 + meses
    ano, mes = d.year + total // 12, total % 12 + 1
    return date(ano, mes, min(d.day, calendar.monthrange(ano, mes)[1]))


def clp(monto: int | Decimal) -> str:
    """1000000 -> '1.000.000' (formato chileno)."""
    return f"{int(monto):,}".replace(",", ".")


def normalizar_rut(rut: str) -> str:
    return re.sub(r"[^0-9K]", "", rut.upper())


def tope_gastos_cobranza(capital_clp: int, uf: int | None = None) -> int:
    """Tope de gastos de cobranza por tramos (art. 37 Ley 19.496)."""
    uf = uf or valor_uf()
    tramos = cargar_reglas()["R02"]["parametros"]["tramos"]
    capital, uf_d = Decimal(capital_clp), Decimal(uf)
    tope, piso = Decimal(0), Decimal(0)
    for tramo in tramos:
        techo = capital if tramo["hasta_uf"] is None else min(capital, Decimal(tramo["hasta_uf"]) * uf_d)
        if techo > piso:
            tope += (techo - piso) * Decimal(str(tramo["tasa"]))
            piso = techo
    return int(tope.quantize(Decimal(1), rounding=ROUND_HALF_UP))


def _a_chile(dt: datetime, zona: str) -> datetime:
    tz = ZoneInfo(zona)
    return dt.replace(tzinfo=tz) if dt.tzinfo is None else dt.astimezone(tz)


def _hora(texto: str) -> time:
    h, m = texto.split(":")
    return time(int(h), int(m))


def _demanda_interrumpe(deuda: Deuda, limite: date) -> bool:
    """Una demanda notificada antes de cumplirse el plazo interrumpe la prescripción."""
    if not deuda.demanda_notificada:
        return False
    return deuda.fecha_demanda_notificada is None or deuda.fecha_demanda_notificada <= limite


# --- Reglas por deuda --------------------------------------------------------

Nuevo = Callable[..., Hallazgo]


def _r01(deuda: Deuda, hoy: date, nuevo: Nuevo) -> list[Hallazgo]:
    reglas = cargar_reglas()
    r01 = reglas["R01"]
    if deuda.tipo not in r01["aplica_a"]:
        return []
    plazo = r01["parametros"]["plazo_meses"]
    limite = sumar_meses(deuda.fecha_vencimiento, plazo)
    if hoy <= limite or _demanda_interrumpe(deuda, limite):
        return []

    posteriores = [r for r in deuda.reconocimientos if deuda.fecha_vencimiento < r.fecha <= hoy]
    if posteriores:
        ultimo = max(posteriores, key=lambda r: r.fecha)
        r01b = reglas["R01b"]
        return [
            nuevo(
                r01b,
                texto=r01b["texto"].format(
                    vencimiento=deuda.fecha_vencimiento.isoformat(),
                    reconocimiento=ultimo.fecha.isoformat(),
                    medio=ultimo.medio,
                ),
                requiere_revision=True,
            )
        ]
    return [
        nuevo(
            r01,
            texto=r01["texto"].format(vencimiento=deuda.fecha_vencimiento.isoformat(), plazo_meses=plazo),
        )
    ]


def _r06(deuda: Deuda, hoy: date, nuevo: Nuevo) -> list[Hallazgo]:
    r06 = cargar_reglas()["R06"]
    if deuda.tipo not in r06["aplica_a"]:
        return []
    p = r06["parametros"]
    limite_ejecutiva = sumar_meses(deuda.fecha_vencimiento, 12 * p["anos_ejecutiva"])
    limite_ordinaria = sumar_meses(deuda.fecha_vencimiento, 12 * p["anos_ordinaria"])
    if hoy <= limite_ejecutiva or _demanda_interrumpe(deuda, limite_ejecutiva):
        return []

    if hoy > limite_ordinaria:
        anos, severidad = p["anos_ordinaria"], "alta"
        detalle = "Tanto la acción ejecutiva como la ordinaria están posiblemente prescritas."
    else:
        anos, severidad = p["anos_ejecutiva"], "media"
        detalle = (
            "La acción ejecutiva está posiblemente prescrita; la ordinaria podría seguir "
            f"vigente hasta el {limite_ordinaria.isoformat()}."
        )
    reconocida = any(deuda.fecha_vencimiento < r.fecha <= hoy for r in deuda.reconocimientos)
    if reconocida:
        detalle += " Hubo un reconocimiento posterior al vencimiento: requiere revisión."
    return [
        nuevo(
            r06,
            severidad=severidad,
            requiere_revision=reconocida,
            texto=r06["texto"].format(vencimiento=deuda.fecha_vencimiento.isoformat(), anos=anos, detalle=detalle),
        )
    ]


def _r03_r02(deuda: Deuda, uf: int, nuevo: Nuevo) -> list[Hallazgo]:
    reglas = cargar_reglas()
    cobrado = deuda.gastos_cobranza_cobrados_clp
    if cobrado <= 0:
        return []

    r03 = reglas["R03"]
    minimo = r03["parametros"]["dias_minimos"]
    if deuda.dias_atraso_cobro_gastos is not None and deuda.dias_atraso_cobro_gastos < minimo:
        return [
            nuevo(
                r03,
                monto_recalculado_clp=0,
                exceso_clp=cobrado,
                texto=r03["texto"].format(
                    cobrado=clp(cobrado), dias=deuda.dias_atraso_cobro_gastos, dias_minimos=minimo
                ),
            )
        ]

    r02 = reglas["R02"]
    tope = tope_gastos_cobranza(deuda.monto_capital_clp, uf)
    if cobrado <= tope:
        return []
    exceso = cobrado - tope
    return [
        nuevo(
            r02,
            monto_recalculado_clp=tope,
            exceso_clp=exceso,
            texto=r02["texto"].format(
                cobrado=clp(cobrado), capital=clp(deuda.monto_capital_clp), tope=clp(tope), exceso=clp(exceso)
            ),
        )
    ]


def _r04(deuda: Deuda, nuevo: Nuevo) -> list[Hallazgo]:
    r04 = cargar_reglas()["R04"]
    p = r04["parametros"]
    zona = cargar_reglas()["R05"]["parametros"]["zona_horaria"]
    por_semana: dict[tuple[int, int], list[datetime]] = defaultdict(list)
    for c in deuda.contactos:
        if c.medio in p["medios"]:
            local = _a_chile(c.fecha_hora, zona)
            por_semana[local.isocalendar()[:2]].append(local)

    hallazgos = []
    for (ano, semana), fechas in sorted(por_semana.items()):
        if len(fechas) > p["maximo_por_semana"]:
            lunes = date.fromisocalendar(ano, semana, 1)
            hallazgos.append(
                nuevo(
                    r04,
                    texto=r04["texto"].format(
                        cantidad=len(fechas), semana=lunes.isoformat(), maximo_por_semana=p["maximo_por_semana"]
                    ),
                )
            )
    return hallazgos


def _r05(deuda: Deuda, nuevo: Nuevo) -> list[Hallazgo]:
    r05 = cargar_reglas()["R05"]
    p = r05["parametros"]
    inicio, fin = _hora(p["hora_inicio"]), _hora(p["hora_fin"])
    hallazgos = []
    for c in deuda.contactos:
        if c.medio not in p["medios"]:
            continue
        local = _a_chile(c.fecha_hora, p["zona_horaria"])
        dentro = local.weekday() in p["dias_habiles"] and inicio <= local.time() < fin
        if not dentro:
            hallazgos.append(
                nuevo(
                    r05,
                    texto=r05["texto"].format(
                        medio=c.medio,
                        fecha=f"{DIAS[local.weekday()]} {local.date().isoformat()}",
                        hora=local.strftime("%H:%M"),
                        hora_inicio=p["hora_inicio"],
                        hora_fin=p["hora_fin"],
                    ),
                )
            )
    return hallazgos


# --- API del motor -----------------------------------------------------------


def _contador_local() -> Callable[[], str]:
    n = 0

    def siguiente() -> str:
        nonlocal n
        n += 1
        return f"hal_{n:02d}"

    return siguiente


def diagnosticar_deuda(
    deuda: Deuda, hoy: date, uf: int | None = None, nuevo_id: Callable[[], str] | None = None
) -> list[Hallazgo]:
    uf = uf or valor_uf()
    nuevo_id = nuevo_id or _contador_local()

    def nuevo(regla: dict, **campos) -> Hallazgo:
        campos.setdefault("severidad", regla["severidad"])
        return Hallazgo(
            id=nuevo_id(),
            deuda_id=deuda.id,
            regla=regla["id"],
            salida=regla["salida"],
            articulo=Articulo(**regla["articulo"]),
            **campos,
        )

    return [
        *_r01(deuda, hoy, nuevo),
        *_r06(deuda, hoy, nuevo),
        *_r03_r02(deuda, uf, nuevo),
        *_r04(deuda, nuevo),
        *_r05(deuda, nuevo),
    ]


def diagnosticar(
    deudas: Iterable[Deuda], hoy: date, uf: int | None = None, nuevo_id: Callable[[], str] | None = None
) -> list[Hallazgo]:
    nuevo_id = nuevo_id or _contador_local()
    return [h for d in deudas for h in diagnosticar_deuda(d, hoy, uf, nuevo_id)]


def bloqueantes(hallazgos: Iterable[Hallazgo]) -> list[Hallazgo]:
    reglas = set(cargar_reglas()["R07"]["parametros"]["reglas_bloqueantes"])
    return [h for h in hallazgos if h.regla in reglas]


def monto_legal_maximo(deuda: Deuda, hallazgos: Iterable[Hallazgo]) -> int:
    """Capital + gastos de cobranza que legalmente se pueden cobrar."""
    gastos = deuda.gastos_cobranza_cobrados_clp
    for h in hallazgos:
        if h.regla in ("R02", "R03") and h.monto_recalculado_clp is not None:
            gastos = h.monto_recalculado_clp
    return deuda.monto_capital_clp + gastos


def validar_oferta(
    deuda: Deuda, hallazgos_deuda: list[Hallazgo], monto_clp: int, techo_caso_clp: int | None
) -> Validacion:
    """R07: bloquea ofertas sobre el techo o sobre deudas posiblemente prescritas."""
    motivos: list[str] = []
    marcadas = bloqueantes(hallazgos_deuda)
    if marcadas:
        motivos.append(
            f"La deuda {deuda.id} está marcada por {', '.join(sorted({h.regla for h in marcadas}))}: "
            "posiblemente prescrita o en revisión. No se negocia ni se reconoce."
        )

    techo = monto_legal_maximo(deuda, hallazgos_deuda)
    if techo_caso_clp is not None:
        techo = min(techo, techo_caso_clp)
    if monto_clp > techo:
        motivos.append(f"La oferta de ${clp(monto_clp)} supera el techo de ${clp(techo)}.")

    reglas_usadas = sorted({h.regla for h in hallazgos_deuda} | {"R07"})
    return Validacion(ok=not motivos, reglas=reglas_usadas, motivos=motivos, techo_clp=techo)


def verificar_beneficiario(deuda: Deuda, rut_destino: str) -> Validacion:
    """R08: solo se paga al acreedor o cobrador que aparece en el informe CMF."""
    permitidos = {normalizar_rut(r) for r in (deuda.rut_acreedor, deuda.rut_cobrador) if r}
    if normalizar_rut(rut_destino) in permitidos:
        return Validacion(ok=True, reglas=["R08"])
    return Validacion(
        ok=False,
        reglas=["R08"],
        motivos=[f"El RUT {rut_destino} no es el acreedor ni el cobrador del informe CMF."],
    )


def plata_defendida(deudas: Iterable[Deuda], hallazgos: Iterable[Hallazgo]) -> int:
    """Exceso de gastos detectado + capital de deudas posiblemente prescritas.

    Solo cuenta las prescritas de severidad alta y sin revisión pendiente: una R06 media
    (ejecutiva prescrita, ordinaria vigente) todavía se puede cobrar.
    """
    por_id = {d.id: d for d in deudas}
    total, prescritas = 0, set()
    for h in hallazgos:
        if h.exceso_clp:
            total += h.exceso_clp
        if h.salida == "posiblemente_prescrita" and h.severidad == "alta" and not h.requiere_revision:
            prescritas.add(h.deuda_id)
    for deuda_id in prescritas:
        d = por_id[deuda_id]
        total += d.monto_capital_clp
    return total
