"""Arma los datos de cada plantilla (plantillas/*.html) desde el caso y los renderiza a HTML/PDF.

Reglas que no se rompen:
- Los hechos (montos, fechas, artículos) salen del motor de reglas y de Croma, nunca del LLM.
- Mistral Large solo reescribe la prosa de los hallazgos del reclamo; si su texto dice "prescrita"
  sin "posiblemente" o agrega cifras que no venían, se descarta y queda el texto determinista.
"""
import json
import re
import threading
from datetime import date
from pathlib import Path

from jinja2 import ChoiceLoader, Environment, FileSystemLoader, StrictUndefined

from app.agente.casos import Caso, clp
from app.agente.mistral import chat_json
from app.agente.reglas_adapter import UF_CLP, tope_gastos
from app.config import PLANTILLAS_DIR, env, modo_demo
from app.croma import cliente as croma

# Plantillas propias del agente (borrador de demanda) + las compartidas de plantillas/ (base, macros, cartas).
PLANTILLAS_AGENTE = Path(__file__).parent / "plantillas"
_env = Environment(loader=ChoiceLoader([FileSystemLoader(PLANTILLAS_AGENTE), FileSystemLoader(PLANTILLAS_DIR)]),
                   undefined=StrictUndefined, autoescape=True)

MARCA = {"nombre": "Quita", "bajada": "La ley, de tu lado"}  # docs/marca.md
# Pivote B2C (docs/embudo.md): Quita trabaja para la persona. Los documentos de etapa 3 (demanda)
# los firma un abogado verificado al que se deriva el caso; mientras no se asigna, queda el marcador.
# Correo de contacto de Quita: QUITA_EMAIL_CONTACTO. Sin él los documentos no muestran ningún marcador
# "[correo…]": la respuesta llega por el mismo medio por el que se envió (D82).
ESTUDIO = {"nombre": "Quita", "abogado": "Equipo Quita",
           "email": env("QUITA_EMAIL_CONTACTO") or "", "direccion": "Santiago, Chile"}
ABOGADO_VERIFICADO = {"nombre": "[Abogado verificado por asignar]", "abogado": "[Abogado verificado por asignar]",
                      "email": "[correo del abogado]", "direccion": "[domicilio del abogado]"}
TIPOS = {"pagare": "Pagaré", "tarjeta": "Tarjeta de crédito", "credito_consumo": "Crédito de consumo", "otro": "Otro"}
TITULOS = {
    "R02": "Gastos de cobranza sobre el tope legal",
    "R03": "Gastos de cobranza cobrados antes de los 20 días de atraso",
    "R04": "Llamadas de cobranza sobre la frecuencia permitida",
    "R05": "Contacto de cobranza fuera del horario permitido",
    "R09": "Intereses sobre la tasa máxima convencional",
}


def _numero_operacion(d) -> str:
    """N° de operación real si el OCR lo trae. El id interno (deu_01, dic_02) nunca va a un tercero."""
    return str(getattr(d, "numero_operacion", "") or getattr(d, "operacion", "") or "")


def _de_tipo(d) -> str:
    return "" if d.tipo == "otro" else f" de {TIPOS.get(d.tipo, d.tipo).lower()}"


def _operacion(d) -> str:
    return _numero_operacion(d) or "[n° de operación]"


def _dmy(iso: str) -> str:
    return date.fromisoformat(iso).strftime("%d-%m-%Y")


def _tiempo(desde_iso: str, hoy: date) -> str:
    d = date.fromisoformat(desde_iso)
    meses = (hoy.year - d.year) * 12 + hoy.month - d.month - (hoy.day < d.day)
    anios, resto = divmod(max(meses, 0), 12)
    partes = []
    if anios:
        partes.append(f"{anios} año{'s' if anios > 1 else ''}")
    if resto:
        partes.append(f"{resto} mes{'es' if resto > 1 else ''}")
    return " y ".join(partes) or "menos de 1 mes"


def _comun(caso: Caso, hoy: date) -> dict:
    return {
        "marca": MARCA,
        "estudio": ESTUDIO,
        "cliente": {"nombre": caso.usuario.nombre, "rut": caso.usuario.rut, "fecha_mandato": hoy.strftime("%d-%m-%Y")},
        "documento": {"ciudad": "Santiago", "fecha": hoy.strftime("%d-%m-%Y"), "trace_id": caso.trace_id},
        "caso": {"id": caso.id},
    }


