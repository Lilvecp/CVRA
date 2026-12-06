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
RUTA_CONFIG = Path(__file__).resolve().parents[2] / "config"
RUTA_UF = RUTA_CONFIG / "uf.json"
RUTA_FERIADOS = RUTA_CONFIG / "feriados.json"
RUTA_TMC = RUTA_CONFIG / "tmc.json"

DIAS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"]
# Meses abreviados como los escribe el front (Intl es-CL, "short"): "23 nov".
MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sept", "oct", "nov", "dic"]


def fecha_corta(d: date, hoy: date | None = None) -> str:
    """Fecha para leer, en formato chileno: "23 nov". Con el año si no es el de `hoy`: "23 nov 2025"."""
    año = "" if hoy is not None and d.year == hoy.year else f" {d.year}"
    return f"{d.day} {MESES[d.month - 1]}{año}"


# --- Carga de datos ----------------------------------------------------------


@lru_cache
def cargar_reglas(ruta: Path = RUTA_REGLAS) -> dict[str, dict]:
    datos = yaml.safe_load(ruta.read_text(encoding="utf-8"))
    return {r["id"]: r for r in datos["reglas"]}


@lru_cache
def valor_uf(ruta: Path = RUTA_UF) -> int:
    return int(json.loads(ruta.read_text(encoding="utf-8"))["valor_clp"])


@lru_cache
def feriados(ruta: Path = RUTA_FERIADOS) -> frozenset[date]:
    datos = json.loads(ruta.read_text(encoding="utf-8"))
    return frozenset(date.fromisoformat(f) for f in datos["feriados"])


@lru_cache
def tabla_tmc(ruta: Path = RUTA_TMC) -> tuple[dict, ...]:
    return tuple(json.loads(ruta.read_text(encoding="utf-8"))["periodos"])


def tramo_tmc(fecha: date, monto_uf: Decimal, periodos: Iterable[dict] | None = None) -> dict | None:
    """Tramo del certificado CMF vigente en `fecha` para `monto_uf`: tmc_anual_pct, corriente_anual_pct,
    certificado. None si no hay datos para esa fecha."""
    for periodo in tabla_tmc() if periodos is None else periodos:
        if date.fromisoformat(periodo["desde"]) <= fecha <= date.fromisoformat(periodo["hasta"]):
            for tramo in periodo["tramos"]:
                if tramo["hasta_uf"] is None or monto_uf <= Decimal(str(tramo["hasta_uf"])):
                    return {**tramo, "certificado": periodo.get("certificado")}
    return None


def tmc_vigente(fecha: date, monto_uf: Decimal, periodos: Iterable[dict] | None = None) -> float | None:
    """TMC (% anual) del período que cubre `fecha` y del tramo de `monto_uf`. None si no hay datos."""
    tramo = tramo_tmc(fecha, monto_uf, periodos)
    return None if tramo is None else float(tramo["tmc_anual_pct"])


# --- Utilidades --------------------------------------------------------------


def sumar_meses(d: date, meses: int) -> date:
    total = d.month - 1 + meses
    ano, mes = d.year + total // 12, total % 12 + 1
    return date(ano, mes, min(d.day, calendar.monthrange(ano, mes)[1]))


def clp(monto: int | Decimal) -> str:
    """1000000 -> '1.000.000' (formato chileno)."""
    return f"{int(monto):,}".replace(",", ".")


def digito_verificador(cuerpo: str) -> str:
    """Dígito verificador módulo 11 del RUT chileno."""
    suma, factor = 0, 2
    for d in reversed(cuerpo):
        suma += int(d) * factor
        factor = 2 if factor == 7 else factor + 1
    return {11: "0", 10: "K"}.get(11 - suma % 11, str(11 - suma % 11))


def parsear_rut(rut: str | None) -> tuple[str, str] | None:
    """'97.000.000-3' -> ('97000000', '3'). None si el formato o el dígito verificador no calzan.

    Solo acepta dígitos, puntos, guion y espacios: nada de borrar caracteres extraños.
    """
    if not rut:
        return None
    limpio = re.sub(r"[.\s-]", "", rut.strip().upper())
    if not re.fullmatch(r"\d{1,9}[0-9K]", limpio):
        return None
    cuerpo, dv = limpio[:-1].lstrip("0") or "0", limpio[-1]
    return (cuerpo, dv) if digito_verificador(cuerpo) == dv else None


def enmascarar_rut(rut: str) -> str:
    """Para logs y eventos: '15.111.222-6' -> '***-6' (solo el dígito verificador)."""
    limpio = re.sub(r"[.\s-]", "", rut.strip().upper())
    return f"***-{limpio[-1]}" if limpio else "***"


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


