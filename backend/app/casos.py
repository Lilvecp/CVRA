"""Operaciones del caso. La API y el seed del demo pasan por aquí."""

from __future__ import annotations

import math
import os
import secrets
from dataclasses import dataclass
from datetime import date, datetime

from app.eventos.store import ZONA, Store
from app.modelos import (
    Acuerdo,
    AcuerdoIn,
    Actor,
    Caso,
    CasoCompleto,
    CasoCrear,
    Deuda,
    DeudaIn,
    OfertaIn,
    Pago,
    PagoIn,
    PlazoPorVencer,
    ResumenCaso,
    Split,
    Suscripcion,
    SuscripcionIn,
    Validacion,
)
from app.payku import cliente as payku
from app.reglas import motor

# Split Payku entre acreedor y honorarios del estudio (docs/demo-y-pitch.md). Defensor no
# cobra en el pago: el estudio paga la suscripción. El porcentaje lo define el equipo.
HONORARIOS_ESTUDIO_PCT = float(os.getenv("HONORARIOS_ESTUDIO_PCT", "0"))

# Payku real (docs/decisiones-camilo.md). Sin PAYKU_TOKEN_PUBLICO se usa el pago simulado (D35).
# PAYKU_URL_PUBLICA: URL pública del backend para el webhook (C10); PAYKU_URL_RETORNO: a dónde vuelve el pagador.
# En Render, sin PAYKU_URL_PUBLICA se usa la URL pública que Render le da al servicio (D71).
PAYKU_URL_PUBLICA = (
    os.getenv("PAYKU_URL_PUBLICA") or os.getenv("RENDER_EXTERNAL_URL") or "http://localhost:8000"
).rstrip("/")
PAYKU_URL_RETORNO = os.getenv("PAYKU_URL_RETORNO", "http://localhost:3000")
PAYKU_EMAIL_PAGADOR = os.getenv("PAYKU_EMAIL_PAGADOR", "pagos@defensor.example")
# Suscripción mensual de Quita (docs/embudo.md). El monto real lo fija el plan en el panel de Payku;
# este valor solo se muestra y debe coincidir con el plan (C23).
SUSCRIPCION_MONTO_CLP = int(os.getenv("SUSCRIPCION_MONTO_CLP", "9990"))


class Rechazado(Exception):
    def __init__(self, validacion: Validacion):
        super().__init__("; ".join(validacion.motivos))
        self.validacion = validacion


class Invalido(ValueError):
    pass


class ErrorPasarela(RuntimeError):
    """Payku no respondió o rechazó la operación (502 hacia el front)."""


def hoy() -> date:
    fijo = os.getenv("FECHA_REFERENCIA")
    return date.fromisoformat(fijo) if fijo else datetime.now(ZONA).date()


def crear_caso(s: Store, datos: CasoCrear, trace_id: str, simulado: bool = False, publico: bool = False) -> Caso:
    """`simulado` lo decide el servidor (solo el endpoint de demo), nunca el cliente.
    `publico`: caso creado desde internet (desde-ocr): id que no se puede adivinar (D73)."""
    caso_id = f"cas_{secrets.token_hex(8)}" if publico else s.nuevo_id("cas")
    caso = Caso(id=caso_id, usuario=datos.usuario, techo_clp=datos.techo_clp, simulado=simulado)
    s.casos[caso.id] = caso
    s.evento(caso, "caso_creado", "usuario", trace_id, {"techo_clp": datos.techo_clp, "simulado": simulado})
    if datos.deudas:
        agregar_deudas(s, caso, datos.deudas, trace_id)
    return caso


def agregar_deudas(s: Store, caso: Caso, deudas: list[DeudaIn], trace_id: str) -> list[Deuda]:
    nuevas = [Deuda(id=s.nuevo_id("deu"), **d.model_dump()) for d in deudas]
    for d in nuevas:
        s.deudas[d.id] = d
        caso.deudas.append(d.id)
    s.evento(
        caso,
        "ocr_ok",
        "sistema",
        trace_id,
        {"deudas": [d.id for d in nuevas], "archivos": sorted({d.fuente.archivo for d in nuevas if d.fuente})},
    )
    return nuevas


