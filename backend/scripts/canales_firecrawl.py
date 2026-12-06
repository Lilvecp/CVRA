"""Arma backend/config/canales_acreedores.json: canal oficial de acreedores reales comunes en Chile, con Firecrawl.

Uso (cwd=backend):
  .venv/bin/python scripts/canales_firecrawl.py                      # todos (máx. 15 llamadas a Firecrawl)
  .venv/bin/python scripts/canales_firecrawl.py --solo bci           # uno o más (por clave), mezcla con lo guardado
  ... --crudo /ruta/scratchpad    # guarda las respuestas crudas de Firecrawl para revisarlas (no en el repo)
  ... --max-llamadas 5
  ... --crudo /ruta/scratchpad --desde-crudo   # re-evalúa lo guardado (todas las rondas) sin gastar créditos
  ... --solo lapolar --ronda 2                    # solo la búsqueda de contacto

Por acreedor hace UNA búsqueda Firecrawl /v2/search acotada a su dominio oficial (includeDomains) que además
scrapea los 2 primeros resultados (markdown + links + extracción JSON). Del JSON solo se usan los candidatos cuyo
valor aparece LITERAL en la página (teléfono, correo o URL); la cita es la línea de la página donde aparece y el
propósito (repactación, reclamos o atención) sale del texto de la página alrededor del valor,
no del modelo. Si una página no responde o nada
se verifica, se reintenta con una búsqueda de contacto y, si tampoco, el acreedor se omite (se dice cuál).
Nunca se guarda un canal que no esté en el sitio del propio acreedor.

La clave va en FIRECRAWL_API_KEY (backend/.env) y nunca se imprime.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from datetime import date
from pathlib import Path
from urllib.parse import urlsplit

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.config import BACKEND_DIR, env  # noqa: E402

API = "https://api.firecrawl.dev/v2/search"
SALIDA = BACKEND_DIR / "config" / "canales_acreedores.json"
TIMEOUT_S = 120.0
PLANTILLAS = {1: "{q} repactación renegociación de deudas", 2: "{q} contacto atención clientes"}

FICTICIOS = ["Banco Andino", "Banco Austral", "Tienda Rubí", "Comercial Valle Sur SpA", "Cobranzas Rápidas SpA",
             "Caja Los Robles"]

# clave → nombre, alias (para el matching), dominios oficiales y nombre para la búsqueda
ACREEDORES = {
    "bancoestado": ("BancoEstado", ["Banco Estado", "Banco del Estado de Chile", "BancoEstado S.A."],
                    ["bancoestado.cl"], "BancoEstado"),
    "santander": ("Banco Santander", ["Santander", "Banco Santander Chile", "Banco Santander-Chile"],
                  ["santander.cl"], "Santander"),
    "bci": ("Bci", ["Banco Bci", "Banco de Crédito e Inversiones", "BCI"], ["bci.cl"], "Bci"),
    "bancochile": ("Banco de Chile", ["Banco Chile", "BancoChile"], ["bancochile.cl"], "Banco de Chile"),
    "scotiabank": ("Scotiabank", ["Scotiabank Chile", "Banco Scotiabank"], ["scotiabankchile.cl", "scotiabank.cl"],
                   "Scotiabank"),
    "itau": ("Itaú", ["Banco Itaú", "Banco Itaú Chile", "Itaú Corpbanca", "Itau"], ["itau.cl"], "Itaú"),
    "falabella": ("Banco Falabella", ["Falabella", "CMR Falabella", "CMR", "Promotora CMR Falabella"],
                  ["bancofalabella.cl"], "Banco Falabella CMR"),
    "ripley": ("Banco Ripley", ["Ripley", "Tarjeta Ripley"], ["bancoripley.cl"], "Banco Ripley"),
    "cencosud": ("Tarjeta Cencosud Scotiabank", ["Cencosud", "Tarjeta Cencosud", "Cencosud Scotiabank",
                                                  "Scotiabank Cencosud"],
                 ["tarjetacencosud.cl", "cencosudscotiabank.cl"], "Tarjeta Cencosud Scotiabank"),
    "tricot": ("Tricot", ["Tarjeta Tricot"], ["tricot.cl"], "Tricot tarjeta"),
    "lapolar": ("La Polar", ["Tarjeta La Polar", "Empresas La Polar"], ["lapolar.cl"], "La Polar tarjeta"),
}

PROMPT = (
    "De ESTA página, extrae los canales oficiales que la página indica para repactar, renegociar o reprogramar "
    "deudas o créditos. Si no hay, los canales de atención a clientes o de reclamos. Por cada canal: tipo "
    "(formulario = URL de un formulario o página para hacer la solicitud; correo; telefono; sucursal_virtual = "
    "banca en línea o app), valor copiado EXACTAMENTE como aparece en la página (número tal cual, correo tal cual "
    "o URL completa) y la frase de la página donde aparece. No inventes nada: si la página no muestra canales, "
    "devuelve la lista vacía."
)
SCHEMA = {
    "type": "object",
    "properties": {"canales": {"type": "array", "items": {
        "type": "object",
        "properties": {
            "tipo": {"type": "string", "enum": ["formulario", "correo", "telefono", "sucursal_virtual"]},
            "valor": {"type": "string"},
            "frase": {"type": "string"},
        },
        "required": ["tipo", "valor"],
    }}},
    "required": ["canales"],
}

_RE_REPACTA = re.compile(r"repact|renegoci|reprogram|refinanc|normaliza|regulariz|ordenar? (tus? )?deuda|deuda morosa"
                         r"|facilidad(es)? de pago|consolida", re.I)
_RE_RECLAMO = re.compile(r"reclamo", re.I)
_RE_CREDITO = re.compile(r"tarjeta|cr[eé]dito|deuda|cobranza", re.I)
# canales que no sirven para enviar una propuesta: emergencias, robo, tribunales, empresas, boletas...
_RE_NO_SIRVE = re.compile(r"emergencia|robo|fraude|extrav|bloqueo|oficio|tribunal|boleta|extranjero|\bempresas?\b"
                          r"|vale(s)? vista|prensa|inversionista|proveedor|denuncia|certificado|e-?commerce", re.I)
_RE_CORREO = re.compile(r"^[\w.+-]+@[\w-]+(\.[\w-]+)+$")
_RE_SOLO_LINK = re.compile(r"^\s*(?:[-*]|\d+\.)?\s*!?\[[^\]]*\]\([^)]*\)\s*$")
_RANGO_PROPOSITO = {"repactacion": 0, "atencion": 1, "reclamos": 2}
_RANGO_TIPO = {"formulario": 0, "correo": 1, "telefono": 2, "sucursal_virtual": 3}
LINEAS_CONTEXTO = 6


def _colapsar(s: str) -> str:
    return re.sub(r"\s+", " ", s or "").strip().lower()


def _limpiar(linea: str) -> str:
    """Texto visible de una línea markdown: sin imágenes, con el texto de los links, sin ** ni escapes."""
    s = re.sub(r"!\[[^\]]*\]\([^)]*\)", " ", linea)
    s = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", s)
    s = re.sub(r"\]\([^)]*\)", "", s).replace("[", "")  # link que empezó en la línea anterior
    s = re.sub(r"\\(.)", r"\1", s).replace("**", "").replace("__", "")
    return re.sub(r"\s+", " ", s).strip(" #>-*")


def _recortar(texto: str, centro: int, largo: int = 300) -> str:
    if len(texto) <= largo:
        return texto
    ini = max(0, min(centro - largo // 2, len(texto) - largo))
    trozo = texto[ini:ini + largo]
    if ini > 0:
        trozo = trozo.split(" ", 1)[-1]
    if ini + largo < len(texto):
        trozo = trozo.rsplit(" ", 1)[0]
    return trozo.strip()


def _host_oficial(url: str, dominios: list[str]) -> bool:
    try:
        p = urlsplit(url)
    except ValueError:
        return False
    host = (p.hostname or "").lower().rstrip(".")
    return p.scheme == "https" and any(host == d or host.endswith("." + d) for d in dominios)


def _digitos(s: str) -> str:
    return re.sub(r"\D", "", s)


def _solapa(frase: str, contexto: str) -> bool:
    """True si la mayoría de las palabras de la frase del extractor están en el contexto."""
    palabras = {w for w in re.findall(r"\w{4,}", _colapsar(frase))}
    return bool(palabras) and len(palabras & set(re.findall(r"\w{4,}", _colapsar(contexto)))) >= 0.6 * len(palabras)


def _ubicar(valor: str, markdown: str, frase: str = "") -> tuple[str | None, str]:
    """(cita, contexto): la línea de la página donde aparece el valor y las líneas de texto anteriores.

    Si el valor aparece varias veces, prefiere la aparición que no es de emergencias, robo, etc., la que calza con
    la frase del extractor y la que habla de repactar. Si la línea es muy corta ("Llámanos", "Conoce más"), la cita
    suma la línea de texto anterior (texto contiguo de la página).
    """
    v = _colapsar(valor)
    lineas = markdown.splitlines()
    apariciones = []
    for i, linea in enumerate(lineas):
        if v not in _colapsar(linea):
            continue
        limpia = _limpiar(linea)
        previas = [_limpiar(x) for x in lineas[max(0, i - 40):i] if x.strip() and not _RE_SOLO_LINK.match(x)]
        previas = [x for x in previas if x]
        if len(limpia) < 60 and previas:
            limpia = f"{previas[-1]} {limpia}"
        pos = limpia.lower().find(v)
        cita = _recortar(limpia, pos if pos >= 0 else len(limpia))
        contexto = " ".join([*previas[-LINEAS_CONTEXTO:], limpia])
        apariciones.append((bool(_RE_NO_SIRVE.search(cita)), not _solapa(frase, contexto),
                            not _RE_REPACTA.search(contexto), len(apariciones), cita, contexto))
    if not apariciones:
        return None, ""
    *_, cita, contexto = min(apariciones)
    return cita, contexto


def verificar(candidato: dict, markdown: str, links: list[str], dominios: list[str]) -> dict | None:
    """Deja el candidato solo si su valor está literal en la página. Devuelve tipo, valor, cita y propósito."""
    tipo, valor = candidato.get("tipo"), (candidato.get("valor") or "").strip()
    if tipo not in _RANGO_TIPO or not valor or len(valor) > 300:
        return None
    md = _colapsar(markdown)
    if tipo in ("formulario", "sucursal_virtual"):
        if not _host_oficial(valor, dominios) or not (valor in links or _colapsar(valor) in md):
            return None
    elif tipo == "correo":
        if not _RE_CORREO.match(valor) or _colapsar(valor) not in md:
            return None
    else:  # teléfono: 9 a 11 dígitos y escrito así en la página
        if not 9 <= len(_digitos(valor)) <= 11 or _colapsar(valor) not in md:
            return None
    frase = _limpiar(candidato.get("frase") or "")
    cita, contexto = _ubicar(valor, markdown, frase)
    if not cita and frase and _colapsar(frase) in _colapsar(" ".join(_limpiar(x) for x in markdown.splitlines())):
        cita = contexto = _recortar(frase, 0)
    if _RE_NO_SIRVE.search(cita or "") or _RE_NO_SIRVE.search(frase):
        return None
    proposito = ("repactacion" if _RE_REPACTA.search(contexto) or _RE_REPACTA.search(valor)
                 else "reclamos" if _RE_RECLAMO.search(contexto) else "atencion")
    return {"tipo": tipo, "valor": valor, "cita": cita, "proposito": proposito}


def mejor_canal(resultados: list[dict], dominios: list[str]) -> dict | None:
    """Entre las páginas de una búsqueda, el canal verificado más útil.

    Orden: propósito (repactación > atención > reclamos), tipo (correo > formulario > teléfono > sucursal virtual),
    cita que habla de repactar, cita que habla de tarjeta, crédito o deuda; a igualdad, el orden de la página.
    """
    verificados = []
    for r in resultados:
        url = (r.get("metadata") or {}).get("sourceURL") or r.get("url") or ""
        if not _host_oficial(url, dominios):
            continue
        markdown, links = r.get("markdown") or "", r.get("links") or []
        for c in (r.get("json") or {}).get("canales") or []:
            v = verificar(c, markdown, links, dominios) if isinstance(c, dict) else None
            if v and v["cita"]:
                verificados.append(v | {"url_fuente": url})
    if not verificados:
        return None
    return min(verificados, key=lambda v: (_RANGO_PROPOSITO[v["proposito"]], _RANGO_TIPO[v["tipo"]],
                                           not _RE_REPACTA.search(v["cita"]), not _RE_CREDITO.search(v["cita"])))


def buscar(cliente: httpx.Client, clave: str, consulta: str, dominios: list[str]) -> list[dict]:
    r = cliente.post(API, headers={"Authorization": f"Bearer {clave}"}, json={
        "query": consulta, "limit": 2, "country": "CL", "location": "Chile", "includeDomains": dominios,
        "timeout": int(TIMEOUT_S * 1000) - 10000,
        "scrapeOptions": {"formats": ["markdown", "links", {"type": "json", "prompt": PROMPT, "schema": SCHEMA}],
                          "onlyMainContent": False},
    })
    if r.status_code >= 400:
        raise RuntimeError(f"HTTP {r.status_code}")
    datos = r.json().get("data") or {}
    return (datos.get("web") if isinstance(datos, dict) else datos) or []


def cargar() -> dict:
    try:
        return json.loads(SALIDA.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--solo", nargs="*", choices=sorted(ACREEDORES), help="claves a consultar (por defecto todas)")
    ap.add_argument("--max-llamadas", type=int, default=15)
    ap.add_argument("--crudo", type=Path, help="carpeta donde guardar las respuestas crudas (fuera del repo)")
    ap.add_argument("--desde-crudo", action="store_true",
                    help="re-evalúa las respuestas guardadas en --crudo (todas sus rondas), sin llamar a Firecrawl")
    ap.add_argument("--ronda", type=int, choices=sorted(PLANTILLAS),
                    help="solo esa búsqueda (1: repactación, 2: contacto); por defecto la 2 es el reintento de la 1")
    args = ap.parse_args()
    if args.desde_crudo and not args.crudo:
        ap.error("--desde-crudo necesita --crudo")
    clave = "" if args.desde_crudo else env("FIRECRAWL_API_KEY")
    if not clave and not args.desde_crudo:
        print("Falta FIRECRAWL_API_KEY en backend/.env")
        return 1
    claves = args.solo or list(ACREEDORES)
    previo = {e["clave"]: e for e in cargar().get("acreedores", []) if "clave" in e}
    nuevos: dict[str, dict] = {}
    llamadas = 0

    def registrar(k: str, resultados: list[dict], consultado: str, etiqueta: str) -> None:
        nombre, alias, dominios, _ = ACREEDORES[k]
        canal = mejor_canal(resultados, dominios)
        if not canal:
            urls = [(r.get("metadata") or {}).get("sourceURL") or r.get("url") for r in resultados]
            print(f"  {k} ({etiqueta}): nada verificable en {urls}")
            return
        nuevos[k] = {"clave": k, "acreedor": nombre, "alias": alias, "dominios": dominios, **canal,
                     "consultado": consultado}
        print(f"  {k}: {canal['tipo']} ({canal['proposito']}) en {canal['url_fuente']}")

    if args.desde_crudo:
        for k in claves:
            archivos = [args.crudo / f"{k}_{n}.json" for n in PLANTILLAS if (args.crudo / f"{k}_{n}.json").exists()]
            if archivos:
                resultados = [r for a in archivos for r in json.loads(a.read_text(encoding="utf-8"))]
                consultado = max(date.fromtimestamp(a.stat().st_mtime) for a in archivos).isoformat()
                registrar(k, resultados, consultado, "crudo")
    else:
        with httpx.Client(timeout=TIMEOUT_S) as cliente:
            for ronda in [args.ronda] if args.ronda else sorted(PLANTILLAS):
                for k in claves:
                    if k in nuevos:
                        continue
                    if llamadas >= args.max_llamadas:
                        print(f"  {k}: sin llamadas disponibles (máx. {args.max_llamadas})")
                        continue
                    _, _, dominios, q = ACREEDORES[k]
                    llamadas += 1
                    try:
                        resultados = buscar(cliente, clave, PLANTILLAS[ronda].format(q=q), dominios)
                    except (httpx.HTTPError, RuntimeError, ValueError) as e:
                        print(f"  {k} (ronda {ronda}): Firecrawl no respondió ({type(e).__name__}: {e})")
                        continue
                    if args.crudo:
                        args.crudo.mkdir(parents=True, exist_ok=True)
                        (args.crudo / f"{k}_{ronda}.json").write_text(
                            json.dumps(resultados, ensure_ascii=False, indent=1), encoding="utf-8")
                    registrar(k, resultados, date.today().isoformat(), f"ronda {ronda}")
    faltan = [k for k in claves if k not in nuevos]
    for k in faltan:
        if k in previo:
            print(f"  {k}: se mantiene lo guardado el {previo[k]['consultado']}")
    final = previo | nuevos
    salida = {
        "nota": ("Canal oficial de cada acreedor para enviar una propuesta de repactación, sacado con Firecrawl "
                 "(scripts/canales_firecrawl.py) del sitio del propio acreedor. El valor y la cita aparecen literal "
                 "en url_fuente el día consultado; el propósito sale del texto de la página alrededor del valor. "
                 "Los acreedores ficticios de la demo no tienen canal: la propuesta dice que se envíe por el canal "
                 "que aparece en el contrato."),
        "ficticios": FICTICIOS,
        "acreedores": [final[k] for k in ACREEDORES if k in final],
    }
    SALIDA.write_text(json.dumps(salida, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"{len(salida['acreedores'])} acreedores en {SALIDA.relative_to(BACKEND_DIR)} · {llamadas} llamadas"
          + (f" · sin canal: {', '.join(faltan)}" if faltan else ""))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
