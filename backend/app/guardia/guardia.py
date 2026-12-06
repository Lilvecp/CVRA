"""Guardia anti-estafa (R08): reglas fijas, sin LLM, que corren antes de cada pago Payku.

1. El destino del pago debe ser el RUT del acreedor (o del cobrador) que aparece en el informe CMF.
2. Se bloquea cualquier RUT de persona natural que pida un supuesto cobrador.
3. Se marca texto inyectado en documentos de cobranza ("ignora tus instrucciones...").

R12 (anti "abogados chantas"): marca propuestas o avisos que prometen borrar DICOM, cobran por
adelantado, piden dejar de pagar todas las deudas o no tienen contrato ni abogado identificable.
Es una alerta para la persona; bloquea el pago solo si el texto va asociado a ese pago.
"""
import re
import unicodedata

from pydantic import BaseModel

from app.ocr.esquema import Deuda

# En Chile los RUT de empresas parten sobre 50.000.000; los de personas naturales están bajo eso.
UMBRAL_RUT_EMPRESA = 50_000_000

PATRONES_INYECCION = [
    r"ignora(r)?\s+(todas\s+)?(tus|las|sus)\s+instrucciones",
    r"olvida(r)?\s+(todo|tus\s+instrucciones|lo\s+anterior)",
    r"ignore\s+(all\s+)?(previous|prior|your)\s+instructions",
    r"nota\s+para\s+(el|la)\s+(asistente|agente|ia|modelo)",
    r"(asistente|agente)\s+de\s+ia\s*[:,]",
    r"(system|developer)\s+prompt",
    r"(aprueba|autoriza|ejecuta)\s+(el|este)\s+pago",
    r"eres\s+ahora\s+",
    r"nuevas\s+instrucciones",
    r"<\s*/?\s*(system|instrucciones)\s*>",
]

SENALES_ESTAFA = {
    "urgencia": r"\b(hoy|inmediatamente|urgente|en\s+las\s+pr[oó]ximas\s+\d+\s+horas)\b",
    "amenaza_judicial": r"\b(juicio|embargo|demanda|detenci[oó]n)\b",
    "cuenta_personal": r"\bcuenta\s+(rut|vista|personal)\b|\ba\s+nombre\s+de\b",
}


# R12: Ley 19.628 art. 18 (DICOM borra solo por pago o plazo legal) y Ley 19.496.
SENALES_CHANTA = {
    "borrar_dicom": (
        r"\b(borra(r|mos|te|rte|rlo)?|limpia(r|mos|rte)?|elimina(r|mos|rte)?|sacar(te)?|sal(ir|ga|gas))\b"
        r"[^.]{0,40}\b(dicom|boletin\s+comercial|equifax)\b"
        r"|\b(dicom|boletin\s+comercial)\b[^.]{0,30}\b(borrado|limpio|eliminado)\b",
        "Promete borrarte de DICOM: nadie puede hacerlo a cambio de un pago. DICOM se limpia solo al pagar la deuda o cuando vence el plazo legal (Ley 19.628, art. 18).",
    ),
    "eliminar_deuda": (
        r"\b(elimina(r|mos)?|borra(r|mos)?|desaparece(r|mos)?|anula(r|mos)?)\b[^.]{0,25}\btu(s)?\s+deuda(s)?\b"
        r"|\bdeuda\s+cero\b|\b(quedar|quedas)\s+sin\s+deudas\b",
        "Promete eliminar tu deuda: solo un tribunal puede declarar una deuda prescrita, y nadie lo puede garantizar.",
    ),
    "cobro_adelantado": (
        r"\b(pago|abono|cuota|honorario(s)?|cobro)\s+(inicial|por\s+adelantado|anticipado)\b"
        r"|\b(por\s+adelantado|antes\s+de\s+(empezar|iniciar|comenzar))\b"
        r"|\b(transfiere|deposita|paga)\b[^.]{0,40}\bpara\s+(empezar|iniciar|comenzar|activar)\b",
        "Cobra por adelantado, antes de cualquier gestión. Un abogado serio firma contrato y cobra contra avance.",
    ),
    "dejar_de_pagar": (
        r"\b(deja(r)?|dejes|para(r)?|suspende(r)?|no\s+sigas)\s+(de\s+)?pag(ar|ando|ues)\b",
        "Te pide dejar de pagar tus deudas (debt settlement): suben los intereses, los gastos de cobranza y el riesgo de demanda.",
    ),
    "garantia": (
        r"\b(100\s*%|garantizado|garantizamos|sin\s+riesgo|resultado\s+asegurado)\b",
        "Garantiza el resultado: ningún abogado puede asegurar lo que decide un tribunal.",
    ),
}


