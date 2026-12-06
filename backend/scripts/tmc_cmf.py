"""Tasa máxima convencional (TMC) e interés corriente desde la web oficial de la CMF, con Firecrawl.

Lee la lista de certificados mensuales de la CMF ("Tasas de Interés"), abre el PDF del certificado más reciente
(o el que se pida con --certificado) y saca los literales 2.a a 2.d: operaciones no reajustables en moneda
nacional de 90 días o más, por tramo de monto en UF, que son los que usa R09. Si es un período nuevo lo agrega a
config/tmc.json con la misma estructura que los demás, más "fuente" (URL exacta del PDF) y "consultado" (fecha).

Vigencia, como dice el propio certificado: desde su publicación en el Diario Oficial (fecha impresa en el PDF)
hasta el día anterior a la próxima publicación, que se toma de la agenda oficial de la CMF. Si el período
anterior quedó con un "hasta" estimado, se ajusta al día anterior de la nueva publicación.

Las tasas se leen con expresiones regulares del texto oficial, no con un LLM (por eso /v2/scrape y no
/v2/extract). Si la CMF no publicó el período, si Firecrawl no responde o si el texto no trae los 4 tramos con
tasas razonables, no escribe nada y dice qué devolvió. La demo no depende de esto: tmc.json se commitea.

Uso (desde backend/):
  .venv/bin/python scripts/tmc_cmf.py                         # agrega el certificado nuevo, si lo hay
  .venv/bin/python scripts/tmc_cmf.py --revisar               # solo muestra, no escribe
  .venv/bin/python scripts/tmc_cmf.py --certificado 12/2026   # un certificado en particular
  .venv/bin/python scripts/tmc_cmf.py --tmc /otra/tmc.json    # otra tabla

La clave va en FIRECRAWL_API_KEY (backend/.env) y nunca se imprime.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from collections.abc import Callable
from datetime import date, datetime, timedelta
from decimal import Decimal
from pathlib import Path
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

import httpx

BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

RUTA_TMC = BACKEND_DIR / "config" / "tmc.json"
FIRECRAWL_URL = "https://api.firecrawl.dev/v2/scrape"
TIMEOUT_S = 90.0
HOST_CMF = "www.cmfchile.cl"
URL_LISTADO = "https://www.cmfchile.cl/portal/estadisticas/626/w4-propertyvalue-29487.html"
URL_AGENDA = "https://www.cmfchile.cl/portal/estadisticas/626/w4-propertyvalue-46544.html"

# Tramos de R09 si la tabla está vacía; si no, se usan los del último período de tmc.json.
TRAMOS_R09: tuple[tuple[str, int | None], ...] = (("2.a", 50), ("2.b", 200), ("2.c", 5000), ("2.d", None))
# Sanidad: % anual lineal. Art. 6 Ley 18.010: la TMC no excede en más de 50% al interés corriente.
RANGO_PCT = (1.0, 80.0)
FACTOR_MAX_TMC = Decimal("1.5")

MESES = {m: i for i, m in enumerate(
    ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre",
     "noviembre", "diciembre"], start=1)}
MESES["setiembre"] = 9

Leer = Callable[[str], tuple[str, dict]]


class FuenteNoResponde(RuntimeError):
    """Firecrawl o la CMF no devolvieron la página."""


class TextoNoReconocido(ValueError):
    """El texto no trae lo que esperamos (certificado, fecha o tramos)."""


class Discrepancia(ValueError):
    """El certificado ya está en tmc.json pero con otras cifras."""


# --- Firecrawl ----------------------------------------------------------------


def url_cmf(url: str) -> str:
    """Solo se leen páginas de https://www.cmfchile.cl (lista blanca: nada de hosts internos ni de terceros)."""
    partes = urlsplit((url or "").strip())
    if (
        partes.scheme != "https"
        or (partes.hostname or "").lower() != HOST_CMF
        or partes.username
        or partes.password
        or partes.port not in (None, 443)
    ):
        raise FuenteNoResponde(f"URL fuera de la CMF, no se lee: {url!r}")
    return partes.geturl()