def diagnosticar_caso(s: Store, caso: Caso, trace_id: str, fecha: date | None = None) -> Caso:
    if not caso.deudas:
        raise Invalido("El caso no tiene deudas: cargue el OCR primero.")
    for hid in caso.hallazgos:
        s.hallazgos.pop(hid, None)
    caso.hallazgos = []

    deudas = s.deudas_de(caso)
    hallazgos = motor.diagnosticar(deudas, fecha or hoy(), nuevo_id=lambda: s.nuevo_id("hal"))
    for h in hallazgos:
        s.hallazgos[h.id] = h
        caso.hallazgos.append(h.id)
        s.evento(
            caso,
            "regla_disparada",
            "sistema",
            trace_id,
            {"hallazgo_id": h.id, "deuda_id": h.deuda_id, "regla": h.regla, "articulo": h.articulo.model_dump()},
        )
    s.diagnosticadas.update(d.id for d in deudas)
    caso.cobros_de_mas_clp, caso.posiblemente_prescrito_clp = motor.desglose_plata(deudas, hallazgos)
    caso.plata_defendida_clp = caso.cobros_de_mas_clp + caso.posiblemente_prescrito_clp
    if caso.estado == "nuevo":
        caso.estado = "analizado"
    return caso


def _resolver_deuda(s: Store, caso: Caso, deuda_id: str | None) -> Deuda:
    if deuda_id:
        if deuda_id not in caso.deudas:
            raise Invalido(f"La deuda {deuda_id} no pertenece al caso {caso.id}.")
        return s.deudas[deuda_id]
    negociables = [
        d
        for d in s.deudas_de(caso)
        if d.id in s.diagnosticadas and not motor.bloqueantes(s.hallazgos_de(caso, d.id))
    ]
    if len(negociables) != 1:
        raise Invalido(
            f"El caso tiene {len(negociables)} deudas negociables: indique deuda_id "
            f"({', '.join(d.id for d in negociables) or 'ninguna'})."
        )
    return negociables[0]


def validar_oferta(s: Store, caso: Caso, oferta: OfertaIn, trace_id: str, actor: Actor) -> tuple[Deuda, Validacion]:
    deuda = _resolver_deuda(s, caso, oferta.deuda_id)
    if deuda.id not in s.diagnosticadas:
        # Falla cerrado: sin diagnóstico no hay hallazgos y R07 aprobaría a ciegas.
        raise Invalido(f"La deuda {deuda.id} no tiene diagnóstico: corra POST /diagnostico primero.")
    validacion = motor.validar_oferta(deuda, s.hallazgos_de(caso, deuda.id), oferta.monto_clp, caso.techo_clp)
    s.evento(
        caso,
        "oferta_validada",
        actor,
        trace_id,
        {"deuda_id": deuda.id, "monto_clp": oferta.monto_clp, "cuotas": oferta.cuotas, **validacion.model_dump()},
    )
    if caso.estado == "analizado":
        caso.estado = "negociando"
    return deuda, validacion


def registrar_acuerdo(s: Store, caso: Caso, datos: AcuerdoIn, trace_id: str, actor: Actor) -> Acuerdo:
    """Revalida con R07 antes de escribir: ningún acuerdo se registra sin el motor."""
    deuda, validacion = validar_oferta(s, caso, datos, trace_id, actor)
    if not validacion.ok:
        s.evento(caso, "guardia_bloqueo", "sistema", trace_id, {"regla": "R07", "motivos": validacion.motivos})
        raise Rechazado(validacion)
    acuerdo = Acuerdo(
        id=s.nuevo_id("acu"),
        deuda_id=deuda.id,
        monto_clp=datos.monto_clp,
        cuotas=datos.cuotas,
        condiciones=datos.condiciones,
        conversation_id=datos.conversation_id,
        validacion=validacion,
    )
    s.acuerdos[acuerdo.id] = acuerdo
    caso.acuerdos.append(acuerdo.id)
    s.evento(caso, "acuerdo_registrado", actor, trace_id, acuerdo.model_dump())
    caso.estado = "acordado"
    return acuerdo


