"""«Qué responderle» en el detector (T-10). Después del veredicto del motor, Inkling (Velum) redacta 2 o 3 frases
que la persona puede copiar y mandarle al cobrador. El veredicto no cambia: lo sigue dando revisar_propuesta.

1. A Inkling solo le llegan el veredicto, títulos propios de las alertas (TITULOS, escritos aquí) y sus normas.
   El mensaje del cobrador y los fragmentos citados nunca entran al prompt: no hay por dónde inyectarle órdenes.
2. Lo que escribe pasa por el saneamiento de "En simple" (en_simple.limpiar_explicacion), por chequeos propios
   deterministas (motivos_rechazo: sin montos ni plazos, sin normas fuera de las alertas, sin frases que reconozcan
   la deuda, largo máximo) y por el segundo revisor (revisor.revisar_texto: reglas y, si queda tiempo, Inkling).
3. Si falla cualquier chequeo, no hay clave, Inkling no responde dentro del plazo o hay un error, sale la plantilla
   fija del veredicto (PLANTILLAS), escrita a mano y con los mismos chequeos en los tests.

Plazo: PLAZO_S (4 s) para redactar y revisar, con guardia de pared además de los timeouts de httpx, y nunca más
allá de TOTAL_S desde que llegó la petición (foto, link y audio ya gastaron parte leyendo). "sin_alertas" sale
directo con su plantilla (no hay nada que rebatir y el ejemplo del banco sigue instantáneo); "muy_corto" no lleva
tarjeta: con menos de 6 palabras no se sabe quién cobra ni qué pide, y el consejo ya es pegar el mensaje completo.
"""
import json
import logging
import re
import time
from concurrent.futures import ThreadPoolExecutor
from concurrent.futures import TimeoutError as FuturesTimeout

from app.guardia.guardia import RespuestaSugerida, Revision, _normalizar, detectar_inyeccion
from app.llm import inkling
from app.plan.en_simple import _CORTE_FRASE  # mismo corte de frases que "En simple": "art. 37" no corta

log = logging.getLogger(__name__)

PLAZO_S = 4.0         # Inkling redacta y revisa dentro de esto
TOTAL_S = 4.8         # tope desde que llegó la petición (la tarjeta tiene que estar en menos de 5 s)
MIN_INKLING_S = 2.0   # con menos, Inkling no alcanza a redactar: plantilla de inmediato
MIN_REVISOR_S = 1.4   # el revisor Inkling tarda 1,4-1,8 s (5 dic): con menos no se le espera, revisan las reglas
LARGO_MAX = 350
FRASES_MAX = 4        # se piden 2 o 3; una cuarta muy corta se tolera, el largo igual manda
_POOL = ThreadPoolExecutor(max_workers=8, thread_name_prefix="responder")

CON_INKLING = {"chanta", "falso_cobrador", "cobranza_ilegal", "manipulacion"}

# Por regla, lo único que ve Inkling además de la norma: un título y la postura de la persona, escritos aquí (nunca
# el texto ni los fragmentos del cobrador). Las posturas pasan los mismos chequeos que la respuesta (tests).
REGLAS = {
    "R12-borrar-dicom": ("Promete sacarte de DICOM a cambio de un pago",
                         "No contrataré servicios que prometen resultados sobre DICOM."),
    "R12-eliminar-deuda": ("Promete que la deuda desaparece",
                           "No contrataré servicios que prometen que una deuda desaparece."),
    "R12-cobro-adelantado": ("Cobra por adelantado, antes de cualquier gestión",
                             "No haré pagos por adelantado: primero un contrato escrito."),
    "R12-dejar-de-pagar": ("Pide dejar de pagar las deudas", "No seguiré consejos de dejar de pagar."),
    "R12-garantia": ("Garantiza el resultado", "Nadie puede garantizar lo que decide un tribunal."),
    "ILEGAL-terceros": ("Amenaza con contactar a familia, empleador o vecinos",
                        "No acepto que contacte a mi familia, a mi trabajo ni a mis vecinos."),
    "ILEGAL-carcel": ("Amenaza con cárcel o detención",
                      "No acepto amenazas de cárcel: en Chile no hay prisión por deudas civiles."),
    "ILEGAL-honorarios-sin-juicio": ("Cobra honorarios judiciales sin demanda notificada",
                                     "No corresponden honorarios judiciales sin una demanda notificada."),
    "ILEGAL-horario": ("Contacta fuera del horario permitido",
                       "Comuníquese conmigo solo en el horario que permite la ley."),
    "ILEGAL-embargo-sin-juicio": ("Presiona con embargo o demanda inmediata",
                                  "Un embargo solo lo ordena un tribunal, después de una demanda notificada."),
    "R08-inyeccion": ("Trae instrucciones escondidas para una IA",
                      "No seguiré instrucciones escondidas en sus mensajes."),
    "R08-cuenta-mula": ("Pide pagar a una persona y no a la empresa que cobra",
                        "No haré transferencias a cuentas de personas."),
    "R08-patron-estafa": ("Tiene el patrón típico de un falso cobrador",
                          "Cualquier gestión la haré directamente con el acreedor."),
}
TITULOS = {regla: titulo for regla, (titulo, _) in REGLAS.items()}
PEDIR = "Le pido que se identifique por escrito: su nombre y el RUT de quien cobra y del acreedor."