def leer_firecrawl(url: str, clave_api: str) -> tuple[str, dict]:
    """Markdown y metadata de la página (o PDF). maxAge=0: sin caché de Firecrawl, la CMF publica una vez al mes."""
    url = url_cmf(url)
    try:
        r = httpx.post(
            FIRECRAWL_URL,
            headers={"Authorization": f"Bearer {clave_api}"},
            json={"url": url, "formats": ["markdown"], "onlyMainContent": False, "maxAge": 0,
                  "timeout": int(TIMEOUT_S * 1000)},
            timeout=TIMEOUT_S + 15,
        )
    except httpx.HTTPError as e:
        raise FuenteNoResponde(f"Firecrawl no respondió para {url}: {type(e).__name__}") from e
    try:
        cuerpo = r.json()
    except ValueError:
        cuerpo = {}
    if r.status_code >= 400 or not cuerpo.get("success", False):
        error = str(cuerpo.get("error") or cuerpo.get("message") or "")[:200]
        raise FuenteNoResponde(f"Firecrawl respondió {r.status_code} para {url}: {error or 'sin detalle'}")
    datos = cuerpo.get("data") or {}
    meta = datos.get("metadata") or {}
    if int(meta.get("statusCode") or 200) >= 400:
        raise FuenteNoResponde(f"La CMF respondió {meta.get('statusCode')} para {url}")
    texto = (datos.get("markdown") or "").strip()
    if not texto:
        raise FuenteNoResponde(f"Firecrawl devolvió la página vacía para {url}")
    return texto, meta


# --- Parseo del texto oficial -------------------------------------------------


def _plano(md: str) -> str:
    """Texto en una línea, sin marcas de markdown que rompan las frases del certificado."""
    md = re.sub(r"\[Image:[^\]]*\]", " ", md)
    md = md.replace("**", " ").replace("\\|", "|")
    return re.sub(r"\s+", " ", md)


def _pct(texto: str) -> float:
    return float(Decimal(texto.replace(".", "").replace(",", ".")))


def parsear_listado(md: str) -> list[dict]:
    """Certificados de la lista de la CMF, del más nuevo al más viejo: certificado, numero, anio, url (PDF)."""
    patron = re.compile(
        r"Descargar Certificado N\s*[°º]\s*(\d{1,2})/(\d{4})[^\]]*\]\((https://[^)\s]+\.pdf[^)\s]*)\)", re.I)
    vistos: dict[tuple[int, int], dict] = {}
    for m in patron.finditer(md):
        numero, anio, url = int(m.group(1)), int(m.group(2)), m.group(3)
        vistos.setdefault((anio, numero), {"certificado": f"N° {numero:02d}/{anio}", "numero": numero,
                                           "anio": anio, "url": url})
    return [vistos[k] for k in sorted(vistos, reverse=True)]


def parsear_agenda(md: str) -> list[date]:
    """Fechas de publicación en el Diario Oficial de la agenda oficial de la CMF, ordenadas."""
    fechas = {date(int(a), int(m), int(d)) for d, m, a in re.findall(r"\|[^|\n]*\|\s*[^\s|]+\s+(\d{2})-(\d{2})-(\d{4})\s*\|", md)}
    return sorted(fechas)


def _hasta_uf(descripcion: str) -> int | None:
    m = re.search(r"inferiores o iguales al equivalente de ([\d.]+) unidades de fomento", descripcion, re.I)
    if m:
        return int(m.group(1).replace(".", ""))
    if re.search(r"superiores al equivalente de [\d.]+ unidades de fomento", descripcion, re.I):
        return None
    raise TextoNoReconocido(f"No reconocemos el tramo de monto: {descripcion[:120]!r}")