@dataclass
class PlanPago:
    """Lo que se decide con el candado tomado, antes de hablar con Payku (D64)."""

    pago_id: str
    acuerdo_id: str
    cuota: int
    honorarios: int
    params_payku: dict | None  # None: pago simulado


def preparar_pago(s: Store, caso: Caso, datos: PagoIn, trace_id: str) -> PlanPago:
    """Fase 1 (con candado): valida el acuerdo y la guardia R08, y reserva el id del pago."""
    if datos.acuerdo_id not in caso.acuerdos:
        raise Invalido(f"El acuerdo {datos.acuerdo_id} no pertenece al caso {caso.id}.")
    acuerdo = s.acuerdos[datos.acuerdo_id]
    deuda = s.deudas[acuerdo.deuda_id]

    verificacion = motor.verificar_beneficiario(deuda, datos.beneficiario_rut)
    if not verificacion.ok:
        s.evento(
            caso,
            "guardia_bloqueo",
            "sistema",
            trace_id,
            {
                "regla": "R08",
                "beneficiario_rut": motor.enmascarar_rut(datos.beneficiario_rut),
                "motivos": verificacion.motivos,
                # Para que el aviso diga a quién sí se paga y de qué acuerdo era el intento (D93).
                "acuerdo_id": acuerdo.id,
                "deuda_id": deuda.id,
                "acreedor": deuda.acreedor,
                "rut_acreedor": deuda.rut_acreedor,
            },
        )
        raise Rechazado(verificacion)

    cuota = math.ceil(acuerdo.monto_clp / acuerdo.cuotas)
    honorarios = round(cuota * HONORARIOS_ESTUDIO_PCT / 100)
    pago_id = s.nuevo_id("pag")
    params = None
    if payku.configurado():
        params = dict(
            # El GET de Payku no devuelve `order` (C04c): el cruce se hace por el id trx… y por ?pago= en urlnotify.
            orden=f"{caso.id}-{pago_id}-{datetime.now(ZONA):%H%M%S}",
            monto_clp=cuota + honorarios,
            email=PAYKU_EMAIL_PAGADOR,
            asunto=f"Acuerdo {acuerdo.id} · caso {caso.id}",
            url_retorno=f"{PAYKU_URL_RETORNO}/casos/{caso.id}/pago/{pago_id}",
            url_notificacion=f"{PAYKU_URL_PUBLICA}/api/payku/notificacion?caso={caso.id}&pago={pago_id}",
        )
    return PlanPago(pago_id, acuerdo.id, cuota, honorarios, params)


def pedir_cobro_payku(plan: PlanPago) -> dict:
    """Fase 2 (sin candado): crea la transacción en Payku. Red: nunca con el candado tomado."""
    try:
        return payku.Payku().crear_transaccion(**plan.params_payku)
    except payku.PaykuError as e:
        raise ErrorPasarela(str(e)) from e


def registrar_pago(
    s: Store, caso: Caso, plan: PlanPago, tx: dict | None, error: str | None, trace_id: str
) -> Pago:
    """Fase 3 (con candado): registra el pago creado, o el error de Payku."""
    if error is not None:
        s.evento(caso, "pago_error", "sistema", trace_id, {"pago_id": plan.pago_id, "error": error})
        raise ErrorPasarela(error)
    payku_tx, url_pago = (tx["id"], tx["url"]) if tx else (f"mock_{plan.pago_id}", None)
    pago = Pago(
        id=plan.pago_id,
        acuerdo_id=plan.acuerdo_id,
        payku_tx=payku_tx,
        url_pago=url_pago,
        split=Split(acreedor_clp=plan.cuota, honorarios_estudio_clp=plan.honorarios, total_clp=plan.cuota + plan.honorarios),
        beneficiario_verificado=True,
    )
    s.pagos[pago.id] = pago
    caso.pagos.append(pago.id)
    s.evento(caso, "pago_creado", "sistema", trace_id, pago.model_dump())
    return pago