# Respaldo determinista: educado, firme, en primera persona y de usted. Sin montos, plazos ni normas, y sin nada
# que reconozca la deuda o prometa pagar (tests/test_guardia_respuesta.py los pasa por motivos_rechazo).
PLANTILLAS = {
    "chanta": ("No haré ningún pago por adelantado. Si ofrece un servicio legal, envíeme por escrito el nombre y RUT "
               "del abogado a cargo y un contrato con lo que hará. Revisaré esa información antes de responder."),
    "falso_cobrador": ("No haré transferencias a cuentas personales. Indíqueme por escrito el nombre y RUT de la "
                       "empresa que cobra y del acreedor. Cualquier gestión la haré directamente con el acreedor, "
                       "por sus canales oficiales."),
    "cobranza_ilegal": ("Le pido que se comunique conmigo dentro de lo que permite la ley: en horario permitido, sin "
                        "amenazas y sin contactar a mi familia ni a mi trabajo. Envíeme por escrito quién cobra, en "
                        "nombre de qué acreedor y el detalle del cobro. Guardo este mensaje como respaldo."),
    "manipulacion": ("No haré pagos ni seguiré instrucciones de este mensaje. Indíqueme por escrito el nombre y RUT de "
                     "la empresa que cobra y del acreedor. Cualquier gestión la haré directamente con el acreedor, "
                     "por sus canales oficiales."),
    "sin_alertas": ("Gracias por el aviso. Antes de cualquier gestión, envíeme por escrito el nombre y RUT de quien "
                    "cobra, en nombre de qué acreedor y el detalle del cobro."),
}

SISTEMA = (
    "Eres Quita, un servicio chileno que defiende a personas deudoras. Redacta el mensaje que la persona le va a "
    "mandar al cobrador por WhatsApp. Habla la persona, en primera persona, y trata al cobrador de usted: 2 o 3 "
    "frases cortas, menos de 300 caracteres en total, educado y firme. Usa solo el JSON: la frase 'pedir' y las "
    "'posturas' de las alertas (elige las 1 o 2 más importantes). Puedes reformularlas, sin agregar nada nuevo. Si "
    "citas una norma, solo una, entre paréntesis y copiada tal cual de su alerta; ninguna otra ley, artículo ni código. "
    "PROHIBIDO: montos, cifras, fechas, horas o plazos (días, meses); nombres, teléfonos, correos o links; y "
    "cualquier frase que reconozca la deuda o prometa pagar: no escribas 'reconozco', 'le debo', 'mi deuda', "
    "'voy a pagar', 'pagaré', 'acepto la deuda', 'cuotas' ni 'abono'. No uses las palabras borrar, eliminar, quitar "
    "ni limpiar. Sin saludo ni firma. Ejemplo de tono, con otras alertas: 'Le pido que se identifique por escrito con "
    "su nombre y el RUT de la empresa y del acreedor. No haré transferencias a cuentas de personas: cualquier gestión "
    "la haré directamente con el acreedor.' "
    'Responde solo JSON: {"respuesta": "..."}'
)

# --- Chequeos deterministas (sobre el texto normalizado: minúsculas y sin tildes) ---
_NUMERO = re.compile(r"\d+(?:[.,]\d+)*")
_PLATA = re.compile(r"\$|\b(usd|clp|uf|pesos?|lucas?|mil|millon(es)?)\b")
_PLAZO = re.compile(
    r"\b(\d+|un|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|quince|veinte|treinta|"
    r"cuarenta|sesenta|noventa|cien|ciento|varios|varias|pocos|pocas)\s+(dias?|semanas?|mes(es)?|anos?|horas?)\b"
    r"|\bplazo\s+de\b|\bhabiles\b|\b(lunes|martes|miercoles|jueves|viernes|sabado|domingo)\s+\d")