def _literales_2(seccion: str, nombre: str) -> dict[str, dict]:
    patron = re.compile(
        r"\b2\.([a-d])\.?\s+(Operaciones no reajustables en moneda nacional de 90 d[ií]as o m[aá]s,[^:]*?):\s*"
        r"(\d{1,3}(?:,\d{1,2})?)\s*%\s*anual", re.I)
    tramos: dict[str, dict] = {}
    for m in patron.finditer(seccion):
        literal = f"2.{m.group(1).lower()}"
        if literal in tramos:
            raise TextoNoReconocido(f"El literal {literal} aparece dos veces en {nombre}")
        tramos[literal] = {"hasta_uf": _hasta_uf(m.group(2)), "pct": _pct(m.group(3))}
    return tramos


def parsear_certificado(md: str, titulo: str = "") -> dict:
    """Del texto del certificado (PDF del Diario Oficial): certificado, desde, mes_datos y tramos 2.a a 2.d."""
    texto = _plano(md)
    m = re.search(r"CERTIFICADO\s+N\s*[°º.o]*\s*(\d{1,2})\s*/\s*(\d{4})", texto, re.I)
    if not m:
        raise TextoNoReconocido("No aparece el número de certificado (CERTIFICADO Nº NN/AAAA)")
    certificado = f"N° {int(m.group(1)):02d}/{m.group(2)}"

    dias = r"(?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)"
    fecha = None
    for fuente in (texto, _plano(titulo)):
        f = re.search(dias + r"\s+(\d{1,2})\s+de\s+([a-zá-ú]+)\s+de\s+(\d{4})", fuente, re.I)
        if f and f.group(2).lower() in MESES:
            fecha = date(int(f.group(3)), MESES[f.group(2).lower()], int(f.group(1)))
            break
    if fecha is None:
        raise TextoNoReconocido("No aparece la fecha de publicación en el Diario Oficial")

    md_datos = re.search(r"durante el mes de ([a-zá-ú]+) de (\d{4})", texto, re.I)
    if not md_datos or md_datos.group(1).lower() not in MESES:
        raise TextoNoReconocido("No aparece el mes de los datos (\"durante el mes de ...\")")
    mes_datos = f"{md_datos.group(2)}-{MESES[md_datos.group(1).lower()]:02d}"

    corte = re.search(r"inter[eé]s m[aá]ximo convencional para el mismo per[ií]odo", texto, re.I)
    if not corte:
        raise TextoNoReconocido("No aparece la sección del interés máximo convencional")
    corriente = _literales_2(texto[: corte.start()], "el interés corriente")
    maximo = _literales_2(texto[corte.end():], "el interés máximo convencional")
    if not corriente or not maximo:
        raise TextoNoReconocido("No aparecen los literales 2.a a 2.d (no reajustables de 90 días o más)")

    tramos = []
    for literal in sorted(set(corriente) | set(maximo)):
        if literal not in corriente or literal not in maximo:
            raise TextoNoReconocido(f"El literal {literal} no está en las dos secciones del certificado")
        if corriente[literal]["hasta_uf"] != maximo[literal]["hasta_uf"]:
            raise TextoNoReconocido(f"El literal {literal} tiene tramos de monto distintos en cada sección")
        tramos.append({"literal": literal, "hasta_uf": maximo[literal]["hasta_uf"],
                       "tmc_anual_pct": maximo[literal]["pct"], "corriente_anual_pct": corriente[literal]["pct"]})
    return {"certificado": certificado, "desde": fecha, "mes_datos": mes_datos, "tramos": tramos}


# --- Validación e integración en tmc.json --------------------------------------


def tramos_esperados(datos: dict) -> tuple[tuple[str, int | None], ...]:
    periodos = datos.get("periodos") or []
    if not periodos:
        return TRAMOS_R09
    ultimo = max(periodos, key=lambda p: p["desde"])
    return tuple((t["literal"], t["hasta_uf"]) for t in ultimo["tramos"])


