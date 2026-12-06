"""Plan de opciones (etapa 1 del embudo, docs/embudo.md): semáforo de carga financiera (R10) y
opciones ordenadas por plata ahorrada, cada una con su norma.

Determinista: las opciones, montos y normas salen de las reglas, nunca de un LLM. Inkling (o Mistral) solo
puede reescribir el resumen en lenguaje simple (explicar=True) y no puede agregar normas.
Copy según docs/marca.md: nunca prometer borrar o eliminar deudas ni DICOM.
"""
import re
from datetime import date

from pydantic import BaseModel

from app.agente.reglas_adapter import UF_CLP, _clp, es_repactacion, tope_gastos
from app.ocr.esquema import Contacto, Deuda

MORA_ETAPA_1 = 90
SUPERIR_MIN_UF = 80  # Ley 20.720, art. 260: 2 o más deudas vencidas por más de 90 días, sobre 80 UF
SUPERIR_MIN_DEUDAS = 2


class Norma(BaseModel):
    norma: str
    art: str


class Semaforo(BaseModel):
    regla: str = "R10"
    nivel: str  # verde, amarillo, rojo, sin_datos
    carga_pct: float | None = None
    texto: str


class Opcion(BaseModel):
    orden: int = 0
    accion: str  # no_pagar_derivar, revisar_abogado, reclamar_exceso, repactar, superir, pagar_al_dia
    titulo: str
    detalle: str
    deuda_id: str = ""
    acreedor: str = ""
    ahorro_estimado_clp: int = 0
    reglas: list[str] = []
    normas: list[Norma] = []
    cuota_max_clp: int | None = None  # solo repactar: pásala a POST /api/agente/casos/{id}/propuesta-repactacion


class Plan(BaseModel):
    semaforo: Semaforo
    total_protegido_clp: int = 0  # contador del front: excesos reclamables + gastos evitables (sin lo posiblemente prescrito)
    total_posiblemente_prescrito_clp: int = 0  # aparte: depende de que un tribunal declare la prescripción
    opciones: list[Opcion]
    no_hacer: list[Opcion]
    resumen: str
    explicacion: str = ""
    explicacion_modelo: str = ""  # "inkling" | "mistral" | "" (sin explicación: queda el resumen determinista)
    revisado_por: list[str] = []  # quién aprobó la explicación: "reglas" y, si respondió, "inkling"
    prevencion: "Prevencion | None" = None  # D85: solo con semáforo verde


NO_HACER = [
    Opcion(accion="no_hacer", titulo="No pidas otro crédito para pagar tus deudas",
           detalle="Un avance o crédito de consumo para tapar cuotas suele salir más caro y agranda la carga del próximo mes.",
           reglas=["R10"], normas=[]),
    Opcion(accion="no_hacer", titulo="No pagues por adelantado a quien promete borrarte de DICOM",
           detalle="Nadie puede borrar un registro a cambio de un pago: solo se limpia al pagar o cuando vence el plazo legal.",
           reglas=["R12"], normas=[Norma(norma="Ley 19.628", art="18")]),
    Opcion(accion="no_hacer", titulo="No transfieras a cuentas personales de supuestos cobradores",
           detalle="Paga solo al acreedor que aparece en tu informe de la CMF. Quita verifica el destino antes de cada pago.",
           reglas=["R08"], normas=[]),
]

NO_RECONOCER = Opcion(
    accion="no_hacer", titulo="No reconozcas por escrito una deuda que puede estar prescrita",
    detalle="Un WhatsApp diciendo \"sé que debo\" o pidiendo repactar puede interrumpir la prescripción.",
    reglas=["R01b"], normas=[Norma(norma="Código Civil", art="2518")])


def _dias_mora(d: Deuda, hoy: date) -> int:
    if d.dias_mora is not None:
        return d.dias_mora
    return max(0, (hoy - date.fromisoformat(d.fecha_vencimiento)).days)


