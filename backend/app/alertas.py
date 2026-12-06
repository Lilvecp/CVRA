"""Alertas del caso con fecha y norma (D83): GET /api/casos/{id}/alertas.

Deterministas: salen de las deudas y los hallazgos del motor, nunca de un modelo. Cada una trae su norma y,
cuando Croma tiene el texto, la cita (mismo camino que "¿Por qué?", D76: lista cerrada, caché, espera tras
una falla). La primera vez que aparece una alerta queda como evento `alerta_emitida` en la timeline.

1. demanda notificada: el plazo para oponer excepciones es corto y depende de dónde se notificó (art. 459
   CPC). Croma no tiene el Código de Procedimiento Civil (6 dic 2026), así que no se muestra una cifra de
   días: se manda a un abogado hoy.
2. no reconozcas esta deuda: posiblemente prescrita (R01, R06); un abono o pedir repactar puede interrumpir
   la prescripción (art. 2518 CC, R01b).
3. te acercas a los 90 días de mora: repactar antes de que pase a cobranza externa (R11). No sale si la
   deuda ya tiene un acuerdo registrado (y su pago).
4. cobro sobre la tasa máxima (R09) y cobranza fuera de horario o de frecuencia (R04, R05).
5. recordatorio mensual de subir el informe de la CMF.
"""
from __future__ import annotations

from datetime import date, datetime, timedelta
from typing import Literal

import anyio
import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel

from app import casos, limites
from app.eventos.store import NoEncontrado, Store
from app.modelos import Caso, Deuda, Hallazgo
from app.plan import por_que

MORA_MAX = 90
AVISO_DESDE_DIAS = 60  # desde aquí se avisa que se acercan los 90 días
DIAS_INFORME = 30

Nivel = Literal["urgente", "importante", "aviso"]


class NormaAlerta(BaseModel):
    norma: str
    art: str
    cita: str | None = None
    fuente: str | None = None
    disponible: bool = False


class Alerta(BaseModel):
    id: str  # estable: tipo + deuda; sirve para no repetir el evento
    tipo: Literal["demanda_notificada", "no_reconocer", "mora_90", "tasa_maxima", "cobranza_abusiva", "informe_mensual"]
    nivel: Nivel
    deuda_id: str | None = None
    acreedor: str | None = None
    titulo: str
    texto: str
    fecha: date | None = None  # fecha límite o del recordatorio; nunca una cifra que no esté respaldada
    norma: NormaAlerta | None = None


class AlertasCaso(BaseModel):
    caso_id: str
    hoy: date
    alertas: list[Alerta]


def _clp(n: int) -> str:
    return "$" + f"{n:,}".replace(",", ".")


def _dmy(d: date) -> str:
    return d.strftime("%d-%m-%Y")


def _etapa_1(d: Deuda, dias: int) -> bool:
    """Mismo criterio que la repactación del plan: menos de 90 días, sin cobrador externo ni gastos."""
    return dias < MORA_MAX and not d.cobrador and not d.gastos_cobranza_cobrados_clp


def calcular(caso: Caso, deudas: list[Deuda], hallazgos: list[Hallazgo], desde: date, hoy: date,
             con_acuerdo: frozenset[str] | set[str] = frozenset()) -> list[Alerta]:
    """Las alertas del caso, sin citas (sin red). `desde`: fecha del último informe subido. `con_acuerdo`:
    deudas con un acuerdo registrado (y, con él, su pago): ya se repactaron, no se avisa de los 90 días."""
    por_deuda: dict[str, list[Hallazgo]] = {}
    for h in hallazgos:
        por_deuda.setdefault(h.deuda_id, []).append(h)
    alertas: list[Alerta] = []
    for d in deudas:
        hs = por_deuda.get(d.id, [])
        reglas = {h.regla for h in hs}
        base = {"deuda_id": d.id, "acreedor": d.acreedor}
        if d.demanda_notificada:
            cuando = f" el {_dmy(d.fecha_demanda_notificada)}" if d.fecha_demanda_notificada else ""
            alertas.append(Alerta(
                id=f"demanda_notificada:{d.id}", tipo="demanda_notificada", nivel="urgente", **base,
                titulo=f"{d.acreedor}: te notificaron una demanda",
                texto=(f"Te notificaron una demanda{cuando}. El plazo para oponer excepciones es de pocos días hábiles "
                       "y depende de dónde te notificaron (art. 459 del Código de Procedimiento Civil). Habla hoy "
                       "con un abogado: si el plazo pasa, el juicio sigue sin tu defensa."),
                norma=NormaAlerta(norma="Código de Procedimiento Civil", art="459")))
        if reglas & {"R01", "R06"}:
            alertas.append(Alerta(
                id=f"no_reconocer:{d.id}", tipo="no_reconocer", nivel="importante", **base,
                titulo=f"{d.acreedor}: no reconozcas esta deuda",
                texto=("Está posiblemente prescrita. Si pagas un abono, firmas algo o pides repactar, puedes "
                       "reconocerla y el plazo de prescripción vuelve a correr (art. 2518 del Código Civil). "
                       "Antes de responderle al cobrador, habla con un abogado."),
                norma=NormaAlerta(norma="Código Civil", art="2518")))
        dias = (hoy - d.fecha_vencimiento).days
        if (AVISO_DESDE_DIAS <= dias < MORA_MAX and _etapa_1(d, dias) and not reglas & {"R01", "R06"}
                and d.id not in con_acuerdo):
            limite = d.fecha_vencimiento + timedelta(days=MORA_MAX)
            alertas.append(Alerta(
                id=f"mora_90:{d.id}", tipo="mora_90", nivel="importante", **base, fecha=limite,
                titulo=f"{d.acreedor}: te acercas a los 90 días de mora",
                texto=(f"Llevas {dias} días de atraso. Conviene repactar antes del {_dmy(limite)}: después la deuda "
                       "suele pasar a cobranza externa y pueden cobrarte gastos de cobranza (art. 37 de la Ley 19.496)."),
                norma=NormaAlerta(norma="Ley 19.496", art="37")))
        for h in hs:
            if h.regla == "R09":
                alertas.append(Alerta(
                    id=f"tasa_maxima:{d.id}", tipo="tasa_maxima", nivel="importante", **base,
                    titulo=f"{d.acreedor}: te cobran intereses sobre la tasa máxima"
                           + (f" ({_clp(h.exceso_clp)} de más)" if h.exceso_clp else ""),
                    texto=h.texto, norma=NormaAlerta(norma="Ley 18.010", art="6")))
        abusivos = [h for h in hs if h.regla in ("R04", "R05")]
        if abusivos:
            # Cada hallazgo es una infracción (una semana sobre el máximo o un contacto fuera de horario), no
            # un contacto: con una más se dice cuál; con varias, cuántas (el detalle está en el diagnóstico).
            mas = len(abusivos) - 1
            if mas == 1:
                segunda = abusivos[1].texto
                extra = f" Además, {segunda[:1].lower()}{segunda[1:]}"
            else:
                extra = f" Además, hay {mas} infracciones más de horario o frecuencia con este acreedor." if mas else ""
            alertas.append(Alerta(
                id=f"cobranza_abusiva:{d.id}", tipo="cobranza_abusiva", nivel="importante", **base,
                titulo=f"{d.acreedor}: cobranza fuera de horario o sobre la frecuencia permitida",
                texto=abusivos[0].texto + extra, norma=NormaAlerta(norma="Ley 19.496", art="37")))
    proximo = desde + timedelta(days=DIAS_INFORME)
    alertas.append(Alerta(
        id=f"informe_mensual:{proximo.isoformat()}", tipo="informe_mensual", nivel="aviso", fecha=proximo,
        titulo="Sube tu informe de deudas de la CMF este mes",
        texto=(f"El {_dmy(proximo)} se cumple un mes desde tu último informe. Descárgalo gratis en la CMF con tu "
               "ClaveÚnica y súbelo: así vemos apenas aparezca un cobro nuevo.")))
    orden = {"urgente": 0, "importante": 1, "aviso": 2}
    return sorted(alertas, key=lambda a: orden[a.nivel])