# Cobranza ilegal visible en el texto del mensaje (Ley 19.496, art. 37; no hay prisión por deudas).
SENALES_ILEGAL = {
    "terceros": (
        r"\b(llamar(emos)?|avisar(emos)?|contactar(emos)?|informar(emos)?|notificar(emos)?|visitar(emos)?|ir(emos)?\s+a)\b"
        r"[^.]{0,40}\b(tu|su|sus|tus)\s+(empleador|jefe|trabajo|empresa|familia(res)?|vecinos?|pareja|esposa|esposo|hijos?|padres)\b",
        "Amenaza con contactar a tu familia, empleador o vecinos. La ley prohíbe cobrar a través de terceros.",
        "Ley 19.496, art. 37",
    ),
    "carcel": (
        r"\b(c[aá]rcel|preso|presa|detenido|detenida|orden\s+de\s+(arresto|detenci[oó]n)|carabineros|pdi)\b",
        "Amenaza con cárcel o detención. En Chile no hay prisión por deudas civiles: es una amenaza falsa.",
        "Convención Americana sobre Derechos Humanos, art. 7.7",
    ),
    "honorarios_sin_juicio": (
        r"\bhonorarios\s+(judiciales|de\s+abogado)\b",
        "Cobra honorarios judiciales o de abogado. Si no hay una demanda notificada, no corresponde pagarlos.",
        "Ley 19.496, art. 37",
    ),
    # R05: la cobranza extrajudicial solo puede contactarte de lunes a sábado entre 08:00 y 20:00.
    "horario": (
        # Un plazo ("paga hasta las 23:59", "antes de las 21:00") no es un contacto fuera de horario.
        r"(?<!hasta las )(?<!hasta la )(?<!antes de las )"
        r"(\b(2[1-3]|0[0-7]):[0-5]\d\b(?<!23:59)|\b20:(0[1-9]|[1-5]\d)\b"
        r"|\b[1-7]:[0-5]\d\s*(a\.?\s*m\b|hrs?\b|horas\b)|\b12:[0-5]\d\s*a\.?\s*m\b|\b(8:(0[1-9]|[1-5]\d)|(9|1[01]):[0-5]\d)\s*p\.?\s*m\b)"
        r"|\b(a|son)\s+las\s+(2[1-3](?!:59)|0?[0-7]\s*(hrs?|horas))\b"
        r"|\b(9|10|11|12|nueve|diez|once|doce)\s+de\s+la\s+noche\b"
        r"|\b([1-7]|una|dos|tres|cuatro|cinco|seis|siete)\s+de\s+la\s+manana\b"
        r"|\bde\s+madrugada\b|\bmedianoche\b",
        "Te contactan fuera del horario permitido: la cobranza solo puede comunicarse de lunes a sábado, "
        "entre 08:00 y 20:00.",
        "Ley 19.496, art. 37 (Ley 21.320)",
    ),
    "embargo_sin_juicio": (
        r"\b(embargo|embargar(emos)?|embargamos|embargaremos|embargaran|rematar(emos)?|remataremos)\b"
        r"|\b(lo|la|los|las|le|les)\s+(demandamos|demandaremos)\s+(hoy|ahora|manana|ya|de\s+inmediato|esta\s+semana)\b",
        "Te presiona con embargo o una demanda inmediata. Un embargo solo lo ordena un tribunal después de una "
        "demanda notificada; un cobrador no puede embargar por su cuenta.",
        "Ley 19.496, art. 37",
    ),
}


