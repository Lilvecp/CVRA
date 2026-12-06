"""Cliente Croma: texto vigente de LeyChile y fallos de la Corte Suprema (PJUD).

Croma no filtra por número de artículo: se busca por texto y se confirma el artículo en el resultado.
Sin CROMA_API_KEY devuelve citas de demo marcadas como tales (nunca se presentan como texto legal real).
"""
import hashlib
import json
import re
from datetime import date
from pathlib import Path

import httpx
from pydantic import BaseModel

from app.config import env, modo_demo

RUTA_LEYES = "/cl/leychile/articles-search/v1"
RUTA_FALLOS = "/cl/pjud/supreme-court-rulings-search/v1"
# tribunal → ruta de búsqueda. Las Cortes de Apelaciones resuelven los recursos de protección por hostigamiento.
RUTAS_TRIBUNAL = {
    "suprema": RUTA_FALLOS,
    "apelaciones": "/cl/pjud/appeals-court-rulings-search/v1",
    "civil": "/cl/pjud/civil-court-rulings-search/v1",
}

TEXTO_DEMO = "[Texto de demo: en vivo aquí va el texto vigente que entrega Croma desde LeyChile.]"
FALLO_DEMO = "[Extracto de demo: en vivo aquí va el fallo que entrega Croma desde PJUD.]"


class Cita(BaseModel):
    norma: str
    articulo: str = ""
    rol: str = ""
    texto: str
    fuente: str
    fecha_consulta: str
    url: str = ""
    croma_id: str = ""
    demo: bool = False


def _hoy() -> str:
    return date.today().strftime("%d-%m-%Y")


# Caché en disco para la demo sin internet: respuesta de Croma por (ruta, consulta, límite).
# Primero se lee el disco: con wifi caído la demo no espera timeouts. Solo contiene texto legal público
# y fallos de PJUD (la consulta es la norma o el tema, sin datos de la persona), por eso va al repo.
# CROMA_CACHE=0 la desactiva; CROMA_CACHE=refrescar vuelve a pedir y sobrescribe.
CACHE_DIR = Path(__file__).resolve().parents[2] / "cache" / "croma"


def _ruta_cache(ruta: str, consulta: str, limite: int) -> Path:
    clave = hashlib.sha1(f"{ruta}|{consulta}|{limite}".encode()).hexdigest()[:20]
    return CACHE_DIR / f"{clave}.json"


def _post(ruta: str, consulta: str, limite: int) -> list[dict]:
    modo = env("CROMA_CACHE", "1")
    archivo = _ruta_cache(ruta, consulta, limite)
    if modo == "1" and archivo.exists():
        return json.loads(archivo.read_text())["resultados"]
    try:
        resultados = _post_red(ruta, consulta, limite)
    except (httpx.HTTPError, OSError):
        if modo != "0" and archivo.exists():
            return json.loads(archivo.read_text())["resultados"]
        raise
    if modo != "0":
        CACHE_DIR.mkdir(parents=True, exist_ok=True)
        archivo.write_text(json.dumps({"ruta": ruta, "consulta": consulta, "limite": limite,
                                       "resultados": resultados}, ensure_ascii=False))
    return resultados


def _post_red(ruta: str, consulta: str, limite: int) -> list[dict]:
    r = httpx.post(
        env("CROMA_BASE_URL", "https://api.croma.run") + ruta,
        json={"query": consulta, "limit": limite, "per_page": min(limite, 50)},
        headers={"Authorization": f"Bearer {env('CROMA_API_KEY')}"},
        timeout=30,
    )
    r.raise_for_status()
    datos = r.json()
    # Forma confirmada (5 dic 2026): {"data": {"results": [...], "total": n, ...}}
    if isinstance(datos, dict) and isinstance(datos.get("data"), dict):
        datos = datos["data"]
    if isinstance(datos, list):
        return datos
    for clave in ("results", "items"):
        if isinstance(datos.get(clave), list):
            return datos[clave]
    return []


def limpiar_texto_ley(texto: str) -> str:
    """LeyChile trae una segunda columna con anotaciones ("Ley N° 19.496 / Art. 37 / D.O. ...").
    Se corta cada línea donde empieza esa columna y se colapsan espacios."""
    lineas = []
    for linea in texto.splitlines():
        if re.match(r"^\s{30,}\S", linea):  # línea que es solo anotación de margen
            continue
        linea = re.split(r"(?<=\S)\s{8,}", linea, maxsplit=1)
        lineas.append(linea[0] if len(linea) == 1 else linea[0])
    plano = " ".join(" ".join(lineas).split())
    return plano


def _num_articulo(nombre: str) -> str:
    return re.sub(r"[^0-9a-zA-Z]", "", (nombre or "").replace("º", "").replace("°", "")).lower()


def _campo(d: dict, *claves: str) -> str:
    for c in claves:
        if d.get(c):
            return str(d[c])
    return ""


LARGO_CITA = 2000  # voz y cartas: basta el comienzo del artículo
LARGO_POR_QUE = 9000  # "¿Por qué?": el artículo completo, para mostrar el inciso que aplica (art. 37 ~6.900)