def _r04(deuda: Deuda, nuevo: Nuevo, hoy: date | None = None) -> list[Hallazgo]:
    r04 = cargar_reglas()["R04"]
    p = r04["parametros"]
    zona = cargar_reglas()["R05"]["parametros"]["zona_horaria"]
    directos: dict[tuple[int, int], list[datetime]] = defaultdict(list)
    otros: dict[tuple[int, int], list[datetime]] = defaultdict(list)
    for c in deuda.contactos:
        local = _a_chile(c.fecha_hora, zona)
        if c.medio in p["medios"]:
            directos[local.isocalendar()[:2]].append(local)
        elif c.medio in p["otros_medios"]:
            otros[local.isocalendar()[:2]].append(local)

    def lunes(clave: tuple[int, int]) -> str:
        return fecha_corta(date.fromisocalendar(clave[0], clave[1], 1), hoy)

    hallazgos = []
    for clave, fechas in sorted(directos.items()):
        if len(fechas) > p["maximo_por_semana"]:
            hallazgos.append(
                nuevo(
                    r04,
                    texto=r04["texto"].format(
                        cantidad=len(fechas), semana=lunes(clave), maximo_por_semana=p["maximo_por_semana"]
                    ),
                )
            )
    for clave, fechas in sorted(otros.items()):
        fechas.sort()
        if len(fechas) > p["maximo_otros_por_semana"]:
            hallazgos.append(
                nuevo(
                    r04,
                    texto=r04["texto_otros"].format(
                        cantidad=len(fechas),
                        semana=lunes(clave),
                        maximo_otros_por_semana=p["maximo_otros_por_semana"],
                    ),
                )
            )
            continue
        for a, b in zip(fechas, fechas[1:]):
            if (b.date() - a.date()).days < p["dias_minimos_entre_otros"]:
                hallazgos.append(
                    nuevo(
                        r04,
                        texto=r04["texto_lapso"].format(
                            fecha_a=fecha_corta(a.date(), hoy),
                            fecha_b=fecha_corta(b.date(), hoy),
                            dias_minimos_entre_otros=p["dias_minimos_entre_otros"],
                        ),
                    )
                )
    return hallazgos


def _r05(deuda: Deuda, nuevo: Nuevo, hoy: date | None = None) -> list[Hallazgo]:
    r05 = cargar_reglas()["R05"]
    p = r05["parametros"]
    inicio, fin = _hora(p["hora_inicio"]), _hora(p["hora_fin"])
    hallazgos = []
    for c in deuda.contactos:
        if c.medio not in p["medios"]:
            continue
        local = _a_chile(c.fecha_hora, p["zona_horaria"])
        es_feriado = p.get("excluir_feriados", False) and local.date() in feriados()
        dentro = local.weekday() in p["dias_habiles"] and inicio <= local.time() < fin and not es_feriado
        if not dentro:
            plantilla = r05["texto_feriado"] if es_feriado else r05["texto"]
            hallazgos.append(
                nuevo(
                    r05,
                    texto=plantilla.format(
                        medio=c.medio,
                        fecha=f"{DIAS[local.weekday()]} {fecha_corta(local.date(), hoy)}",
                        hora=local.strftime("%H:%M"),
                        hora_inicio=p["hora_inicio"],
                        hora_fin=p["hora_fin"],
                    ),
                )
            )
    return hallazgos