def crear_pago(s: Store, caso: Caso, datos: PagoIn, trace_id: str) -> Pago:
    """Las tres fases seguidas (uso directo, sin servidor). La API las separa para soltar el candado."""
    plan = preparar_pago(s, caso, datos, trace_id)
    tx, error = None, None
    if plan.params_payku:
        try:
            tx = pedir_cobro_payku(plan)
        except ErrorPasarela as e:
            error = str(e)
    return registrar_pago(s, caso, plan, tx, error, trace_id)


def confirmar_pago(s: Store, caso: Caso, pago_id: str, trace_id: str, exito: bool = True, demo: bool = False) -> Pago:
    if pago_id not in caso.pagos:
        raise Invalido(f"El pago {pago_id} no pertenece al caso {caso.id}.")
    pago = s.pagos[pago_id]
    real = bool(pago.payku_tx and not pago.payku_tx.startswith("mock_"))
    if demo and real and not payku.es_sandbox():
        raise Invalido("El atajo de la demo solo funciona con el sandbox de Payku, no con Payku de producción.")
    pago.estado = "success" if exito else "failed"
    datos = {"pago_id": pago.id, "estado": pago.estado}
    if demo:
        # Atajo de la demo (D81): sirve con el mock y con Payku real. Queda marcado en el pago y en la
        # timeline; la plata no se movió en Payku.
        pago.confirmado_en_demo = True
        datos |= {"confirmado_en_demo": True, "payku_real": real}
    s.evento(caso, "pago_confirmado", "sistema", trace_id, datos)
    if exito:
        caso.estado = "pagado"
    return pago


def transaccion_pendiente(s: Store, caso: Caso, pago_id: str) -> str | None:
    """Fase 1 (con candado): id de Payku a consultar, o None si el pago ya cerró o es simulado."""
    if pago_id not in caso.pagos:
        raise Invalido(f"El pago {pago_id} no pertenece al caso {caso.id}.")
    pago = s.pagos[pago_id]
    if pago.estado != "pending" or not pago.payku_tx or pago.payku_tx.startswith("mock_"):
        return None
    return pago.payku_tx


def consultar_payku(transaccion_id: str) -> str:
    """Fase 2 (sin candado): estado real en Payku (GET /api/transaction/{id}), la única fuente de verdad (C08)."""
    try:
        tx = payku.Payku().obtener_transaccion(transaccion_id)
    except payku.PaykuError as e:
        raise ErrorPasarela(str(e)) from e
    return payku.estado_contrato(tx.get("status"))


def aplicar_estado_payku(s: Store, caso: Caso, pago_id: str, estado: str, trace_id: str) -> Pago:
    """Fase 3 (con candado): aplica el estado si el pago sigue pendiente (otra petición pudo cerrarlo)."""
    pago = s.pagos[pago_id]
    if pago.estado == "pending" and estado != "pending":
        return confirmar_pago(s, caso, pago_id, trace_id, exito=estado == "success")
    return pago


def verificar_pago(s: Store, caso: Caso, pago_id: str, trace_id: str) -> Pago:
    """Las tres fases seguidas (uso directo, sin servidor). Nunca confía en el webhook (C08)."""
    tx_id = transaccion_pendiente(s, caso, pago_id)
    if tx_id is None:
        return s.pagos[pago_id]
    return aplicar_estado_payku(s, caso, pago_id, consultar_payku(tx_id), trace_id)


# --- Suscripción de Quita (C23) ----------------------------------------------
# Mismas tres fases que el pago (D64): preparar con candado → Payku sin candado → registrar con candado.