def validar_periodo(periodo: dict, esperados=TRAMOS_R09, exigir_fuente: bool = False) -> list[str]:
    """Problemas del período (lista vacía si está bien): tramos de R09, rangos razonables y fuente."""
    problemas = []
    for clave in ("desde", "hasta", "certificado", "mes_datos", "tramos"):
        if not periodo.get(clave):
            problemas.append(f"falta {clave}")
    if problemas:
        return problemas
    try:
        if date.fromisoformat(periodo["hasta"]) < date.fromisoformat(periodo["desde"]):
            problemas.append("hasta es anterior a desde")
    except ValueError:
        problemas.append("fechas desde/hasta inválidas")
    tramos = periodo["tramos"]
    if [(t.get("literal"), t.get("hasta_uf")) for t in tramos] != [tuple(e) for e in esperados]:
        problemas.append(f"tramos {[(t.get('literal'), t.get('hasta_uf')) for t in tramos]} distintos de {list(esperados)}")
    for t in tramos:
        tmc, cor = t.get("tmc_anual_pct"), t.get("corriente_anual_pct")
        if not all(isinstance(x, (int, float)) and RANGO_PCT[0] <= x <= RANGO_PCT[1] for x in (tmc, cor)):
            problemas.append(f"{t.get('literal')}: tasas fuera de rango ({tmc}, {cor})")
            continue
        if not cor < tmc <= float(Decimal(str(cor)) * FACTOR_MAX_TMC) + 0.01:
            problemas.append(f"{t.get('literal')}: TMC {tmc} no calza con el corriente {cor} (art. 6 Ley 18.010)")
    tmcs = [t.get("tmc_anual_pct") for t in tramos]
    if all(isinstance(x, (int, float)) for x in tmcs) and tmcs != sorted(tmcs, reverse=True):
        problemas.append(f"la TMC debería bajar con el monto y no baja: {tmcs}")
    if exigir_fuente:
        # El certificado en www.cmfchile.cl o la API oficial CMF Bancos (scripts/tasas_oficiales.py).
        if not str(periodo.get("fuente", "")).startswith((f"https://{HOST_CMF}/", "https://api.cmfchile.cl/")):
            problemas.append("falta la fuente (URL de la CMF)")
        if not periodo.get("consultado"):
            problemas.append("falta la fecha de consulta")
    return problemas


def construir_periodo(cert: dict, url_pdf: str, agenda: list[date], consultado: date) -> tuple[dict, list[str]]:
    """Período con la misma estructura que tmc.json, más fuente y consultado. Devuelve también los avisos."""
    avisos = []
    desde: date = cert["desde"]
    siguientes = [f for f in agenda if f > desde]
    if siguientes:
        hasta = siguientes[0] - timedelta(days=1)
        estimado = False
    else:
        # Sin la próxima fecha en la agenda: día 14 del mes siguiente (la CMF publica el 14 o el 15).
        hasta = (desde.replace(day=1) + timedelta(days=32)).replace(day=14)
        estimado = True
        avisos.append(f"la agenda de la CMF no trae la publicación siguiente a {desde}: hasta={hasta} es estimado")
    misma = [f for f in agenda if (f.year, f.month) == (desde.year, desde.month)]
    if misma and misma[0] != desde:
        avisos.append(f"la agenda decía {misma[0]} y el Diario Oficial del certificado dice {desde}: manda el certificado")
    periodo = {
        "desde": desde.isoformat(),
        "hasta": hasta.isoformat(),
        "certificado": cert["certificado"],
        "mes_datos": cert["mes_datos"],
        "tramos": cert["tramos"],
        "fuente": url_pdf,
        "consultado": consultado.isoformat(),
    }
    if estimado:
        periodo["hasta_estimado"] = True
    return periodo, avisos


def _cifras(periodo: dict) -> list[tuple]:
    return [(t["literal"], t["hasta_uf"], t["tmc_anual_pct"], t["corriente_anual_pct"]) for t in periodo["tramos"]]