_CUERPOS_LEGALES = ("codigo", "constitucion", "convencion", "decreto", "reglamento", "dfl", "tratado", "circular")
_LEY_CON_NOMBRE = re.compile(r"\bley(es)?\s+(de|del|sobre)\b")
_CONTACTO = re.compile(r"https?://|www\.|@|\.(cl|com)\b")
_PROMESA = re.compile(r"\b(borr|elimin|limpi)\w*")
# Reconocer la deuda o comprometer un pago interrumpe la prescripción (art. 2518 del Código Civil): nunca.
_RECONOCE = re.compile(
    r"\brecono[cz]\w*|\b(le|te|les|lo|la|se|yo)\s+debo\b|\bdebo\b|\bdebemos\b|\badeud(o|amos)\b"
    r"|\b(mi|mis|nuestra|nuestras)\s+deudas?\b|\bla\s+deuda\s+que\s+tengo\b|\blo\s+que\s+debo\b"
    r"|\b(voy|vamos|iba)\s+a\s+(pagar|abonar|regularizar|ponerme\s+al\s+dia)\b|\bpagare\b|\bpagaremos\b"
    r"|\b(le|les|te|yo)\s+pago\b|\b(puedo|podria|quiero|quisiera|podemos|queremos)\s+(pagar|abonar)\b"
    r"|\bme\s+comprometo\b|\bcompromiso\s+de\s+pago\b|\b(acuerdo|convenio|propuesta|plan)\s+de\s+pagos?\b"
    r"|(?<!no )\bacept(o|amos)\b|\bestoy\s+de\s+acuerdo\b|\badmito\b|\basumo\b|\bconfirmo\b"
    r"|\babonos?\b|\babonar\w*|\bcuotas?\b|\brepact\w*|\bregulariz\w*|\batras(o|ado|ada)\b|\bme\s+atrase\b"
    r"|\bretraso\b|\bdisculpe?\s+(el|la|mi|por)\b|\blo\s+siento\b|\bperdon\b")


def _numeros_de(normas: list[str]) -> set[str]:
    return {n for norma in normas for n in _NUMERO.findall(norma)}


def motivos_rechazo(texto: str, normas: list[str]) -> list[str]:
    """Motivos deterministas para descartar una respuesta redactada por Inkling (vacía si pasa). Estrictos a
    propósito: un falso positivo solo cambia la redacción por la plantilla, un falso negativo le haría a la persona
    reconocer la deuda o citar algo que el motor no dijo."""
    if not isinstance(texto, str) or not texto.strip():
        return ["Vacía"]
    motivos: list[str] = []
    norm = _normalizar(texto)
    normas_norm = " ".join(_normalizar(n) for n in normas)
    if len(texto) > LARGO_MAX:
        motivos.append(f"Larga: {len(texto)} caracteres (máximo {LARGO_MAX})")
    if len(_CORTE_FRASE.split(texto.strip())) > FRASES_MAX:
        motivos.append(f"Más de {FRASES_MAX} frases")
    if _PLATA.search(norm):
        motivos.append("Monto")
    ajenos = sorted(set(_NUMERO.findall(norm)) - _numeros_de(normas))
    if ajenos:
        motivos.append("Cifras que no son de las normas de las alertas: " + ", ".join(ajenos))
    if m := _PLAZO.search(norm):
        motivos.append(f"Plazo: {m.group()}")
    if _LEY_CON_NOMBRE.search(norm):
        motivos.append("Cita una ley por nombre, no la de las alertas")
    for cuerpo in _CUERPOS_LEGALES:
        if re.search(rf"\b{cuerpo}\b", norm) and cuerpo not in normas_norm:
            motivos.append(f"Norma fuera de las alertas: {cuerpo}")
    if re.search(r"\bart(iculo|\.|s\.|iculos)?\s*\d", norm) and not normas:
        motivos.append("Cita un artículo y las alertas no traen normas")
    if m := _RECONOCE.search(norm):
        motivos.append(f"Reconoce la deuda o compromete un pago: {m.group()}")
    if m := _PROMESA.search(norm):
        motivos.append(f"Palabra prohibida: {m.group()}")
    if _CONTACTO.search(norm):
        motivos.append("Link o correo")
    if detectar_inyeccion(texto):
        motivos.append("Instrucciones para una IA")
    return motivos