def es_literal(c) -> bool:
    """Croma no tiene todo (p. ej. Código Civil, Ley 18.092): esas citas son solo referencia, no texto legal."""
    d = c.model_dump() if hasattr(c, "model_dump") else dict(c)
    return bool(d.get("texto")) and not str(d.get("fuente", "")).startswith("Referencia")


def _citas(citas: list) -> list[dict]:
    return [_cita_dict(c) for c in citas if es_literal(c)]


def _cita_dict(c) -> dict:
    d = c.model_dump() if hasattr(c, "model_dump") else dict(c)
    return {k: d.get(k, "") for k in ("norma", "articulo", "rol", "texto", "fuente", "fecha_consulta", "url")}


# ---------- datos por plantilla ----------

def datos_carta_prescripcion(caso: Caso, deuda_id: str, citas: list, hoy: date | None = None) -> dict:
    hoy = hoy or date.today()
    d = caso.deuda(deuda_id)
    fuente = f"Informe Conoce tu Deuda de la CMF, página {d.fuente.pagina}" if d.fuente else "Informe Conoce tu Deuda de la CMF"
    return {**_comun(caso, hoy),
            "deuda": {"acreedor": d.acreedor, "cobrador": d.cobrador or d.acreedor, "tipo": TIPOS.get(d.tipo, d.tipo),
                      "operacion": _operacion(d), "monto_cobrado": clp(d.monto_capital_clp + d.gastos_cobranza_cobrados_clp),
                      "fecha_vencimiento": _dmy(d.fecha_vencimiento),
                      "tiempo_transcurrido": _tiempo(d.fecha_vencimiento, hoy), "fuente": fuente},
            "citas": _citas(citas)}


def _meses(desde_iso: str, hoy: date) -> int:
    d = date.fromisoformat(desde_iso)
    return (hoy.year - d.year) * 12 + hoy.month - d.month - (hoy.day < d.day)


# Jurisprudencia de la demanda: fallos reales de la Corte Suprema (PJUD vía Croma) sobre prescripción de pagarés.
# Consulta fija y sin datos de la persona: queda en la caché de disco (backend/cache/croma) y la demo corre sin red.
CONSULTA_FALLOS_PAGARE = "prescripción acción cambiaria pagaré artículo 98 Ley 18.092"
_LIMITE_FALLOS_PAGARE = 20
_EXCLUIR_FALLOS = ("fisco de chile", "crédito con aval del estado", "tesorería general")  # CAE: régimen aparte


def _puntaje_fallo_pagare(f: dict) -> int:
    normas = " ".join(f.get("cited_norms") or []).upper()
    descriptores = " ".join(f.get("descriptors") or []).lower()
    extracto = (f.get("excerpt") or "").lower()
    puntos = 5 if "LEY 18092 ART. 98" in normas else 0
    puntos += 2 if "prescripci" in descriptores else 0
    puntos += 2 if "pagar" in extracto or "pagar" in descriptores else 0
    puntos += 1 if "cómputo del plazo" in descriptores or "plazo de prescripción" in descriptores else 0
    puntos -= 1 if "REEMPLAZO" in (f.get("outcome") or "").upper() else 0  # mejor el fallo de casación que la explica
    return puntos


def _extracto(texto: str, largo: int = 420) -> str:
    plano = " ".join((texto or "").split())
    # Fuera el encabezado de fecha y fórmulas ("Santiago, ... VISTOS Y TENIENDO PRESENTE: Primero:").
    plano = re.sub(r"^Santiago,[^.]*\.\s*", "", plano)
    plano = re.sub(r"^(VISTOS?(\s+Y\s+TENIENDO\s+PRESENTE)?\s*:?\s*)", "", plano, flags=re.I)
    plano = re.sub(r"^(Primero|1\s*°\s*\.?-?)\s*:?\s*", "", plano, flags=re.I).rstrip(". ")
    if len(plano) <= largo:
        return plano + "…" if (texto or "").rstrip().endswith("...") else plano + "."
    return plano[:largo].rsplit(" ", 1)[0].rstrip(",;:") + "…"


