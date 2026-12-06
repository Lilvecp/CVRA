"""Tasas oficiales por API (scripts/tasas_oficiales.py), sin red.

Las respuestas de prueba siguen la forma de la documentación oficial: API CMF Bancos v3, recurso TMC
(https://api.cmfchile.cl/documentacion/TMC.html: Titulo, SubTitulo, Fecha, Valor, Tipo) y SieteRestWS del
Banco Central (Codigo, Descripcion, Series.Obs, SeriesInfos).
"""
import importlib.util
import json
from datetime import date
from pathlib import Path

import httpx
import pytest

BACKEND = Path(__file__).resolve().parents[1]
RUTA_TMC = BACKEND / "config" / "tmc.json"

_spec = importlib.util.spec_from_file_location("tasas_oficiales", BACKEND / "scripts" / "tasas_oficiales.py")
tasas = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(tasas)

TITULO = "Operaciones no reajustables en moneda nacional 90 días o más"
SUB = {
    "2.a": "Inferiores o iguales al equivalente de 50 unidades de fomento",
    "2.b": "Inferiores o iguales al equivalente de 200 unidades de fomento y superiores al equivalente de 50 unidades de fomento",
    "2.c": "Inferiores o iguales al equivalente de 5.000 unidades de fomento y superiores al equivalente de 200 unidades de fomento",
    "2.d": "Superiores al equivalente de 5.000 unidades de fomento",
}


def _tabla() -> dict:
    return json.loads(RUTA_TMC.read_text(encoding="utf-8"))


def _filas(periodo: dict, cambiar: dict | None = None, coma: bool = False) -> list[dict]:
    filas = []
    for t in periodo["tramos"]:
        valor = (cambiar or {}).get(t["literal"], t["tmc_anual_pct"])
        texto = f"{valor:.2f}".replace(".", ",") if coma else f"{valor:.2f}"
        filas.append({"Titulo": TITULO, "SubTitulo": SUB[t["literal"]], "Fecha": periodo["desde"], "Valor": texto, "Tipo": "x"})
    return filas


def _api(tabla: dict, **kw) -> dict:
    ruido = [  # tramos que no usa R09: se ignoran
        {"Titulo": "Operaciones no reajustables en moneda nacional de menos de 90 días", "SubTitulo": "Inferiores o iguales al equivalente de 5.000 unidades de fomento",
         "Fecha": tabla["periodos"][0]["desde"], "Valor": "40.00", "Tipo": "2"},
        {"Titulo": "Operaciones reajustables en moneda nacional", "SubTitulo": "Inferiores o iguales al equivalente de 2.000 unidades de fomento",
         "Fecha": tabla["periodos"][0]["desde"], "Valor": "8.00", "Tipo": "20"},
    ]
    return {"TMCs": ruido + [f for p in tabla["periodos"] for f in _filas(p, **kw)]}


# --- CMF -------------------------------------------------------------------------------


def test_tmc_json_calza_con_la_api_cuando_las_cifras_son_las_mismas():
    tabla = _tabla()
    r = tasas.verificar_tmc(tabla, _api(tabla))
    assert len(r["coinciden"]) == len(tabla["periodos"])
    assert r["difieren"] == [] and r["sin_dato"] == [] and r["nuevos_en_api"] == []


def test_lee_la_coma_decimal_y_la_lista_anidada():
    tabla = _tabla()
    cuerpo = {"TMCs": {"TMC": [f for p in tabla["periodos"] for f in _filas(p, coma=True)]}}
    assert len(tasas.verificar_tmc(tabla, cuerpo)["coinciden"]) == len(tabla["periodos"])


def test_una_cifra_distinta_se_reporta_con_tramo_y_valores():
    tabla = _tabla()
    ultimo = tabla["periodos"][-1]
    cuerpo = {"TMCs": [f for p in tabla["periodos"] for f in _filas(p, {"2.b": 35.0} if p is ultimo else None)]}
    r = tasas.verificar_tmc(tabla, cuerpo)
    assert [d["certificado"] for d in r["difieren"]] == [ultimo["certificado"]]
    assert "2.b" in r["difieren"][0]["detalle"][0] and "35.0" in r["difieren"][0]["detalle"][0]


