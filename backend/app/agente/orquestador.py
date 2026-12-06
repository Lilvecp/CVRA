"""Orquestador del caso: OCR → reglas → guardia → citas Croma → documentos → listo para la voz.

El LLM nunca decide una regla: el diagnóstico sale de reglas_adapter (motor de Renato o demo),
las citas de Croma y los textos legales de las plantillas. Mistral solo pule prosa (ver redactor).
"""
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from functools import lru_cache

from app.agente import casos, redactor
from app.agente.casos import Caso, clp
from app.agente.reglas_adapter import diagnosticar, techo_negociacion, validar_oferta
from app.config import BACKEND_DIR
from app.croma import cliente as croma
from app.guardia.guardia import detectar_inyeccion, verificar_pago
from app.ocr.esquema import ResultadoOCR

SALIDA_DIR = BACKEND_DIR / "salida"

NORMAS = {
    "R01": ("Ley 18.092", "98", "prescripción acciones pagaré"),
    "R01b": ("Código Civil", "2518", "interrupción de la prescripción"),
    "R06": ("Código Civil", "2515", "prescripción acción ejecutiva y ordinaria"),
    "R02": ("Ley 19.496", "37", "gastos de cobranza extrajudicial"),
    "R03": ("Ley 19.496", "37", "gastos de cobranza extrajudicial"),
    "R04": ("Ley 19.496", "37", "frecuencia de comunicaciones de cobranza"),
    "R05": ("Ley 19.496", "37", "horario de cobranza extrajudicial"),
    "R09": ("Ley 18.010", "6", "tasa máxima convencional"),
}
PRESCRITAS = {"R01", "R06"}
REVISION_PRESCRIPCION = {"R01b"}
RECLAMABLES = {"R02", "R03", "R04", "R05", "R09"}  # R09: el plan ya lo ofrece como reclamo (D77)

# Embudo (docs/embudo.md): 1 alerta temprana → repactar antes de 90 días de mora (negociación principal);
# 2 cobranza → reclamo SERNAC y negociar rebaja; 3 demanda o prescripción → derivar a abogado verificado.
MORA_MAX_ETAPA_1 = 90
OBJETIVOS = {
    1: ("Repactar la deuda antes de los 90 días de mora: cuotas que la persona pueda pagar, sin gastos de cobranza "
        "ni intereses sobre la tasa máxima convencional, y sin que la deuda pase a cobranza externa ni a DICOM."),
    2: ("Lograr un acuerdo igual o menor al techo, sin los cobros ilegales detectados, que incluya la eliminación "
        "del registro de morosidad."),
    3: "No se negocia: el caso se deriva a un abogado verificado con el diagnóstico y el borrador de demanda.",
}


def etapa(caso: Caso, deuda, hoy: date | None = None) -> int:
    reglas = {h["regla"] for h in caso.hallazgos_de(deuda.id)}
    if reglas & (PRESCRITAS | REVISION_PRESCRIPCION) or deuda.demanda_notificada:
        return 3
    dias = getattr(deuda, "dias_mora", None)  # DICOM informa los días de mora; si no, se calculan
    if dias is None:
        dias = ((hoy or date.today()) - date.fromisoformat(deuda.fecha_vencimiento)).days
    if dias < MORA_MAX_ETAPA_1 and not deuda.cobrador and not deuda.gastos_cobranza_cobrados_clp:
        return 1
    return 2


CONDICIONES = {
    "alzamiento_registro": "Eliminación del registro de morosidad asociado a esta deuda dentro de 7 días hábiles desde el pago.",
    "sin_reconocimiento_de_otras": "Sin reconocimiento de otras deudas del deudor.",
    "extincion_total": "Con el pago se extingue íntegramente la obligación individualizada.",
    "sin_gastos_cobranza": "La repactación no incluye gastos de cobranza.",
    "sin_cobranza_externa": "La deuda no se envía a cobranza externa ni se informa a registros de morosidad mientras se paguen las cuotas.",
}
CONDICIONES_MINIMAS = ["alzamiento_registro", "sin_reconocimiento_de_otras", "extincion_total"]
CONDICIONES_REPACTACION = ["sin_gastos_cobranza", "sin_cobranza_externa"]