def jurisprudencia_prescripcion_pagare(maximo: int = 3) -> list[dict]:
    """1 a 3 fallos de la Corte Suprema sobre prescripción de pagarés (art. 98 Ley 18.092), desde Croma.

    Sin Croma ni caché devuelve [] y la plantilla omite el bloque: nunca se inventa un rol.
    """
    if modo_demo("CROMA_API_KEY") and not croma._ruta_cache(croma.RUTA_FALLOS, CONSULTA_FALLOS_PAGARE,
                                                             _LIMITE_FALLOS_PAGARE).exists():
        return []
    try:
        resultados = croma._post(croma.RUTA_FALLOS, CONSULTA_FALLOS_PAGARE, _LIMITE_FALLOS_PAGARE)
    except Exception:  # red caída, clave inválida o respuesta rara: el bloque se omite
        return []
    candidatos = []
    for f in resultados:
        texto = " ".join([f.get("case_title") or "", " ".join(f.get("descriptors") or []), f.get("excerpt") or ""]).lower()
        if not f.get("case_number") or not f.get("excerpt") or (f.get("court") or "Corte Suprema") != "Corte Suprema":
            continue
        if any(x in texto for x in _EXCLUIR_FALLOS):
            continue
        if "pagar" not in texto or "prescripci" not in texto:
            continue
        candidatos.append(f)
    candidatos.sort(key=lambda f: (_puntaje_fallo_pagare(f), f.get("ruling_date") or ""), reverse=True)
    fallos, roles = [], set()
    for f in candidatos:
        if f["case_number"] in roles or _puntaje_fallo_pagare(f) < 3:
            continue
        roles.add(f["case_number"])
        fecha = f.get("ruling_date") or ""
        try:
            fecha = date.fromisoformat(fecha).strftime("%d-%m-%Y") if fecha else ""
        except ValueError:
            pass
        sala = (f.get("chamber") or "").split(",")[0].strip().capitalize()
        fallos.append({
            "rol": f["case_number"],
            "fecha": fecha,
            "tribunal": "Corte Suprema" + (f", {sala} Sala" if sala else ""),
            "caratula": f.get("case_title") or "Carátula anonimizada",
            "recurso": " ".join((f.get("appeal_type") or "").replace("(CIVIL)", "").split()).capitalize(),
            "resultado": (f.get("outcome") or "").capitalize(),
            "extracto": _extracto(f.get("excerpt") or ""),
            "fuente": "PJUD vía Croma",
            "fecha_consulta": date.today().strftime("%d-%m-%Y"),
            "url": f.get("document_url") or "",
        })
        if len(fallos) == maximo:
            break
    return fallos


def datos_demanda_prescripcion(caso: Caso, deuda_id: str, citas: list, hoy: date | None = None) -> dict:
    """Borrador de demanda declarativa de prescripción: el abogado alega la prescripción en juicio, no por carta.

    Solo pide declarar prescritas las acciones cuyo plazo ya corrió. Lo dudoso va al recuadro "Revisar".
    """
    hoy = hoy or date.today()
    d = caso.deuda(deuda_id)
    meses = _meses(d.fecha_vencimiento, hoy)
    es_pagare = d.tipo == "pagare"
    peticiones, revision = [], []
    if es_pagare and meses >= 12:
        peticiones.append(f"Que se encuentra prescrita la acción cambiaria derivada del pagaré operación {_operacion(d)}, "
                          f"suscrito a favor de {d.acreedor} (art. 98 de la Ley 18.092).")
    if meses >= 36:
        peticiones.append("Que se encuentra prescrita la acción ejecutiva para el cobro de la obligación (art. 2515 del Código Civil).")
    if meses >= 60:
        peticiones.append("Que se encuentra prescrita la acción ordinaria para el cobro de la obligación (art. 2515 del Código Civil).")
        peticiones.append("Que, en consecuencia, la obligación se encuentra extinguida respecto del demandante.")
    else:
        revision.append(f"Han pasado {_tiempo(d.fecha_vencimiento, hoy)} desde el vencimiento: la acción ordinaria o causal "
                        "del crédito podría subsistir (5 años, art. 2515 CC). La demanda solo pide declarar la prescripción de las acciones cuyo plazo ya venció.")
    reconocimientos = [f"{_dmy(r.fecha)} por {r.medio}" for r in d.reconocimientos if r.fecha > d.fecha_vencimiento]
    reconocimientos += [f"{_dmy(c.fecha)} por {c.medio}" for c in caso.contactos
                        if c.deuda_id == d.id and getattr(c, "reconoce_deuda", False)]
    hay_reconocimiento = bool(reconocimientos) or any(h["regla"] == "R01b" for h in caso.hallazgos_de(d.id))
    if hay_reconocimiento:
        revision.append("Hay un posible reconocimiento de la deuda posterior al vencimiento ("
                        + (", ".join(reconocimientos) or "ver hallazgo R01b")
                        + "): puede haber interrumpido la prescripción (art. 2518 CC). Confirmar antes de demandar.")
    revision.append("Completar representante legal y domicilio del demandado, y definir procedimiento y tribunal competente.")
    fuente = f"página {d.fuente.pagina}" if d.fuente else "sin página"
    return {**_comun(caso, hoy), "estudio": ABOGADO_VERIFICADO,
            "deuda": {"acreedor": d.acreedor, "rut_acreedor": d.rut_acreedor, "cobrador": d.cobrador,
                      "tipo_articulo": "un pagaré" if es_pagare else f"un {TIPOS.get(d.tipo, d.tipo).lower()}",
                      "es_pagare": es_pagare, "operacion": _operacion(d), "hay_reconocimiento": hay_reconocimiento,
                      "monto_cobrado": clp(d.monto_capital_clp + d.gastos_cobranza_cobrados_clp),
                      "fecha_vencimiento": _dmy(d.fecha_vencimiento), "tiempo_transcurrido": _tiempo(d.fecha_vencimiento, hoy),
                      "fuente": fuente},
            "demanda": {"procedimiento": "por definir (ordinario o sumario)", "tribunal_nota": "[verificar competencia]",
                        "peticiones": peticiones},
            "revision": revision,
            "citas": _citas(citas),
            "jurisprudencia": jurisprudencia_prescripcion_pagare() if es_pagare else [],
            "adjuntos": ["Informe Conoce tu Deuda de la CMF", "Copia del pagaré o documento de la deuda, si se dispone",
                         "Mandato judicial"]}