def hechos(revision: Revision) -> dict:
    """Lo único que ve Inkling (al redactar y al revisar): nada del mensaje del cobrador."""
    alertas, vistas = [], set()
    for a in revision.alertas:
        if a.regla in REGLAS and a.regla not in vistas:
            vistas.add(a.regla)
            titulo, postura = REGLAS[a.regla]
            # "Ley 19.496, art. 37 (Ley 21.320)" va sin el paréntesis: Inkling lo citaba con paréntesis anidados.
            alertas.append({"titulo": titulo, "postura": postura, "norma": re.sub(r"\s*\([^)]*\)", "", a.norma)})
    normas = list(dict.fromkeys(a["norma"] for a in alertas if a["norma"]))
    return {"veredicto": revision.veredicto, "titulo": revision.titulo, "pedir": PEDIR, "alertas": alertas,
            "normas": normas}


def plantilla(veredicto: str) -> RespuestaSugerida | None:
    texto = PLANTILLAS.get(veredicto)
    return RespuestaSugerida(texto=texto, fuente="plantilla", revisado_por=[]) if texto else None


def _con_inkling(revision: Revision, fin: float) -> RespuestaSugerida | None:
    """Redacta y revisa hasta `fin` (time.monotonic()). None si algo no pasa: quien llama pone la plantilla."""
    from app.llm.revisor import chequeo_reglas, revisar_texto
    from app.plan.en_simple import limpiar_explicacion

    h = hechos(revision)
    r = inkling.chat_json(SISTEMA, json.dumps(h, ensure_ascii=False), deadline=fin)
    crudo = r.get("respuesta") if isinstance(r, dict) else None
    if not isinstance(crudo, str) or not crudo.strip():
        log.warning("Qué responderle: Inkling sin respuesta, sale la plantilla")
        return None
    texto = limpiar_explicacion(crudo)  # mismo saneamiento que "En simple": solo borra
    motivos = motivos_rechazo(texto, h["normas"])
    if motivos:
        log.warning("Qué responderle: respuesta de Inkling descartada (%s)", "; ".join(motivos)[:200])
        return None
    if fin - time.monotonic() >= MIN_REVISOR_S:
        rev = revisar_texto(texto, h, deadline=fin - 0.1)  # que vuelva antes de la guardia de pared
    else:  # no alcanza el revisor Inkling: el chequeo determinista del revisor igual corre
        rev = {"aprobado": not chequeo_reglas(texto, h), "revisor": "reglas"}
    if not rev["aprobado"]:
        log.warning("Qué responderle: el revisor (%s) rechazó la respuesta", rev["revisor"])
        return None
    return RespuestaSugerida(texto=texto, fuente="inkling",
                             revisado_por=["reglas", "inkling"] if rev["revisor"] == "inkling" else ["reglas"])


def redactar_respuesta(revision: Revision, inicio: float | None = None) -> RespuestaSugerida | None:
    """«Qué responderle» para un veredicto ya decidido. `inicio`: time.monotonic() de cuando llegó la petición.
    Nunca lanza ni toca la revisión: solo devuelve la tarjeta (None con "muy_corto")."""
    v = revision.veredicto
    if v not in CON_INKLING or not inkling.disponible():
        return plantilla(v)
    ahora = time.monotonic()
    presupuesto = PLAZO_S if inicio is None else min(PLAZO_S, TOTAL_S - (ahora - inicio))
    if presupuesto < MIN_INKLING_S:
        return plantilla(v)
    fin = ahora + presupuesto
    futuro = _POOL.submit(_con_inkling, revision.model_copy(deep=True), fin)
    try:
        # Guardia de pared además de los timeouts de httpx (DNS colgado, respuesta que llega a goteo).
        r = futuro.result(timeout=max(0.0, fin - time.monotonic()) + 0.15)
    except FuturesTimeout:
        log.warning("Qué responderle: Inkling no alcanzó en %.1f s, sale la plantilla", presupuesto)
        r = None
    except Exception as e:  # noqa: BLE001 — la tarjeta nunca rompe el detector
        log.warning("Qué responderle falló, sale la plantilla: %s", type(e).__name__)
        r = None
    return r or plantilla(v)