def test_avisa_un_periodo_nuevo_y_los_que_la_api_no_trae():
    tabla = _tabla()
    filas = [f for p in tabla["periodos"][1:] for f in _filas(p)]
    nuevo = {**tabla["periodos"][-1], "desde": "2026-12-14"}
    cuerpo = {"TMCs": filas + _filas(nuevo)}
    r = tasas.verificar_tmc(tabla, cuerpo)
    assert r["sin_dato"] == [tabla["periodos"][0]["certificado"]]
    assert r["nuevos_en_api"] == ["2026-12-14"]


def test_ejecutar_cmf_no_escribe_y_devuelve_1_si_difiere(tmp_path):
    tabla = _tabla()
    ruta = tmp_path / "tmc.json"
    ruta.write_text(json.dumps(tabla), encoding="utf-8")
    pedidas = []

    def pedir(url, params):
        pedidas.append((url, params))
        return {"TMCs": [f for p in tabla["periodos"] for f in _filas(p, {"2.a": 50.0})]}

    salida = []
    assert tasas.ejecutar_cmf(ruta, pedir=pedir, salida=salida.append) == 1
    assert ruta.read_text(encoding="utf-8") == json.dumps(tabla)
    assert pedidas[0][0].startswith("https://api.cmfchile.cl/api-sbifv3/recursos_api/tmc/periodo/2023/01/")
    assert pedidas[0][1] == {"formato": "json"}
    assert any("DIFIERE" in linea for linea in salida)


def test_sin_clave_no_va_a_la_red(monkeypatch, tmp_path):
    monkeypatch.delenv("CMF_API_KEY", raising=False)
    monkeypatch.setattr(httpx, "get", lambda *a, **k: pytest.fail("no debía ir a la red"))
    salida = []
    assert tasas.ejecutar_cmf(RUTA_TMC, salida=salida.append) == 1
    assert "Falta CMF_API_KEY" in salida[0]


def test_un_error_de_la_api_no_muestra_la_clave(monkeypatch):
    clave = "CLAVE-SECRETA-123"

    def falso_get(url, params, **kw):
        return httpx.Response(403, text=f"<html>Acceso denegado para apikey={clave}</html>",
                              request=httpx.Request("GET", url, params=params))

    monkeypatch.setattr(httpx, "get", falso_get)
    with pytest.raises(tasas.FuenteNoResponde) as e:
        tasas.pedir_json("https://api.cmfchile.cl/api-sbifv3/recursos_api/tmc/2026", {"apikey": clave, "formato": "json"})
    assert clave not in str(e.value) and "403" in str(e.value)


def test_solo_consulta_las_api_oficiales():
    for url in ("http://api.cmfchile.cl/x", "https://evil.example/x", "https://u:p@si3.bcentral.cl/x",
                "https://api.cmfchile.cl:8443/x"):
        with pytest.raises(tasas.FuenteNoResponde):
            tasas.pedir_json(url, {})


def test_error_de_la_cmf_en_json_se_informa():
    with pytest.raises(tasas.FuenteNoResponde):
        tasas.tmc_api_por_fecha({"CodigoHTTP": 401, "Mensaje": "API Key no válida"})


# --- Banco Central -----------------------------------------------------------------------


def _serie(codigo="F022.CON.TIP.Z.NO.MM.M", obs=None):
    obs = obs if obs is not None else [
        {"indexDateString": "01-09-2026", "value": "29.41", "statusCode": "OK"},
        {"indexDateString": "01-10-2026", "value": "NaN", "statusCode": "ND"},
        {"indexDateString": "01-10-2026", "value": "28.9", "statusCode": "OK"},
    ]
    return {"Codigo": 0, "Descripcion": "Success",
            "Series": {"descripEsp": "Tasa de interés promedio, consumo", "seriesId": codigo, "Obs": obs}}