def datos_propuesta_repactacion(caso: Caso, deuda_id: str, propuesta: dict, condiciones: list[str],
                                hoy: date | None = None) -> dict:
    """Propuesta de repactación (etapa 1) al acreedor, a nombre de la persona y enviada por Quita.

    propuesta: {"monto_clp", "cuotas", "cuota_clp", "dias_mora", "mora_max"}. Ya validada con validar_oferta.
    """
    hoy = hoy or date.today()
    d = caso.deuda(deuda_id)
    fuente = ("Informe DICOM" if getattr(d, "origen", "cmf") == "dicom" else "Informe Conoce tu Deuda de la CMF")
    if d.fuente:
        fuente += f", página {d.fuente.pagina}"
    comun = _comun(caso, hoy)
    # Lo lee el acreedor: sin nombre real, "en representación de su cliente" y la firma queda para completar.
    # Solo aquí: en el poder simple el nombre es el del mandante y "su cliente" no corresponde.
    representado = nombre_en_representacion(caso.usuario.nombre)
    comun["cliente"] = {**comun["cliente"], "nombre": representado,
                        "firma": CLIENTE_VACIO if representado == "su cliente" else representado}
    return {**comun,
            "deuda": {"acreedor": d.acreedor, "rut_acreedor": d.rut_acreedor, "tipo": TIPOS.get(d.tipo, d.tipo),
                      "operacion": _operacion(d), "capital": clp(d.monto_capital_clp),
                      "dias_mora": str(propuesta["dias_mora"]), "fuente": fuente},
            "propuesta": {"total": clp(propuesta["monto_clp"]), "cuotas": propuesta["cuotas"],
                          "cuotas_texto": "un solo pago" if propuesta["cuotas"] == 1 else f"{propuesta['cuotas']} cuotas mensuales",
                          "cuota": clp(propuesta["cuota_clp"]), "mora_max": propuesta["mora_max"]},
            "condiciones": condiciones}


MANDATARIO_VACIO = "[nombre del mandatario]"
CLIENTE_VACIO = "[nombre del cliente]"
_INFORMACION = ("Solicitar información sobre la deuda: capital, intereses, gastos de cobranza, fecha de vencimiento, "
                "pagos registrados y copia de los documentos que la respaldan.")