def semaforo(ingreso_clp: int | None, cuotas_clp: int | None) -> Semaforo:
    """R10: cuotas mensuales / ingreso. Verde < 30%, amarillo 30–50%, rojo > 50% (umbral CMF)."""
    if not ingreso_clp or cuotas_clp is None:
        return Semaforo(nivel="sin_datos", texto="Cuéntanos tu ingreso y cuánto pagas en cuotas al mes para medir tu carga.")
    carga = round(cuotas_clp / ingreso_clp * 100, 1)
    if carga > 50:
        return Semaforo(nivel="rojo", carga_pct=carga,
                        texto=f"Destinas {_pct(carga)} de tu ingreso a cuotas: más de la mitad. Es el grupo de mayor riesgo según la CMF.")
    if carga >= 30:
        return Semaforo(nivel="amarillo", carga_pct=carga,
                        texto=f"Destinas {_pct(carga)} de tu ingreso a cuotas. Todavía hay margen, pero conviene actuar antes de atrasarte.")
    return Semaforo(nivel="verde", carga_pct=carga, texto=f"Destinas {_pct(carga)} de tu ingreso a cuotas: carga sana.")


def _pct(x: float) -> str:
    """Porcentaje con coma decimal, formato chileno: 57,8%."""
    return f"{x:g}".replace(".", ",") + "%"


UMBRAL_AMARILLO = 0.30  # R10: verde < 30%


class NormaRef(BaseModel):
    norma: str
    art: str


class Prevencion(BaseModel):
    margen_cuota_clp: int
    texto: str
    si_te_atrasas: str
    fuente: str = "CMF, Informe de Endeudamiento (umbral del 30% y 50% de carga)"
    normas: list[NormaRef] = [NormaRef(norma="Ley 19.496", art="37")]


def prevencion(ingreso_clp: int | None, cuotas_clp: int | None, sem: Semaforo) -> Prevencion | None:
    """Solo con semáforo verde: la mayor cuota nueva que mantiene la carga bajo el 30%."""
    if sem.nivel != "verde" or not ingreso_clp or cuotas_clp is None:
        return None
    # La mayor carga total que el semáforo sigue mostrando verde (mismo redondeo que `semaforo`).
    tope = int(ingreso_clp * UMBRAL_AMARILLO)
    while tope > 0 and semaforo(ingreso_clp, tope).nivel != "verde":
        tope -= 1
    margen = max(0, tope - cuotas_clp)
    return Prevencion(
        margen_cuota_clp=margen,
        texto=(f"Puedes sumar una cuota de hasta {_clp(margen)} al mes y seguir en verde (bajo el 30% de tu ingreso). "
               "Antes de pedir un crédito, simúlalo: te decimos cuánto pagas en total y si la tasa es legal."),
        si_te_atrasas=("Si no te alcanza, no dejes de pagar sin avisar: desde los 20 días de atraso pueden cobrarte "
                       "gastos de cobranza (art. 37 de la Ley 19.496). Pide repactar antes; Quita te ayuda a proponerlo."))



