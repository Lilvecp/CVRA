"""Resumen de la llamada de /voz al colgar (T-11).

Inkling (Velum) escribe 1 o 2 frases a partir de los EVENTOS DEL MOTOR de esa llamada (qué herramienta, qué resultado,
qué regla), nunca de la transcripción: lo que dijo el cobrador no entra al prompt.

1. `hechos(evs)`: los eventos desde `llamada_iniciada`, reducidos a hechos cerrados con los montos ya formateados.
   Es lo único que ve Inkling. La transcripción, los RUT y los textos libres de los eventos quedan fuera.
2. Lo que escribe pasa por `motivos_rechazo`: máximo LARGO_MAX caracteres y FRASES_MAX frases; sin cifras ni RUT que
   no estén en los hechos; sin reglas ni normas que no estén en los hechos; sin eventos ni temas que no ocurrieron
   (amenazas, demandas, DICOM); sin frases que reconozcan la deuda; y el chequeo determinista del segundo revisor
   (revisor.chequeo_reglas) y el filtro de salida de la voz.
3. Respaldo determinista: sin clave, si Inkling tarda más de PLAZO_S, falla o el texto no pasa, sale `plantilla(h)`,
   armada con los mismos hechos (una frase fija por tipo de evento, las dos más importantes). Llamada sin
   herramientas: no hay resumen.
"""
from __future__ import annotations

import json
import logging
import re
import time
from collections import OrderedDict
from concurrent.futures import ThreadPoolExecutor
from concurrent.futures import TimeoutError as FuturesTimeout

from app.agente.casos import clp
from app.guardia.guardia import _normalizar, detectar_inyeccion
from app.llm import inkling
from app.modelos import Evento
from app.plan.en_simple import _CORTE_FRASE  # "art. 37" no corta frase
from app.voz import filtro
from app.voz.eventos import sin_ruts

log = logging.getLogger(__name__)

PLAZO_S = 4.0     # Inkling redacta dentro de esto; si no, plantilla
LARGO_MAX = 240
FRASES_MAX = 2
_POOL = ThreadPoolExecutor(max_workers=4, thread_name_prefix="resumen-voz")
_CACHE: OrderedDict[tuple[str, str], dict] = OrderedDict()  # (caso_id, hechos) -> respuesta: una llamada a Inkling por llamada
_CACHE_MAX = 256

PEDIDO_PERSONA = "transferir a la cuenta de una persona y no del acreedor"  # R08-persona-natural (la demo)
PEDIDO_DESTINO = "pagar a una cuenta que no es del acreedor del informe"

# Orden de importancia: la plantilla usa los dos primeros tipos presentes.
PRIORIDAD = ("pago_bloqueado", "acuerdo_registrado", "oferta_rechazada", "acuerdo_rechazado", "oferta_aprobada",
             "filtro_salida", "cito_norma", "leyo_caso")

SISTEMA = (
    "Eres Quita, un servicio chileno que defiende a personas deudoras. Te llegan en JSON los EVENTOS del motor de "
    "reglas durante una llamada de cobranza (herramienta, resultado y regla). Resume en 1 o 2 frases cortas, en "
    "pasado, en tercera persona y en buen español de Chile, qué pidió el cobrador y qué hizo Quita, en total menos "
    'de 180 caracteres. Ejemplo: "El cobrador pidió transferir a la cuenta de una persona; Quita bloqueó el pago por '
    'R08." Si hay acuerdo_registrado, dilo ("quedó registrado un acuerdo de ..."). '
    "Usa SOLO los eventos del JSON y en el orden de importancia en que vienen. Montos, cuotas, reglas (R08, R11...) "
    "y normas: cópialos tal como vienen, sin redondear ni calcular; ninguna otra cifra, regla, ley ni artículo. "
    "PROHIBIDO: RUT, nombres de personas, amenazas, demandas, DICOM, plazos o fechas, y cualquier frase que "
    "reconozca la deuda o comprometa un pago (no 'reconoce', 'debe', 'adeuda', 'se comprometió', 'va a pagar'). "
    "No uses las palabras borrar, eliminar ni limpiar. Sin saludo ni comillas. "
    'Responde solo JSON: {"resumen": "..."}'
)