FACULTADES_PODER = [
    "Negociar con el acreedor, o con la empresa de cobranza que actúe por él, las condiciones de pago de la obligación.",
    "Proponer repactaciones, rebajas o planes de pago, que el mandante deberá aprobar por escrito antes de que se acuerden.",
    _INFORMACION,
]
# Deuda posiblemente prescrita: pedir repactar o proponer un pago puede interrumpir la prescripción
# (interrupción natural, abogado 5 dic; R01b). El poder no da facultades de negociar: lo decide el abogado.
FACULTADES_PODER_PRESCRITA = [
    _INFORMACION,
    "Recibir las comunicaciones del acreedor o de la empresa de cobranza sobre esta obligación y hacérselas llegar al mandante.",
]
# Lo que el poder NO permite: clave en deudas posiblemente prescritas, donde reconocer o abonar
# puede interrumpir la prescripción (R01b). Se repite tal cual en el documento.
EXCLUSIONES_PODER = [
    "Reconocer la deuda, en todo o en parte, ni firmar documentos que importen reconocimiento.",
    "Renunciar a la prescripción, ni expresa ni tácitamente.",
    "Transigir.",
    "Percibir dinero ni recibir pagos a nombre del mandante.",
    "Pagar ni abonar a la deuda a nombre del mandante.",
    "Aceptar o firmar un acuerdo de pago sin la aprobación previa y por escrito del mandante.",
]


def datos_poder_simple(caso: Caso, deuda_id: str | None, citas: list, mandatario: dict | None = None,
                       hoy: date | None = None) -> dict:
    """Borrador de poder simple para que Quita o el abogado verificado negocien a nombre de la persona.

    Facultades acotadas (negociar, proponer, pedir información); si la deuda está posiblemente prescrita, solo
    pedir y recibir información. Sin firma: lo revisa el abogado y,
    si la cobranza lo pide, se firma ante notario. Solo cita normas con texto literal de Croma.
    """
    hoy = hoy or date.today()
    d = caso.deuda(deuda_id)
    reglas = {h["regla"] for h in caso.hallazgos_de(d.id)}
    mandatario = mandatario or {}
    prescrita = bool(reglas & {"R01", "R01b", "R06"})
    return {**_comun(caso, hoy),
            "deuda": {"acreedor": d.acreedor, "rut_acreedor": d.rut_acreedor, "tipo": TIPOS.get(d.tipo, d.tipo),
                      "operacion": _operacion(d), "posiblemente_prescrita": prescrita},
            "facultades": FACULTADES_PODER_PRESCRITA if prescrita else FACULTADES_PODER,
            "mandatario": {"nombre": (mandatario.get("nombre") or "").strip() or MANDATARIO_VACIO,
                           "rut": (mandatario.get("rut") or "").strip()},
            "exclusiones": EXCLUSIONES_PODER,
            "citas": _citas(citas)}


# Nombres de relleno que no se pueden leer al acreedor ("les escribe Quita en representación de Demo").
# "Cliente nuevo" es el valor por defecto de /api/casos/desde-ocr cuando el front no manda nombre.
_NOMBRES_RELLENO = {"", "demo", "usuario demo", "cliente demo", "test", "prueba", "cliente nuevo", "persona quita"}


def nombre_en_representacion(nombre: str | None) -> str:
    """Nombre para "en representación de ...". Sin nombre real, una fórmula que se lee bien en voz alta."""
    limpio = (nombre or "").strip().rstrip(".").strip()
    return "su cliente" if limpio.lower() in _NOMBRES_RELLENO else limpio


def texto_corto_propuesta(caso: Caso, deuda_id: str, propuesta: dict) -> str:
    """Versión para WhatsApp o correo. Copy según docs/marca.md: rebaja negociada, nunca 'borrar' deudas."""
    d = caso.deuda(deuda_id)
    plan = ("en un solo pago" if propuesta["cuotas"] == 1
            else f"en {propuesta['cuotas']} cuotas de {clp(propuesta['cuota_clp'])}")
    nombre = nombre_en_representacion(caso.usuario.nombre)
    morosidad = ("" if getattr(d, "origen", "cmf") == "dicom" else " ni a registros de morosidad")
    return (f"Estimados {d.acreedor}: les escribe Quita en representación de {nombre}. "
            f"Proponemos repactar la deuda{_de_tipo(d)} de {clp(propuesta['monto_clp'])}"
            + (f" (operación {_operacion(d)})" if _numero_operacion(d) else "") + f" {plan}, "
            f"sin gastos de cobranza ni recargos, y sin que la deuda pase a cobranza externa{morosidad} "
            "mientras se paguen las cuotas. Adjuntamos la propuesta formal. "
            + (f"Quedamos atentos a su respuesta en {ESTUDIO['email']}." if ESTUDIO["email"]
               else "Quedamos atentos a su respuesta por este mismo medio."))