def _r09(deuda: Deuda, uf: int, nuevo: Nuevo, periodos: Iterable[dict] | None = None) -> list[Hallazgo]:
    """Tasa pactada o moratoria sobre la TMC vigente al pactar (arts. 6 y 8 Ley 18.010)."""
    if deuda.fecha_pacto is None:
        return []
    r09 = cargar_reglas()["R09"]
    factor = Decimal(str(r09["parametros"]["factor_tmc_sobre_corriente"]))
    tramo = tramo_tmc(deuda.fecha_pacto, Decimal(deuda.monto_capital_clp) / Decimal(uf), periodos)
    if tramo is None:
        return []
    tmc = float(tramo["tmc_anual_pct"])
    # Interés corriente publicado en el mismo certificado; si la tabla no lo trae, TMC / 1,5.
    corriente = (
        Decimal(str(tramo["corriente_anual_pct"]))
        if tramo.get("corriente_anual_pct") is not None
        else Decimal(str(tmc)) / factor
    )
    fuente = f" (CMF, certificado {tramo['certificado']})" if tramo.get("certificado") else ""

    hallazgos = []
    for tipo_tasa, tasa in (("pactada", deuda.tasa_interes_anual_pct), ("moratoria", deuda.tasa_moratoria_anual_pct)):
        if tasa is None or tasa <= tmc:
            continue
        recalculado = exceso = None
        detalle = "Falta el monto de intereses cobrados para calcular el exceso."
        # El exceso solo se estima con la tasa pactada: los intereses cobrados no
        # distinguen la parte moratoria.
        if tipo_tasa == "pactada" and deuda.intereses_cobrados_clp is not None:
            # Estimación: misma base y mismo período, interés proporcional a la tasa.
            recalculado = int(
                (Decimal(deuda.intereses_cobrados_clp) * corriente / Decimal(str(tasa))).quantize(
                    Decimal(1), rounding=ROUND_HALF_UP
                )
            )
            exceso = deuda.intereses_cobrados_clp - recalculado
            detalle = (
                f"Intereses cobrados ${clp(deuda.intereses_cobrados_clp)}; recalculados al corriente, "
                f"${clp(recalculado)} (estimación proporcional). Exceso estimado: ${clp(exceso)}."
            )
        hallazgos.append(
            nuevo(
                r09,
                monto_recalculado_clp=recalculado,
                exceso_clp=exceso,
                texto=r09["texto"].format(
                    tipo_tasa=tipo_tasa,
                    tasa=f"{tasa:g}".replace(".", ","),
                    tmc=f"{tmc:g}".replace(".", ","),
                    fecha_pacto=deuda.fecha_pacto.isoformat() + fuente,
                    corriente=f"{float(corriente):.2f}".replace(".", ","),
                    detalle=detalle,
                ),
            )
        )
    return hallazgos


def fecha_posible_prescripcion(deuda: Deuda) -> date | None:
    """Desde cuándo la deuda podría estar posiblemente prescrita (pagaré 1 año, civil 3 años ejecutiva).

    Para la bandeja del estudio: plazos que vencen pronto. None si hubo demanda notificada.
    """
    reglas = cargar_reglas()
    if deuda.tipo in reglas["R01"]["aplica_a"]:
        limite = sumar_meses(deuda.fecha_vencimiento, reglas["R01"]["parametros"]["plazo_meses"])
    else:
        limite = sumar_meses(deuda.fecha_vencimiento, 12 * reglas["R06"]["parametros"]["anos_ejecutiva"])
    return None if _demanda_interrumpe(deuda, limite) else limite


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
        *_r04(deuda, nuevo, hoy),
        *_r05(deuda, nuevo, hoy),
        *_r09(deuda, uf, nuevo),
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
    destino = parsear_rut(rut_destino)
    if destino is None:
        return Validacion(ok=False, reglas=["R08"], motivos=["El RUT de destino no es válido."])
    permitidos = {r for r in (parsear_rut(deuda.rut_acreedor), parsear_rut(deuda.rut_cobrador)) if r}
    if destino in permitidos:
        return Validacion(ok=True, reglas=["R08"])
    # Se nombra el acreedor correcto con su RUT (de empresa, sale en el informe CMF); el destino va enmascarado (D51).
    return Validacion(
        ok=False,
        reglas=["R08"],
        motivos=[f"El RUT {enmascarar_rut(rut_destino)} no es de {deuda.acreedor} (RUT {deuda.rut_acreedor}, el acreedor "
                 "del informe CMF) ni de su cobrador. Solo se paga directo al acreedor."],
    )


def desglose_plata(deudas: Iterable[Deuda], hallazgos: Iterable[Hallazgo]) -> tuple[int, int]:
    """(cobros de más, posiblemente prescrito), las dos partes de la plata defendida (D89).

    Cobros de más: exceso detectado por las reglas (gastos sobre el tope o improcedentes, R02 y R03).
    Posiblemente prescrito: capital de las deudas posiblemente prescritas de severidad alta y sin
    revisión pendiente; una R06 media (ejecutiva prescrita, ordinaria vigente) todavía se puede cobrar.
    """
    por_id = {d.id: d for d in deudas}
    cobros, prescritas = 0, set()
    for h in hallazgos:
        if h.exceso_clp:
            cobros += h.exceso_clp
        if h.salida == "posiblemente_prescrita" and h.severidad == "alta" and not h.requiere_revision:
            prescritas.add(h.deuda_id)
    return cobros, sum(por_id[i].monto_capital_clp for i in prescritas)


def plata_defendida(deudas: Iterable[Deuda], hallazgos: Iterable[Hallazgo]) -> int:
    """Cobros de más + capital posiblemente prescrito (D36, D89)."""
    return sum(desglose_plata(deudas, hallazgos))
