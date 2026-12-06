"""TMC de la CMF con Firecrawl (scripts/tmc_cmf.py), sin red.

Los fixtures son texto real que devolvió Firecrawl /v2/scrape el 6-dic-2026, recortado:
  fixtures/cmf_tasas_listado.md        lista de certificados (w4-propertyvalue-29487), N° 11 a 09/2026
  fixtures/cmf_certificado_11_2026.md  PDF del certificado N° 11/2026 (Diario Oficial 14-nov-2026), sin firmas
  fixtures/cmf_agenda_tmc.md           agenda oficial de publicación de la TMC (w4-propertyvalue-46544)
"""
import copy
import importlib.util
import json
from datetime import date
from decimal import Decimal
from pathlib import Path

import httpx
import pytest

BACKEND = Path(__file__).resolve().parents[1]
FIXTURES = BACKEND / "fixtures"
RUTA_TMC = BACKEND / "config" / "tmc.json"

_spec = importlib.util.spec_from_file_location("tmc_cmf", BACKEND / "scripts" / "tmc_cmf.py")
tmc_cmf = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(tmc_cmf)

try:  # el motor con R09 vive en main; en otras ramas se usa la misma búsqueda aquí
    from app.reglas.motor import tramo_tmc
except ImportError:
    def tramo_tmc(fecha, monto_uf, periodos):
        for periodo in periodos:
            if date.fromisoformat(periodo["desde"]) <= fecha <= date.fromisoformat(periodo["hasta"]):
                for tramo in periodo["tramos"]:
                    if tramo["hasta_uf"] is None or monto_uf <= Decimal(str(tramo["hasta_uf"])):
                        return {**tramo, "certificado": periodo.get("certificado")}
        return None

URL_PDF_11 = "https://www.cmfchile.cl/portal/estadisticas/626/articles-114923_recurso_1.pdf?ts=1794857244"
TRAMOS_11_2026 = [  # literal, hasta_uf, TMC, corriente (certificado N° 11/2026)
    ("2.a", 50, 41.12, 31.85), ("2.b", 200, 34.12, 29.15), ("2.c", 5000, 30.18, 20.12), ("2.d", None, 10.05, 6.7)]
# Período N° 10/2026 tal como está en config/tmc.json de main.
PERIODO_10_2026 = {
    "desde": "2026-10-15", "hasta": "2026-11-13", "certificado": "N° 10/2026", "mes_datos": "2026-09",
    "tramos": [
        {"literal": "2.a", "hasta_uf": 50, "tmc_anual_pct": 41.02, "corriente_anual_pct": 32.82},
        {"literal": "2.b", "hasta_uf": 200, "tmc_anual_pct": 34.02, "corriente_anual_pct": 29.56},
        {"literal": "2.c", "hasta_uf": 5000, "tmc_anual_pct": 30.03, "corriente_anual_pct": 20.02},
        {"literal": "2.d", "hasta_uf": None, "tmc_anual_pct": 10.05, "corriente_anual_pct": 6.7},
    ],
}


def _md(nombre: str) -> str:
    return (FIXTURES / nombre).read_text(encoding="utf-8")


def _cifras(periodo):
    return [(t["literal"], t["hasta_uf"], t["tmc_anual_pct"], t["corriente_anual_pct"]) for t in periodo["tramos"]]


def _lector_falso(llamadas=None):
    paginas = {
        tmc_cmf.URL_LISTADO: (_md("cmf_tasas_listado.md"), {"statusCode": 200, "cacheState": "miss"}),
        tmc_cmf.URL_AGENDA: (_md("cmf_agenda_tmc.md"), {"statusCode": 200}),
        URL_PDF_11: (_md("cmf_certificado_11_2026.md"), {"statusCode": 200, "title": "Publicación del Sábado 14 de Noviembre de 2026"}),
    }

    def leer(url):
        if llamadas is not None:
            llamadas.append(url)
        return paginas[url]
    return leer


def _tabla(tmp_path, periodos):
    ruta = tmp_path / "tmc.json"
    ruta.write_text(tmc_cmf.serializar({"nota": "prueba", "periodos": periodos}), encoding="utf-8")
    return ruta


# --- Parser con texto real de Firecrawl -------------------------------------------