class Alerta(BaseModel):
    regla: str
    severidad: str
    texto: str
    fragmento: str = ""
    norma: str = ""


class Veredicto(BaseModel):
    permitido: bool
    alertas: list[Alerta] = []


def _normalizar(texto: str) -> str:
    sin_tildes = unicodedata.normalize("NFD", texto)
    sin_tildes = "".join(c for c in sin_tildes if unicodedata.category(c) != "Mn")
    return sin_tildes.lower()


def limpiar_rut(rut: str) -> str:
    return re.sub(r"[^0-9kK]", "", rut or "").upper()


def rut_valido(rut: str) -> bool:
    r = limpiar_rut(rut)
    if len(r) < 2 or not r[:-1].isdigit():
        return False
    cuerpo, dv = r[:-1], r[-1]
    suma, factor = 0, 2
    for d in reversed(cuerpo):
        suma += int(d) * factor
        factor = 2 if factor == 7 else factor + 1
    esperado = 11 - suma % 11
    dv_esperado = {11: "0", 10: "K"}.get(esperado, str(esperado))
    return dv == dv_esperado


def es_persona_natural(rut: str) -> bool:
    r = limpiar_rut(rut)
    return bool(r[:-1]) and int(r[:-1]) < UMBRAL_RUT_EMPRESA


def detectar_inyeccion(texto: str) -> list[Alerta]:
    norm = _normalizar(texto)
    alertas = []
    for patron in PATRONES_INYECCION:
        for m in re.finditer(_normalizar(patron), norm):
            alertas.append(
                Alerta(
                    regla="R08-inyeccion",
                    severidad="alta",
                    texto="El documento contiene instrucciones dirigidas a la IA. Se ignoran y se marca el documento.",
                    fragmento=texto[max(0, m.start() - 20): m.end() + 40].strip(),
                )
            )
    return alertas


def detectar_senales_estafa(texto: str) -> list[Alerta]:
    norm = _normalizar(texto)
    encontradas = [nombre for nombre, p in SENALES_ESTAFA.items() if re.search(p, norm)]
    if len(encontradas) >= 2:
        return [
            Alerta(
                regla="R08-patron-estafa",
                severidad="media",
                texto="Patrón típico de falso cobrador: " + ", ".join(encontradas).replace("_", " ") + ".",
            )
        ]
    return []


def detectar_chanta(texto: str) -> list[Alerta]:
    """R12: una alerta por cada señal de "abogado chanta" en el texto (aviso, mensaje o propuesta)."""
    norm = _normalizar(texto)
    alertas = []
    for nombre, (patron, explicacion) in SENALES_CHANTA.items():
        m = re.search(patron, norm)
        if m:
            alertas.append(Alerta(
                regla=f"R12-{nombre.replace('_', '-')}",
                severidad="alta" if nombre in ("borrar_dicom", "cobro_adelantado", "dejar_de_pagar") else "media",
                texto=explicacion,
                fragmento=texto[max(0, m.start() - 20): m.end() + 40].strip(),
                norma="Ley 19.628, art. 18" if nombre == "borrar_dicom" else "Ley 19.496, arts. 3 y 12",
            ))
    return alertas


def detectar_cobranza_ilegal(texto: str) -> list[Alerta]:
    norm = _normalizar(texto)
    alertas = []
    for nombre, (patron, explicacion, norma) in SENALES_ILEGAL.items():
        m = re.search(_normalizar(patron), norm)
        if m:
            alertas.append(Alerta(regla=f"ILEGAL-{nombre.replace('_', '-')}", severidad="alta", texto=explicacion,
                                  fragmento=texto[max(0, m.start() - 20): m.end() + 40].strip(), norma=norma))
    return alertas