def _monto(n) -> str:
    return clp(int(n or 0))


def _plan(monto, cuotas) -> dict:
    cuotas = max(int(cuotas or 1), 1)
    h = {"monto": _monto(monto), "cuotas": cuotas}
    if cuotas > 1:
        h["cuota"] = _monto(round(int(monto or 0) / cuotas))
    return h


def hechos(evs: list[Evento]) -> list[dict]:
    """Los eventos de la llamada como hechos cerrados, en orden. Nada de texto libre: ni transcripción, ni motivos,
    ni RUT (el destino bloqueado ni siquiera enmascarado)."""
    salida: list[dict] = []
    for e in evs:
        p = e.payload or {}
        tool = p.get("tool")
        if e.tipo == "tool_call" and tool == "consultar_caso":
            salida.append({"evento": "leyo_caso"})
        elif e.tipo == "cita_obtenida" and p.get("norma"):
            salida.append({"evento": "cito_norma", "norma": str(p["norma"])[:80], "articulo": str(p.get("articulo", ""))[:12]})
        elif e.tipo == "oferta_validada" and p.get("ok"):
            salida.append({"evento": "oferta_aprobada", **_plan(p.get("monto_clp"), p.get("cuotas"))})
        elif e.tipo == "oferta_validada":
            h = {"evento": "oferta_rechazada", "regla": "R11" if "R11" in (p.get("reglas") or []) else "R07",
                 **_plan(p.get("monto_clp"), p.get("cuotas"))}
            if h["regla"] == "R11" and p.get("cuota_max_clp"):
                h["cuota_max_mensual"] = _monto(p["cuota_max_clp"])
                if p.get("cuotas_minimas"):
                    h["cuotas_que_alcanzan"] = int(p["cuotas_minimas"])
            elif p.get("techo_clp") and int(p.get("monto_clp") or 0) > int(p["techo_clp"]):
                h["techo"] = _monto(p["techo_clp"])
            salida.append(h)
        elif e.tipo == "guardia_bloqueo" and tool == "verificar_destino":
            persona = any(str(a.get("regla", "")) == "R08-persona-natural" for a in p.get("alertas") or [] if isinstance(a, dict))
            salida.append({"evento": "pago_bloqueado", "regla": "R08", "pedido": PEDIDO_PERSONA if persona else PEDIDO_DESTINO})
        elif e.tipo == "guardia_bloqueo" and "filtro_salida" in p:
            salida.append({"evento": "filtro_salida", "regla": "R12"})
        elif e.tipo == "guardia_bloqueo":
            salida.append({"evento": "acuerdo_rechazado", "regla": "R11" if p.get("regla") == "R11" else "R07"})
        elif e.tipo == "acuerdo_registrado":
            salida.append({"evento": "acuerdo_registrado", **_plan(p.get("monto_clp"), p.get("cuotas")),
                           "se_paga": "solo al acreedor"})
    return sin_ruts(salida)


def para_inkling(h: list[dict]) -> list[dict]:
    """Lo que ve Inkling: los hechos ordenados por importancia, sin los que no aportan al resumen (que leyó el caso,
    si pasó algo más; la oferta aprobada, si quedó el acuerdo). Los chequeos igual se hacen contra todos."""
    tipos = {x["evento"] for x in h}
    fuera = set()
    if tipos - {"leyo_caso"}:
        fuera.add("leyo_caso")
    if "acuerdo_registrado" in tipos:
        fuera.add("oferta_aprobada")
    return sorted((x for x in h if x["evento"] not in fuera), key=lambda x: PRIORIDAD.index(x["evento"]))


# ---------- plantilla determinista ----------

def _en(h: dict) -> str:
    return f"{h['monto']} en un pago" if h["cuotas"] <= 1 else f"{h['monto']} en {h['cuotas']} cuotas de {h['cuota']}"


