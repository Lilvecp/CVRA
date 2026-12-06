"""Tasas oficiales por API: la TMC de la CMF (API CMF Bancos) y las tasas promedio del Banco Central (BDE).

Dos fuentes, dos usos:

- CMF, API "CMF Bancos" v3 (la ex-API SBIF), recurso TMC: los techos legales por tramo, con su fecha de
  vigencia. No trae el interés corriente, así que no reemplaza a scripts/tmc_cmf.py (que lee el certificado
  completo); sirve para verificar config/tmc.json contra una segunda fuente oficial y para avisar cuando la CMF
  publicó un período que la tabla aún no tiene. Con --completar, llena los huecos de la tabla (meses anteriores
  al último período) con la TMC y el interés corriente del recurso TIP de la misma API, validados igual que
  tmc_cmf.py.
- Banco Central, API de la Base de Datos Estadísticos (SieteRestWS): tasas promedio ponderadas de lo que
  efectivamente prestan los bancos (consumo, vivienda, comerciales). Es el promedio del sistema, no la tasa
  de cada banco. Escribe config/tasas_promedio.json con las series pedidas.

Ninguna de las dos es "banco por banco" (eso solo está en el comparador web del SERNAC, sin API). La demo no
depende de esto: el motor usa config/tmc.json, que se commitea.

Uso (desde backend/):
  .venv/bin/python scripts/tasas_oficiales.py cmf                        # verifica tmc.json contra la API
  .venv/bin/python scripts/tasas_oficiales.py cmf --completar            # agrega a tmc.json los meses que le faltan
  .venv/bin/python scripts/tasas_oficiales.py bcch-buscar consumo        # series mensuales con "consumo"
  .venv/bin/python scripts/tasas_oficiales.py bcch --serie CODIGO ...    # descarga y escribe tasas_promedio.json
  .venv/bin/python scripts/tasas_oficiales.py bcch                       # actualiza las series ya guardadas
  .venv/bin/python scripts/tasas_oficiales.py resumen                    # TMC y promedio, mes a mes (sin red)

Claves en backend/.env, nunca se imprimen:
  CMF_API_KEY             se pide en https://api.cmfchile.cl (Contacto / solicitud de API Key)
  BCCH_TOKEN              API Key Token de la BDE (si3.bcentral.cl, "Mi Cuenta" > "Apikey Token"), vigente un año
  BCCH_USER, BCCH_PASS    alternativa antigua: email y contraseña de la BDE, si no hay token
"""
from __future__ import annotations

import argparse
import json
import math
import re
import sys
from collections.abc import Callable
from datetime import date, datetime, timedelta
from decimal import Decimal, InvalidOperation
from pathlib import Path
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

import httpx

BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

RUTA_TMC = BACKEND_DIR / "config" / "tmc.json"
RUTA_PROMEDIO = BACKEND_DIR / "config" / "tasas_promedio.json"
TIMEOUT_S = 30.0

URL_CMF = "https://api.cmfchile.cl/api-sbifv3/recursos_api/tmc"
URL_BCCH = "https://si3.bcentral.cl/SieteRestWS/SieteRestWS.ashx"
HOSTS = {"api.cmfchile.cl", "si3.bcentral.cl"}

TOLERANCIA_PCT = 0.005  # la API y el certificado publican con 2 decimales

# Pedir(url, params) -> cuerpo JSON. Se inyecta en los tests para no ir a la red.
Pedir = Callable[[str, dict], object]


class FuenteNoResponde(RuntimeError):
    """La API no respondió, respondió un error o pidió una clave que falta."""


class RespuestaNoReconocida(ValueError):
    """La API respondió, pero no con la forma que esperamos."""


# --- HTTP ------------------------------------------------------------------------


