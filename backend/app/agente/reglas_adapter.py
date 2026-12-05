"""Puente hacia el motor de reglas de Renato (backend/app/reglas).

Si el motor todavía no existe, usa un diagnóstico mínimo de demo para que el agente y la voz
se puedan probar. Cuando Renato publique `app.reglas`, este archivo lo usa automáticamente:
se espera `diagnosticar(deudas, contactos) -> list[dict]` y `validar_oferta(caso, deuda_id, monto_clp, cuotas) -> dict`.
"""
from datetime import date

from app.ocr.esquema import Contacto, Deuda

UF_CLP = 39_700

try:  # motor real de Renato
    from app.reglas import diagnosticar as _diag_real  # type: ignore
    from app.reglas import validar_oferta as _validar_real  # type: ignore
except Exception:  # noqa: BLE001
    _diag_real = None
    _validar_real = None


def _clp(monto: int | float) -> str:
    return "$" + f"{round(monto):,}".replace(",", ".")


def _fecha(iso: str) -> str:
    return date.fromisoformat(iso).strftime("%d-%m-%Y")


def _reconocimientos(d: Deuda, contactos: list[Contacto]) -> list[str]:
    """Fechas (ISO) en que el deudor reconoció la deuda después del vencimiento: interrupción natural."""
    fechas = [r.fecha for r in d.reconocimientos]
    fechas += [c.fecha for c in contactos if c.deuda_id == d.id and c.reconoce_deuda]
    return sorted(f for f in fechas if f > d.fecha_vencimiento)


def _meses(desde: str, hasta: date) -> int:
    d = date.fromisoformat(desde)
    return (hasta.year - d.year) * 12 + hasta.month - d.month - (hasta.day < d.day)


def tope_gastos(capital: int) -> int:
    uf = capital / UF_CLP
    tramos = [(10, 0.09), (50, 0.06), (float("inf"), 0.03)]
    tope, piso = 0.0, 0.0
    for techo, tasa in tramos:
        if uf > piso:
            tope += (min(uf, techo) - piso) * tasa
        piso = techo
    return round(tope * UF_CLP)


def _diag_demo(deudas: list[Deuda], contactos: list[Contacto], hoy: date) -> list[dict]:
    hallazgos = []
    for d in deudas:
        if d.tipo == "pagare" and not d.demanda_notificada and _meses(d.fecha_vencimiento, hoy) >= 12:
            hallazgos.append({"deuda_id": d.id, "regla": "R01", "severidad": "alta",
                              "estado": "posiblemente_prescrita",
                              "articulo": {"norma": "Ley 18.092", "art": "98"},
                              "texto": "Pagaré vencido hace más de 1 año sin demanda notificada: posiblemente prescrito. No negociar ni reconocer."})
            recon = _reconocimientos(d, contactos)
            if recon:
                hallazgos.append({"deuda_id": d.id, "regla": "R01b", "severidad": "alta",
                                  "estado": "requiere_revision", "requiere_revision": True,
                                  "articulo": {"norma": "Código Civil", "art": "2518"},
                                  "texto": f"El deudor reconoció la deuda el {_fecha(recon[-1])}, después del vencimiento: puede haber interrupción natural de la prescripción. Debe revisarlo un abogado."})
        if d.gastos_cobranza_cobrados_clp:
            tope = tope_gastos(d.monto_capital_clp)
            if d.gastos_cobranza_cobrados_clp > tope:
                exceso = d.gastos_cobranza_cobrados_clp - tope
                hallazgos.append({"deuda_id": d.id, "regla": "R02", "severidad": "alta",
                                  "articulo": {"norma": "Ley 19.496", "art": "37"},
                                  "exceso_clp": exceso,
                                  "monto_recalculado_clp": d.monto_capital_clp + tope,
                                  "texto": f"Gastos de cobranza sobre el tope legal: cobran {_clp(d.gastos_cobranza_cobrados_clp)}, tope {_clp(tope)}, exceso {_clp(exceso)}."})
    por_semana: dict[tuple, int] = {}
    for c in contactos:
        if c.medio not in ("llamada", "visita"):
            continue
        f = date.fromisoformat(c.fecha)
        clave = (c.deuda_id, f.isocalendar()[:2])
        por_semana[clave] = por_semana.get(clave, 0) + 1
        h, m = map(int, c.hora.split(":"))
        if f.weekday() < 5 and not (8 <= h < 20) or f.weekday() == 5 and not (10 <= h < 14) or f.weekday() == 6:
            hallazgos.append({"deuda_id": c.deuda_id, "regla": "R05", "severidad": "media",
                              "articulo": {"norma": "Ley 19.496", "art": "37"},
                              "texto": f"Contacto fuera de horario: {_fecha(c.fecha)} a las {c.hora}."})
    for (deuda_id, _), n in por_semana.items():
        if n > 1:
            hallazgos.append({"deuda_id": deuda_id, "regla": "R04", "severidad": "media",
                              "articulo": {"norma": "Ley 19.496", "art": "37"},
                              "texto": f"{n} llamadas de cobranza en la misma semana (máximo 1)."})
    return hallazgos