def _citas_para(reglas: set[str]) -> list:
    vistas, citas = set(), []
    for r in sorted(reglas):
        if r in NORMAS and NORMAS[r][:2] not in vistas:
            vistas.add(NORMAS[r][:2])
            citas.append(citar_ley(*NORMAS[r]))
    return citas


# Croma responde lo mismo para la misma consulta: caché en memoria del proceso (la demo repite casos).
# Las citas de demo no se cachean para que, al cargar la clave, salgan las reales.
@lru_cache(maxsize=256)
def _ley_cache(norma: str, articulo: str, tema: str):
    return croma.citar_ley(norma, articulo, tema)


@lru_cache(maxsize=64)
def _fallo_cache(tema: str, tribunal: str = "suprema"):
    palabras = ["cobranza", "cobranzas"] if tribunal != "suprema" else None  # el fallo tiene que tratar de cobranza
    return croma.citar_fallo(tema, palabras=palabras, tribunal=tribunal)


def citar_ley(norma: str, articulo: str, tema: str = ""):
    c = _ley_cache(norma, articulo, tema)
    if c.demo:
        _ley_cache.cache_clear()
    return c


def citar_fallo(tema: str, tribunal: str = "suprema"):
    c = _fallo_cache(tema, tribunal)
    if c.demo:
        _fallo_cache.cache_clear()
    return c


def _precargar_citas(reglas: set[str]) -> None:
    """Pide en paralelo todas las citas y fallos que usará el caso; después se leen desde la caché."""
    trabajos = [(citar_ley, NORMAS[r]) for r in reglas if r in NORMAS]
    trabajos += [(citar_fallo, (tema, tribunal)) for tema, disparan, tribunal in FALLOS.values() if reglas & disparan]
    with ThreadPoolExecutor(max_workers=8) as pool:
        list(pool.map(lambda t: t[0](*t[1]), trabajos))


FALLOS = {  # tema de búsqueda en PJUD según la regla que se reclama, y tribunal
    "gastos": ("gastos de cobranza extrajudicial Ley 19.496 artículo 37", {"R02", "R03"}, "suprema"),
    # Los recursos de protección por hostigamiento se acogen en las Cortes de Apelaciones.
    "hostigamiento": ("recurso de protección cobranza extrajudicial acoso llamados telefónicos acoge", {"R04", "R05"}, "apelaciones"),
}


def _fallos_para(reglas: set[str]) -> list:
    """Un fallo por tipo de infracción, sin repetir el mismo rol."""
    fallos, roles = [], set()
    for tema, disparan, tribunal in FALLOS.values():
        if reglas & disparan:
            f = citar_fallo(tema, tribunal)
            if f.rol not in roles or not f.rol:
                roles.add(f.rol)
                fallos.append(f)
    return fallos


def _correr_guardia(caso: Caso) -> None:
    """Revisa capturas: instrucciones inyectadas y cuentas de destino que no son del acreedor (R08)."""
    for c in caso.contactos:
        if c.texto:
            for a in detectar_inyeccion(c.texto):
                casos.evento(caso, "guardia_bloqueo", "sistema", {"deuda_id": c.deuda_id, **a.model_dump()})
        if c.cuenta_destino and c.deuda_id:
            try:
                deuda = caso.deuda(c.deuda_id)
            except KeyError:
                continue
            v = verificar_pago(deuda, c.cuenta_destino, [c.texto] if c.texto else [])
            if not v.permitido:
                caso.hallazgos.append({"id": casos.nuevo_id("hal"), "deuda_id": c.deuda_id, "regla": "R08",
                                       "severidad": "alta", "texto": f"Posible estafa: piden pagar a {c.cuenta_destino}, "
                                       f"que no es el acreedor del informe CMF. No pagar.",
                                       "requiere_revision": False})
                casos.evento(caso, "guardia_bloqueo", "sistema",
                             {"deuda_id": c.deuda_id, "destino": c.cuenta_destino,
                              "alertas": [a.model_dump() for a in v.alertas]})