def integrar(datos: dict, periodo: dict) -> tuple[dict, list[str]]:
    """tmc.json con el período agregado (y el "hasta" del anterior ajustado). Si ya está igual, sin cambios."""
    periodos = [dict(p) for p in datos.get("periodos") or []]
    existente = next((p for p in periodos if p.get("certificado") == periodo["certificado"]), None)
    if existente is not None:
        if _cifras(existente) != _cifras(periodo) or existente["desde"] != periodo["desde"]:
            raise Discrepancia(
                f"{periodo['certificado']} ya está en tmc.json con otras cifras o fecha: "
                f"tabla {existente['desde']} {_cifras(existente)} / CMF {periodo['desde']} {_cifras(periodo)}")
        return datos, []
    cambios = [f"agrega {periodo['certificado']}: {periodo['desde']} a {periodo['hasta']}, mes de datos {periodo['mes_datos']}"]
    desde = date.fromisoformat(periodo["desde"])
    anteriores = [p for p in periodos if date.fromisoformat(p["desde"]) < desde]
    if anteriores:
        previo = max(anteriores, key=lambda p: p["desde"])
        hasta_previo = date.fromisoformat(previo["hasta"])
        nuevo_hasta = desde - timedelta(days=1)
        # Solo si es el certificado inmediatamente anterior (hueco u holgura de pocos días), no un mes faltante.
        if hasta_previo != nuevo_hasta and abs((hasta_previo - nuevo_hasta).days) <= 5:
            cambios.append(f"{previo['certificado']}: hasta {previo['hasta']} -> {nuevo_hasta} (día anterior a la publicación)")
            previo["hasta"] = nuevo_hasta.isoformat()
            previo.pop("hasta_estimado", None)
    periodos.append(periodo)
    periodos.sort(key=lambda p: p["desde"])
    return {**datos, "periodos": periodos}, cambios


def serializar(datos: dict) -> str:
    """Mismo formato que config/tmc.json (indent 1, UTF-8 sin escapar, sin salto final) para un diff limpio."""
    return json.dumps(datos, ensure_ascii=False, indent=1)


def periodo_vigente(datos: dict, fecha: date) -> dict | None:
    for p in datos.get("periodos") or []:
        if date.fromisoformat(p["desde"]) <= fecha <= date.fromisoformat(p["hasta"]):
            return p
    return None


# --- Orquestación ---------------------------------------------------------------


def _leer_con_clave() -> Leer:
    from app.config import env

    clave = env("FIRECRAWL_API_KEY")
    if not clave:
        raise FuenteNoResponde("Falta FIRECRAWL_API_KEY en backend/.env")
    return lambda url: leer_firecrawl(url, clave)