def test_serie_bcch_salta_meses_sin_dato():
    s = tasas.serie_bcch(_serie())
    assert s["meses"] == [{"mes": "2026-09", "pct": 29.41}, {"mes": "2026-10", "pct": 28.9}]


def test_error_de_la_bde_se_informa():
    with pytest.raises(tasas.FuenteNoResponde):
        tasas.serie_bcch({"Codigo": -5, "Descripcion": "Invalid username or password"})


def test_buscar_series_filtra_sin_tildes():
    cuerpo = {"Codigo": 0, "SeriesInfos": [
        {"seriesId": "A", "spanishTitle": "Tasa de interés promedio, créditos de CONSUMO", "lastObservation": "01-10-2026"},
        {"seriesId": "B", "spanishTitle": "Tasa de interés promedio, vivienda", "lastObservation": "01-10-2026"},
    ]}
    r = tasas.buscar_series("creditos de Consumo", pedir=lambda url, p: cuerpo)
    assert [s["codigo"] for s in r] == ["A"]


def test_ejecutar_bcch_escribe_y_reusa_las_series_guardadas(tmp_path):
    ruta = tmp_path / "tasas_promedio.json"
    pedidas = []

    def pedir(url, params):
        pedidas.append(params)
        return _serie(params["timeseries"])

    assert tasas.ejecutar_bcch(["S1"], "2026-01", ruta, pedir=pedir, hoy=date(2026, 12, 6), salida=lambda *_: None) == 0
    datos = json.loads(ruta.read_text(encoding="utf-8"))
    assert [s["codigo"] for s in datos["series"]] == ["S1"] and datos["consultado"] == "2026-12-06"
    assert pedidas[0] == {"function": "GetSeries", "firstdate": "2026-01-01", "lastdate": "2026-12-06", "timeseries": "S1"}
    # Sin --serie, actualiza las que ya están en el archivo.
    assert tasas.ejecutar_bcch([], "2026-01", ruta, pedir=pedir, hoy=date(2026, 12, 6), salida=lambda *_: None) == 0
    assert pedidas[-1]["timeseries"] == "S1"


def test_ejecutar_bcch_no_escribe_una_serie_vacia(tmp_path):
    ruta = tmp_path / "tasas_promedio.json"
    salida = []
    assert tasas.ejecutar_bcch(["S1"], "2026-01", ruta, pedir=lambda u, p: _serie("S1", obs=[]), salida=salida.append) == 1
    assert not ruta.exists()


# --- Resumen ------------------------------------------------------------------------------


def test_resumen_junta_la_tmc_con_el_promedio_del_mes_de_los_datos():
    tabla = _tabla()
    ultimo = tabla["periodos"][-1]
    promedio = {"series": [{"codigo": "S1", "meses": [{"mes": ultimo["mes_datos"], "pct": 28.9}]}]}
    filas = tasas.resumen(tabla, promedio)
    assert filas[-1]["tmc"]["2.a"] == ultimo["tramos"][0]["tmc_anual_pct"]
    assert filas[-1]["promedio_bcch"] == {"S1": 28.9}
    assert filas[0]["promedio_bcch"] == {"S1": None}


def test_bcch_usa_el_token_si_esta_y_si_no_usuario_y_clave(monkeypatch):
    monkeypatch.setenv("BCCH_TOKEN", "tok-1")
    monkeypatch.setenv("BCCH_USER", "a@b.cl")
    monkeypatch.setenv("BCCH_PASS", "x")
    assert tasas._credenciales_bcch() == {"token": "tok-1"}
    monkeypatch.delenv("BCCH_TOKEN")
    assert tasas._credenciales_bcch() == {"user": "a@b.cl", "pass": "x"}
    monkeypatch.delenv("BCCH_PASS")
    with pytest.raises(tasas.FuenteNoResponde):
        tasas._credenciales_bcch()