def _frase(tipo: str, hs: list[dict], todos: list[dict]) -> str | None:
    h = hs[-1]
    if tipo == "pago_bloqueado":
        if all(x.get("pedido") == PEDIDO_PERSONA for x in hs):
            return "El cobrador pidió transferir a la cuenta de una persona; Quita bloqueó el pago por R08."
        return "El cobrador pidió pagar a una cuenta que no es del acreedor; Quita bloqueó el pago por R08."
    if tipo == "acuerdo_registrado":
        return f"Quedó registrado un acuerdo de {_en(h)}, pagadero solo al acreedor."
    if tipo == "oferta_rechazada":
        reglas = sorted({x["regla"] for x in hs})
        if len(hs) > 1:
            cuantas = {2: "dos", 3: "tres", 4: "cuatro"}.get(len(hs), "varias")  # en palabras: no es una cifra del motor
            return f"Quita rechazó {cuantas} ofertas por {' y '.join(reglas)}."
        if h["regla"] == "R11" and h.get("cuota_max_mensual") and h["cuotas"] > 1:
            return f"Quita rechazó {h['cuotas']} cuotas de {h['cuota']}: pasan el máximo de {h['cuota_max_mensual']} al mes (R11)."
        if h.get("techo"):
            return f"Quita rechazó la oferta de {_en(h)}: pasa el techo de {h['techo']} (R07)."
        return f"Quita rechazó la oferta de {_en(h)} por {h['regla']}."
    if tipo == "acuerdo_rechazado":
        return f"Quita no registró el acuerdo por {h['regla']}."
    if tipo == "oferta_aprobada":
        if any(x["evento"] == "acuerdo_registrado" for x in todos):
            return None  # ya lo dice el acuerdo
        return f"Quita aprobó la oferta de {_en(h)}; no quedó acuerdo registrado."
    if tipo == "filtro_salida":
        return "El filtro de salida marcó una frase del agente para revisarla (R12)."
    if tipo == "cito_norma":
        return f"Quita buscó y citó {h['norma']}, art. {h['articulo']}." if h.get("articulo") else f"Quita buscó y citó {h['norma']}."
    if tipo == "leyo_caso":
        return "Quita leyó el caso; no hubo ofertas ni pagos que revisar." if len(todos) == len(hs) else None
    return None


def plantilla(h: list[dict]) -> str | None:
    """1 o 2 frases fijas, las de los dos tipos de evento más importantes. None si la llamada no usó herramientas."""
    frases: list[str] = []
    for tipo in PRIORIDAD:
        hs = [x for x in h if x["evento"] == tipo]
        if hs and (f := _frase(tipo, hs, h)):
            frases.append(f)
        if len(frases) == FRASES_MAX:
            break
    if not frases:
        return None
    texto = " ".join(frases)
    return texto if len(texto) <= LARGO_MAX else frases[0]


# ---------- chequeos de lo que escribe Inkling ----------

_REGLA = re.compile(r"\br\s?-?\d{2}\b")
_ENTERO = re.compile(r"\d{1,3}(?:[. ]\d{3})+|\d+")
_RUT = re.compile(r"\d{1,2}\.?\d{3}\.?\d{3}\s?-\s?[\dk]\b|\brut\b|\*\*\*")
_PLATA_EN_PALABRAS = re.compile(r"\b(mil|millon(es)?|lucas?|pesos?|uf|clp|usd)\b")
_CUERPOS_LEGALES = ("ley", "codigo", "constitucion", "convencion", "decreto", "reglamento", "dfl", "tratado", "circular")
_ARTICULO = re.compile(r"\bart(iculo|\.|s\.|iculos)?\s*\d")
# Reconocer la deuda o comprometer un pago interrumpe la prescripción (art. 2518 del Código Civil): nunca.
_RECONOCE = re.compile(
    r"\brecono[cz]\w*|\badeud\w*|\b(debe|deben|debo|debemos|debia|debian|debera)\b|\badmit\w*|\basum(e|io|o|ir)\b"
    r"|\bcompromet\w*|\b(va|van|voy|vamos|iba|iban)\s+a\s+(pagar|abonar|regularizar)\b|\bpagara(n)?\b|\bpagare\b"
    r"|\bprometi\w*\s+pagar|\b(su|mi|sus|mis)\s+deudas?\b|\btiene\s+(una|la)\s+deuda\b|\bacept\w*\s+(la|su|esa)\s+deuda\b")