def preparar_suscripcion(s: Store, caso: Caso, datos: SuscripcionIn) -> dict | None:
    """Fase 1 (con candado). Devuelve los datos para Payku, o None si es simulada (sin plan o sin tokens)."""
    if caso.suscripcion and caso.suscripcion.estado == "active":
        raise Invalido(f"El caso {caso.id} ya tiene la suscripción activa.")
    plan = payku.plan_suscripcion()
    if not (payku.configurado() and plan):
        return None
    return dict(
        plan=plan,
        email=datos.email,
        nombre=caso.usuario.nombre or "Persona Quita",
        telefono=caso.usuario.telefono,
        # Payku rechaza un RUT inválido ("rut invalid") y el campo es opcional: los casos simulados traen
        # "SIM-0023". Solo se manda un RUT chileno con dígito verificador correcto (C-9).
        rut=caso.usuario.rut if motor.parsear_rut(caso.usuario.rut) else None,
    )


def pedir_suscripcion_payku(params: dict) -> dict:
    """Fase 2 (sin candado): cliente (idempotente por email) y suscripción en Payku."""
    try:
        p = payku.Payku()
        cliente = p.crear_cliente(email=params["email"], nombre=params["nombre"], telefono=params["telefono"], rut=params["rut"])
        sus = p.crear_suscripcion(plan=params["plan"], cliente=cliente["id"])
    except payku.PaykuError as e:
        raise ErrorPasarela(str(e)) from e
    return {"cliente": cliente["id"], "id": sus["id"], "url": sus["url"]}


def registrar_suscripcion(
    s: Store, caso: Caso, datos: SuscripcionIn, resp: dict | None, error: str | None, trace_id: str
) -> Suscripcion:
    """Fase 3 (con candado). Sin Payku queda simulada y pendiente: se confirma con MODO_DEMO (D52)."""
    if error is not None:
        s.evento(caso, "suscripcion_error", "sistema", trace_id, {"error": error})
        raise ErrorPasarela(error)
    if resp:
        sus = Suscripcion(
            payku_id=resp["id"], payku_cliente=resp["cliente"], monto_clp=SUSCRIPCION_MONTO_CLP,
            email=datos.email, url_registro=resp["url"],
            canal_alertas=datos.canal_alertas, whatsapp_alertas=datos.whatsapp,
        )
    else:
        sus = Suscripcion(payku_id=f"mock_sus_{caso.id}", monto_clp=SUSCRIPCION_MONTO_CLP, email=datos.email,
                          canal_alertas=datos.canal_alertas, whatsapp_alertas=datos.whatsapp)
    caso.suscripcion = sus
    s.evento(caso, "suscripcion_creada", "usuario", trace_id,
             {"payku_id": sus.payku_id, "monto_clp": sus.monto_clp, "simulada": resp is None,
              "canal_alertas": sus.canal_alertas})
    return sus


def confirmar_suscripcion(s: Store, caso: Caso, estado: str, trace_id: str, demo: bool = False) -> Suscripcion:
    if caso.suscripcion is None:
        raise Invalido(f"El caso {caso.id} no tiene suscripción.")
    sus = caso.suscripcion
    if demo:
        if sus.estado == "cancelled":
            raise Invalido("La suscripción está cancelada: el atajo de la demo no la reactiva.")
        if sus.payku_id and not sus.payku_id.startswith("mock_") and not payku.es_sandbox():
            raise Invalido("El atajo de la demo solo funciona con el sandbox de Payku, no con Payku de producción.")
    if demo and not sus.confirmada_en_demo:
        sus.confirmada_en_demo = True
        sus.estado = estado  # type: ignore[assignment]
        s.evento(caso, "suscripcion_confirmada", "sistema", trace_id,
                 {"payku_id": sus.payku_id, "estado": estado, "confirmado_en_demo": True,
                  "payku_real": bool(sus.payku_id and not sus.payku_id.startswith("mock_"))})
    elif not demo and (sus.confirmada_en_demo or (sus.estado == "active" and estado == "pending")):
        # Carrera (D81, D93): la verificación leyó "pendiente" en Payku sin candado y, mientras tanto, el
        # atajo de la demo (o Payku) la activó. Una confirmada en demo ya no la mueve Payku, y una activa
        # nunca vuelve a pendiente (Payku responde "pending" a cualquier estado que no conoce).
        pass
    elif sus.estado != estado:
        sus.estado = estado  # type: ignore[assignment]
        s.evento(caso, "suscripcion_confirmada", "sistema", trace_id, {"payku_id": sus.payku_id, "estado": estado})
    return sus