def test_un_error_de_la_bde_no_muestra_el_token(monkeypatch):
    def falso_get(url, params, **kw):
        return httpx.Response(500, text=f"token={params['token']} inválido", request=httpx.Request("GET", url, params=params))

    monkeypatch.setattr(httpx, "get", falso_get)
    with pytest.raises(tasas.FuenteNoResponde) as e:
        tasas.pedir_json(tasas.URL_BCCH, {"token": "tok-secreto", "function": "GetSeries"})
    assert "tok-secreto" not in str(e.value)


def test_lee_json_en_iso_8859_1_como_responde_la_bde(monkeypatch):
    cuerpo = '{"Codigo": 0, "SeriesInfos": [{"seriesId": "A", "spanishTitle": "Tasa de interés, consumo"}]}'

    def falso_get(url, params, **kw):
        return httpx.Response(200, content=cuerpo.encode("latin-1"),
                              headers={"content-type": "application/json; charset=ISO-8859-1"},
                              request=httpx.Request("GET", url, params=params))

    monkeypatch.setattr(httpx, "get", falso_get)
    r = tasas.pedir_json(tasas.URL_BCCH, {"function": "SearchSeries"})
    assert r["SeriesInfos"][0]["spanishTitle"] == "Tasa de interés, consumo"


# --- Completar tmc.json desde la API -------------------------------------------------------


def _tip(filas_tmc: list[dict], corriente: dict[str, float]) -> dict:
    return {"TIPs": [{**f, "Valor": str(corriente[f["SubTitulo"]])} for f in filas_tmc]}


def test_completar_llena_un_hueco_con_tmc_y_corriente_y_lo_valida():
    tabla = _tabla()
    sin = [p for p in tabla["periodos"] if p["certificado"] != "N° 02/2025"]
    feb = next(p for p in tabla["periodos"] if p["certificado"] == "N° 02/2025")
    filas = _filas(feb)
    corriente = {SUB[t["literal"]]: t["corriente_anual_pct"] for t in feb["tramos"]}
    nueva, agregados, avisos = tasas.completar_desde_api({**tabla, "periodos": sin}, {"TMCs": filas}, _tip(filas, corriente), date(2026, 12, 6))
    assert avisos == [] and len(agregados) == 1
    agregado = next(p for p in nueva["periodos"] if p["certificado"] == "N° 02/2025")
    assert agregado["tramos"] == feb["tramos"] and agregado["hasta"] == feb["hasta"]
    assert agregado["fuente"].startswith("https://api.cmfchile.cl/") and agregado["consultado"] == "2026-12-06"


def test_completar_no_agrega_un_periodo_que_no_pasa_la_revision():
    tabla = _tabla()
    sin = [p for p in tabla["periodos"] if p["certificado"] != "N° 02/2025"]
    feb = next(p for p in tabla["periodos"] if p["certificado"] == "N° 02/2025")
    filas = _filas(feb)
    corriente = {SUB[t["literal"]]: t["tmc_anual_pct"] + 1 for t in feb["tramos"]}  # corriente sobre la TMC
    nueva, agregados, avisos = tasas.completar_desde_api({**tabla, "periodos": sin}, {"TMCs": filas}, _tip(filas, corriente), date(2026, 12, 6))
    assert agregados == [] and "no se agrega" in avisos[0]
    assert len(nueva["periodos"]) == len(sin)


def test_completar_no_toca_lo_posterior_al_ultimo_periodo():
    tabla = _tabla()
    nuevo = {**tabla["periodos"][-1], "desde": "2026-12-14"}
    filas = _filas(nuevo)
    corriente = {SUB[t["literal"]]: t["corriente_anual_pct"] for t in nuevo["tramos"]}
    _, agregados, _ = tasas.completar_desde_api(tabla, {"TMCs": filas}, _tip(filas, corriente), date(2026, 12, 6))
    assert agregados == []