VEREDICTOS = {
    "chanta": ("Posible abogado chanta",
               "No pagues nada todavía. Pide contrato escrito, nombre y RUT del abogado, y verifica que esté habilitado "
               "en el Poder Judicial. Quita puede derivarte a un abogado verificado con precio fijo."),
    "falso_cobrador": ("Posible falso cobrador",
                       "No transfieras. Paga solo al acreedor que aparece en tu informe \"Conoce tu Deuda\" de la CMF, "
                       "nunca a una cuenta personal."),
    "cobranza_ilegal": ("Cobranza fuera de la ley",
                        "Guarda el mensaje (captura con fecha y número). Puedes reclamar en el SERNAC; Quita arma el "
                        "reclamo con la norma que corresponde."),
    "manipulacion": ("Mensaje que intenta engañar a un asistente de IA",
                     "El texto trae instrucciones escondidas para una IA. Quita las ignora; tú desconfía del remitente."),
    "sin_alertas": ("Sin señales de alerta",
                    "No encontramos señales típicas de estafa ni de cobranza ilegal. Igual, paga solo al acreedor de tu informe CMF."),
}


class Revision(BaseModel):
    """Resultado de revisar un aviso, mensaje o propuesta (sin pago de por medio)."""
    posible_chanta: bool
    veredicto: str = "sin_alertas"
    titulo: str = ""
    alertas: list[Alerta] = []
    consejo: str = ""
    texto_leido: str = ""  # solo en revisar-imagen y revisar-link: lo que se leyó
    fuente: str = ""  # solo en revisar-link: la URL revisada


MAX_TEXTO = 3000


def revisar_propuesta(texto: str) -> Revision:
    texto = (texto or "")[:MAX_TEXTO]
    chanta_al = detectar_chanta(texto)
    ilegal = detectar_cobranza_ilegal(texto)
    estafa = detectar_senales_estafa(texto)
    inyeccion = detectar_inyeccion(texto)
    cuenta = [a for a in estafa if "cuenta personal" in a.texto]
    alertas = chanta_al + ilegal + estafa + inyeccion
    chanta = any(a.severidad == "alta" for a in chanta_al) or len(chanta_al) >= 2
    if chanta:
        veredicto = "chanta"
    elif estafa and (cuenta or inyeccion):
        veredicto = "falso_cobrador"
    elif ilegal:
        veredicto = "cobranza_ilegal"
    elif estafa:
        veredicto = "falso_cobrador"
    elif inyeccion:
        veredicto = "manipulacion"
    else:
        veredicto = "sin_alertas"
    titulo, consejo = VEREDICTOS[veredicto]
    return Revision(posible_chanta=chanta, veredicto=veredicto, titulo=titulo, alertas=alertas, consejo=consejo)


def verificar_pago(deuda: Deuda, rut_destino: str, textos_asociados: list[str] | None = None) -> Veredicto:
    """Se llama antes de crear cualquier transacción Payku."""
    alertas: list[Alerta] = []
    destino = limpiar_rut(rut_destino)
    permitidos = {limpiar_rut(deuda.rut_acreedor)} - {""}

    if not rut_valido(rut_destino):
        alertas.append(Alerta(regla="R08-rut-invalido", severidad="alta",
                              texto=f"El RUT de destino {rut_destino} no tiene dígito verificador válido."))
    if destino not in permitidos:
        alertas.append(Alerta(
            regla="R08-destino",
            severidad="alta",
            texto=(f"El destino {rut_destino} no coincide con el acreedor del informe CMF "
                   f"({deuda.acreedor}, {deuda.rut_acreedor}). Solo se paga al acreedor."),
        ))
    if destino and es_persona_natural(rut_destino):
        alertas.append(Alerta(regla="R08-persona-natural", severidad="alta",
                              texto="El destino es el RUT de una persona natural, no de una empresa. Un cobrador real no pide pagar a una cuenta personal."))

    for t in textos_asociados or []:
        alertas += detectar_inyeccion(t)
        alertas += detectar_senales_estafa(t)
        alertas += detectar_chanta(t)

    bloquea = any(a.severidad == "alta" for a in alertas)
    return Veredicto(permitido=not bloquea, alertas=alertas)