def suscripcion_pendiente(caso: Caso) -> str | None:
    """Fase 1 (con candado): id de Payku a consultar, o None si no hay, es simulada o ya cerró."""
    sus = caso.suscripcion
    if sus is None:
        raise Invalido(f"El caso {caso.id} no tiene suscripción.")
    # Activada en la demo (D81): Payku diría "pendiente" (nadie inscribió tarjeta) y desharía la activación.
    if sus.estado == "cancelled" or sus.confirmada_en_demo or not sus.payku_id or sus.payku_id.startswith("mock_"):
        return None
    return sus.payku_id


def consultar_suscripcion_payku(suscripcion_id: str) -> str:
    """Fase 2 (sin candado): estado real en Payku. Nunca se confía en el cuerpo del webhook (C08)."""
    try:
        r = payku.Payku().obtener_suscripcion(suscripcion_id)
    except payku.PaykuError as e:
        raise ErrorPasarela(str(e)) from e
    return payku.estado_suscripcion(r.get("status"))


def caso_de_suscripcion(s: Store, suscripcion_id: str) -> Caso | None:
    return next((c for c in s.casos.values() if c.suscripcion and c.suscripcion.payku_id == suscripcion_id), None)


def completo(s: Store, caso: Caso) -> CasoCompleto:
    return CasoCompleto(
        caso=caso,
        deudas=s.deudas_de(caso),
        hallazgos=s.hallazgos_de(caso),
        acuerdos=[s.acuerdos[i] for i in caso.acuerdos],
        pagos=[s.pagos[i] for i in caso.pagos],
        eventos=s.timeline(caso),
    )


def bandeja(s: Store, dias_alerta: int = 90, fecha: date | None = None,
            excluir: frozenset[str] | set[str] = frozenset()) -> list[ResumenCaso]:
    """Resumen de todos los casos para el estudio: lo que un abogado revisaría a mano.
    `excluir`: los casos de personas creados desde internet no salen en la bandeja (D73)."""
    fecha = fecha or hoy()
    filas = []
    for caso in s.casos.values():
        if caso.id in excluir:
            continue
        deudas = s.deudas_de(caso)
        hallazgos = s.hallazgos_de(caso)
        plazos = []
        for d in deudas:
            limite = motor.fecha_posible_prescripcion(d)
            if limite and 0 < (limite - fecha).days <= dias_alerta:
                plazos.append(
                    PlazoPorVencer(
                        deuda_id=d.id,
                        acreedor=d.acreedor,
                        fecha_posible_prescripcion=limite,
                        dias_restantes=(limite - fecha).days,
                    )
                )
        filas.append(
            ResumenCaso(
                caso_id=caso.id,
                nombre=caso.usuario.nombre,
                simulado=caso.simulado,
                estado=caso.estado,
                deudas=len(deudas),
                posiblemente_prescritas=len(
                    {h.deuda_id for h in hallazgos if h.salida == "posiblemente_prescrita"}
                ),
                interrupciones_r01b=sum(1 for h in hallazgos if h.regla == "R01b"),
                cobros_ilegales=sum(
                    1 for h in hallazgos if h.salida in ("gastos_excesivos", "gastos_improcedentes", "infraccion_cobranza")
                ),
                intereses_sobre_tmc=sum(1 for h in hallazgos if h.regla == "R09"),
                plazos_por_vencer=sorted(plazos, key=lambda x: x.dias_restantes),
                plata_en_juego_clp=sum(d.monto_capital_clp + d.gastos_cobranza_cobrados_clp for d in deudas),
                plata_defendida_clp=caso.plata_defendida_clp,
                cobros_de_mas_clp=caso.cobros_de_mas_clp,
                posiblemente_prescrito_clp=caso.posiblemente_prescrito_clp,
                derivado=caso.derivacion is not None,
                motivos_derivacion=caso.derivacion.motivos if caso.derivacion else [],
                tomado=bool(caso.derivacion and caso.derivacion.tomada_en),
            )
        )
    return filas
