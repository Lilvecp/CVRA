"""Cliente Croma: texto vigente de LeyChile y fallos de la Corte Suprema (PJUD).

Croma no filtra por número de artículo: se busca por texto y se confirma el artículo en el resultado.
Sin CROMA_API_KEY devuelve citas de demo marcadas como tales (nunca se presentan como texto legal real).
"""
from datetime import date

import httpx
from pydantic import BaseModel

from app.config import env, modo_demo

RUTA_LEYES = "/cl/leychile/articles-search/v1"
RUTA_FALLOS = "/cl/pjud/supreme-court-rulings-search/v1"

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


def _post(ruta: str, consulta: str, limite: int) -> list[dict]:
    r = httpx.post(
        env("CROMA_BASE_URL", "https://api.croma.run") + ruta,
        json={"query": consulta, "limit": limite},
        headers={"Authorization": f"Bearer {env('CROMA_API_KEY')}"},
        timeout=30,
    )
    r.raise_for_status()
    datos = r.json()
    # La forma exacta de la respuesta se confirma en la mesa de Croma; aceptamos las variantes comunes.
    if isinstance(datos, list):
        return datos
    for clave in ("results", "data", "items", "articles", "rulings"):
        if isinstance(datos.get(clave), list):
            return datos[clave]
    return []


def _campo(d: dict, *claves: str) -> str:
    for c in claves:
        if d.get(c):
            return str(d[c])
    return ""


def citar_ley(norma: str, articulo: str, tema: str = "") -> Cita:
    if modo_demo("CROMA_API_KEY"):
        return Cita(norma=norma, articulo=articulo, texto=TEXTO_DEMO, fuente="LeyChile vía Croma (demo)",
                    fecha_consulta=_hoy(), demo=True)
    resultados = _post(RUTA_LEYES, f"{norma} artículo {articulo} {tema}".strip(), 5)
    # Confirmar el artículo: preferir el resultado cuyo número coincide.
    elegido = next(
        (r for r in resultados if _campo(r, "article", "articulo", "number").strip(" .°º") == articulo),
        resultados[0] if resultados else None,
    )
    if not elegido:
        return Cita(norma=norma, articulo=articulo, texto=TEXTO_DEMO, fuente="Sin resultado en Croma",
                    fecha_consulta=_hoy(), demo=True)
    return Cita(
        norma=_campo(elegido, "norm", "norma", "law_title", "title") or norma,
        articulo=_campo(elegido, "article", "articulo", "number") or articulo,
        texto=_campo(elegido, "text", "texto", "content", "body"),
        fuente="LeyChile vía Croma",
        fecha_consulta=_hoy(),
        url=_campo(elegido, "url", "link", "source_url"),
        croma_id=_campo(elegido, "id", "_id"),
    )


def citar_fallo(tema: str) -> Cita:
    if modo_demo("CROMA_API_KEY"):
        return Cita(norma="Corte Suprema", rol="demo", texto=FALLO_DEMO, fuente="PJUD vía Croma (demo)",
                    fecha_consulta=_hoy(), demo=True)
    resultados = _post(RUTA_FALLOS, tema, 3)
    if not resultados:
        return Cita(norma="Corte Suprema", rol="", texto=FALLO_DEMO, fuente="Sin resultado en Croma",
                    fecha_consulta=_hoy(), demo=True)
    f = resultados[0]
    return Cita(
        norma="Corte Suprema",
        rol=_campo(f, "rol", "case_number", "role"),
        texto=_campo(f, "summary", "extract", "text", "texto", "content")[:1200],
        fuente="PJUD vía Croma",
        fecha_consulta=_hoy(),
        url=_campo(f, "url", "link"),
        croma_id=_campo(f, "id", "_id"),
    )