def elegir_deuda_a_negociar(caso: Caso, hoy: date | None = None) -> str:
    """Primero una repactación de etapa 1 (llegar antes de los 90 días); si no hay, la deuda en cobranza
    con más plata en juego. Nunca una posiblemente prescrita (etapa 3)."""
    candidatas = [(techo_negociacion(d, caso.hallazgos), d) for d in caso.deudas]
    candidatas = [(t, d) for t, d in candidatas if t is not None and etapa(caso, d, hoy) != 3]
    temprana = [(t, d) for t, d in candidatas if etapa(caso, d, hoy) == 1]
    if temprana:
        return max(temprana, key=lambda td: td[1].monto_capital_clp)[1].id
    con_hallazgos = [(t, d) for t, d in candidatas if caso.hallazgos_de(d.id)]
    elegidas = con_hallazgos or candidatas
    return max(elegidas, key=lambda td: td[1].monto_capital_clp + td[1].gastos_cobranza_cobrados_clp)[1].id if elegidas else ""


def _norma_de(h: dict) -> str:
    """" (Ley 19.496, art. 37)" desde el hallazgo del motor; vacío si no trae artículo."""
    a = h.get("articulo") or {}
    if isinstance(a, dict) and a.get("norma") and a.get("art"):
        return f" ({a['norma']}, art. {a['art']})"
    return ""


def analizar(ocr: ResultadoOCR, usuario: casos.Usuario | None = None, caso_id: str | None = None,
             hoy: date | None = None, generar_documentos: bool = True) -> Caso:
    caso = casos.crear(ocr, usuario, caso_id)
    for h in diagnosticar(caso.deudas, caso.contactos, hoy):
        h.setdefault("id", casos.nuevo_id("hal"))
        h.setdefault("requiere_revision", h["regla"] == "R01b")
        caso.hallazgos.append(h)
        casos.evento(caso, "regla_disparada", "sistema", {"hallazgo_id": h["id"], "deuda_id": h["deuda_id"], "regla": h["regla"]})
    _correr_guardia(caso)
    _precargar_citas({h["regla"] for h in caso.hallazgos})

    for d in caso.deudas:
        reglas = {h["regla"] for h in caso.hallazgos_de(d.id)}
        if reglas & set(NORMAS):
            caso.citas[d.id] = [c.model_dump() for c in _citas_para(reglas)]
            casos.evento(caso, "cita_obtenida", "sistema", {"deuda_id": d.id, "normas": [f"{c['norma']} art. {c['articulo']}" for c in caso.citas[d.id]]})
        exceso = sum(h.get("exceso_clp", 0) for h in caso.hallazgos_de(d.id))
        if reglas & PRESCRITAS:
            exceso = d.monto_capital_clp + d.gastos_cobranza_cobrados_clp
        caso.plata_defendida_clp += exceso

    caso.deuda_objetivo = elegir_deuda_a_negociar(caso, hoy)
    if generar_documentos:
        generar_documentos_caso(caso, hoy)
    return caso


def generar_documentos_caso(caso: Caso, hoy: date | None = None) -> list[dict]:
    destino = SALIDA_DIR / caso.id
    destino.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(max_workers=4) as pool:  # cada deuda puede llamar a Mistral: en paralelo
        por_deuda = list(pool.map(lambda d: _documentos_deuda(caso, d, destino, hoy), caso.deudas))
    orden = {d.id: i for i, d in enumerate(caso.deudas)}
    caso.documentos.sort(key=lambda doc: (orden.get(doc["deuda_id"], 99), doc["tipo"]))
    return [doc for docs in por_deuda for doc in docs]