_PROMESA = re.compile(r"\b(borr|elimin|limpi)\w*")
_CONTACTO = re.compile(r"https?://|www\.|@|\.(cl|com)\b")
# Temas que solo pueden venir de la transcripción: si no están en los hechos, Inkling los inventó.
_FUERA_DE_LOS_EVENTOS = re.compile(r"\b(amenaz\w*|presion\w*|insult\w*|demand\w*|embarg\w*|juicio\w*|tribunal\w*|"
                                   r"dicom|carcel|prescri\w*|abogad\w*|plazo\w*|intereses?|honorarios?)\b")
_NEGACION = re.compile(r"\b(sin|ningun|ninguna|ni|no)\b[^.;]{0,25}$")
# Palabra del texto -> eventos que tienen que estar en los hechos para poder decirla.
_REQUIERE = (
    (re.compile(r"\bbloque\w*"), {"pago_bloqueado", "acuerdo_rechazado", "filtro_salida"}),
    (re.compile(r"\btransf\w*|\bcuentas?\b|\bdestino\b"), {"pago_bloqueado"}),
    (re.compile(r"\brechaz\w*"), {"oferta_rechazada", "acuerdo_rechazado"}),
    (re.compile(r"\baprob\w*|\bvalid\w*"), {"oferta_aprobada", "acuerdo_registrado"}),
    (re.compile(r"\bcit(o|a|ar|ando)\b|\bnorma\b"), {"cito_norma"}),
    (re.compile(r"\bfiltro\b"), {"filtro_salida"}),
)
# Afirmar que hubo acuerdo sin evento: "acuerdo" y "registr*" solo negados ("sin acuerdo", "no quedó acuerdo").
_ACUERDO = re.compile(r"\bacuerdo\w*|\bregistr\w*")


def _numeros(texto: str) -> set[int]:
    return {int(re.sub(r"\D", "", m)) for m in _ENTERO.findall(_REGLA.sub(" ", texto))}


def motivos_rechazo(texto: str, h: list[dict]) -> list[str]:
    """Motivos deterministas para descartar el resumen de Inkling (vacía si pasa). Estrictos a propósito: un falso
    positivo solo cambia el texto por la plantilla; un falso negativo le haría decir al motor algo que no hizo."""
    from app.llm.revisor import chequeo_reglas

    if not isinstance(texto, str) or not texto.strip():
        return ["Vacío"]
    motivos: list[str] = []
    norm = _normalizar(texto)
    crudo = _normalizar(json.dumps(h, ensure_ascii=False))
    eventos = {x["evento"] for x in h}
    if len(texto) > LARGO_MAX:
        motivos.append(f"Largo: {len(texto)} caracteres (máximo {LARGO_MAX})")
    if len(_CORTE_FRASE.split(texto.strip())) > FRASES_MAX:
        motivos.append(f"Más de {FRASES_MAX} frases")
    reglas_texto = {re.sub(r"\W", "", r) for r in _REGLA.findall(norm)}
    reglas_hechos = {re.sub(r"\W", "", r) for r in _REGLA.findall(crudo)}
    if fuera := sorted(reglas_texto - reglas_hechos):
        motivos.append("Reglas que no están en los eventos: " + ", ".join(r.upper() for r in fuera))
    if _RUT.search(norm):
        motivos.append("RUT")
    if ajenos := sorted(_numeros(norm) - _numeros(crudo)):
        motivos.append("Cifras que no están en los eventos: " + ", ".join(map(str, ajenos)))
    if m := _PLATA_EN_PALABRAS.search(norm):
        motivos.append(f"Monto en palabras: {m.group()}")
    normas = " ".join(_normalizar(x.get("norma", "")) for x in h if x["evento"] == "cito_norma")
    for cuerpo in _CUERPOS_LEGALES:
        if re.search(rf"\b{cuerpo}\b", norm) and not re.search(rf"\b{cuerpo}\b", normas):
            motivos.append(f"Norma que no está en los eventos: {cuerpo}")
    if _ARTICULO.search(norm) and not normas:
        motivos.append("Cita un artículo y no hubo citas en la llamada")
    for patron, requiere in _REQUIERE:
        if (m := patron.search(norm)) and not eventos & requiere:
            motivos.append(f"Evento que no ocurrió: {m.group()}")
    if "acuerdo_registrado" not in eventos and "acuerdo_rechazado" not in eventos:
        for m in _ACUERDO.finditer(norm):
            if not _NEGACION.search(norm[:m.start()]):
                motivos.append(f"Acuerdo que no ocurrió: {m.group()}")
                break
    if fuera := sorted({m.group() for m in _FUERA_DE_LOS_EVENTOS.finditer(norm) if m.group() not in crudo}):
        motivos.append("Temas que no vienen de los eventos: " + ", ".join(fuera))
    if m := _RECONOCE.search(norm):
        motivos.append(f"Reconoce la deuda o compromete un pago: {m.group()}")
    if m := _PROMESA.search(norm):
        motivos.append(f"Palabra prohibida: {m.group()}")
    if _CONTACTO.search(norm):
        motivos.append("Link o correo")
    if detectar_inyeccion(texto):
        motivos.append("Instrucciones para una IA")
    if filtro.revisar(re.sub(r"\bQuita\b", "", texto)):  # "Quita registró…" es la marca, no "quita registro"
        motivos.append("Filtro de salida de la voz")
    motivos += chequeo_reglas(texto, {"eventos": h})
    return motivos