def test_parsea_el_certificado_real():
    cert = tmc_cmf.parsear_certificado(_md("cmf_certificado_11_2026.md"))
    assert cert["certificado"] == "N° 11/2026"
    assert cert["desde"] == date(2026, 11, 14)
    assert cert["mes_datos"] == "2026-10"
    assert _cifras(cert) == TRAMOS_11_2026


def test_parsea_la_lista_de_certificados():
    lista = tmc_cmf.parsear_listado(_md("cmf_tasas_listado.md"))
    assert [c["certificado"] for c in lista] == ["N° 11/2026", "N° 10/2026", "N° 09/2026"]
    assert lista[0]["url"] == URL_PDF_11


def test_parsea_la_agenda_de_publicacion():
    agenda = tmc_cmf.parsear_agenda(_md("cmf_agenda_tmc.md"))
    assert len(agenda) == 13
    assert date(2026, 11, 14) in agenda and date(2026, 12, 15) in agenda


def test_texto_sin_tramos_no_se_acepta():
    with pytest.raises(tmc_cmf.TextoNoReconocido):
        tmc_cmf.parsear_certificado("CERTIFICADO Nº 12/2026 Martes 15 de Diciembre de 2026 durante el mes de "
                                    "noviembre de 2026. interés máximo convencional para el mismo período")
    sin_tmc = _md("cmf_certificado_11_2026.md").split("En consecuencia")[0]
    with pytest.raises(tmc_cmf.TextoNoReconocido):
        tmc_cmf.parsear_certificado(sin_tmc)


# --- Período, validación e integración ----------------------------------------------


def test_periodo_con_fuente_y_vigencia_de_la_agenda():
    cert = tmc_cmf.parsear_certificado(_md("cmf_certificado_11_2026.md"))
    agenda = tmc_cmf.parsear_agenda(_md("cmf_agenda_tmc.md"))
    periodo, avisos = tmc_cmf.construir_periodo(cert, URL_PDF_11, agenda, date(2026, 12, 6))
    assert avisos == []
    assert list(periodo) == ["desde", "hasta", "certificado", "mes_datos", "tramos", "fuente", "consultado"]
    assert (periodo["desde"], periodo["hasta"]) == ("2026-11-14", "2026-12-14")  # agenda: siguiente el 15-12-2026
    assert periodo["fuente"] == URL_PDF_11 and periodo["consultado"] == "2026-12-06"
    assert tmc_cmf.validar_periodo(periodo, exigir_fuente=True) == []


def test_sin_agenda_el_hasta_queda_marcado_como_estimado():
    cert = tmc_cmf.parsear_certificado(_md("cmf_certificado_11_2026.md"))
    periodo, avisos = tmc_cmf.construir_periodo(cert, URL_PDF_11, [], date(2026, 12, 6))
    assert periodo["hasta"] == "2026-12-14" and periodo["hasta_estimado"] is True and avisos


@pytest.mark.parametrize("cambio, mensaje", [
    (lambda p: p["tramos"].pop(), "tramos"),
    (lambda p: p["tramos"][0].update(tmc_anual_pct=410.12), "fuera de rango"),
    (lambda p: p["tramos"][1].update(corriente_anual_pct=35.0), "no calza"),
    (lambda p: p["tramos"][2].update(tmc_anual_pct=50.0, corriente_anual_pct=40.0), "bajar"),
    (lambda p: p.pop("fuente"), "fuente"),
    (lambda p: p.update(hasta="2026-11-01"), "anterior"),
])
def test_validacion_rechaza_cifras_raras(cambio, mensaje):
    cert = tmc_cmf.parsear_certificado(_md("cmf_certificado_11_2026.md"))
    periodo, _ = tmc_cmf.construir_periodo(cert, URL_PDF_11, [date(2026, 12, 15)], date(2026, 12, 6))
    cambio(periodo)
    problemas = tmc_cmf.validar_periodo(periodo, exigir_fuente=True)
    assert any(mensaje in p for p in problemas), problemas