def _documentos_deuda(caso: Caso, d, destino, hoy: date | None) -> list[dict]:
    nuevos = []
    reglas = {h["regla"] for h in caso.hallazgos_de(d.id)}
    citas = caso.citas.get(d.id, [])
    if reglas & (PRESCRITAS | REVISION_PRESCRIPCION):
        citas_presc = [c for c in citas if not c["norma"].startswith("Ley 19.496")]
        # Para el estudio: borrador de demanda (la prescripción se alega en juicio, art. 2493 CC).
        datos = redactor.datos_demanda_prescripcion(caso, d.id, citas_presc, hoy)
        nuevos.append(_guardar(caso, "demanda_prescripcion", d.id, datos, destino))
    if reglas & PRESCRITAS and not reglas & REVISION_PRESCRIPCION:
        # Carta extrajudicial al cobrador solo si no hay reconocimiento que revisar.
        datos = redactor.datos_carta_prescripcion(caso, d.id, [c for c in citas if not c["norma"].startswith("Ley 19.496")], hoy)
        nuevos.append(_guardar(caso, "carta_prescripcion", d.id, datos, destino))
    if reglas & RECLAMABLES:
        fallos = _fallos_para(reglas)
        datos = redactor.datos_reclamo_sernac(caso, d.id, [c for c in citas if c["norma"].startswith(("Ley 19.496", "Ley 18.010"))], fallos, hoy)
        nuevos.append(_guardar(caso, "reclamo_sernac", d.id, datos, destino))
    return nuevos


def _guardar(caso: Caso, plantilla: str, deuda_id: str, datos: dict, destino) -> dict:
    html = redactor.render(plantilla, datos)
    doc_id = casos.nuevo_id("doc")
    destino.mkdir(parents=True, exist_ok=True)
    ruta = destino / f"{plantilla}_{deuda_id}_{doc_id}.html"
    ruta.write_text(html, encoding="utf-8")
    pdf = redactor.a_pdf(html, ruta.with_suffix(".pdf"))
    doc = {"id": doc_id, "tipo": plantilla, "deuda_id": deuda_id,
           "html": str(ruta), "pdf": str(ruta.with_suffix(".pdf")) if pdf else "",
           # etapa 3: la persona no presenta la demanda; se deriva a un abogado verificado.
           "derivar_a_abogado": plantilla in ("demanda_prescripcion", "carta_prescripcion")}
    caso.documentos.append(doc)
    casos.evento(caso, "carta_generada", "agente_llm", {k: doc[k] for k in ("id", "tipo", "deuda_id")})
    return doc


# ---------- lo que usa la voz ----------

def resumen_para_voz(caso: Caso) -> dict:
    """Respuesta de consultar_caso: corta, en frases que el agente puede decir."""
    if not caso.deuda_objetivo:
        return {"caso_id": caso.id, "negociable": False, "mensaje": "No hay deudas negociables en este caso."}
    d = caso.deuda()
    techo = techo_negociacion(d, caso.hallazgos)
    e = etapa(caso, d)
    return {
        "caso_id": caso.id,
        "etapa": e,
        "objetivo": OBJETIVOS[e],
        "deuda_id": d.id,
        "acreedor": d.acreedor,
        "cobrador": d.cobrador,
        "monto_cobrado_clp": d.monto_capital_clp + d.gastos_cobranza_cobrados_clp,
        "techo_clp": techo,
        "cuota_max_clp": caso.cuota_max_clp,
        # Con su norma: sin ella el agente de voz adivinaba el artículo con citar_ley (citó el 17 y el 3 bis).
        "hallazgos": [f"{h['regla']}{_norma_de(h)}: {h['texto']}" for h in caso.hallazgos_de(d.id)],
        "otras_deudas": [f"{o.acreedor}: posiblemente prescrita, no se negocia ni se reconoce"
                         for o in caso.deudas if any(h["regla"] in PRESCRITAS for h in caso.hallazgos_de(o.id))],
        "condiciones_minimas": [CONDICIONES[c] for c in CONDICIONES_MINIMAS + (CONDICIONES_REPACTACION if e == 1 else [])],
    }