def citar_ley(norma: str, articulo: str, tema: str = "", largo: int = LARGO_CITA) -> Cita:
    if modo_demo("CROMA_API_KEY"):
        return Cita(norma=norma, articulo=articulo, texto=TEXTO_DEMO, fuente="LeyChile vía Croma (demo)",
                    fecha_consulta=_hoy(), demo=True)
    resultados = _post(RUTA_LEYES, f"{norma} artículo {articulo} {tema}".strip(), 5)
    vigentes = [r for r in resultados if not r.get("repealed")]
    elegido = next((r for r in vigentes if _num_articulo(r.get("name", "")) == _num_articulo(articulo)), None)
    if not elegido:
        # Croma no cubre todas las normas (p. ej. Código Civil y Ley 18.092 al 5 dic 2026):
        # se deja la referencia sin inventar texto.
        return Cita(norma=norma, articulo=articulo,
                    texto=f"Art. {articulo} de {norma}. Texto no disponible en Croma: revisar en LeyChile.",
                    fuente="Referencia (sin texto en Croma)", fecha_consulta=_hoy())
    nombre_norma = elegido.get("norm_name") or norma
    return Cita(
        norma=norma if nombre_norma == norma else f"{norma} ({nombre_norma})",
        articulo=elegido.get("name") or articulo,
        texto=limpiar_texto_ley(elegido.get("text", ""))[:largo],
        fuente=f"LeyChile vía Croma, versión {elegido.get('version_date', '')}".strip(", "),
        fecha_consulta=_hoy(),
        url=f"https://www.bcn.cl/leychile/navegar?idNorma={elegido['norm_id']}" if elegido.get("norm_id") else "",
        croma_id=str(elegido.get("part_id", "")),
    )


_VACIAS = {"de", "la", "el", "los", "las", "del", "en", "por", "con", "para", "ley", "artículo", "articulo", "art"}


def _puntaje(fallo: dict, palabras: list[str]) -> float:
    """Pertinencia simple: palabras del tema presentes en descriptores, carátula y extracto."""
    texto = " ".join([fallo.get("case_title") or "", " ".join(fallo.get("descriptors") or []),
                      fallo.get("excerpt") or ""]).lower()
    descriptores = " ".join(fallo.get("descriptors") or []).lower()
    puntos = sum(2 if p in descriptores else 1 for p in palabras if p in texto)
    return puntos + (0.5 if fallo.get("document_status") == "kept" else 0) + (fallo.get("case_year") or 0) / 10000


_NOMBRE_TRIBUNAL = {"suprema": "Corte Suprema", "apelaciones": "Corte de Apelaciones", "civil": "Juzgado civil"}


def _resultado_favorable(fallo: dict) -> float:
    """En apelaciones y juzgados civiles hay de todo: se prefiere lo acogido y se evita citar lo rechazado."""
    resultado = (fallo.get("outcome") or "").upper()
    if "RECHAZ" in resultado or "INADMISIB" in resultado:
        return -100
    return 3 if "ACOG" in resultado or "CONFIRM" in resultado else 0


def citar_fallo(tema: str, palabras: list[str] | None = None, tribunal: str = "suprema") -> Cita:
    if modo_demo("CROMA_API_KEY"):
        return Cita(norma=_NOMBRE_TRIBUNAL.get(tribunal, "Corte Suprema"), rol="demo", texto=FALLO_DEMO, fuente="PJUD vía Croma (demo)",
                    fecha_consulta=_hoy(), demo=True)
    resultados = _post(RUTAS_TRIBUNAL.get(tribunal, RUTA_FALLOS), tema, 20 if tribunal == "suprema" else 50)
    if tribunal != "suprema":
        # Sin rechazados, y con al menos una palabra clave en carátula, descriptores o extracto (pertinencia mínima).
        exigidas = [p.lower() for p in (palabras or [])]
        resultados = [r for r in resultados if _resultado_favorable(r) > -100
                      and (not exigidas or _puntaje(r, exigidas) >= 1)]
    if not resultados:
        return Cita(norma=_NOMBRE_TRIBUNAL.get(tribunal, "Corte Suprema"), rol="", texto=FALLO_DEMO, fuente="Sin resultado en Croma",
                    fecha_consulta=_hoy(), demo=True)
    # Croma ordena por texto; reordenamos por pertinencia al tema (descriptores pesan doble).
    claves = [p.lower() for p in (palabras or re.findall(r"[\wáéíóúñ]{5,}", tema.lower())) if p.lower() not in _VACIAS]
    f = max(resultados, key=lambda r: _puntaje(r, claves) + (_resultado_favorable(r) if tribunal != "suprema" else 0))
    fecha = f.get("ruling_date") or ""
    if fecha:
        fecha = date.fromisoformat(fecha).strftime("%d-%m-%Y")
    caratula = f.get("case_title") or "Carátula anonimizada"
    extracto = " ".join((f.get("excerpt") or "").split())[:600]
    return Cita(
        norma="Corte Suprema" if tribunal == "suprema" else (f.get("court") or "Poder Judicial"),
        rol=f.get("case_number", ""),
        texto=f"{caratula}, sentencia de {fecha} ({f.get('appeal_type', '')}, {f.get('outcome', '')}). {extracto}".strip(),
        fuente="PJUD vía Croma" + ("" if tribunal == "suprema" else " (primera o segunda instancia: verificar si fue apelado)"),
        fecha_consulta=_hoy(),
        url=f.get("document_url") or "",
        croma_id=str(f.get("id", "")),
    )