# Caché de redacción en memoria y en disco (backend/data/cache/, gitignored): mismos hechos → misma
# redacción. Persistida, la demo funciona sin internet una vez que el caso se redactó con Mistral.
CACHE_DIR = Path(env("QUITA_CACHE_DIR") or (Path(__file__).resolve().parents[2] / "data" / "cache"))
CACHE_REDACCION_ARCHIVO = CACHE_DIR / "redaccion.json"
_CACHE_REDACCION: dict[str, list[dict]] = {}
_CACHE_LOCK = threading.Lock()


def _cargar_cache() -> None:
    try:
        _CACHE_REDACCION.update(json.loads(CACHE_REDACCION_ARCHIVO.read_text(encoding="utf-8")))
    except (OSError, ValueError):
        pass


def _guardar_cache() -> None:
    try:
        CACHE_DIR.mkdir(parents=True, exist_ok=True)
        ignorar = CACHE_DIR / ".gitignore"
        if not ignorar.exists():
            ignorar.write_text("*\n", encoding="utf-8")  # la caché nunca entra al repo
        tmp = CACHE_REDACCION_ARCHIVO.with_suffix(".tmp")
        tmp.write_text(json.dumps(_CACHE_REDACCION, ensure_ascii=False, indent=1), encoding="utf-8")
        tmp.replace(CACHE_REDACCION_ARCHIVO)  # atómico: nunca queda un JSON a medias
    except OSError:
        pass  # sin disco escribible la caché sigue en memoria


_cargar_cache()


def _hallazgos_redactados(hallazgos: list[dict], deuda_acreedor: str) -> list[dict]:
    base = [{"titulo": TITULOS.get(h["regla"], h["regla"]), "texto": h["texto"]} for h in hallazgos]
    clave = json.dumps([deuda_acreedor, base], ensure_ascii=False, sort_keys=True)
    if clave in _CACHE_REDACCION:  # mismos hechos → misma redacción (la demo no espera dos veces)
        return _CACHE_REDACCION[clave]
    salida = _redactar(base, deuda_acreedor)
    if salida != base:  # solo se guarda lo que Mistral redactó y pasó los controles
        with _CACHE_LOCK:
            _CACHE_REDACCION[clave] = salida
            _guardar_cache()
    return salida


def _redactar(base: list[dict], deuda_acreedor: str) -> list[dict]:
    respuesta = chat_json(
        "Eres abogado chileno de derecho del consumidor. Reescribe cada hallazgo en tono formal y breve "
        "para un reclamo ante SERNAC. Conserva TODAS las cifras, montos, fechas y horas exactamente como vienen, y no agregues hechos, cifras, normas ni fechas nuevas. "
        "Nunca escribas 'prescrita' sin 'posiblemente'. Devuelve JSON {\"hallazgos\":[{\"titulo\":..,\"texto\":..}]} "
        "con el mismo número de elementos y en el mismo orden.",
        f"Acreedor: {deuda_acreedor}\nHallazgos: {base}",
        # El mejor modelo de Mistral (razona, ~6 s). Corre en paralelo por deuda y se precalienta al arrancar.
        # Para bajar latencia: MISTRAL_REDACCION_MODELO=mistral-medium-latest (~1 s).
        modelo=env("MISTRAL_REDACCION_MODELO", "mistral-large-latest"),
        timeout=float(env("MISTRAL_REDACCION_TIMEOUT", "15")),  # si tarda más, queda el texto determinista
    )
    if not respuesta or len(respuesta.get("hallazgos", [])) != len(base):
        return base
    salida = []
    for original, nuevo in zip(base, respuesta["hallazgos"]):
        texto = str(nuevo.get("texto", ""))
        cifras_orig = set(re.findall(r"\d[\d.]*", original["texto"]))
        cifras_nuevas = set(re.findall(r"\d[\d.]*", texto))
        inseguro = (re.search(r"(?<!posiblemente )prescrit", texto, re.I) or cifras_nuevas != cifras_orig or not texto)
        salida.append(original if inseguro else {"titulo": str(nuevo.get("titulo") or original["titulo"]), "texto": texto})
    return salida