def objetivo(caso: Caso) -> str:
    return OBJETIVOS[etapa(caso, caso.deuda())] if caso.deuda_objetivo else OBJETIVOS[3]


def deudas_resumen(caso: Caso) -> str:
    """Texto corto para la variable dinámica deudas_resumen de ElevenLabs."""
    if not caso.deuda_objetivo:
        return "Sin deudas negociables."
    d = caso.deuda()
    partes = [f"Deuda con {d.acreedor} cobrada por {d.cobrador or d.acreedor}: {clp(d.monto_capital_clp + d.gastos_cobranza_cobrados_clp)}."]
    partes += [h["texto"] for h in caso.hallazgos_de(d.id) if h["regla"] != "R08"]
    return " ".join(partes)


def fijar_cuota_max(caso: Caso, cuota_max_clp: int | None) -> None:
    """Lo llama el plan (opción repactar) o la sesión web: deja la cuota máxima en el caso para la voz."""
    if cuota_max_clp and cuota_max_clp > 0:
        caso.cuota_max_clp = int(cuota_max_clp)
        casos.evento(caso, "tool_call", "sistema", {"cuota_max_clp": caso.cuota_max_clp, "origen": "plan"})


def _validar_con_cuota(caso: Caso, d, monto_clp: int, cuotas: int) -> dict:
    """validar_oferta (R07) + techo de cuota del plan (R11): en una repactación ninguna cuota supera lo que
    la persona puede pagar al mes."""
    r = validar_oferta(d, caso.hallazgos, int(monto_clp), int(cuotas))
    if r.get("ok") and caso.cuota_max_clp and r.get("tipo") == "repactacion":
        cuota = r.get("cuota_clp") or round(int(monto_clp) / max(int(cuotas), 1))
        if cuota > caso.cuota_max_clp:
            minimas = cuotas_sugeridas(int(monto_clp), caso.cuota_max_clp)
            return {"ok": False, "regla": "R11", "tipo": "repactacion", "cuota_clp": cuota,
                    "cuota_max_clp": caso.cuota_max_clp, "cuotas_minimas": minimas,
                    "motivo": f"La cuota de {clp(cuota)} supera lo que {redactor.nombre_en_representacion(caso.usuario.nombre)} puede pagar al mes "
                              f"({clp(caso.cuota_max_clp)}). Con {minimas} cuotas sí alcanza."}
    return r


def validar(caso: Caso, monto_clp: int, cuotas: int = 1, deuda_id: str | None = None) -> dict:
    d = caso.deuda(deuda_id)
    r = _validar_con_cuota(caso, d, monto_clp, cuotas)
    casos.evento(caso, "tool_call", "agente_voz", {"tool": "validar_oferta", "deuda_id": d.id,
                                                   "monto_clp": monto_clp, "cuotas": cuotas, "resultado": r})
    return r


def registrar_acuerdo(caso: Caso, monto_clp: int, cuotas: int, condiciones: list[str] | None,
                      conversation_id: str = "", deuda_id: str | None = None) -> dict:
    """Revalida (nunca confía en que la voz ya validó) y escribe el acuerdo + evento."""
    d = caso.deuda(deuda_id)
    v = _validar_con_cuota(caso, d, monto_clp, cuotas)
    if not v.get("ok"):
        casos.evento(caso, "guardia_bloqueo", "sistema", {"tool": "registrar_acuerdo", "deuda_id": d.id,
                                                          "monto_clp": monto_clp, "resultado": v})
        return {"ok": False, **v}
    codigos = list(dict.fromkeys([c for c in (condiciones or []) if c in CONDICIONES] + CONDICIONES_MINIMAS))
    acuerdo = {"id": casos.nuevo_id("acu"), "deuda_id": d.id, "monto_clp": int(monto_clp), "cuotas": int(cuotas),
               "condiciones": codigos, "condiciones_texto": [CONDICIONES[c] for c in codigos],
               "conversation_id": conversation_id, "validacion": {"ok": True, "reglas": v.get("reglas", ["R07"])},
               "rut_destino": d.rut_acreedor}
    caso.acuerdos.append(acuerdo)
    caso.estado = "acordado"
    recalculado = next((h["monto_recalculado_clp"] for h in caso.hallazgos_de(d.id) if "monto_recalculado_clp" in h), None)
    if recalculado:
        caso.plata_defendida_clp += max(recalculado - int(monto_clp), 0)
    casos.evento(caso, "acuerdo_registrado", "agente_voz", {k: acuerdo[k] for k in ("id", "deuda_id", "monto_clp", "cuotas", "condiciones")})
    return {"ok": True, "acuerdo": acuerdo,
            "leer_en_voz_alta": f"Acuerdo: {clp(monto_clp)} en {'un pago' if cuotas == 1 else f'{cuotas} cuotas'}. "
                                + " ".join(acuerdo["condiciones_texto"])}