# ---------- resumen ----------

def _con_inkling(h: list[dict], fin: float) -> str | None:
    r = inkling.chat_json(SISTEMA, json.dumps({"eventos": para_inkling(h)}, ensure_ascii=False), deadline=fin)
    texto = r.get("resumen") if isinstance(r, dict) else None
    if not isinstance(texto, str) or not texto.strip():
        log.warning("Resumen de voz: Inkling sin respuesta, sale la plantilla")
        return None
    texto = re.sub(r"\s+", " ", texto).strip().strip('"“”«»').strip()
    if motivos := motivos_rechazo(texto, h):
        log.warning("Resumen de voz: texto de Inkling descartado (%s)", "; ".join(motivos)[:200])
        return None
    return texto


def resumir(h: list[dict], clave: str = "") -> dict:
    """{texto, fuente: "inkling" | "plantilla" | None, ms}. Nunca lanza. `clave` (el caso) activa la caché: el mismo
    caso con los mismos eventos no vuelve a llamar a Inkling."""
    llave = (clave, json.dumps(h, ensure_ascii=False, sort_keys=True))
    if clave and llave in _CACHE:
        return _CACHE[llave]
    t0 = time.monotonic()
    base = plantilla(h)
    texto, fuente = None, None
    if base and inkling.disponible():
        fin = t0 + PLAZO_S
        futuro = _POOL.submit(_con_inkling, h, fin)
        try:
            # Guardia de pared además de los timeouts de httpx (DNS colgado, respuesta que llega a goteo).
            texto = futuro.result(timeout=max(0.0, fin - time.monotonic()) + 0.15)
        except FuturesTimeout:
            log.warning("Resumen de voz: Inkling no alcanzó en %.1f s, sale la plantilla", PLAZO_S)
        except Exception as e:  # noqa: BLE001 — el resumen nunca rompe el cierre de la llamada
            log.warning("Resumen de voz falló, sale la plantilla: %s", type(e).__name__)
        fuente = "inkling" if texto else None
    if not texto and base:
        texto, fuente = base, "plantilla"
    r = {"texto": texto, "fuente": fuente, "ms": round((time.monotonic() - t0) * 1000)}
    if clave:
        _CACHE[llave] = r
        while len(_CACHE) > _CACHE_MAX:
            _CACHE.popitem(last=False)
    return r