def diagnosticar(deudas: list[Deuda], contactos: list[Contacto], hoy: date | None = None) -> list[dict]:
    hoy = hoy or date.today()
    if _diag_real:
        return _diag_real(deudas, contactos)
    return _diag_demo(deudas, contactos, hoy)


MORA_MAX_REPACTACION = 90
CUOTAS_MAX_REPACTACION = 36


def es_repactacion(deuda: Deuda, hoy: date | None = None) -> bool:
    """Etapa 1 del embudo: mora menor a 90 días, sin cobranza externa ni gastos de cobranza.
    Mismo criterio que orquestador.etapa (sin mirar prescripción, que ya descarta techo_negociacion)."""
    dias = deuda.dias_mora
    if dias is None:
        dias = ((hoy or date.today()) - date.fromisoformat(deuda.fecha_vencimiento)).days
    return dias < MORA_MAX_REPACTACION and not deuda.cobrador and not deuda.gastos_cobranza_cobrados_clp


def techo_negociacion(deuda: Deuda, hallazgos: list[dict]) -> int | None:
    """Monto máximo que el agente puede aceptar. None si la deuda no se negocia (posiblemente prescrita).
    En una repactación (etapa 1) el techo es el capital, sin gastos de cobranza, pagadero en cuotas:
    no se busca descuento, se busca que la cuota alcance antes de los 90 días de mora."""
    propios = [h for h in hallazgos if h["deuda_id"] == deuda.id]
    if any(h["regla"] in ("R01", "R06") for h in propios):
        return None
    if es_repactacion(deuda):
        return deuda.monto_capital_clp
    recalculado = next((h["monto_recalculado_clp"] for h in propios if "monto_recalculado_clp" in h),
                       deuda.monto_capital_clp + min(deuda.gastos_cobranza_cobrados_clp, tope_gastos(deuda.monto_capital_clp)))
    return round(recalculado * 0.75)  # meta: 25% bajo la deuda legal


def validar_oferta(deuda: Deuda, hallazgos: list[dict], monto_clp: int, cuotas: int = 1) -> dict:
    if _validar_real:
        return _validar_real(deuda, hallazgos, monto_clp, cuotas)
    techo = techo_negociacion(deuda, hallazgos)
    if techo is None:
        return {"ok": False, "regla": "R07", "motivo": "Deuda posiblemente prescrita: no se negocia ni se reconoce."}
    if es_repactacion(deuda):
        if monto_clp > techo:
            return {"ok": False, "regla": "R07", "tipo": "repactacion", "techo_clp": techo,
                    "motivo": f"Una repactación no puede sumar más que el capital ({_clp(techo)}): sin gastos de cobranza ni recargos."}
        if not 1 <= cuotas <= CUOTAS_MAX_REPACTACION:
            return {"ok": False, "regla": "R07", "tipo": "repactacion", "techo_clp": techo,
                    "motivo": f"La repactación debe ser de 1 a {CUOTAS_MAX_REPACTACION} cuotas."}
        return {"ok": True, "reglas": ["R07", "R11"], "tipo": "repactacion", "techo_clp": techo,
                "cuota_clp": round(monto_clp / cuotas)}
    if monto_clp > techo:
        return {"ok": False, "regla": "R07", "motivo": f"La oferta supera el techo de {_clp(techo)}.", "techo_clp": techo}
    return {"ok": True, "reglas": ["R02", "R07"], "techo_clp": techo}