def _url_permitida(url: str) -> str:
    """Solo las dos API oficiales, por https y sin credenciales en la URL."""
    partes = urlsplit(url)
    if (partes.scheme != "https" or (partes.hostname or "").lower() not in HOSTS
            or partes.username or partes.password or partes.port not in (None, 443)):
        raise FuenteNoResponde(f"URL fuera de las API oficiales, no se consulta: {partes.scheme}://{partes.hostname}{partes.path}")
    return url


def _ocultar(texto: str, secretos: list[str]) -> str:
    for s in secretos:
        if s:
            texto = texto.replace(s, "***")
    return texto


def pedir_json(url: str, params: dict) -> object:
    """GET con los parámetros; los errores nunca muestran la clave (ni la URL con la clave)."""
    url = _url_permitida(url)
    secretos = [str(v) for k, v in params.items() if k in ("apikey", "token", "user", "pass")]
    destino = f"{urlsplit(url).hostname}{urlsplit(url).path}"
    try:
        r = httpx.get(url, params=params, timeout=TIMEOUT_S, headers={"Accept": "application/json"})
    except httpx.HTTPError as e:
        raise FuenteNoResponde(f"{destino} no respondió: {type(e).__name__}") from e
    if r.status_code >= 400:
        detalle = _ocultar(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", r.text))[:200], secretos).strip()
        raise FuenteNoResponde(f"{destino} respondió {r.status_code}: {detalle or 'sin detalle'}")
    try:
        return json.loads(r.text)  # r.text respeta el charset: la BDE responde en ISO-8859-1, no en UTF-8
    except ValueError as e:
        detalle = _ocultar(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", r.text))[:200], secretos).strip()
        raise RespuestaNoReconocida(f"{destino} no devolvió JSON: {detalle or 'vacío'}") from e


def _clave(nombre: str) -> str:
    from app.config import env

    valor = env(nombre)
    if not valor:
        raise FuenteNoResponde(f"Falta {nombre} en backend/.env")
    return valor


# --- CMF: TMC por API --------------------------------------------------------------


def _pct(valor) -> float:
    """'41.12', '41,12' o 41.12 -> 41.12. La API SBIF usa coma decimal en algunos recursos."""
    texto = str(valor).strip()
    if "," in texto:
        texto = texto.replace(".", "").replace(",", ".")
    try:
        return float(Decimal(texto))
    except InvalidOperation as e:
        raise RespuestaNoReconocida(f"Valor de TMC no numérico: {valor!r}") from e


def _filas_tmc(cuerpo, recurso: str = "TMC") -> list[dict]:
    """La lista venga como {"TMCs": [...]}, {"TMCs": {"TMC": [...]}} o una lista suelta (igual para TIP)."""
    if isinstance(cuerpo, list):
        return cuerpo
    if isinstance(cuerpo, dict):
        for clave, valor in cuerpo.items():
            if clave.lower() == f"{recurso.lower()}s":
                if isinstance(valor, dict):
                    valor = valor.get(recurso) or valor.get(recurso.lower()) or []
                return valor if isinstance(valor, list) else [valor]
        if "CodigoHTTP" in cuerpo or "Mensaje" in cuerpo:
            raise FuenteNoResponde(f"La API de la CMF respondió {cuerpo.get('CodigoHTTP')}: {cuerpo.get('Mensaje')}")
    raise RespuestaNoReconocida(f"La respuesta de la CMF no trae {recurso}s")


def _tramo_api(titulo: str, subtitulo: str) -> tuple[int | None, int | None] | None:
    """(hasta_uf, sobre_uf) para las operaciones no reajustables en moneda nacional de 90 días o más."""
    t = titulo.lower()
    if "no reajustables en moneda nacional" not in t or not re.search(r"90 d[ií]as o m[aá]s", t) or "menos de" in t:
        return None
    hasta = re.search(r"inferiores o iguales al equivalente de ([\d.]+) unidades de fomento", subtitulo, re.I)
    sobre = re.search(r"superiores al equivalente de ([\d.]+)", subtitulo, re.I)
    if not hasta and not sobre:
        return None
    return (int(hasta.group(1).replace(".", "")) if hasta else None,
            int(sobre.group(1).replace(".", "")) if sobre else None)


def tmc_api_por_fecha(cuerpo, recurso: str = "TMC") -> dict[str, dict[tuple, float]]:
    """{fecha de vigencia: {(hasta_uf, sobre_uf): %}} solo con los tramos de 90 días o más.
    recurso="TIP" lee la tasa de interés promedio (el interés corriente del mismo certificado)."""
    por_fecha: dict[str, dict[tuple, float]] = {}
    for fila in _filas_tmc(cuerpo, recurso):
        tramo = _tramo_api(str(fila.get("Titulo", "")), str(fila.get("SubTitulo", "")))
        fecha = str(fila.get("Fecha", ""))[:10]
        if tramo is None or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", fecha):
            continue
        por_fecha.setdefault(fecha, {})[tramo] = _pct(fila.get("Valor"))
    return por_fecha


def _valor_api(tramos_api: dict[tuple, float], hasta_uf: int | None, tope_finito: int) -> float | None:
    """El tramo de la API que corresponde a uno de tmc.json (el último, sin tope, es 'superiores a 5.000 UF')."""
    for (hasta, sobre), valor in tramos_api.items():
        if hasta_uf is not None and hasta == hasta_uf:
            return valor
        if hasta_uf is None and hasta is None and sobre == tope_finito:
            return valor
    return None


def verificar_tmc(tabla: dict, cuerpo_api) -> dict:
    """Compara cada período de tmc.json con la API: coinciden, difieren, sin dato, y períodos nuevos en la API."""
    api = tmc_api_por_fecha(cuerpo_api)
    periodos = sorted(tabla.get("periodos") or [], key=lambda p: p["desde"])
    resultado = {"coinciden": [], "difieren": [], "sin_dato": [], "nuevos_en_api": []}
    for p in periodos:
        tramos_api = api.get(p["desde"])
        if not tramos_api:
            resultado["sin_dato"].append(p["certificado"])
            continue
        tope = max((t["hasta_uf"] for t in p["tramos"] if t["hasta_uf"] is not None), default=0)
        diferencias = []
        for t in p["tramos"]:
            valor = _valor_api(tramos_api, t["hasta_uf"], tope)
            if valor is None:
                diferencias.append(f"{t['literal']}: la API no trae el tramo")
            elif abs(valor - t["tmc_anual_pct"]) > TOLERANCIA_PCT:
                diferencias.append(f"{t['literal']}: tabla {t['tmc_anual_pct']} % / API {valor} %")
        if diferencias:
            resultado["difieren"].append({"certificado": p["certificado"], "desde": p["desde"], "detalle": diferencias})
        else:
            resultado["coinciden"].append(p["certificado"])
    ultimo = periodos[-1]["desde"] if periodos else ""
    resultado["nuevos_en_api"] = sorted(f for f in api if f > ultimo)
    return resultado


def _tmc_cmf():
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import tmc_cmf

    return tmc_cmf


def _mes_anterior(d: date) -> str:
    return f"{d.year - (d.month == 1)}-{(d.month - 2) % 12 + 1:02d}"


def completar_desde_api(tabla: dict, cuerpo_tmc, cuerpo_tip, consultado: date) -> tuple[dict, list[str], list[str]]:
    """tmc.json con los períodos que la API tiene y la tabla no (solo antes del último período, que ya trae su
    "hasta"), con TMC (recurso TMC) e interés corriente (recurso TIP). Devuelve (tabla, agregados, avisos).
    Un período que no pasa la misma revisión que tmc_cmf.py o que se pisa con otro no se agrega."""
    tmc_cmf = _tmc_cmf()
    periodos = sorted([dict(p) for p in tabla.get("periodos") or []], key=lambda p: p["desde"])
    esperados = tmc_cmf.tramos_esperados(tabla)
    tope = max((h for _, h in esperados if h is not None), default=0)
    api_tmc, api_tip = tmc_api_por_fecha(cuerpo_tmc), tmc_api_por_fecha(cuerpo_tip, "TIP")
    ultimo = periodos[-1]["desde"] if periodos else ""
    conocidas = {p["desde"] for p in periodos}
    candidatas = sorted(f for f in api_tmc if f < ultimo and f not in conocidas)
    inicios = sorted(conocidas | set(candidatas))
    agregados, avisos = [], []
    for f in candidatas:
        desde = date.fromisoformat(f)
        hasta = date.fromisoformat(inicios[inicios.index(f) + 1]) - timedelta(days=1)
        tramos = []
        for literal, hasta_uf in esperados:
            tmc = _valor_api(api_tmc[f], hasta_uf, tope)
            cor = _valor_api(api_tip.get(f, {}), hasta_uf, tope)
            if tmc is None or cor is None:
                break
            tramos.append({"literal": literal, "hasta_uf": hasta_uf, "tmc_anual_pct": tmc, "corriente_anual_pct": cor})
        if len(tramos) != len(esperados):
            avisos.append(f"{f}: la API no trae los {len(esperados)} tramos con TMC y corriente; no se agrega")
            continue
        base = URL_CMF.rsplit("/", 1)[0]
        periodo = {"desde": f, "hasta": hasta.isoformat(), "certificado": f"N° {desde.month:02d}/{desde.year}",
                   "mes_datos": _mes_anterior(desde), "tramos": tramos,
                   "fuente": f"{base}/tmc/{desde.year}/{desde.month:02d}",
                   "fuente_corriente": f"{base}/tip/{desde.year}/{desde.month:02d}",
                   "consultado": consultado.isoformat()}
        pisa = [p["certificado"] for p in periodos
                if date.fromisoformat(p["desde"]) <= hasta and desde <= date.fromisoformat(p["hasta"])]
        problemas = tmc_cmf.validar_periodo(periodo, esperados, exigir_fuente=True)
        if pisa or problemas:
            avisos.append(f"{f}: no se agrega ({'; '.join(problemas + [f'se pisa con {c}' for c in pisa])})")
            continue
        periodos.append(periodo)
        agregados.append(f"{periodo['certificado']}: {f} a {periodo['hasta']}, mes de datos {periodo['mes_datos']}")
    periodos.sort(key=lambda p: p["desde"])
    return {**tabla, "periodos": periodos}, agregados, avisos


def ejecutar_completar(ruta_tmc: Path = RUTA_TMC, pedir: Pedir | None = None, desde: str = "2023-01",
                       hoy: date | None = None, salida=print) -> int:
    """Llena los huecos de tmc.json desde la API de la CMF (TMC + TIP). 0 si quedó escrito o sin novedad."""
    hoy = hoy or datetime.now(ZoneInfo("America/Santiago")).date()
    try:
        tabla = json.loads(ruta_tmc.read_text(encoding="utf-8"))
        params = {"formato": "json"}
        if pedir is None:
            params["apikey"] = _clave("CMF_API_KEY")
            pedir = pedir_json
        anio, mes = desde.split("-")
        rango = f"periodo/{anio}/{mes}/{hoy.year}/{hoy.month:02d}"
        base = URL_CMF.rsplit("/", 1)[0]
        nueva, agregados, avisos = completar_desde_api(
            tabla, pedir(f"{base}/tmc/{rango}", params), pedir(f"{base}/tip/{rango}", params), hoy)
    except (FuenteNoResponde, RespuestaNoReconocida) as e:
        salida(f"CMF: sin cambios en {ruta_tmc.name}: {e}")
        return 1
    for aviso in avisos:
        salida(f"Aviso: {aviso}")
    if not agregados:
        salida(f"CMF: {ruta_tmc.name} no tiene huecos que la API pueda llenar.")
        return 0
    tmp = ruta_tmc.with_suffix(".json.tmp")
    tmp.write_text(_tmc_cmf().serializar(nueva), encoding="utf-8")
    tmp.replace(ruta_tmc)
    for a in agregados:
        salida(f"Agregado {a}")
    salida(f"Escrito {ruta_tmc}. Revisa el diff y commitea.")
    return 0


def ejecutar_cmf(ruta_tmc: Path = RUTA_TMC, pedir: Pedir | None = None, salida=print) -> int:
    """0 si tmc.json calza con la API, 1 si difiere o la API no respondió. No escribe."""
    try:
        tabla = json.loads(ruta_tmc.read_text(encoding="utf-8"))
        periodos = sorted(tabla.get("periodos") or [], key=lambda p: p["desde"])
        if not periodos:
            raise RespuestaNoReconocida(f"{ruta_tmc.name} no tiene períodos")
        params = {"formato": "json"}
        if pedir is None:
            params["apikey"] = _clave("CMF_API_KEY")
            pedir = pedir_json
        inicio = date.fromisoformat(periodos[0]["desde"])
        hoy = datetime.now(ZoneInfo("America/Santiago")).date()
        url = f"{URL_CMF}/periodo/{inicio.year}/{inicio.month:02d}/{hoy.year}/{hoy.month:02d}"
        resultado = verificar_tmc(tabla, pedir(url, params))
    except (FuenteNoResponde, RespuestaNoReconocida) as e:
        salida(f"CMF: sin verificar: {e}")
        return 1
    salida(f"CMF (API CMF Bancos, TMC): {len(resultado['coinciden'])} de {len(periodos)} períodos de "
           f"{ruta_tmc.name} coinciden con la API.")
    for d in resultado["difieren"]:
        salida(f"  DIFIERE {d['certificado']} (desde {d['desde']}): {'; '.join(d['detalle'])}")
    if resultado["sin_dato"]:
        salida(f"  Sin fila en la API con la misma fecha de vigencia: {', '.join(resultado['sin_dato'])}")
    if resultado["nuevos_en_api"]:
        salida(f"  La API ya tiene TMC vigente desde {', '.join(resultado['nuevos_en_api'])}, que {ruta_tmc.name} no tiene: "
               "corre scripts/tmc_cmf.py (trae también el interés corriente).")
    return 1 if resultado["difieren"] else 0


# --- Banco Central: BDE -------------------------------------------------------------


def _respuesta_bcch(cuerpo) -> dict:
    if not isinstance(cuerpo, dict):
        raise RespuestaNoReconocida("La BDE no devolvió un objeto JSON")
    if cuerpo.get("Codigo") not in (0, "0"):
        raise FuenteNoResponde(f"La BDE respondió {cuerpo.get('Codigo')}: {cuerpo.get('Descripcion') or 'sin detalle'}")
    return cuerpo


def _credenciales_bcch() -> dict:
    """El API Key Token si está (recomendado por el Banco Central); si no, email y contraseña de la BDE."""
    from app.config import env

    if env("BCCH_TOKEN"):
        return {"token": env("BCCH_TOKEN")}
    if env("BCCH_USER") and env("BCCH_PASS"):
        return {"user": env("BCCH_USER"), "pass": env("BCCH_PASS")}
    raise FuenteNoResponde("Falta BCCH_TOKEN (o BCCH_USER y BCCH_PASS) en backend/.env")


def buscar_series(texto: str, pedir: Pedir | None = None) -> list[dict]:
    """Series mensuales de la BDE cuyo título contiene el texto (sin distinguir mayúsculas ni tildes)."""
    params = {"function": "SearchSeries", "frequency": "MONTHLY"}
    if pedir is None:
        params |= _credenciales_bcch()
        pedir = pedir_json
    cuerpo = _respuesta_bcch(pedir(URL_BCCH, params))
    buscado = _sin_tildes(texto)
    return [{"codigo": s.get("seriesId"), "titulo": s.get("spanishTitle"), "ultima": s.get("lastObservation")}
            for s in cuerpo.get("SeriesInfos") or []
            if buscado in _sin_tildes(str(s.get("spanishTitle", "")))]


def _sin_tildes(texto: str) -> str:
    return texto.lower().translate(str.maketrans("áéíóúü", "aeiouu"))


def _mes(fecha_bde: str) -> str:
    """'01-10-2026' (dd-mm-aaaa) -> '2026-10'."""
    m = re.fullmatch(r"(\d{2})-(\d{2})-(\d{4})", fecha_bde.strip())
    if not m:
        raise RespuestaNoReconocida(f"Fecha de la BDE no reconocida: {fecha_bde!r}")
    return f"{m.group(3)}-{m.group(2)}"


def serie_bcch(cuerpo) -> dict:
    """{codigo, titulo, meses: [{mes, pct}]} desde GetSeries; se saltan los meses sin dato (NaN)."""
    serie = _respuesta_bcch(cuerpo).get("Series") or {}
    meses = []
    for obs in serie.get("Obs") or []:
        try:
            valor = float(str(obs.get("value")).replace(",", "."))
        except ValueError:
            continue
        if math.isnan(valor) or str(obs.get("statusCode", "OK")).upper() != "OK":
            continue
        meses.append({"mes": _mes(str(obs.get("indexDateString", ""))), "pct": round(valor, 2)})
    if not serie.get("seriesId"):
        raise RespuestaNoReconocida("La BDE no devolvió la serie")
    return {"codigo": serie["seriesId"], "titulo": serie.get("descripEsp") or "", "meses": meses}


def ejecutar_bcch(series: list[str], desde: str, ruta: Path = RUTA_PROMEDIO, pedir: Pedir | None = None,
                  hoy: date | None = None, salida=print) -> int:
    """Descarga las series pedidas (o las ya guardadas) y escribe tasas_promedio.json. 0 si quedó escrito."""
    hoy = hoy or datetime.now(ZoneInfo("America/Santiago")).date()
    previo = json.loads(ruta.read_text(encoding="utf-8")) if ruta.exists() else {}
    codigos = series or [s["codigo"] for s in previo.get("series") or []]
    if not codigos:
        salida("BCCh: no hay series. Busca los códigos con 'bcch-buscar consumo' y pásalos con --serie.")
        return 1
    try:
        base = {"function": "GetSeries", "firstdate": f"{desde}-01", "lastdate": hoy.isoformat()}
        if pedir is None:
            base |= _credenciales_bcch()
            pedir = pedir_json
        descargadas = [serie_bcch(pedir(URL_BCCH, base | {"timeseries": c})) for c in codigos]
    except (FuenteNoResponde, RespuestaNoReconocida) as e:
        salida(f"BCCh: sin cambios en {ruta.name}: {e}")
        return 1
    vacias = [s["codigo"] for s in descargadas if not s["meses"]]
    if vacias:
        salida(f"BCCh: sin cambios en {ruta.name}: la BDE no trajo datos para {', '.join(vacias)}")
        return 1
    datos = {
        "nota": ("Tasas de interés promedio del sistema bancario (Banco Central de Chile, Base de Datos "
                 "Estadísticos). Promedios ponderados de lo que efectivamente prestan los bancos, no la tasa de "
                 "cada banco ni un techo legal: el techo es la TMC de config/tmc.json."),
        "fuente": "https://si3.bcentral.cl/siete",
        "consultado": hoy.isoformat(),
        "series": descargadas,
    }
    tmp = ruta.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(datos, ensure_ascii=False, indent=1), encoding="utf-8")
    tmp.replace(ruta)
    for s in descargadas:
        ultimo = s["meses"][-1]
        salida(f"BCCh {s['codigo']}: {len(s['meses'])} meses, último {ultimo['mes']} = {ultimo['pct']} % ({s['titulo']})")
    salida(f"Escrito {ruta}. Revisa el diff y commitea.")
    return 0


# --- Resumen mes a mes ---------------------------------------------------------------


def resumen(tabla: dict, promedio: dict) -> list[dict]:
    """Por mes de vigencia: TMC por tramo (tmc.json) y cada serie promedio de la BDE para el mes de los datos."""
    series = {s["codigo"]: {m["mes"]: m["pct"] for m in s["meses"]} for s in promedio.get("series") or []}
    filas = []
    for p in sorted(tabla.get("periodos") or [], key=lambda p: p["desde"]):
        fila = {"vigente_desde": p["desde"], "mes_datos": p["mes_datos"],
                "tmc": {t["literal"]: t["tmc_anual_pct"] for t in p["tramos"]}}
        fila["promedio_bcch"] = {c: v.get(p["mes_datos"]) for c, v in series.items()}
        filas.append(fila)
    return filas


def ejecutar_resumen(ruta_tmc: Path = RUTA_TMC, ruta_promedio: Path = RUTA_PROMEDIO, salida=print) -> int:
    tabla = json.loads(ruta_tmc.read_text(encoding="utf-8"))
    promedio = json.loads(ruta_promedio.read_text(encoding="utf-8")) if ruta_promedio.exists() else {}
    filas = resumen(tabla, promedio)
    codigos = [s["codigo"] for s in promedio.get("series") or []]
    salida("vigente desde | mes datos | TMC 2.a | TMC 2.b | " + " | ".join(codigos))
    for f in filas:
        prom = " | ".join("—" if f["promedio_bcch"][c] is None else f"{f['promedio_bcch'][c]}" for c in codigos)
        salida(f"{f['vigente_desde']} | {f['mes_datos']} | {f['tmc'].get('2.a')} | {f['tmc'].get('2.b')}"
               + (f" | {prom}" if codigos else ""))
    if not codigos:
        salida(f"(Sin promedios del Banco Central: falta {ruta_promedio.name}; corre 'bcch --serie CODIGO'.)")
    return 0


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    sub = ap.add_subparsers(dest="comando", required=True)
    c = sub.add_parser("cmf", help="verifica config/tmc.json contra la API de la CMF")
    c.add_argument("--completar", action="store_true", help="agrega a tmc.json los meses que le faltan (TMC + TIP)")
    c.add_argument("--desde", default="2023-01", help="primer mes a buscar con --completar, AAAA-MM")
    b = sub.add_parser("bcch-buscar", help="busca series mensuales de la BDE por texto")
    b.add_argument("texto")
    s = sub.add_parser("bcch", help="descarga series de la BDE a config/tasas_promedio.json")
    s.add_argument("--serie", action="append", default=[], help="código de serie de la BDE (repetible)")
    s.add_argument("--desde", default="2023-12", help="primer mes, AAAA-MM (por defecto el de la tabla TMC)")
    sub.add_parser("resumen", help="TMC y promedio del Banco Central, mes a mes (sin red)")
    args = ap.parse_args(argv)
    if args.comando == "cmf":
        if not re.fullmatch(r"\d{4}-\d{2}", args.desde):
            ap.error("--desde va como AAAA-MM")
        return ejecutar_completar(desde=args.desde) if args.completar else ejecutar_cmf()
    if args.comando == "bcch-buscar":
        try:
            encontradas = buscar_series(args.texto)
        except (FuenteNoResponde, RespuestaNoReconocida) as e:
            print(f"BCCh: {e}")
            return 1
        for e in encontradas:
            print(f"{e['codigo']}  {e['titulo']}  (último dato {e['ultima']})")
        print(f"{len(encontradas)} series con {args.texto!r}.")
        return 0
    if args.comando == "bcch":
        if not re.fullmatch(r"\d{4}-\d{2}", args.desde):
            ap.error("--desde va como AAAA-MM")
        return ejecutar_bcch(args.serie, args.desde)
    return ejecutar_resumen()


if __name__ == "__main__":
    sys.exit(main())