def _citar(normas: set[tuple[str, str]]) -> dict[tuple[str, str], por_que.PorQue | None]:
    """Fuera del candado: Croma por el mismo camino que "¿Por qué?" (caché y espera tras una falla)."""
    citas: dict[tuple[str, str], por_que.PorQue | None] = {}
    for n, a in normas:
        try:
            citas[(n, a)] = por_que.por_que(n, a)
        except (KeyError, httpx.HTTPError):
            citas[(n, a)] = None
    return citas


def _ultimo_informe(s: Store, caso: Caso, hoy: date) -> date:
    eventos = s.timeline(caso)
    ts = [e.ts for e in eventos if e.tipo in ("caso_creado", "ocr_ok")] or [e.ts for e in eventos[:1]]
    if not ts:
        return hoy
    ultimo = max(ts)
    return ultimo.date() if isinstance(ultimo, datetime) else hoy


router = APIRouter(tags=["alertas"])


@router.get("/api/casos/{caso_id}/alertas", response_model=AlertasCaso, dependencies=[Depends(limites.POR_QUE)])
async def endpoint_alertas(request: Request, caso_id: str, hoy: date | None = Query(default=None)) -> AlertasCaso:
    from app.main import MODO_DEMO, en_candado, store

    # `hoy` es para la demo y los tests: fuera de MODO_DEMO se ignora. Y solo con la fecha real las alertas
    # quedan en la timeline, para que nadie llene el caso de eventos probando fechas (revisión de seguridad).
    simulada = hoy is not None and MODO_DEMO
    dia = hoy if simulada else casos.hoy()

    def leer():
        c = store.caso(caso_id)
        # Un pago siempre cuelga de un acuerdo de la misma deuda: con los acuerdos basta.
        con_acuerdo = {store.acuerdos[i].deuda_id for i in c.acuerdos if i in store.acuerdos}
        return calcular(c, store.deudas_de(c), store.hallazgos_de(c), _ultimo_informe(store, c, dia), dia,
                        con_acuerdo)

    try:
        alertas = await en_candado(request.app, leer)
    except NoEncontrado as e:
        raise HTTPException(404, str(e)) from e
    normas = {(a.norma.norma, a.norma.art) for a in alertas if a.norma}
    citas = await anyio.to_thread.run_sync(_citar, normas, limiter=por_que._CROMA)
    for a in alertas:
        if a.norma and (c := citas.get((a.norma.norma, a.norma.art))):
            a.norma.cita, a.norma.fuente, a.norma.disponible = c.texto, c.fuente, c.disponible

    def registrar():
        c = store.caso(caso_id)
        emitidas = {e.payload.get("alerta") for e in store.timeline(c) if e.tipo == "alerta_emitida"}
        for a in alertas:
            if a.id not in emitidas:
                store.evento(c, "alerta_emitida", "sistema", "alertas",
                             {"alerta": a.id, "tipo": a.tipo, "nivel": a.nivel, "deuda_id": a.deuda_id})

    if not simulada:
        await en_candado(request.app, registrar)
    return AlertasCaso(caso_id=caso_id, hoy=dia, alertas=alertas)
