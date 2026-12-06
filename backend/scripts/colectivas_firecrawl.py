"""Arma backend/config/colectivas_sernac.json: juicios colectivos y PVC del SERNAC contra acreedores financieros.

Uso (cwd=backend):
  .venv/bin/python scripts/colectivas_firecrawl.py                       # lee los 6 listados (6 llamadas a Firecrawl)
  ... --crudo /ruta/scratchpad      # además guarda el markdown crudo de cada listado (fuera del repo)
  ... --crudo /ruta/scratchpad --desde-crudo   # re-evalúa lo guardado sin gastar créditos
  ... --max-llamadas 3

Fuente: el registro "Estado de juicios colectivos y PVC" de sernac.cl
(https://www.sernac.cl/portal/609/w3-propertyname-718.html). Cada listado (juicios en proceso, terminados, SERNAC no
es parte, PVC en proceso, en implementación y cerrados) trae todas las fichas en una sola página, con este formato:

    ### [Juicio: SERNAC - BANCO SANTANDER (datos personales)](https://www.sernac.cl/portal/609/w3-article-88460.html)
    Mecanismo de protección: Juicios Colectivos
    Proveedor: BANCO SANTANDER CHILE S.A.
    Estado JC: EN PROGRESO
    Fecha demanda: 19 de febrero de 2026

Se lee cada listado con Firecrawl /v2/scrape (markdown) y se parsea sin LLM: título, proveedor, materia, estado y
fecha se copian literal de la página, y la URL de la ficha es la del link del título (siempre en sernac.cl). Una
ficha se asigna a un acreedor solo si el campo "Proveedor" nombra a esa persona jurídica (PROVEEDOR, abajo): una
filial de la misma marca (seguros, corredora, retail) no cuenta. Nada se inventa: si un listado no responde se
mantiene lo guardado antes y se dice cuál.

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

API = "https://api.firecrawl.dev/v2/scrape"
SALIDA = BACKEND_DIR / "config" / "colectivas_sernac.json"
TIMEOUT_S = 120.0
REGISTRO = "https://www.sernac.cl/portal/609/w3-propertyname-718.html"

# clave → URL del listado. Al ordenar los casos de un acreedor van primero los de listados abiertos (ABIERTOS), y
# dentro de cada grupo del más nuevo al más antiguo.
FUENTES = {
    "jc_en_proceso": "https://www.sernac.cl/portal/609/w3-propertyvalue-59114.html",
    "pvc_en_proceso": "https://www.sernac.cl/portal/609/w3-propertyvalue-63400.html",
    "pvc_en_implementacion": "https://www.sernac.cl/portal/609/w3-propertyvalue-66164.html",
    "jc_terminados": "https://www.sernac.cl/portal/609/w3-propertyvalue-59115.html",
    "pvc_cerrados": "https://www.sernac.cl/portal/609/w3-propertyvalue-64485.html",
    "jc_no_es_parte": "https://www.sernac.cl/portal/609/w3-propertyvalue-67434.html",
}

ABIERTOS = {"jc_en_proceso", "pvc_en_proceso", "pvc_en_implementacion"}

FICTICIOS = ["Banco Andino", "Banco Austral", "Tienda Rubí", "Comercial Valle Sur SpA", "Retail Ejemplo",
             "Cobranzas Rápidas SpA", "Caja Los Robles"]

# clave → (nombre, alias para calzar el nombre del informe, regex sobre el campo "Proveedor" del SERNAC).
# La regex nombra a la persona jurídica que da el crédito: "BANCO SANTANDER" sí, "ZURICH SANTANDER SEGUROS" no;
# "CMR FALABELLA" sí, "FALABELLA RETAIL" no. Sin \b al inicio de los nombres largos porque el SERNAC a veces pega
# dos proveedores sin espacio ("...SpAINVERSIONES Y TARJETAS S.A.").
ACREEDORES = {
    "bancoestado": ("BancoEstado", ["Banco Estado", "Banco del Estado de Chile", "BancoEstado S.A."],
                    r"BANCO\s+(DEL\s+)?ESTADO\b"),
    "santander": ("Banco Santander", ["Santander", "Banco Santander Chile", "Banco Santander-Chile"],
                  r"BANCO\s+SANTANDER\b"),
    "bci": ("Bci", ["Banco Bci", "Banco de Crédito e Inversiones", "BCI"],
            r"BANCO\s+(BCI\b|DE\s+CR[EÉ]DITO\s+E\s+INVERSIONES)"),
    "bancochile": ("Banco de Chile", ["Banco Chile", "BancoChile"], r"BANCO\s+(DE\s+)?CHILE\b"),
    "scotiabank": ("Scotiabank", ["Scotiabank Chile", "Banco Scotiabank"], r"SCOTIABANK\b"),
    "itau": ("Itaú", ["Banco Itaú", "Banco Itaú Chile", "Itaú Corpbanca", "Itau"], r"BANCO\s+ITA[UÚ]\b"),
    "bancofalabella": ("Banco Falabella", ["Banco Falabella S.A."], r"BANCO\s+FALABELLA\b"),
    "cmr": ("CMR Falabella", ["Promotora CMR Falabella", "Promotora CMR Falabella S.A.", "Tarjeta CMR"],
            r"(?<![A-Z])CMR\s+FALABELLA\b"),
    "bancoripley": ("Banco Ripley", ["Banco Ripley S.A."], r"BANCO\s+RIPLEY\b"),
    "car": ("CAR S.A. (Tarjeta Ripley)", ["CAR S.A.", "Tarjeta Ripley"], r"(?<![A-Z])CAR\s+S\.?\s*A\b"),
    "cencosud": ("Tarjeta Cencosud", ["Cencosud", "Cencosud Administradora de Tarjetas S.A.",
                                      "CAT Administradora de Tarjetas S.A.", "Cencosud Scotiabank",
                                      "Scotiabank Cencosud", "Tarjeta Cencosud Scotiabank"],
                 r"CENCOSUD\s+ADMINISTRADORA\s+DE\s+TARJETAS|(?<![A-Z])CAT\s+ADMINISTRADORA\s+DE\s+TARJETAS"),
    "lapolar": ("La Polar", ["Empresas La Polar", "Empresas La Polar S.A.", "La Polar SpA", "Inversiones LP S.A.",
                             "Tarjeta La Polar"],
                r"EMPRESAS\s+LA\s+POLAR\b|LA\s+POLAR\s+SPA\b|INVERSIONES\s+LP\b"),
    "hites": ("Hites", ["Hites S.A.", "Tarjeta Hites", "Inversiones y Tarjetas S.A."],
              r"(?<![A-Z])HITES\s+S\.?\s*A\b|INVERSIONES\s+Y\s+TARJETAS\b"),
    "abcdin": ("ABCDIN (Cofisa)", ["Cofisa", "Cofisa S.A.", "Créditos, Organización y Finanzas S.A.",
                                   "Tarjeta ABCDIN", "ABCDIN", "ABC DIN"],
               r"COFISA\b|CR[EÉ]DITOS?,?\s+ORGANIZACI[OÓ]N\s+Y\s+FINANZAS"),
    "forum": ("Forum Servicios Financieros", ["Forum", "Forum Servicios Financieros S.A."],
              r"FORUM\s+SERVICIOS\s+FINANCIEROS"),
    "tanner": ("Tanner Servicios Financieros", ["Tanner", "Tanner Servicios Financieros S.A."],
               r"TANNER\s+SERVICIOS\s+FINANCIEROS"),
    "gmfinancial": ("General Motors Financial Chile", ["GM Financial", "General Motors Financial Chile S.A."],
                    r"GENERAL\s+MOTORS\s+FINANCIAL"),
    "solventa": ("Solventa Tarjetas", ["Solventa", "Solventa Tarjetas S.A.", "Tarjetas Solventa S.A."],
                 r"SOLVENTA\s+TARJETAS|TARJETAS\s+SOLVENTA"),
    "security": ("Banco Security", ["Banco Security S.A."], r"BANCO\s+SECURITY\b"),
    "bice": ("Banco BICE", ["BICE", "Banco BICE S.A."], r"BANCO\s+BICE\b"),
    "bbva": ("BBVA", ["Banco BBVA", "BBVA Chile", "Banco Bilbao Vizcaya Argentaria Chile"],
             r"BANCO\s+BILBAO\s+VIZCAYA|(?<![A-Z])BBVA\b"),
    "mundocredito": ("Mundo Crédito", ["Mundo Credito", "Mundo Crédito S.A."], r"MUNDO\s+CR[EÉ]DITO"),
    "matikcard": ("Matikcard", ["Matikcard S.A."], r"MATIKCARD"),
    "marubeni": ("Marubeni Auto Finance", ["Marubeni Auto Finance Ltda."], r"MARUBENI\s+AUTO\s+FINANCE"),
    "hogarymutuo": ("Hogar y Mutuo", ["Administradora de Mutuos Hipotecarios Hogar y Mutuo S.A."],
                    r"HOGAR\s+Y\s+MUTUO"),
    "presto": ("Presto", ["Tarjeta Presto", "Servicios y Administración de Créditos Comerciales Presto S.A."],
               r"CR[EÉ]DITOS\s+COMERCIALES\s+PRESTO"),
}

_TIPO = {"juicios colectivos": "juicio_colectivo", "procedimientos voluntarios colectivos": "pvc"}
_CAMPOS_FECHA = ("Fecha demanda", "Fecha de inicio", "Última actualización")
_MESES = {m: i for i, m in enumerate(["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
                                      "septiembre", "octubre", "noviembre", "diciembre"], start=1)}
_RE_TITULO = re.compile(r"^#{2,4} \[(?P<titulo>.+)\]\((?P<url>https?://[^)\s]+/w3-article-\d+\.html)\)\s*$")
_RE_CAMPO = re.compile(r"^(?P<campo>[A-Za-zÁÉÍÓÚáéíóúÑñ ]{3,40}): (?P<valor>.+?)\s*$")


def _sin_escapes(s: str) -> str:
    """Texto visible del markdown de Firecrawl: sin los escapes (\\- → -) y con espacios simples."""
    return re.sub(r"\s+", " ", re.sub(r"\\(.)", r"\1", s or "")).strip()


def es_sernac(url: str) -> bool:
    try:
        p = urlsplit(url)
    except ValueError:
        return False
    host = (p.hostname or "").lower().rstrip(".")
    return p.scheme == "https" and (host == "sernac.cl" or host.endswith(".sernac.cl"))


def fecha_iso(texto: str) -> str | None:
    """"19 de febrero de 2026" → "2026-02-19" (solo para ordenar; lo que se guarda es el texto literal)."""
    m = re.fullmatch(r"(\d{1,2}) de ([a-záéíóú]+) de (\d{4})", (texto or "").strip().lower())
    if not m or m.group(2) not in _MESES:
        return None
    try:
        return date(int(m.group(3)), _MESES[m.group(2)], int(m.group(1))).isoformat()
    except ValueError:
        return None


def parsear(markdown: str, url_listado: str) -> tuple[str, list[dict]]:
    """(nombre del listado, fichas). Cada ficha copia literal lo que muestra la página; sin mecanismo no entra."""
    lineas = (markdown or "").splitlines()
    listado = next((_sin_escapes(x[2:]) for x in lineas if x.startswith("# ")), "")
    fichas: list[dict] = []
    actual: dict | None = None
    for linea in lineas:
        m = _RE_TITULO.match(linea.strip())
        if m:
            actual = {"titulo": _sin_escapes(m.group("titulo")), "url": m.group("url"), "campos": {}}
            fichas.append(actual)
            continue
        if linea.startswith("## ") or linea.startswith("# "):
            actual = None  # fin de la lista (menú lateral, pie)
            continue
        c = _RE_CAMPO.match(linea.strip())
        if actual is not None and c and c.group("campo") not in actual["campos"]:
            actual["campos"][c.group("campo")] = _sin_escapes(c.group("valor"))
    casos = []
    for f in fichas:
        campos = f["campos"]
        tipo = _TIPO.get((campos.get("Mecanismo de protección") or "").lower())
        if not tipo or not f["titulo"] or not es_sernac(f["url"]):
            continue
        fecha_tipo = next((k for k in _CAMPOS_FECHA if campos.get(k)), None)
        caso = {"tipo": tipo, "titulo": f["titulo"], "proveedor": campos.get("Proveedor", ""),
                "materia": campos.get("Materia"), "estado": campos.get("Estado JC") or campos.get("Estado"),
                "etapa": campos.get("Etapa de Juicio"),
                "fecha": campos.get(fecha_tipo) if fecha_tipo else None, "fecha_tipo": fecha_tipo,
                "listado": listado, "url_listado": url_listado, "url_fuente": f["url"]}
        casos.append({k: v for k, v in caso.items() if v not in (None, "")} | {"proveedor": caso["proveedor"]})
    return listado, casos


def acreedores_de(proveedor: str) -> list[str]:
    """Claves de ACREEDORES que el campo "Proveedor" nombra (puede ser más de uno: "CAR S.A. BANCO RIPLEY")."""
    return [k for k, (_, _, rx) in ACREEDORES.items() if re.search(rx, proveedor or "", re.I)]


def asignar(casos: list[dict], consultado: dict[str, str]) -> list[dict]:
    """Agrupa por acreedor, sin repetir fichas: primero los listados abiertos, y de la más nueva a la más antigua."""
    abiertos = {FUENTES[k] for k in ABIERTOS}
    por: dict[str, dict[str, dict]] = {}
    for c in casos:
        for k in acreedores_de(c["proveedor"]):
            por.setdefault(k, {}).setdefault(c["url_fuente"], c | {"consultado": consultado[c["url_listado"]]})
    salida = []
    for k, (nombre, alias, _) in ACREEDORES.items():
        if k not in por:
            continue
        lista = sorted(por[k].values(), key=lambda c: (c["url_listado"] not in abiertos,
                                                       -int((fecha_iso(c.get("fecha", "")) or "0").replace("-", ""))))
        salida.append({"clave": k, "acreedor": nombre, "alias": alias, "casos": lista})
    return salida


def leer_listado(cliente: httpx.Client, clave: str, url: str) -> dict:
    r = cliente.post(API, headers={"Authorization": f"Bearer {clave}"}, json={
        "url": url, "formats": ["markdown"], "onlyMainContent": True, "timeout": int(TIMEOUT_S * 1000) - 10000,
    })
    if r.status_code >= 400:
        raise RuntimeError(f"HTTP {r.status_code}")
    datos = r.json().get("data") or {}
    if not (datos.get("markdown") or "").strip():
        raise RuntimeError("página vacía")
    return datos


def cargar() -> dict:
    try:
        return json.loads(SALIDA.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--max-llamadas", type=int, default=len(FUENTES))
    ap.add_argument("--crudo", type=Path, help="carpeta donde guardar el markdown crudo (fuera del repo)")
    ap.add_argument("--desde-crudo", action="store_true", help="re-evalúa lo guardado en --crudo, sin red")
    args = ap.parse_args()
    if args.desde_crudo and not args.crudo:
        ap.error("--desde-crudo necesita --crudo")
    clave = "" if args.desde_crudo else env("FIRECRAWL_API_KEY")
    if not clave and not args.desde_crudo:
        print("Falta FIRECRAWL_API_KEY en backend/.env")
        return 1
    previo = cargar()
    fuentes_previas = {f["url"]: f for f in previo.get("fuentes", [])}
    casos: list[dict] = []
    fuentes: list[dict] = []
    consultado: dict[str, str] = {}
    llamadas = 0
    with httpx.Client(timeout=TIMEOUT_S) as cliente:
        for k, url in FUENTES.items():
            archivo = args.crudo / f"{k}.json" if args.crudo else None
            try:
                if args.desde_crudo:
                    if not archivo.exists():
                        raise RuntimeError("sin respuesta guardada")
                    datos = json.loads(archivo.read_text(encoding="utf-8"))
                    hoy = date.fromtimestamp(archivo.stat().st_mtime).isoformat()
                else:
                    if llamadas >= args.max_llamadas:
                        raise RuntimeError(f"sin llamadas disponibles (máx. {args.max_llamadas})")
                    llamadas += 1
                    datos = leer_listado(cliente, clave, url)
                    hoy = date.today().isoformat()
                    if archivo:
                        args.crudo.mkdir(parents=True, exist_ok=True)
                        archivo.write_text(json.dumps(datos, ensure_ascii=False, indent=1), encoding="utf-8")
            except (httpx.HTTPError, RuntimeError, ValueError, OSError) as e:
                print(f"  {k}: no se pudo leer ({type(e).__name__}: {e})")
                continue
            listado, encontrados = parsear(datos.get("markdown") or "", url)
            consultado[url] = hoy
            casos += encontrados
            fuentes.append({"clave": k, "listado": listado, "url": url, "fichas": len(encontrados), "consultado": hoy})
            print(f"  {k}: {len(encontrados)} fichas en «{listado}»")
    faltan = [k for k, u in FUENTES.items() if u not in consultado]
    if faltan and previo:
        # Un listado que no respondió conserva sus fichas guardadas antes (con su fecha de consulta original).
        for a in previo.get("acreedores", []):
            casos += [c for c in a.get("casos", []) if c.get("url_listado") in {FUENTES[k] for k in faltan}]
        for k in faltan:
            if FUENTES[k] in fuentes_previas:
                fuentes.append(fuentes_previas[FUENTES[k]])
                consultado[FUENTES[k]] = fuentes_previas[FUENTES[k]]["consultado"]
        casos = [c for c in casos if c["url_listado"] in consultado]
    if not casos:
        print("Ningún listado del SERNAC se pudo leer: no se escribe nada.")
        return 1
    acreedores = asignar([{k: v for k, v in c.items() if k != "consultado"} for c in casos], consultado)
    salida = {
        "nota": ("Juicios colectivos y procedimientos voluntarios colectivos (PVC) contra acreedores financieros, "
                 "copiados literal del registro del SERNAC (" + REGISTRO + ") con Firecrawl "
                 "(scripts/colectivas_firecrawl.py). Título, proveedor, materia, estado y fecha son el texto de la "
                 "página; url_fuente es la ficha del caso en sernac.cl. Una ficha va con un acreedor solo si su "
                 "proveedor nombra a esa persona jurídica (no a una filial de la marca). Sin montos: el SERNAC define "
                 "en cada caso quién tiene derecho a compensación."),
        "ficticios": FICTICIOS,
        "fuentes": sorted(fuentes, key=lambda f: list(FUENTES).index(f["clave"])),
        "acreedores": acreedores,
    }
    SALIDA.write_text(json.dumps(salida, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    total = sum(len(a["casos"]) for a in acreedores)
    print(f"{len(acreedores)} acreedores, {total} casos en {SALIDA.relative_to(BACKEND_DIR)} · {llamadas} llamadas"
          + (f" · sin leer: {', '.join(faltan)}" if faltan else ""))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