def cuota_que_cabe(ingreso_clp: int | None, cuotas_clp: int | None, capital_clp: int) -> int | None:
    """Cuota máxima de la repactación: el espacio hasta el 50% de carga (R10). Si ya no hay espacio, la cuota
    mínima es el capital en 12 cuotas: un plazo que un acreedor puede aceptar (antes eran 36 cuotas, y salían
    propuestas como 36 de $5.275, D82). Sin datos de ingreso: None (el agente usa 12 cuotas)."""
    if not ingreso_clp or cuotas_clp is None:
        return None
    minima = -(-capital_clp // 12)
    espacio = ingreso_clp // 2 - cuotas_clp
    return max(espacio, minima)


def _opciones_deuda(d: Deuda, propios: list[dict], hoy: date) -> list[Opcion]:
    reglas = {h["regla"] for h in propios}
    base = {"deuda_id": d.id, "acreedor": d.acreedor}
    ops: list[Opcion] = []

    if "R01" in reglas and "R01b" in reglas:
        # Reconoció la deuda después del vencimiento: la prescripción pudo interrumpirse. No se promete ahorro.
        ops.append(Opcion(**base, accion="revisar_abogado",
                          titulo=f"{d.acreedor}: pudo prescribir, pero un mensaje tuyo pudo interrumpir el plazo",
                          detalle=("El pagaré tiene más de un año vencido, pero reconociste la deuda después del vencimiento. "
                                   "No pagues ni negocies todavía: un abogado verificado revisa si el plazo volvió a correr."),
                          reglas=["R01", "R01b"], normas=[Norma(norma="Ley 18.092", art="98"), Norma(norma="Código Civil", art="2518")]))
    elif "R01" in reglas:
        ops.append(Opcion(**base, accion="no_pagar_derivar", ahorro_estimado_clp=d.monto_capital_clp,
                          titulo=f"{d.acreedor}: posiblemente prescrita, no pagues ni la reconozcas",
                          detalle=("El pagaré venció hace más de un año y no hay demanda notificada. La prescripción se alega "
                                   "ante un tribunal: te derivamos a un abogado verificado con el borrador de demanda listo."),
                          reglas=["R01"], normas=[Norma(norma="Ley 18.092", art="98")]))
    if "R01" in reglas:
        return ops  # una deuda posiblemente prescrita no se negocia

    for h in propios:
        if h.get("exceso_clp") and h["regla"] in ("R02", "R03", "R09"):
            norma = Norma(norma="Ley 18.010", art="6") if h["regla"] == "R09" else Norma(norma="Ley 19.496", art="37")
            que = "intereses sobre la tasa máxima convencional" if h["regla"] == "R09" else "gastos de cobranza sobre el tope legal"
            # R09: la tasa y el certificado CMF que la respalda, tal como los escribió el motor (D77).
            tasa = re.match(r".*?corriente \([^)]*\)\.", h.get("texto", "")) if h["regla"] == "R09" else None
            ops.append(Opcion(**base, accion="reclamar_exceso", ahorro_estimado_clp=int(h["exceso_clp"]),
                              titulo=f"{d.acreedor}: te cobran {_clp(h['exceso_clp'])} de más",
                              detalle=(f"{tasa.group(0)} " if tasa else "")
                              + f"Son {que}. Reclamamos el exceso con el cálculo y, si no lo corrigen, va al SERNAC.",
                              reglas=[h["regla"]], normas=[norma]))

    dias = _dias_mora(d, hoy)
    if es_repactacion(d, hoy) and dias > 0:
        evita = tope_gastos(d.monto_capital_clp)
        ops.append(Opcion(**base, accion="repactar", ahorro_estimado_clp=evita,
                          titulo=f"{d.acreedor}: repactar antes de los 90 días de mora (llevas {dias})",
                          detalle=(f"Negociamos cuotas que te alcancen, por hasta el capital ({_clp(d.monto_capital_clp)}), sin gastos "
                                   f"de cobranza y sin que pase a cobranza externa. Evitas hasta {_clp(evita)} en gastos de cobranza."),
                          reglas=["R11", "R07"], normas=[Norma(norma="Ley 19.496", art="37")]))
    return ops


def _superir(deudas: list[Deuda], prescritas: set[str], hoy: date) -> Opcion | None:
    vencidas = [d for d in deudas if d.id not in prescritas and _dias_mora(d, hoy) > MORA_ETAPA_1]
    total = sum(d.monto_capital_clp for d in vencidas)
    if len(vencidas) >= SUPERIR_MIN_DEUDAS and total > SUPERIR_MIN_UF * UF_CLP:
        return Opcion(accion="superir",
                      titulo="Evalúa la renegociación ante la Superintendencia de Insolvencia (Superir)",
                      detalle=(f"Tienes {len(vencidas)} deudas con más de 90 días de mora por {_clp(total)} (sobre 80 UF). "
                               "La Superir puede convocar a todos tus acreedores a un acuerdo de pago conjunto, gratis."),
                      reglas=["R10"], normas=[Norma(norma="Ley 20.720", art="260")])
    return None


def armar_plan(deudas: list[Deuda], contactos: list[Contacto], hallazgos: list[dict],
               ingreso_mensual_clp: int | None = None, cuotas_mensuales_clp: int | None = None,
               hoy: date | None = None) -> Plan:
    hoy = hoy or date.today()
    sem = semaforo(ingreso_mensual_clp, cuotas_mensuales_clp)
    opciones: list[Opcion] = []
    for d in deudas:
        opciones += _opciones_deuda(d, [h for h in hallazgos if h.get("deuda_id") == d.id], hoy)

    prescritas = {o.deuda_id for o in opciones if "R01" in o.reglas}
    sup = _superir(deudas, prescritas, hoy)
    if sup and sem.nivel in ("rojo", "amarillo", "sin_datos"):
        opciones.append(sup)

    # Repactaciones primero entre las de igual ahorro: la que está más cerca de los 90 días es la urgente.
    opciones.sort(key=lambda o: (-o.ahorro_estimado_clp, o.accion != "repactar"))
    for i, o in enumerate(opciones, start=1):
        o.orden = i
    for o in opciones:
        if o.accion == "repactar":
            o.cuota_max_clp = cuota_que_cabe(ingreso_mensual_clp, cuotas_mensuales_clp,
                                             next(d.monto_capital_clp for d in deudas if d.id == o.deuda_id))

    no_hacer = [o.model_copy() for o in NO_HACER]
    if prescritas:
        no_hacer.insert(0, NO_RECONOCER.model_copy())

    total = sum(o.ahorro_estimado_clp for o in opciones)
    prescrito = sum(o.ahorro_estimado_clp for o in opciones if o.accion == "no_pagar_derivar")
    resumen = (f"{len(opciones)} acciones. En juego: hasta {_clp(total)} entre deudas posiblemente prescritas, cobros "
               f"sobre lo que permite la ley y gastos de cobranza que puedes evitar. Empieza por: {opciones[0].titulo}."
               if opciones else
               "No encontramos cobros fuera de la ley ni deudas por repactar. Sigue al día y revisa tu informe cada mes.")
    return Plan(semaforo=sem, opciones=opciones, no_hacer=no_hacer, resumen=resumen,
                prevencion=prevencion(ingreso_mensual_clp, cuotas_mensuales_clp, sem),
                total_protegido_clp=total - prescrito, total_posiblemente_prescrito_clp=prescrito)


SISTEMA_EXPLICAR = (
    "Eres Quita. Explicas un plan de deudas a una persona chilena sin estudios de derecho, en 4 frases simples, "
    "tuteando. No agregues cifras, normas ni promesas que no estén en el plan. Nunca digas 'prescrita' sin "
    "'posiblemente'. Nunca prometas borrar, eliminar ni quitar deudas ni DICOM: habla de rebaja negociada o de lo que "
    'corresponde por ley. Responde JSON: {"explicacion": "..."}'
)


def _datos_explicar(plan: Plan) -> str:
    return plan.model_dump_json(include={"semaforo": True, "opciones": {"__all__": {"titulo", "ahorro_estimado_clp"}}})


def hechos_plan(plan: Plan) -> dict:
    """Lo que calculó el motor: el revisor compara la explicación contra esto."""
    return plan.model_dump(include={
        "semaforo": True, "resumen": True, "total_protegido_clp": True, "total_posiblemente_prescrito_clp": True,
        "opciones": {"__all__": {"titulo", "detalle", "acreedor", "ahorro_estimado_clp", "cuota_max_clp", "normas"}},
        "no_hacer": {"__all__": {"titulo", "normas"}},
    })


def explicar_con_modelo(plan: Plan) -> tuple[str, str]:
    """(texto, modelo). Inkling primero, luego Mistral; si ninguno responde, ("", "")."""
    from app.agente import mistral
    from app.llm import inkling

    datos = _datos_explicar(plan)
    for modelo, chat in (("inkling", inkling.chat_json), ("mistral", mistral.chat_json)):
        r = chat(SISTEMA_EXPLICAR, datos)
        texto = r.get("explicacion", "") if isinstance(r, dict) else ""
        if isinstance(texto, str) and texto.strip():
            return texto.strip(), modelo
    return "", ""


def explicar(plan: Plan) -> str:
    """Resumen en lenguaje simple (Inkling, si no Mistral) que pasa por el segundo revisor. Solo reescribe: si
    falla o el revisor lo rechaza devuelve "" y queda el resumen determinista. Deja en el plan explicacion_modelo
    y revisado_por."""
    from app.llm.revisor import revisar_texto

    texto, modelo = explicar_con_modelo(plan)
    plan.explicacion_modelo, plan.revisado_por = "", []
    if not texto:
        return ""
    rev = revisar_texto(texto, hechos_plan(plan))
    if not rev["aprobado"]:
        return ""
    plan.explicacion_modelo = modelo
    plan.revisado_por = ["reglas", "inkling"] if rev["revisor"] == "inkling" else ["reglas"]
    return texto


Plan.model_rebuild()