def ejecutar(ruta_tmc: Path = RUTA_TMC, revisar: bool = False, certificado: str | None = None,
             leer: Leer | None = None, hoy: date | None = None, salida=print) -> int:
    """0 si quedó al día (agregado o sin novedad), 1 si algo falló. Nunca escribe cifras no validadas."""
    hoy = hoy or datetime.now(ZoneInfo("America/Santiago")).date()
    try:
        leer = leer or _leer_con_clave()
        if not ruta_tmc.exists():
            raise TextoNoReconocido(f"No existe {ruta_tmc}: trae la tabla de main (git show origin/main:backend/config/tmc.json)")
        datos = json.loads(ruta_tmc.read_text(encoding="utf-8"))
        esperados = tramos_esperados(datos)

        md_listado, meta = leer(URL_LISTADO)
        cache = "copia en caché de Firecrawl del " + str(meta.get("cachedAt")) if meta.get("cacheState") == "hit" else "lectura fresca"
        salida(f"Listado CMF: {URL_LISTADO} (HTTP {meta.get('statusCode')}, {cache})")
        lista = parsear_listado(md_listado)
        if not lista:
            raise TextoNoReconocido("La página de la CMF no trae links a certificados mensuales")
        salida(f"Certificados en la lista: {len(lista)}; el más reciente: {lista[0]['certificado']}")
        if certificado:
            pedido = re.fullmatch(r"\s*(\d{1,2})/(\d{4})\s*", certificado)
            if not pedido:
                raise TextoNoReconocido(f"--certificado va como NN/AAAA, por ejemplo 12/2026 (llegó {certificado!r})")
            buscado = f"N° {int(pedido.group(1)):02d}/{pedido.group(2)}"
            elegido = next((c for c in lista if c["certificado"] == buscado), None)
            if elegido is None:
                salida(f"La CMF aún no publica el certificado {buscado} (o no está en la lista). No se toca tmc.json.")
                return 0
        else:
            elegido = lista[0]

        try:
            agenda = parsear_agenda(leer(URL_AGENDA)[0])
        except FuenteNoResponde as e:
            agenda = []
            salida(f"Aviso: no se pudo leer la agenda de publicación ({e})")
        proximas = [f for f in agenda if f > hoy]
        if proximas:
            salida(f"Agenda CMF: próxima publicación en el Diario Oficial el {proximas[0]}")

        md_pdf, meta_pdf = leer(elegido["url"])
        cert = parsear_certificado(md_pdf, str(meta_pdf.get("title") or ""))
        if cert["certificado"] != elegido["certificado"]:
            raise TextoNoReconocido(f"El PDF dice {cert['certificado']} y el link decía {elegido['certificado']}")
        periodo, avisos = construir_periodo(cert, elegido["url"], agenda, hoy)
        for aviso in avisos:
            salida(f"Aviso: {aviso}")
        problemas = validar_periodo(periodo, esperados, exigir_fuente=True)
        if problemas:
            raise TextoNoReconocido(f"{cert['certificado']} no pasa la revisión: {'; '.join(problemas)}")
        salida(f"{cert['certificado']} (Diario Oficial {periodo['desde']}, datos de {periodo['mes_datos']}), fuente {elegido['url']}:")
        for t in periodo["tramos"]:
            tope = f"hasta {t['hasta_uf']} UF" if t["hasta_uf"] is not None else "más de 5.000 UF"
            salida(f"  {t['literal']} ({tope}): TMC {t['tmc_anual_pct']} %, corriente {t['corriente_anual_pct']} %")

        nuevos, cambios = integrar(datos, periodo)
        if not cambios:
            salida(f"{cert['certificado']} ya está en {ruta_tmc.name} con las mismas cifras: sin cambios.")
            ultimo = max(datos["periodos"], key=lambda p: p["desde"])
            if proximas and ultimo["certificado"] == cert["certificado"]:
                debe = (proximas[0] - timedelta(days=1)).isoformat()
                if ultimo["hasta"] != debe:
                    salida(f"Aviso: según la agenda, {ultimo['certificado']} rige hasta {debe} (la tabla dice {ultimo['hasta']}); "
                           "se corrige solo al agregar el certificado siguiente.")
                salida(f"El certificado siguiente aún no se publica (agenda: {proximas[0]}). No se toca {ruta_tmc.name}.")
            return 0
        problemas = [f"{per.get('certificado')}: {p}" for per in nuevos["periodos"]
                     for p in validar_periodo(per, esperados, exigir_fuente="consultado" in per)]
        if problemas:
            raise TextoNoReconocido(f"La tabla resultante no pasa la revisión: {'; '.join(problemas)}")
        for cambio in cambios:
            salida(f"Cambio: {cambio}")
        if revisar:
            salida("--revisar: no se escribe nada.")
            return 0
        tmp = ruta_tmc.with_suffix(".json.tmp")
        tmp.write_text(serializar(nuevos), encoding="utf-8")
        tmp.replace(ruta_tmc)
        salida(f"Escrito {ruta_tmc}. Revisa el diff y commitea.")
        return 0
    except (FuenteNoResponde, TextoNoReconocido, Discrepancia) as e:
        salida(f"Sin cambios en tmc.json: {e}")
        return 1


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--tmc", type=Path, default=RUTA_TMC, help="tabla a actualizar (por defecto config/tmc.json)")
    ap.add_argument("--revisar", action="store_true", help="solo muestra lo que haría, no escribe")
    ap.add_argument("--certificado", help="NN/AAAA, por ejemplo 12/2026 (por defecto el más reciente)")
    args = ap.parse_args(argv)
    return ejecutar(args.tmc, revisar=args.revisar, certificado=args.certificado)


if __name__ == "__main__":
    sys.exit(main())