def test_integrar_agrega_y_ajusta_el_hasta_del_anterior():
    anterior = {**copy.deepcopy(PERIODO_10_2026), "hasta": "2026-11-12"}  # hasta estimado un día corto
    cert = tmc_cmf.parsear_certificado(_md("cmf_certificado_11_2026.md"))
    periodo, _ = tmc_cmf.construir_periodo(cert, URL_PDF_11, [date(2026, 12, 15)], date(2026, 12, 6))
    nuevos, cambios = tmc_cmf.integrar({"nota": "x", "periodos": [anterior]}, periodo)
    assert [p["certificado"] for p in nuevos["periodos"]] == ["N° 10/2026", "N° 11/2026"]
    assert nuevos["periodos"][0]["hasta"] == "2026-11-13" and len(cambios) == 2
    assert anterior["hasta"] == "2026-11-12"  # no muta la entrada


def test_integrar_ya_presente_no_cambia_y_si_difiere_avisa():
    cert = tmc_cmf.parsear_certificado(_md("cmf_certificado_11_2026.md"))
    periodo, _ = tmc_cmf.construir_periodo(cert, URL_PDF_11, [date(2026, 12, 15)], date(2026, 12, 6))
    datos = {"periodos": [PERIODO_10_2026, copy.deepcopy(periodo)]}
    assert tmc_cmf.integrar(datos, periodo) == (datos, [])
    distinto = copy.deepcopy(datos)
    distinto["periodos"][1]["tramos"][0]["tmc_anual_pct"] = 41.13
    with pytest.raises(tmc_cmf.Discrepancia):
        tmc_cmf.integrar(distinto, periodo)


# --- Script completo sin red ------------------------------------------------------------


def test_ejecutar_agrega_el_certificado_y_r09_lo_encuentra(tmp_path):
    ruta = _tabla(tmp_path, [PERIODO_10_2026])
    salida = []
    assert tmc_cmf.ejecutar(ruta, leer=_lector_falso(), hoy=date(2026, 12, 6), salida=salida.append) == 0
    texto = ruta.read_text(encoding="utf-8")
    datos = json.loads(texto)
    assert texto == tmc_cmf.serializar(datos)  # mismo formato que config/tmc.json
    nuevo = datos["periodos"][-1]
    assert nuevo["certificado"] == "N° 11/2026" and nuevo["fuente"] == URL_PDF_11 and nuevo["consultado"] == "2026-12-06"
    # Pacto del 2-dic-2026 por 25,19 UF (tramo 2.a), como en test_r09_diciembre de main.
    tramo = tramo_tmc(date(2026, 12, 2), Decimal("25.19"), datos["periodos"])
    assert (tramo["tmc_anual_pct"], tramo["corriente_anual_pct"], tramo["certificado"]) == (41.12, 31.85, "N° 11/2026")
    assert tramo_tmc(date(2026, 12, 14), Decimal("6000"), datos["periodos"])["tmc_anual_pct"] == 10.05


def test_ejecutar_sin_certificado_nuevo_no_toca_la_tabla(tmp_path):
    actual = {**copy.deepcopy(PERIODO_10_2026), "desde": "2026-11-14", "hasta": "2026-12-13", "certificado": "N° 11/2026",
              "mes_datos": "2026-10", "tramos": [{"literal": l, "hasta_uf": u, "tmc_anual_pct": t, "corriente_anual_pct": c}
                                                 for l, u, t, c in TRAMOS_11_2026]}
    ruta = _tabla(tmp_path, [PERIODO_10_2026, actual])
    antes = ruta.read_bytes()
    salida = []
    assert tmc_cmf.ejecutar(ruta, leer=_lector_falso(), hoy=date(2026, 12, 6), salida=salida.append) == 0
    assert ruta.read_bytes() == antes
    texto = "\n".join(salida)
    assert "sin cambios" in texto and "2026-12-15" in texto and "rige hasta 2026-12-14" in texto
    # Pedir el de diciembre antes de que exista tampoco escribe.
    assert tmc_cmf.ejecutar(ruta, certificado="12/2026", leer=_lector_falso(), salida=salida.append) == 0
    assert ruta.read_bytes() == antes and "aún no publica el certificado N° 12/2026" in salida[-1]


def test_ejecutar_revisar_no_escribe(tmp_path):
    ruta = _tabla(tmp_path, [PERIODO_10_2026])
    antes = ruta.read_bytes()
    assert tmc_cmf.ejecutar(ruta, revisar=True, leer=_lector_falso(), hoy=date(2026, 12, 6), salida=lambda _: None) == 0
    assert ruta.read_bytes() == antes