def datos_reclamo_sernac(caso: Caso, deuda_id: str, citas: list, fallos: list, hoy: date | None = None) -> dict:
    hoy = hoy or date.today()
    d = caso.deuda(deuda_id)
    propios = [h for h in caso.hallazgos_de(deuda_id) if h["regla"] in TITULOS]
    contactos = [c for c in caso.contactos if c.deuda_id == deuda_id and c.medio in ("llamada", "visita")]
    gastos = None
    if any(h["regla"] == "R02" for h in propios):
        tope = tope_gastos(d.monto_capital_clp)
        gastos = {"capital": clp(d.monto_capital_clp),
                  "capital_uf": f"{d.monto_capital_clp / UF_CLP:.2f}".replace(".", ","),
                  "cobrados": clp(d.gastos_cobranza_cobrados_clp), "tope": clp(tope),
                  "exceso": clp(d.gastos_cobranza_cobrados_clp - tope)}
    return {**_comun(caso, hoy),
            "deuda": {"acreedor": d.acreedor, "cobrador": d.cobrador or d.acreedor, "rut_cobrador": "",
                      "tipo": TIPOS.get(d.tipo, d.tipo), "operacion": _operacion(d)},
            "hallazgos": _hallazgos_redactados(propios, d.acreedor),
            "contactos": [{"fecha": _dmy(c.fecha), "hora": c.hora, "medio": c.medio.capitalize(),
                           "nota": "Fuera de horario" if _fuera_horario(c.fecha, c.hora) else ""}
                          for c in contactos],
            "gastos": gastos,
            "citas": _citas(citas),
            "fallos": _citas(fallos),
            "adjuntos": ["Informe Conoce tu Deuda de la CMF", "Capturas de los mensajes de cobranza",
                         "Registro de llamadas", "Mandato del consumidor"]}


def _fuera_horario(fecha: str, hora: str) -> bool:
    """El mismo horario que R05 en el motor (D25): lunes a sábado de 08:00 a 20:00; 20:00 ya es infracción."""
    f = date.fromisoformat(fecha)
    h = int(hora.split(":")[0])
    return f.weekday() == 6 or not 8 <= h < 20


def datos_acuerdo_pago(caso: Caso, acuerdo: dict, citas: list, pago: dict | None = None, hoy: date | None = None) -> dict:
    hoy = hoy or date.today()
    d = caso.deuda(acuerdo["deuda_id"])
    cobrado = d.monto_capital_clp + d.gastos_cobranza_cobrados_clp
    recalculado = d.monto_capital_clp + min(d.gastos_cobranza_cobrados_clp, tope_gastos(d.monto_capital_clp))
    pago = pago or {}
    return {**_comun(caso, hoy),
            "deuda": {"acreedor": d.acreedor, "rut_acreedor": d.rut_acreedor, "cobrador": d.cobrador or d.acreedor},
            "acuerdo": {"id": acuerdo["id"], "conversation_id": acuerdo.get("conversation_id", ""), "ejecutivo": "",
                        "cuotas_texto": "pago único" if acuerdo["cuotas"] == 1 else f"{acuerdo['cuotas']} cuotas",
                        "condiciones": acuerdo["condiciones_texto"],
                        "reglas": " y ".join(acuerdo["validacion"].get("reglas", ["R07"]))},
            "montos": {"cobrado": clp(cobrado), "exceso": clp(cobrado - recalculado), "recalculado": clp(recalculado),
                       "rebaja": clp(recalculado - acuerdo["monto_clp"]), "acuerdo": clp(acuerdo["monto_clp"])},
            "citas": _citas(citas),
            "pago": {"payku_tx": pago.get("payku_tx", "pendiente"),
                     "acreedor_monto": clp(pago.get("acreedor_clp", acuerdo["monto_clp"])),
                     "estudio_monto": clp(pago.get("plataforma_clp", 0))}}


# ---------- render ----------

def render(plantilla: str, datos: dict) -> str:
    return _env.get_template(f"{plantilla}.html").render(**datos)


def a_pdf(html: str, destino: Path) -> bool:
    """PDF con WeasyPrint si está instalado (necesita pango). Si no, el front muestra el HTML."""
    try:
        from weasyprint import HTML
    except (ImportError, OSError):
        return False
    HTML(string=html, base_url=str(PLANTILLAS_DIR)).write_pdf(destino)
    return True