def _dias_mora(deuda, hoy: date | None = None) -> int:
    dias = getattr(deuda, "dias_mora", None)
    return dias if dias is not None else ((hoy or date.today()) - date.fromisoformat(deuda.fecha_vencimiento)).days


CUOTAS_SIN_DATOS = 12  # plazo habitual de una repactación de consumo
CUOTAS_MAX_PROPUESTA = 24  # Quita no propone más: con más cuotas la oferta deja de ser creíble (D82)


def cuotas_sugeridas(capital: int, cuota_max_clp: int | None, cuotas_max: int = 36) -> int:
    """Menos cuotas posibles cuya cuota quepa en cuota_max_clp (lo que la persona puede pagar al mes).
    Sin ese dato, 12 cuotas."""
    if not cuota_max_clp:
        return CUOTAS_SIN_DATOS
    for n in range(1, cuotas_max + 1):
        if capital / n <= cuota_max_clp:
            return n
    return cuotas_max


def porque_cuotas(n: int, cuota_clp: int, cuota_max_clp: int | None, capital_clp: int) -> str:
    """El porqué del plazo, para la persona (no va en la carta al acreedor)."""
    plazo = "Un solo pago" if n == 1 else f"{n} cuotas de {clp(cuota_clp)}"
    if not cuota_max_clp:
        return (f"{plazo}: el plazo habitual de una repactación de consumo. Si nos dices tu ingreso y tus cuotas, "
                "la ajustamos a lo que puedes pagar al mes.")
    if cuota_max_clp <= -(-capital_clp // CUOTAS_SIN_DATOS):
        # Sin espacio hasta el 50% de carga: el plan puso como techo el capital en 12 cuotas (D82).
        return (f"{plazo}: ya destinas la mitad o más de tu ingreso a cuotas, así que no queda espacio. Proponemos "
                f"{CUOTAS_SIN_DATOS} cuotas porque un plazo más largo, con cuotas muy chicas, el acreedor difícilmente lo acepta. "
                "Para pagarla, conviene liberar otra cuota primero (revisa las otras acciones del plan).")
    return (f"{plazo}: el menor plazo cuya cuota cabe en lo que puedes pagar al mes ({clp(cuota_max_clp)}). "
            f"Menos cuotas significa terminar antes y una oferta que el acreedor puede aceptar; Quita no propone "
            f"más de {CUOTAS_MAX_PROPUESTA}.")


def propuesta_repactacion(caso: Caso, deuda_id: str | None = None, cuotas: int | None = None,
                          cuota_max_clp: int | None = None, hoy: date | None = None) -> dict:
    """Redacta la propuesta de repactación al acreedor (paso 3 de la demo). Solo para deudas de etapa 1.

    El monto es el capital, sin gastos; las cuotas salen de lo que la persona puede pagar. La oferta pasa por
    validar_oferta (R07) antes de escribir nada.
    """
    d = caso.deuda(deuda_id)
    if etapa(caso, d, hoy) != 1:
        raise ValueError(f"La deuda {d.id} no está en etapa 1 (repactación temprana): no corresponde una propuesta de repactación.")
    if cuota_max_clp:
        fijar_cuota_max(caso, cuota_max_clp)
    n = int(cuotas or min(cuotas_sugeridas(d.monto_capital_clp, caso.cuota_max_clp), CUOTAS_MAX_PROPUESTA))
    v = _validar_con_cuota(caso, d, d.monto_capital_clp, n)
    if not v.get("ok"):
        casos.evento(caso, "guardia_bloqueo", "sistema", {"documento": "propuesta_repactacion", "deuda_id": d.id, "resultado": v})
        raise ValueError(v.get("motivo", "La propuesta no pasa la validación R07."))
    propuesta = {"monto_clp": d.monto_capital_clp, "cuotas": n,
                 "cuota_clp": v.get("cuota_clp", round(d.monto_capital_clp / n)),
                 "dias_mora": _dias_mora(d, hoy), "mora_max": MORA_MAX_ETAPA_1}
    propuesta["porque"] = porque_cuotas(n, propuesta["cuota_clp"], caso.cuota_max_clp, d.monto_capital_clp)
    condiciones = [CONDICIONES[c] for c in CONDICIONES_MINIMAS + CONDICIONES_REPACTACION]
    if getattr(d, "origen", "cmf") == "dicom":  # ya está publicada: no se puede prometer que "no se informa"
        condiciones[-1] = "La deuda no se envía a cobranza externa mientras se paguen las cuotas."
    datos = redactor.datos_propuesta_repactacion(caso, d.id, propuesta, condiciones, hoy)
    doc = _guardar(caso, "propuesta_repactacion", d.id, datos, SALIDA_DIR / caso.id)
    doc["texto_corto"] = redactor.texto_corto_propuesta(caso, d.id, propuesta)
    doc["propuesta"] = propuesta
    return doc


def poder_simple(caso: Caso, deuda_id: str | None = None, mandatario: dict | None = None,
                 hoy: date | None = None) -> dict:
    """Borrador de poder simple para que Quita o el abogado negocien esa deuda a nombre de la persona.

    Las cobranzas piden poder simple ante notario (abogado, 5 dic). El art. 2116 CC (mandato) solo se cita si
    Croma trae su texto literal; si no, el documento va sin norma.
    """
    d = caso.deuda(deuda_id or caso.deuda_objetivo or (caso.deudas[0].id if caso.deudas else None))
    try:
        cita = citar_ley("Código Civil", "2116", "mandato")
        citas = [] if cita.demo else [cita.model_dump()]  # el texto de demo no es la norma real
    except Exception:  # noqa: BLE001 — sin red, el poder sale igual, sin norma
        citas = []
    datos = redactor.datos_poder_simple(caso, d.id, citas, mandatario, hoy)
    return _guardar(caso, "poder_simple", d.id, datos, SALIDA_DIR / caso.id)


def documento_acuerdo(caso: Caso, acuerdo_id: str, pago: dict | None = None) -> dict:
    acuerdo = next(a for a in caso.acuerdos if a["id"] == acuerdo_id)
    datos = redactor.datos_acuerdo_pago(caso, acuerdo, caso.citas.get(acuerdo["deuda_id"], []), pago)
    return _guardar(caso, "acuerdo_pago", acuerdo["deuda_id"], datos, SALIDA_DIR / caso.id)


def precalentar() -> None:
    """Corre el caso demo una vez en segundo plano: abre conexiones y llena la caché de Croma.

    Llamarlo al arrancar la app (lifespan/startup) para que el primer caso en vivo no tarde ~9 s.
    """
    import threading

    from app.ocr.mistral_ocr import _mock

    def _correr():
        try:
            analizar(_mock(), caso_id="cas_precalentado")
        except Exception:  # noqa: BLE001 — precalentar nunca debe tumbar el arranque
            pass

    threading.Thread(target=_correr, daemon=True, name="precalentar").start()