def test_ejecutar_si_firecrawl_falla_no_escribe(tmp_path):
    ruta = _tabla(tmp_path, [PERIODO_10_2026])
    antes = ruta.read_bytes()

    def caido(url):
        raise tmc_cmf.FuenteNoResponde("Firecrawl respondió 502")
    salida = []
    assert tmc_cmf.ejecutar(ruta, leer=caido, salida=salida.append) == 1
    assert ruta.read_bytes() == antes and "502" in salida[-1]


# --- Cliente Firecrawl (httpx simulado) --------------------------------------------------


def test_firecrawl_v2_con_bearer_y_sin_cache(monkeypatch):
    enviado = {}

    def post(url, headers, json, timeout):
        enviado.update(url=url, headers=headers, json=json)
        return httpx.Response(200, json={"success": True, "data": {"markdown": "# hola", "metadata": {"statusCode": 200}}})
    monkeypatch.setattr(tmc_cmf.httpx, "post", post)
    texto, meta = tmc_cmf.leer_firecrawl(tmc_cmf.URL_LISTADO, "clave-falsa")
    assert texto == "# hola" and meta["statusCode"] == 200
    assert enviado["url"] == "https://api.firecrawl.dev/v2/scrape"
    assert enviado["headers"] == {"Authorization": "Bearer clave-falsa"}
    assert enviado["json"]["formats"] == ["markdown"] and enviado["json"]["maxAge"] == 0


@pytest.mark.parametrize("respuesta", [
    httpx.Response(402, json={"success": False, "error": "Payment required"}),
    httpx.Response(200, json={"success": True, "data": {"markdown": "Not found", "metadata": {"statusCode": 404}}}),
    httpx.Response(200, json={"success": True, "data": {"markdown": "", "metadata": {"statusCode": 200}}}),
])
def test_firecrawl_errores(monkeypatch, respuesta):
    monkeypatch.setattr(tmc_cmf.httpx, "post", lambda *a, **k: respuesta)
    with pytest.raises(tmc_cmf.FuenteNoResponde):
        tmc_cmf.leer_firecrawl(tmc_cmf.URL_LISTADO, "clave-falsa")


@pytest.mark.parametrize("url", [
    "http://www.cmfchile.cl/portal/x.pdf", "https://cmfchile.cl.evil.com/x.pdf", "https://127.0.0.1/x",
    "https://user:pw@www.cmfchile.cl/x", "https://www.cmfchile.cl:8443/x", "file:///etc/passwd",
])
def test_solo_lee_paginas_de_la_cmf(monkeypatch, url):
    monkeypatch.setattr(tmc_cmf.httpx, "post", lambda *a, **k: pytest.fail("no debió llamar a Firecrawl"))
    with pytest.raises(tmc_cmf.FuenteNoResponde):
        tmc_cmf.leer_firecrawl(url, "clave-falsa")


# --- La tabla del repo ------------------------------------------------------------------------


@pytest.mark.skipif(not RUTA_TMC.exists(), reason="config/tmc.json vive en main; esta rama no lo trae")
def test_tmc_json_del_repo_cubre_diciembre_con_tramos_de_r09_y_fuente():
    datos = json.loads(RUTA_TMC.read_text(encoding="utf-8"))
    esperados = tmc_cmf.tramos_esperados(datos)
    assert [lit for lit, _ in esperados] == ["2.a", "2.b", "2.c", "2.d"]
    for periodo in datos["periodos"]:
        assert tmc_cmf.validar_periodo(periodo, esperados, exigir_fuente="consultado" in periodo) == [], periodo["certificado"]
    diciembre = {p["certificado"]: p for d in range(1, 32)
                 if (p := tmc_cmf.periodo_vigente(datos, date(2026, 12, d))) is not None}
    assert diciembre, "ningún período cubre diciembre de 2026"
    assert tmc_cmf.periodo_vigente(datos, date(2026, 12, 1)) is not None
    for periodo in diciembre.values():
        tiene_fuente = str(periodo.get("fuente", "")).startswith("https://www.cmfchile.cl/") or \
            "https://www.cmfchile.cl/" in datos.get("nota", "")
        assert tiene_fuente, periodo["certificado"]
    # El N° 11/2026 de la tabla es el mismo que lee el parser del PDF oficial.
    if "N° 11/2026" in diciembre:
        assert _cifras(diciembre["N° 11/2026"]) == TRAMOS_11_2026
