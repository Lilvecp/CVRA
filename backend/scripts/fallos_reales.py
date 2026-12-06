"""Cosechador de sentencias reales (PJUD vía Croma) contra el motor determinista, por tema.

    make fallos-reales TEMA=r01-pagare N=40          # necesita CROMA_API_KEY y MISTRAL_API_KEY (red)
    make fallos-reales TEMA=r02-r03-gastos N=40

Temas: r01-pagare (R01 y R01b, prescripción de la acción cambiaria de un pagaré) y r02-r03-gastos (R02 y R03,
gastos de cobranza extrajudicial sobre el tope o antes de 20 días de atraso).

1. Recorre varias consultas por tema (troceadas por año y con filtros de materia) en los buscadores de Croma de
   juzgados civiles, Cortes de Apelaciones y Corte Suprema. Toma candidatos por turnos de cada consulta y pide
   páginas al azar (semilla fija) para no quedarse con lo primero que ordena el buscador. Deduplica por id,
   también entre temas, y salta sin leer las que no son de fondo (inadmisible, desistimiento, casación en la forma).
2. Lee el texto completo con el endpoint de un fallo de Croma (entrega content.text aunque el PDF sea
   "not_downloadable"). Solo si no hay texto y hay document_url, cae al OCR de Mistral. Lo que no se puede leer
   se descarta y se cuenta.
3. Mistral extrae SOLO hechos con el prompt del tema (sin nombres, RUT ni montos).
4. Los hechos entran al motor real (app.reglas.motor vía casos.diagnosticar_caso o diagnosticar_deuda) a la
   fecha que corresponde, y se compara con lo que resolvió el tribunal.

Caché local en backend/cache/fallos/ (ignorada por git): búsquedas, texto y extracción por id. Se puede cortar y
reanudar sin volver a pagar créditos. Esa caché tiene textos con nombres: nunca se commitea.

Salida commiteable: config/fallos_reales/<tema>.json y config/fallos_reales/resumen.json. Solo rol público,
tribunal, año, fechas, porcentajes, resultado del tribunal, resultado del motor y una razón corta que pasa por
un filtro determinista (quita nombres propios, RUT y montos). Nunca case_title ni texto de la sentencia.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import random
import re
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from datetime import date
from pathlib import Path
from typing import Any, Callable, Iterator

RAIZ = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ))

from dotenv import load_dotenv  # noqa: E402

load_dotenv(RAIZ / ".env")

import httpx  # noqa: E402

from app import casos  # noqa: E402
from app.agente.mistral import _texto as _texto_mistral  # noqa: E402
from app.config import env, modo_demo  # noqa: E402
from app.croma.cliente import RUTAS_TRIBUNAL  # noqa: E402
from app.eventos.store import Store  # noqa: E402
from app.modelos import CasoCrear, Deuda, DeudaIn, Fuente, Reconocimiento, Usuario  # noqa: E402
from app.reglas import motor  # noqa: E402

CACHE = RAIZ / "cache" / "fallos"
SALIDA_DIR = RAIZ / "config" / "fallos_reales"
RUTAS_FALLO = {
    "civil": "/cl/pjud/civil-court-ruling/v1",
    "apelaciones": "/cl/pjud/appeals-court-ruling/v1",
    "suprema": "/cl/pjud/supreme-court-ruling/v1",
}
OCR_URL = "https://api.mistral.ai/v1/ocr"
CHAT_URL = "https://api.mistral.ai/v1/chat/completions"
POR_PAGINA = 50
MAX_PAGINAS = 20  # Croma corta el total en 1000: 20 páginas de 50
UF_FIJA = 39_700
ANIOS = range(2019, 2027)
# Campos del buscador que se guardan en la caché local. case_title, citation, signatories y parties nunca.
CAMPOS_BUSQUEDA = ("id", "case_number", "case_year", "ruling_date", "court", "matters", "document_url",
                   "document_status", "appeal_type", "outcome", "excerpt")
# Resultados que no son de fondo: se saltan sin leer (no gastan créditos).
NO_FONDO = ("INADMISIB", "DESIST", "ABANDONO", "DESIERT", "INCOMPETEN", "SOBRESE", "NO SE CONOCE", "ARCHIV",
            "IMPROCEDENTE")

_dormir: Callable[[float], None] = time.sleep  # los tests lo reemplazan


# --- Red con reintentos ---------------------------------------------------------------------------------------


class SinPresupuesto(Exception):
    """Se agotaron los créditos de Croma que esta corrida puede gastar."""


class SinTexto(Exception):
    """Croma no entrega texto y no hay PDF para OCR."""


class Presupuesto:
    def __init__(self, maximo: int) -> None:
        self.maximo, self.usados, self._lock = maximo, 0, threading.Lock()

    def gastar(self) -> None:
        with self._lock:
            if self.usados >= self.maximo:
                raise SinPresupuesto()
            self.usados += 1


def _http_post(url: str, cuerpo: dict, headers: dict, timeout: float = 120, intentos: int = 6) -> httpx.Response:
    """POST con espera ante 429, 5xx y errores de red. Otros 4xx se levantan de inmediato."""
    ultimo: Exception | None = None
    for i in range(intentos):
        try:
            r = httpx.post(url, json=cuerpo, headers=headers, timeout=timeout)
        except httpx.TransportError as e:
            ultimo = e
            _dormir(min(60, 2 * 2**i))
            continue
        if r.status_code == 429 or r.status_code >= 500:
            ultimo = httpx.HTTPStatusError(f"HTTP {r.status_code}", request=r.request, response=r)
            espera = r.headers.get("retry-after", "")
            _dormir(float(espera) if espera.replace(".", "", 1).isdigit() else min(60, 2 * 2**i))
            continue
        r.raise_for_status()
        return r
    raise RuntimeError(f"sin respuesta tras {intentos} intentos: {type(ultimo).__name__}")


_presupuesto = Presupuesto(800)


def _croma(ruta: str, cuerpo: dict) -> dict:
    _presupuesto.gastar()
    r = _http_post(env("CROMA_BASE_URL", "https://api.croma.run") + ruta, cuerpo,
                   {"Authorization": f"Bearer {env('CROMA_API_KEY')}"}, timeout=120)
    return r.json()


def _mistral_chat(sistema: str, usuario: str) -> dict:
    r = _http_post(CHAT_URL, {
        "model": env("MISTRAL_CHAT_MODEL", "mistral-large-latest"), "temperature": 0,
        "response_format": {"type": "json_object"},
        "messages": [{"role": "system", "content": sistema}, {"role": "user", "content": usuario}],
    }, {"Authorization": f"Bearer {env('MISTRAL_API_KEY')}"}, timeout=180)
    return json.loads(_texto_mistral(r.json()["choices"][0]["message"]["content"]))


def _mistral_ocr(url: str) -> str:
    r = _http_post(OCR_URL, {"model": env("MISTRAL_OCR_MODEL", "mistral-ocr-latest"),
                             "document": {"type": "document_url", "document_url": url}},
                   {"Authorization": f"Bearer {env('MISTRAL_API_KEY')}"}, timeout=180)
    return "\n".join(p.get("markdown", "") for p in r.json().get("pages", []))


# --- Caché local (ignorada por git) ---------------------------------------------------------------------------


def _leer_json(p: Path) -> Any:
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def _escribir(p: Path, contenido: str) -> None:
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_suffix(p.suffix + ".tmp")
    tmp.write_text(contenido, encoding="utf-8")
    tmp.replace(p)


def buscar(tribunal: str, consulta: str, filtros: dict, pagina: int) -> dict:
    """Una página del buscador, con caché. Devuelve {"total", "total_pages", "results"} sin case_title."""
    cuerpo = {"query": consulta, "limit": POR_PAGINA, "per_page": POR_PAGINA, "page": pagina, **filtros}
    ruta = RUTAS_TRIBUNAL[tribunal]
    clave = hashlib.sha1(f"{ruta}|{json.dumps(cuerpo, sort_keys=True, ensure_ascii=False)}".encode()).hexdigest()[:24]
    archivo = CACHE / "busquedas" / f"{clave}.json"
    if (guardado := _leer_json(archivo)) is not None:
        return guardado
    d = _croma(ruta, cuerpo)
    d = d.get("data", d) if isinstance(d, dict) else {"results": d}
    res = d.get("results") or d.get("items") or []
    limpio = {
        "total": d.get("total") or 0,
        "total_pages": d.get("total_pages") or (-(-(d.get("total") or 0) // POR_PAGINA)),
        "results": [{k: x.get(k) for k in CAMPOS_BUSQUEDA} for x in res if isinstance(x, dict) and x.get("id")],
    }
    _escribir(archivo, json.dumps(limpio, ensure_ascii=False))
    return limpio


def leer_texto(c: dict) -> str:
    """Texto completo de la sentencia: endpoint de un fallo de Croma; si viene vacío, OCR del PDF."""
    archivo = CACHE / "texto" / f"{c['tribunal']}_{c['id']}.txt"
    if archivo.exists():
        return archivo.read_text(encoding="utf-8")
    texto, offset = "", None
    for _ in range(40):
        cuerpo = {"ruling_id": c["id"], "limit": 1_000_000}
        if offset is not None:
            cuerpo["offset"] = offset
        d = _croma(RUTAS_FALLO[c["tribunal"]], cuerpo)
        d = d.get("data", d) if isinstance(d, dict) else {}
        contenido = (d.get("ruling") or {}).get("content") or {}
        texto += contenido.get("text") or ""
        mas = contenido.get("has_more", d.get("has_more"))
        offset = contenido.get("next_offset", d.get("next_offset"))
        if not mas or offset is None:
            break
    if not texto.strip() and c.get("document_url"):
        texto = _mistral_ocr(c["document_url"])
    if texto.strip():
        _escribir(archivo, texto)
    return texto


def _recortar(texto: str, maximo: int = 45_000) -> str:
    """La parte resolutiva está al final: se guarda el comienzo y el final."""
    if len(texto) <= maximo:
        return texto
    return texto[: maximo * 2 // 3] + "\n[...]\n" + texto[-maximo // 3:]


# --- Normalización y anonimización --------------------------------------------------------------------------


def _fecha(v: Any) -> date | None:
    if not isinstance(v, str):
        return None
    try:
        return date.fromisoformat(v.strip()[:10])
    except ValueError:
        return None


def _iso(d: date | None) -> str | None:
    return d.isoformat() if d else None


def _entero(v: Any) -> int | None:
    if isinstance(v, bool):
        return None
    if isinstance(v, (int, float)):
        return int(v)
    if isinstance(v, str) and re.fullmatch(r"\s*\d+\s*", v):
        return int(v)
    return None


def _numero(v: Any) -> float | None:
    if isinstance(v, bool):
        return None
    if isinstance(v, (int, float)):
        return float(v)
    if isinstance(v, str):
        m = re.fullmatch(r"\s*(\d+(?:[.,]\d+)?)\s*%?\s*", v)
        return float(m.group(1).replace(",", ".")) if m else None
    return None


def _bool(v: Any) -> bool | None:
    return v if isinstance(v, bool) else None


def _enum(v: Any, permitidos: set[str]) -> str | None:
    return v if isinstance(v, str) and v in permitidos else None


RE_RUT = re.compile(r"\b\d{1,2}\.?\d{3}\.?\d{3}\s*-\s*[\dkK]\b")
RE_MONTO = re.compile(r"(?:\$|CLP|US\$)\s*\d[\d.,]*(?:\s*(?:millones|mil))?"
                      r"|\b\d[\d.,]*\s*(?:pesos|millones|U\.?F\.?)(?![\wáéíóú])", re.IGNORECASE)
RE_MILES = re.compile(r"\b\d{1,3}(?:\.\d{3})+(?:,\d+)?\b")
# Palabras con mayúscula que no son nombres de personas: instituciones, normas, cargos, meses.
PERMITIDAS = {
    "corte", "suprema", "apelaciones", "ley", "leyes", "código", "codigo", "civil", "comercio", "procedimiento",
    "juzgado", "juzgados", "letras", "policía", "policia", "local", "tribunal", "tribunales", "sernac", "cae",
    "estado", "fisco", "cpc", "cc", "uf", "rut", "cmf", "art", "arts", "artículo", "artículos", "articulo",
    "n°", "nº", "inciso", "recurso", "casación", "casacion", "apelación", "apelacion", "protección", "proteccion",
    "consumidor", "consumidores", "pagaré", "pagare", "pagarés", "tesorería", "tesoreria", "general", "república",
    "republica", "chile", "crédito", "credito", "constitución", "constitucion", "política", "politica", "excma", "iltma",
    "ministro", "ministra", "sala", "primera", "segunda", "tercera", "cuarta", "quinta", "corte suprema",
    "enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "setiembre",
    "octubre", "noviembre", "diciembre", "ii", "iii", "iv", "vi", "tmc", "sentencia", "derecho",
}


# Palabras con que suele empezar una razón: con mayúscula al inicio de oración no son nombres.
INICIOS = set("""
el la los las lo un una unos unas al del se no si en de que por para con sin como aunque dado pese ante tras
según segun desde hasta entre ya también tambien solo sólo además ademas porque pues habiendo hubo existe existió
consta constó falta faltó acoge acogió rechaza rechazó declara declaró confirma confirmó revoca revocó opera operó
transcurrió transcurrieron transcurrido pasaron venció vencido cobró cobrar cobro cobros gastos honorarios plazo
prescripción prescripcion demanda deudor deudora acreedor acreedora tribunal juez jueza cláusula clausula contrato
denuncia denunciante denunciado proveedor proveedora empresa la notificación notificacion interrupción
interrupcion abono reconocimiento allanamiento tratándose tratandose atendido considerando estima estimó
resuelve resolvió procede procedía improcedente ilegal legal infracción infraccion acción accion excepción
excepcion título titulo documento deuda pagaré pagare cuotas cuota mutuo tarjeta
""".split())


def anonimizar(texto: Any, maximo: int = 200) -> str:
    """Filtro determinista para la razón: sin RUT, sin montos y sin nada que parezca nombre propio."""
    if not isinstance(texto, str):
        return ""
    t = " ".join(texto.split())
    t = RE_RUT.sub("[rut]", t)
    t = RE_MONTO.sub("[monto]", t)

    def miles(m: re.Match) -> str:  # 18.092 o 19.496 tras "Ley" o "N°" son normas, no montos
        previo = t[max(0, m.start() - 10): m.start()].lower()
        return m.group(0) if re.search(r"(ley|n[°º]|nro\.?|número)\s*$", previo) else "[monto]"

    t = RE_MILES.sub(miles, t)
    salida, inicio_oracion, previa_omitida = [], True, False
    for tok in re.split(r"(\s+)", t):
        if not tok or tok.isspace():
            salida.append(tok)
            continue
        palabra = tok.strip(".,;:()\"'«»¿?¡!")
        sospechosa = (
            len(palabra) >= 2 and palabra[0].isupper() and palabra.lower() not in PERMITIDAS
            and not palabra.startswith("[") and any(ch.isalpha() for ch in palabra)
            # Al inicio de oración solo pasan palabras comunes de una razón; un apellido ahí también se omite.
            and (not inicio_oracion or palabra.lower() not in INICIOS or (palabra.isupper() and len(palabra) >= 3))
        )
        if re.fullmatch(r"(S\.A\.?|SpA|Ltda\.?|EIRL)", palabra) or (
                previa_omitida and palabra[:1].isupper() and not palabra.startswith("[")):
            sospechosa = True  # razón social, o la palabra que sigue a un nombre ("Banco Estado")
        salida.append(tok.replace(palabra, "[omitido]") if sospechosa else tok)
        previa_omitida = sospechosa
        inicio_oracion = tok.rstrip().endswith((".", ":", ";", "?", "!"))
    t = "".join(salida)
    t = re.sub(r"\[omitido\](?:[\s,]+\[omitido\])+", "[omitido]", t)
    return t[:maximo].strip()


def _contiene_datos_personales(texto: str) -> bool:
    return bool(RE_RUT.search(texto) or RE_MONTO.search(texto)) or "case_title" in texto


# --- Tema R01: prescripción de pagarés ----------------------------------------------------------------------

PROMPT_R01 = (
    "Eres un asistente jurídico chileno. Lees una sentencia y extraes SOLO hechos. Nunca escribas nombres de "
    "personas o empresas, RUT, direcciones, números de documento ni montos. Responde un objeto JSON con estas "
    "claves; si un dato no está escrito en la sentencia usa null (no lo deduzcas ni lo calcules):\n"
    '"aplica": true solo si el tribunal se pronuncia (o debió pronunciarse) sobre la prescripción de la acción '
    "cambiaria o ejecutiva de un pagaré (arts. 98/100 Ley 18.092, o art. 442 CPC sobre un pagaré);\n"
    '"tipo_procedimiento": "ejecutivo_excepcion" (el deudor opone la excepción del art. 464 N°17 en un juicio '
    'ejecutivo), "accion_declarativa" (el deudor demanda que se declare la prescripción), "recurso" (Corte '
    'resuelve apelación o casación sobre ese punto) u "otro";\n'
    '"instancia": "primera", "apelacion" o "casacion";\n'
    '"titulo": "pagare", "pagare_en_cuotas", "pagare_a_la_vista", "tarjeta_credito", "credito_aval_estado", '
    '"mutuo", "otro" o null: el documento cuyo cobro se discute, según lo que el tribunal da por establecido;\n'
    '"numero_documentos": cuántos pagarés distintos se discuten (entero) o null;\n'
    '"vencimiento_documento": AAAA-MM-DD del vencimiento del pagaré o de su última cuota según el tribunal;\n'
    '"exigible_desde": AAAA-MM-DD desde la que el tribunal cuenta el plazo (vencimiento, primera cuota impaga si '
    "aplica la cláusula de aceleración, fecha de suscripción o presentación si es a la vista, u otra que el "
    "tribunal use); null si el tribunal no fija una;\n"
    '"criterio_computo": "vencimiento", "aceleracion_primera_cuota_impaga", "cada_cuota", "a_la_vista", "otro" '
    "o null;\n"
    '"presentacion_demanda_cobro": AAAA-MM-DD en que el ACREEDOR presentó la demanda ejecutiva o la gestión '
    "preparatoria, o null;\n"
    '"notificacion_demanda_cobro": AAAA-MM-DD en que se notificó al deudor la demanda ejecutiva o el '
    "requerimiento de pago del ACREEDOR, o null si no hubo cobro judicial;\n"
    '"acto_interruptor_usado_por_tribunal": "notificacion", "presentacion", "ninguno" o null: qué acto del '
    "acreedor usó el tribunal para cortar el plazo;\n"
    '"notificacion_demanda_deudor": AAAA-MM-DD en que se notificó la demanda de prescripción presentada por el '
    "DEUDOR (solo si tipo_procedimiento es accion_declarativa), o null;\n"
    '"reconocimientos": lista de objetos {"fecha": AAAA-MM-DD o null, "medio": "abono" | "repactacion" | '
    '"reconocimiento_escrito" | "gestion_preparatoria" | "otro"} con actos posteriores al vencimiento que el '
    "tribunal ANALIZA como interrupción o renuncia (no basta con que una parte cite doctrina sobre interrupción); "
    "[] si no hay;\n"
    '"allanamiento": true si el acreedor se allanó o no controvirtió;\n'
    '"prescripcion_acogida": true si el tribunal declara prescrita la acción, false si la rechaza, "parcial" si '
    "declara prescritas solo algunas cuotas, null si no resuelve el fondo (inadmisible, incompetencia, casación "
    "en la forma);\n"
    '"motivo_rechazo": si prescripcion_acogida es false: "plazo_no_cumplido", "interrupcion", '
    '"renuncia_o_reconocimiento", "falta_prueba_del_titulo", "no_es_pagare", "imprescriptible_o_ley_especial", '
    '"otro"; si no, null;\n'
    '"razon": una frase de menos de 25 palabras, sin nombres ni montos, con el motivo del tribunal.'
)

R01_ENUMS = {
    "tipo_procedimiento": {"ejecutivo_excepcion", "accion_declarativa", "recurso", "otro"},
    "instancia": {"primera", "apelacion", "casacion"},
    "titulo": {"pagare", "pagare_en_cuotas", "pagare_a_la_vista", "tarjeta_credito", "credito_aval_estado",
               "mutuo", "otro"},
    "criterio_computo": {"vencimiento", "aceleracion_primera_cuota_impaga", "cada_cuota", "a_la_vista", "otro"},
    "acto_interruptor_usado_por_tribunal": {"notificacion", "presentacion", "ninguno"},
    "motivo_rechazo": {"plazo_no_cumplido", "interrupcion", "renuncia_o_reconocimiento", "falta_prueba_del_titulo",
                       "no_es_pagare", "imprescriptible_o_ley_especial", "otro"},
}
R01_FECHAS = ("vencimiento_documento", "exigible_desde", "presentacion_demanda_cobro", "notificacion_demanda_cobro",
              "notificacion_demanda_deudor")
MEDIOS = {"abono", "repactacion", "reconocimiento_escrito", "gestion_preparatoria", "otro"}


def normalizar_r01(h: dict) -> dict:
    n: dict[str, Any] = {"aplica": h.get("aplica") is True, "allanamiento": h.get("allanamiento") is True}
    for k, permitidos in R01_ENUMS.items():
        n[k] = _enum(h.get(k), permitidos)
    for k in R01_FECHAS:
        n[k] = _fecha(h.get(k))
    n["numero_documentos"] = _entero(h.get("numero_documentos"))
    a = h.get("prescripcion_acogida")
    n["prescripcion_acogida"] = a if isinstance(a, bool) else ("parcial" if a == "parcial" else None)
    n["reconocimientos"] = [
        {"fecha": _fecha(r.get("fecha")), "medio": _enum(r.get("medio"), MEDIOS) or "otro"}
        for r in (h.get("reconocimientos") or []) if isinstance(r, dict)
    ]
    n["razon"] = h.get("razon") if isinstance(h.get("razon"), str) else ""
    return n


def motor_r01(vencimiento: date, fecha_eval: date, reconocimientos: list[dict],
              demanda_notificada: bool = False, fecha_demanda: date | None = None) -> str:
    """Lo que diría Quita ese día: "prescrita" (R01), "revisar" (R01b) o "vigente". Motor real vía casos."""
    store = Store()
    reco = [Reconocimiento(fecha=r["fecha"], medio=r["medio"]) for r in reconocimientos if r.get("fecha")]
    deuda = DeudaIn(acreedor="Acreedor", rut_acreedor="76.000.000-0", operacion="fallo", tipo="pagare",
                    monto_capital_clp=1_000_000, fecha_vencimiento=vencimiento, reconocimientos=reco,
                    demanda_notificada=demanda_notificada, fecha_demanda_notificada=fecha_demanda,
                    fuente=Fuente(archivo="fallo", confianza=1.0))
    caso = casos.crear_caso(store, CasoCrear(usuario=Usuario(rut="SIM-F", telefono="+56900000000", nombre="Fallo"),
                                             techo_clp=None, deudas=[deuda]), "fallos", simulado=True)
    casos.diagnosticar_caso(store, caso, "fallos", fecha_eval)
    reglas = {store.hallazgos[x].regla for x in caso.hallazgos}
    return "revisar" if "R01b" in reglas else "prescrita" if "R01" in reglas else "vigente"


def evaluar_r01(h: dict) -> dict:
    """{"descarte": motivo} o {"fila": {...}}; con "vacio": True si es un vacío real del motor (CAE)."""
    n = normalizar_r01(h)
    if not n["aplica"]:
        return {"descarte": "no_trata_del_tema"}
    acogida, motivo = n["prescripcion_acogida"], n["motivo_rechazo"]
    base = {"tipo_procedimiento": n["tipo_procedimiento"], "titulo": n["titulo"], "allanamiento": n["allanamiento"]}
    if n["titulo"] == "credito_aval_estado" or (acogida is False and motivo == "imprescriptible_o_ley_especial"):
        return {"descarte": "cae_o_ley_especial", "vacio": True,
                "fila": {**base, "prescripcion_acogida": acogida, "motivo_rechazo": motivo}}
    if n["titulo"] in ("tarjeta_credito", "mutuo"):
        return {"descarte": "otro_titulo_r06"}
    if (n["numero_documentos"] or 1) > 1:
        return {"descarte": "varios_pagares"}
    if n["criterio_computo"] == "cada_cuota" or acogida == "parcial":
        return {"descarte": "parcial_o_por_cuota"}
    if acogida is None:
        return {"descarte": "sin_fondo"}
    interrupcion_real = False
    if acogida is True:
        juez = "prescrita"
    elif motivo == "plazo_no_cumplido":
        juez = "vigente"
    elif motivo in ("interrupcion", "renuncia_o_reconocimiento"):
        juez, interrupcion_real = "vigente", True
    else:
        return {"descarte": "rechazo_no_comparable"}

    venc = n["exigible_desde"] or (n["vencimiento_documento"] if n["criterio_computo"] == "vencimiento" else None)
    if not venc:
        return {"descarte": "sin_fechas"}
    notif_cobro, notif_deudor = n["notificacion_demanda_cobro"], n["notificacion_demanda_deudor"]
    declarativa = n["tipo_procedimiento"] == "accion_declarativa" or (not notif_cobro and notif_deudor)
    if declarativa:
        fecha_eval, demanda, fecha_demanda = notif_deudor, bool(notif_cobro), notif_cobro
    else:
        fecha_eval, demanda, fecha_demanda = notif_cobro, False, None
    if not fecha_eval or fecha_eval <= venc:
        return {"descarte": "sin_fechas"}

    resultado = motor_r01(venc, fecha_eval, n["reconocimientos"], demanda, fecha_demanda)
    motor_pres = None
    pres = n["presentacion_demanda_cobro"]
    if pres and n["acto_interruptor_usado_por_tribunal"] == "presentacion" and not declarativa:
        motor_pres = motor_r01(venc, pres, n["reconocimientos"]) if pres > venc else "vigente"
    decide = resultado != "revisar"
    return {"fila": {
        **base,
        "exigible_desde": _iso(venc), "criterio_computo": n["criterio_computo"],
        "fecha_evaluacion": _iso(fecha_eval),
        "acto_evaluado": "notificacion_demanda_deudor" if declarativa else "notificacion_demanda_cobro",
        "presentacion_demanda_cobro": _iso(pres),
        "acto_interruptor_usado_por_tribunal": n["acto_interruptor_usado_por_tribunal"],
        "reconocimientos": [{"fecha": _iso(r["fecha"]), "medio": r["medio"]} for r in n["reconocimientos"]
                            if r["fecha"]],
        "motor": resultado, "motor_con_presentacion": motor_pres, "tribunal_resolvio": juez,
        "motivo_tribunal": motivo, "interrupcion_real": interrupcion_real,
        "coincide": (resultado == juez) if decide else None, "deriva_a_abogado": not decide,
        "razon": n["razon"],
    }}


def metricas_r01(filas: list[dict]) -> dict:
    decide = [f for f in filas if not f["deriva_a_abogado"]]
    sin_allan = [f for f in decide if not f["allanamiento"]]
    derivados = [f for f in filas if f["deriva_a_abogado"]]
    sens = [f for f in filas if f["motor_con_presentacion"] is not None]
    return {
        "motor_decide": len(decide),
        "coinciden": sum(f["coincide"] for f in decide),
        "coinciden_sin_allanamientos": f"{sum(f['coincide'] for f in sin_allan)} de {len(sin_allan)}",
        "allanamientos": sum(f["allanamiento"] for f in filas),
        "derivados_a_abogado": len(derivados),
        "derivacion_prudente_interrupcion_real": sum(f["interrupcion_real"] for f in derivados),
        "tasa_derivacion": round(len(derivados) / len(filas), 3) if filas else None,
        "peligrosos_motor_prescrita_tribunal_vigente": sum(
            1 for f in decide if f["motor"] == "prescrita" and f["tribunal_resolvio"] == "vigente"),
        "optimistas_motor_vigente_tribunal_prescrita": sum(
            1 for f in decide if f["motor"] == "vigente" and f["tribunal_resolvio"] == "prescrita"),
        "sensibilidad_presentacion": {
            "evaluados": len(sens),
            "cambia_el_resultado": sum(1 for f in sens if f["motor_con_presentacion"] != f["motor"]),
            "coinciden_con_presentacion": sum(1 for f in sens if f["motor_con_presentacion"] == f["tribunal_resolvio"]),
        },
    }


# --- Tema R02/R03: gastos de cobranza ------------------------------------------------------------------------

PROMPT_GASTOS = (
    "Eres un asistente jurídico chileno. Lees una sentencia y extraes SOLO hechos, sin nombres, RUT, domicilios "
    "ni montos en pesos de las partes. Responde un único JSON con estas claves:\n"
    '"aplica": true solo si el tribunal se pronuncia sobre el COBRO CONCRETO de gastos u honorarios de cobranza '
    "EXTRAJUDICIAL a un deudor (art. 37 inciso 2 o art. 39 A de la Ley 19.496, o una cláusula del contrato sobre "
    "gastos de cobranza). false si solo trata del deber de informar, de cobranza judicial o costas, de "
    "hostigamiento o del horario de los llamados.\n"
    '"nivel": "cobro_concreto" si se discute un cobro hecho a una persona; "clausula" si se discute en abstracto '
    "una cláusula de contrato de adhesión (acción colectiva).\n"
    '"fecha_hecho": AAAA-MM-DD del cobro de los gastos (o de la cuota en que se cobraron), o null.\n'
    '"fecha_vencimiento_cuota": AAAA-MM-DD en que vencía la cuota o deuda cuyo atraso originó los gastos, o null.\n'
    '"fecha_pago_o_cobro": AAAA-MM-DD en que se pagó o se cobró con los gastos incluidos, o null.\n'
    '"dias_atraso_al_cobro": entero con los días de atraso cuando se cobraron los gastos, SOLO si la sentencia lo '
    "dice o se calcula directamente con dos fechas que la sentencia da; si no, null.\n"
    '"pct_gastos_sobre_deuda": número con el porcentaje que los gastos representan sobre la deuda vencida, el '
    "capital o la cuota (por ejemplo 27 o 15); calcúlalo solo si la sentencia da ambos montos o el porcentaje; si "
    "no, null. No devuelvas los montos.\n"
    '"base_pct": "cuota_vencida" | "capital_adeudado" | "monto_pagado" | "otra" | null.\n'
    '"tramo_deuda_uf": "hasta_10" | "10_a_50" | "mas_de_50" | null, según lo que diga la sentencia sobre la deuda '
    "en UF.\n"
    '"cobranza_judicial_en_curso": true si al momento del cobro ya había demanda notificada o se discute si los '
    "honorarios eran judiciales; false; null si no se sabe.\n"
    '"umbral_dias_citado": 15, 20 u otro número de días que la sentencia cita como mínimo legal o contractual antes '
    "de cobrar gastos, o null.\n"
    '"tribunal_resolvio": "exceso_sobre_tope" si declara ilegales los gastos por superar el porcentaje; '
    '"cobro_anticipado" si los declara ilegales por cobrarse antes del plazo de días; "ilegal_otro" si los declara '
    'ilegales por otra razón vinculada a los gastos de cobranza; "legal" si declara que el cobro o la cláusula se '
    "ajusta a la ley; null si no resuelve el fondo (prescripción, incompetencia, inadmisible, falta de prueba de "
    "forma).\n"
    '"falta_prueba": true si el tribunal rechaza porque no se probó el cobro o su monto.\n'
    '"razon": una frase de menos de 25 palabras, sin nombres, con el motivo del tribunal sobre los gastos de '
    "cobranza.\nNo inventes: si un dato no está en el texto, null."
)

GASTOS_ENUMS = {
    "nivel": {"cobro_concreto", "clausula"},
    "base_pct": {"cuota_vencida", "capital_adeudado", "monto_pagado", "otra"},
    "tramo_deuda_uf": {"hasta_10", "10_a_50", "mas_de_50"},
    "tribunal_resolvio": {"exceso_sobre_tope", "cobro_anticipado", "ilegal_otro", "legal"},
}
CAPITAL_UF_TRAMO = {"hasta_10": 5, "10_a_50": 30, "mas_de_50": 200}
LEY_20555 = date(2012, 3, 1)  # antes: 15 días
LEY_19659 = date(1999, 12, 1)  # antes: sin tope


def normalizar_gastos(h: dict) -> dict:
    n: dict[str, Any] = {"aplica": h.get("aplica") is True, "falta_prueba": h.get("falta_prueba") is True}
    for k, permitidos in GASTOS_ENUMS.items():
        n[k] = _enum(h.get(k), permitidos)
    for k in ("fecha_hecho", "fecha_vencimiento_cuota", "fecha_pago_o_cobro"):
        n[k] = _fecha(h.get(k))
    n["dias_atraso_al_cobro"] = _entero(h.get("dias_atraso_al_cobro"))
    n["umbral_dias_citado"] = _entero(h.get("umbral_dias_citado"))
    pct = _numero(h.get("pct_gastos_sobre_deuda"))
    n["pct_gastos_sobre_deuda"] = pct if pct is not None and 0 <= pct <= 1000 else None
    n["cobranza_judicial_en_curso"] = _bool(h.get("cobranza_judicial_en_curso"))
    n["razon"] = h.get("razon") if isinstance(h.get("razon"), str) else ""
    return n


def motor_gastos(capital_uf: float, pct: float | None, dias: int | None, fecha: date) -> str:
    """Motor real (_r03_r02 vía diagnosticar_deuda): "ilegal_anticipado" (R03), "ilegal_exceso" (R02) o "legal"."""
    capital = int(round(capital_uf * UF_FIJA))
    gastos = max(1, round(capital * pct / 100)) if pct is not None else 1
    deuda = Deuda(id="fallo", acreedor="Acreedor", rut_acreedor="76.000.000-0", tipo="tarjeta",
                  monto_capital_clp=capital, gastos_cobranza_cobrados_clp=gastos, dias_atraso_cobro_gastos=dias,
                  fecha_vencimiento=fecha, fuente=Fuente(archivo="fallo", confianza=1.0))
    reglas = {x.regla for x in motor.diagnosticar_deuda(deuda, hoy=fecha, uf=UF_FIJA)}
    return "ilegal_anticipado" if "R03" in reglas else "ilegal_exceso" if "R02" in reglas else "legal"


def evaluar_gastos(h: dict) -> dict:
    n = normalizar_gastos(h)
    if not n["aplica"]:
        return {"descarte": "no_trata_del_tema"}
    if n["falta_prueba"] or n["tribunal_resolvio"] is None:
        return {"descarte": "sin_fondo"}
    juez = "legal" if n["tribunal_resolvio"] == "legal" else "ilegal"

    dias = n["dias_atraso_al_cobro"]
    if dias is None and n["fecha_vencimiento_cuota"] and n["fecha_pago_o_cobro"]:
        d = (n["fecha_pago_o_cobro"] - n["fecha_vencimiento_cuota"]).days
        dias = d if d >= 0 else None
    pct, tramo = n["pct_gastos_sobre_deuda"], n["tramo_deuda_uf"]
    datos = "pct_y_dias" if pct is not None and dias is not None else "solo_pct" if pct is not None else "solo_dias"
    r03_decide = dias is not None and dias < 20  # con R03 el monto da igual: el motor no mira R02
    if tramo:
        capital_uf = CAPITAL_UF_TRAMO[tramo]
    elif pct is not None and pct > 9:
        capital_uf = 5  # sobre 9 % supera el tope en cualquier tramo
    elif pct is not None and pct <= 3:
        capital_uf = 200  # bajo 3 % no lo supera en ningún tramo
    else:
        capital_uf = 200 if r03_decide else None
    if capital_uf is None or (pct is None and not r03_decide):
        return {"descarte": "sin_datos"}  # R02 no se puede decidir y R03 no salta
    fecha = n["fecha_hecho"] or n["fecha_pago_o_cobro"] or n["fecha_vencimiento_cuota"] or date.today()
    resultado = motor_gastos(capital_uf, pct, dias, fecha)
    motor_escala = "legal" if resultado == "legal" else "ilegal"

    motivos_deriva = []
    fecha_ley = n["fecha_hecho"] or n["fecha_pago_o_cobro"] or n["fecha_vencimiento_cuota"]
    if fecha_ley and fecha_ley < LEY_20555 and dias is not None and 15 <= dias <= 19:
        motivos_deriva.append("plazo_15_dias_antes_de_2012")
    if fecha_ley and fecha_ley < LEY_19659:
        motivos_deriva.append("sin_tope_antes_de_1999")
    if n["cobranza_judicial_en_curso"] is True:
        motivos_deriva.append("cobranza_judicial_en_curso")
    if n["base_pct"] in ("monto_pagado", "otra"):
        motivos_deriva.append("base_distinta_del_capital")
    u = n["umbral_dias_citado"]
    if u is not None and u < 20 and dias is not None and u <= dias < 20:
        motivos_deriva.append("umbral_contractual_menor_a_20")
    motivo_juez = n["tribunal_resolvio"]
    return {"fila": {
        "nivel": n["nivel"] or "cobro_concreto",
        "fecha_hecho": _iso(n["fecha_hecho"]), "fecha_vencimiento_cuota": _iso(n["fecha_vencimiento_cuota"]),
        "fecha_pago_o_cobro": _iso(n["fecha_pago_o_cobro"]), "dias_atraso_al_cobro": dias,
        "pct_gastos_sobre_deuda": n["pct_gastos_sobre_deuda"], "base_pct": n["base_pct"], "tramo_deuda_uf": tramo,
        "capital_supuesto_uf": capital_uf, "datos": datos,
        "motor_detalle": resultado, "motor": motor_escala, "tribunal_resolvio": juez, "motivo_tribunal": motivo_juez,
        "coincide": motor_escala == juez,
        "coincide_motivo": (motivo_juez == "cobro_anticipado" and resultado == "ilegal_anticipado")
        or (motivo_juez == "exceso_sobre_tope" and resultado == "ilegal_exceso")
        or (motivo_juez == "legal" and resultado == "legal"),
        "deriva_a_abogado": bool(motivos_deriva), "motivos_derivacion": motivos_deriva,
        "razon": n["razon"],
    }}


def metricas_gastos(filas: list[dict]) -> dict:
    concretos = [f for f in filas if f["nivel"] != "clausula"]
    decide = [f for f in concretos if not f["deriva_a_abogado"]]
    clausulas = [f for f in filas if f["nivel"] == "clausula"]
    return {
        "cobros_concretos": len(concretos),
        "motor_decide": len(decide),
        "coinciden": sum(f["coincide"] for f in decide),
        "coinciden_tambien_en_motivo": sum(f["coincide_motivo"] for f in decide),
        "derivados_a_abogado": len(concretos) - len(decide),
        "tasa_derivacion": round((len(concretos) - len(decide)) / len(concretos), 3) if concretos else None,
        "peligrosos_motor_ilegal_tribunal_legal": sum(
            1 for f in decide if f["motor"] == "ilegal" and f["tribunal_resolvio"] == "legal"),
        "optimistas_motor_legal_tribunal_ilegal": sum(
            1 for f in decide if f["motor"] == "legal" and f["tribunal_resolvio"] == "ilegal"),
        "clausulas": {"total": len(clausulas), "coinciden": sum(f["coincide"] for f in clausulas)},
    }


# --- Definición de temas ------------------------------------------------------------------------------------


@dataclass
class Consulta:
    tribunal: str
    query: str
    filtros: dict = field(default_factory=dict)
    exige_extracto: tuple[str, ...] = ()  # al menos una de estas palabras en extracto o materias
    appeal_prefijos: tuple[str, ...] = ()  # si no está vacío, appeal_type debe empezar por uno de estos
    acepta_prefijos: tuple[str, ...] = ()  # appeal_type que se lee aunque el extracto no traiga la palabra
    excluye_prefijos: tuple[str, ...] = ()  # appeal_type que nunca se lee (otra rama)
    peso: int = 1  # candidatos que aporta por turno


@dataclass
class Tema:
    clave: str
    descripcion: str
    prompt: str
    evaluar: Callable[[dict], dict]
    metricas: Callable[[list[dict]], dict]
    consultas: list[Consulta]


def _por_anio(tribunal: str, query: str, filtros: dict | None = None, **kw) -> list[Consulta]:
    return [Consulta(tribunal, query, {**(filtros or {}), "from_date": f"{a}-01-01", "to_date": f"{a}-12-31"}, **kw)
            for a in ANIOS]


MATERIA_PAGARE = "PAGARÉ, COBRO DE"
MATERIA_PRESCRIPCION = "PRESCRIP.EXTINCIÓN DE ACCIONES, ADQUISICIÓN DE DERECHOS Y OT"
SIN_RAMAS_AJENAS = ("Civil", "(CIVIL)", "P.local", "Policía", "Policia")

# Gastos: el extracto (~700 caracteres) rara vez menciona la cobranza; las apelaciones de policía local se leen
# igual (son causas de consumo que contienen todas las palabras). Protección y laboral son ruido (hostigamiento,
# nulidad laboral).
FILTRO_GASTOS = {"exige_extracto": ("cobranz",), "acepta_prefijos": ("P.local",),
                 "excluye_prefijos": ("Protección", "Proteccion", "Laboral", "(CIVIL) APELACIÓN PROTECCIÓN",
                                      "Civil-proteccion", "Familia", "Penal", "Amparo")}

TEMAS: dict[str, Tema] = {
    "r01-pagare": Tema(
        "r01-pagare",
        "R01 y R01b: prescripción de la acción cambiaria o ejecutiva de un pagaré (arts. 98 y 100 Ley 18.092).",
        PROMPT_R01, evaluar_r01, metricas_r01,
        [
            *_por_anio("civil", "excepción prescripción 18.092", {"matter": MATERIA_PAGARE}, peso=2),
            *_por_anio("civil", "pagaré 18.092", {"matter": MATERIA_PRESCRIPCION}),
            *_por_anio("apelaciones", "pagaré prescripción 18.092", exige_extracto=("pagar",),
                       appeal_prefijos=("Civil",)),
            *_por_anio("suprema", "pagaré prescripción 18.092", exige_extracto=("pagar",)),
        ],
    ),
    "r02-r03-gastos": Tema(
        "r02-r03-gastos",
        "R02 y R03: gastos de cobranza extrajudicial sobre el tope 9/6/3 % o antes de 20 días (art. 37 Ley 19.496).",
        PROMPT_GASTOS, evaluar_gastos, metricas_gastos,
        [
            Consulta("apelaciones", "gastos cobranza extrajudicial 19.496 policía local", **FILTRO_GASTOS),
            Consulta("apelaciones", "gastos cobranza veinte días atraso", **FILTRO_GASTOS),
            Consulta("apelaciones", "honorarios cobranza extrajudicial 19.496", **FILTRO_GASTOS),
            Consulta("apelaciones", "cobro de gastos de cobranza antes de veinte días de atraso",
                     **FILTRO_GASTOS),
            Consulta("apelaciones", "gastos cobranza unidades fomento porcentaje consumidor",
                     **FILTRO_GASTOS),
            Consulta("apelaciones", "cobranza extrajudicial ley del consumidor", **FILTRO_GASTOS),
            Consulta("apelaciones", "gastos de cobranza", **FILTRO_GASTOS, appeal_prefijos=("P.local",)),
            Consulta("apelaciones", "cargo cobranza consumidor denuncia", **FILTRO_GASTOS,
                     appeal_prefijos=("P.local",)),
            Consulta("suprema", "gastos cobranza extrajudicial", **FILTRO_GASTOS),
            Consulta("suprema", "honorarios cobranza extrajudicial", **FILTRO_GASTOS),
            Consulta("suprema", "gastos de cobranza", **FILTRO_GASTOS),
            Consulta("civil", "gastos de cobranza extrajudicial artículo 37 Ley 19.496"),
            Consulta("civil", "demanda colectiva SERNAC gastos de cobranza extrajudicial"),
            Consulta("civil", "gastos cobranza extrajudicial 19.496 tope"),
        ],
    ),
}
ALIAS = {"r01": "r01-pagare", "pagare": "r01-pagare", "r02": "r02-r03-gastos", "r03": "r02-r03-gastos",
         "gastos": "r02-r03-gastos"}


# --- Candidatos ---------------------------------------------------------------------------------------------


def motivo_salto(r: dict, c: Consulta) -> str | None:
    """Por qué se salta un resultado sin leerlo (no gasta créditos), o None si se lee."""
    resultado = (r.get("outcome") or "").upper()
    tipo = r.get("appeal_type") or ""
    if any(x in resultado for x in NO_FONDO) or tipo.upper().strip() == "(CIVIL) CASACIÓN FORMA":
        return "no_es_de_fondo"
    if c.excluye_prefijos and tipo.startswith(c.excluye_prefijos):
        return "otra_materia"
    if c.appeal_prefijos and tipo and not tipo.startswith(c.appeal_prefijos):
        return "otra_materia"
    if c.acepta_prefijos and tipo.startswith(c.acepta_prefijos):
        return None
    if c.exige_extracto:
        texto = ((r.get("excerpt") or "") + " " + " ".join(r.get("matters") or [])).lower()
        if not any(p in texto for p in c.exige_extracto):
            return "otra_materia"
    return None


def _resultados(c: Consulta, rng: random.Random) -> Iterator[dict]:
    """Resultados de una consulta: página 1 y luego el resto de las páginas en orden aleatorio."""
    primera = buscar(c.tribunal, c.query, c.filtros, 1)
    yield from primera["results"]
    paginas = list(range(2, min(MAX_PAGINAS, int(primera.get("total_pages") or 1)) + 1))
    rng.shuffle(paginas)
    for p in paginas:
        yield from buscar(c.tribunal, c.query, c.filtros, p)["results"]


def candidatos(tema: Tema, n: int, semilla: int, indice: dict[str, str]) -> tuple[list[dict], dict]:
    """Hasta n candidatos, tomando por turnos de cada consulta. Deduplica por id (también contra otros temas)."""
    rng = random.Random(semilla)
    orden = list(tema.consultas)
    rng.shuffle(orden)
    iters = [(c, _resultados(c, random.Random(f"{semilla}|{c.tribunal}|{c.query}|{c.filtros}"))) for c in orden]
    elegidos: list[dict] = []
    saltos: dict[str, int] = {}
    vistos: set[str] = set()
    while iters and len(elegidos) < n:
        vivos = []
        for c, it in iters:
            tomados, agotado = 0, False
            while tomados < c.peso and len(elegidos) < n:
                try:
                    r = next(it)
                except StopIteration:
                    agotado = True
                    break
                except SinPresupuesto:
                    saltos["busqueda_sin_presupuesto"] = saltos.get("busqueda_sin_presupuesto", 0) + 1
                    agotado = True
                    break
                except Exception as e:  # noqa: BLE001 — una consulta que falla no detiene la corrida
                    print(f"  consulta {c.tribunal} '{c.query}' falló: {type(e).__name__}")
                    saltos["busqueda_fallida"] = saltos.get("busqueda_fallida", 0) + 1
                    agotado = True
                    break
                rid = f"{c.tribunal}:{r.get('id')}"
                if rid in vistos:
                    continue
                vistos.add(rid)
                if indice.get(rid, tema.clave) != tema.clave:
                    saltos["ya_usada_en_otro_tema"] = saltos.get("ya_usada_en_otro_tema", 0) + 1
                    continue
                if motivo := motivo_salto(r, c):
                    saltos[motivo] = saltos.get(motivo, 0) + 1
                    continue
                elegidos.append({**r, "id": r.get("id"), "tribunal": c.tribunal})
                tomados += 1
            if not agotado:
                vivos.append((c, it))
        iters = vivos
    return elegidos, saltos


# --- Lectura y extracción -----------------------------------------------------------------------------------


def _huella(prompt: str) -> str:
    return hashlib.sha1(prompt.encode()).hexdigest()[:12]


def extraer(tema: Tema, c: dict) -> dict:
    """Hechos extraídos (caché por tema, tribunal e id; se invalida si cambia el prompt)."""
    archivo = CACHE / "extraccion" / f"{tema.clave}_{c['tribunal']}_{c['id']}.json"
    huella = _huella(tema.prompt)
    guardado = _leer_json(archivo)
    if isinstance(guardado, dict) and guardado.get("prompt") == huella and isinstance(guardado.get("hechos"), dict):
        return guardado["hechos"]
    texto = leer_texto(c)
    if not texto.strip():
        raise SinTexto()
    hechos = _mistral_chat(tema.prompt, _recortar(texto))
    if not isinstance(hechos, dict):
        raise ValueError("extraccion_invalida")
    _escribir(archivo, json.dumps({"prompt": huella, "hechos": hechos}, ensure_ascii=False))
    return hechos


def _procesar(tema: Tema, c: dict) -> tuple[dict | None, str | None]:
    try:
        return extraer(tema, c), None
    except SinPresupuesto:
        return None, "presupuesto_agotado"
    except SinTexto:
        return None, "no_descargable"
    except Exception as e:  # noqa: BLE001 — una sentencia que falla es un descarte, no detiene la corrida
        print(f"  {c['tribunal']} {c.get('case_number')}: {type(e).__name__}")
        return None, "no_se_pudo_leer"


def _fila_base(c: dict) -> dict:
    return {"rol": c.get("case_number") or "", "tribunal": c.get("court") or c["tribunal"],
            "instancia_croma": c["tribunal"], "anio": c.get("case_year"), "fecha_sentencia": c.get("ruling_date")}


def correr(tema: Tema, n: int, concurrencia: int = 4, semilla: int = 42) -> dict:
    indice_path = CACHE / "indice.json"
    indice: dict[str, str] = _leer_json(indice_path) or {}
    elegidos, saltos = candidatos(tema, n, semilla, indice)
    for c in elegidos:
        indice[f"{c['tribunal']}:{c['id']}"] = tema.clave
    _escribir(indice_path, json.dumps(indice, ensure_ascii=False))

    with ThreadPoolExecutor(max_workers=max(1, concurrencia)) as ex:
        resultados = list(ex.map(lambda c: _procesar(tema, c), elegidos))

    filas, vacios, descartes = [], [], {}
    for c, (hechos, error) in zip(elegidos, resultados):
        if error:
            descartes[error] = descartes.get(error, 0) + 1
            continue
        try:
            ev = tema.evaluar(hechos)
        except Exception as e:  # noqa: BLE001
            print(f"  {c['tribunal']} {c.get('case_number')}: motor {type(e).__name__}")
            ev = {"descarte": "error_motor"}
        if ev.get("descarte"):
            descartes[ev["descarte"]] = descartes.get(ev["descarte"], 0) + 1
            if ev.get("vacio"):
                vacios.append({**_fila_base(c), **ev["fila"], "razon": anonimizar(hechos.get("razon"))})
            continue
        filas.append({**_fila_base(c), **ev["fila"], "razon": anonimizar(ev["fila"].get("razon"))})

    return {
        "tema": tema.clave, "descripcion": tema.descripcion, "fecha": date.today().isoformat(),
        "semilla": semilla, "fuente": "PJUD vía Croma (texto del endpoint de un fallo), hechos extraídos por Mistral",
        "consultas": [{"tribunal": c.tribunal, "query": c.query,
                       "filtros": {k: v for k, v in c.filtros.items() if k not in ("from_date", "to_date")}}
                      for c in _unicas(tema.consultas)],
        "creditos_croma_usados": _presupuesto.usados,
        "sentencias_leidas": len(elegidos), "usables": len(filas),
        "descartes": dict(sorted(descartes.items())), "saltadas_sin_leer": dict(sorted(saltos.items())),
        "metricas": tema.metricas(filas), "vacios_del_motor": vacios, "filas": filas,
    }


def _unicas(consultas: list[Consulta]) -> list[Consulta]:
    vistas, out = set(), []
    for c in consultas:
        clave = (c.tribunal, c.query, json.dumps({k: v for k, v in c.filtros.items()
                                                  if k not in ("from_date", "to_date")}, sort_keys=True))
        if clave not in vistas:
            vistas.add(clave)
            out.append(c)
    return out


# --- Escritura ----------------------------------------------------------------------------------------------


def verificar_salida(contenido: str) -> None:
    if _contiene_datos_personales(contenido):
        raise ValueError("La salida contiene un RUT, un monto o case_title: no se escribe.")


def escribir(r: dict) -> Path:
    SALIDA_DIR.mkdir(parents=True, exist_ok=True)
    contenido = json.dumps(r, ensure_ascii=False, indent=2) + "\n"
    verificar_salida(contenido)
    archivo = SALIDA_DIR / f"{r['tema']}.json"
    archivo.write_text(contenido, encoding="utf-8")
    escribir_resumen()
    return archivo


def escribir_resumen() -> Path:
    temas = {}
    for p in sorted(SALIDA_DIR.glob("*.json")):
        if p.name == "resumen.json":
            continue
        d = _leer_json(p)
        if isinstance(d, dict) and d.get("tema"):
            temas[d["tema"]] = {k: d.get(k) for k in ("descripcion", "fecha", "sentencias_leidas", "usables",
                                                      "descartes", "saltadas_sin_leer", "metricas")}
            temas[d["tema"]]["vacios_del_motor"] = len(d.get("vacios_del_motor") or [])
    resumen = {
        "fecha": date.today().isoformat(),
        "sentencias_leidas": sum(t["sentencias_leidas"] or 0 for t in temas.values()),
        "usables": sum(t["usables"] or 0 for t in temas.values()),
        "motor_decide": sum((t["metricas"] or {}).get("motor_decide", 0) for t in temas.values()),
        "coinciden": sum((t["metricas"] or {}).get("coinciden", 0) for t in temas.values()),
        "derivados_a_abogado": sum((t["metricas"] or {}).get("derivados_a_abogado", 0) for t in temas.values()),
        "temas": temas,
    }
    contenido = json.dumps(resumen, ensure_ascii=False, indent=2) + "\n"
    verificar_salida(contenido)
    archivo = SALIDA_DIR / "resumen.json"
    archivo.write_text(contenido, encoding="utf-8")
    return archivo


def imprimir(r: dict) -> None:
    m = r["metricas"]
    print(f"[{r['tema']}] {r['sentencias_leidas']} sentencias leídas, {r['usables']} usables, "
          f"{r['creditos_croma_usados']} créditos de Croma en esta corrida")
    print(f"  Descartes: {r['descartes']}  Saltadas sin leer: {r['saltadas_sin_leer']}")
    print(f"  El motor coincide con el tribunal en {m['coinciden']} de {m['motor_decide']} donde decide solo; "
          f"derivados a abogado: {m['derivados_a_abogado']}")
    for f in r["filas"]:
        if f.get("coincide") is False:
            print(f"  No coincide: rol {f['rol']} ({f['tribunal']}): motor {f['motor']}, "
                  f"tribunal {f['tribunal_resolvio']}. {f['razon']}")


def main(argv: list[str] | None = None) -> int:
    global _presupuesto
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--tema", required=True, help=f"{', '.join(TEMAS)} o todos")
    ap.add_argument("-n", type=int, default=40, help="máximo de sentencias a leer por tema")
    ap.add_argument("--concurrencia", type=int, default=4)
    ap.add_argument("--semilla", type=int, default=42)
    ap.add_argument("--max-creditos", type=int, default=800, help="tope de llamadas a Croma sin caché por corrida")
    a = ap.parse_args(argv)
    claves = list(TEMAS) if a.tema == "todos" else [ALIAS.get(a.tema, a.tema)]
    if any(k not in TEMAS for k in claves):
        print(f"Tema desconocido: {a.tema}. Opciones: {', '.join(TEMAS)} o todos.")
        return 2
    if modo_demo("CROMA_API_KEY") or modo_demo("MISTRAL_API_KEY"):
        print("Faltan CROMA_API_KEY o MISTRAL_API_KEY: este script usa fallos reales y no corre en modo demo.")
        return 2
    for k in claves:
        _presupuesto = Presupuesto(a.max_creditos)
        r = correr(TEMAS[k], a.n, a.concurrencia, a.semilla)
        archivo = escribir(r)
        imprimir(r)
        print(f"  Escrito en {archivo.relative_to(RAIZ)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
