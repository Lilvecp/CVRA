"""A-7 · Demandas colectivas contra tu acreedor: matching tolerante, ficticios y filiales sin casos, JSON versionado
con fuente en sernac.cl, campo `colectivas` del plan y script sin red."""
import json
import re
import sys
from datetime import date
from pathlib import Path
from urllib.parse import urlsplit

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.agente import colectivas as col
from app.agente.router import router

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import colectivas_firecrawl as cf  # noqa: E402

DATOS = json.loads(col.RUTA.read_text(encoding="utf-8"))
FICTICIOS = ["Banco Andino", "Banco Austral", "Tienda Rubí", "Comercial Valle Sur SpA", "Retail Ejemplo"]
HOY = date(2026, 12, 5)


def _es_sernac(url: str) -> bool:
    p = urlsplit(url)
    host = (p.hostname or "").lower()
    return p.scheme == "https" and (host == "sernac.cl" or host.endswith(".sernac.cl"))


@pytest.fixture
def json_sintetico(tmp_path, monkeypatch):
    """JSON de prueba con nombres inventados para los casos (no depende de lo que devolvió Firecrawl)."""
    datos = {"ficticios": FICTICIOS, "acreedores": [
        {"clave": "bancoestado", "acreedor": "BancoEstado", "alias": ["Banco Estado", "Banco del Estado de Chile"],
         "casos": [
             {"tipo": "juicio_colectivo", "titulo": "Juicio de prueba 1", "proveedor": "BANCO ESTADO",
              "estado": "EN PROGRESO", "url_fuente": "https://www.sernac.cl/portal/609/w3-article-1.html",
              "url_listado": "https://www.sernac.cl/l", "listado": "x", "consultado": "2026-12-06"},
             {"tipo": "pvc", "titulo": "PVC de prueba sin acuerdo", "proveedor": "BANCO ESTADO",
              "estado": "PVC fracasado", "url_fuente": "https://www.sernac.cl/portal/609/w3-article-2.html",
              "url_listado": "https://www.sernac.cl/l", "listado": "x", "consultado": "2026-12-06"},
             {"tipo": "pvc", "titulo": "PVC de prueba 3", "proveedor": "BANCO ESTADO", "estado": "Acuerdo implementado",
              "url_fuente": "https://www.sernac.cl/portal/609/w3-article-3.html",
              "url_listado": "https://www.sernac.cl/l", "listado": "x", "consultado": "2026-12-06"},
             {"tipo": "pvc", "titulo": "PVC de prueba 4", "proveedor": "BANCO ESTADO",
              "url_fuente": "https://www.sernac.cl/portal/609/w3-article-4.html",
              "url_listado": "https://www.sernac.cl/l", "listado": "x", "consultado": "2026-12-06"},
             {"tipo": "pvc", "titulo": "PVC de prueba 5", "proveedor": "BANCO ESTADO",
              "url_fuente": "https://www.sernac.cl/portal/609/w3-article-5.html",
              "url_listado": "https://www.sernac.cl/l", "listado": "x", "consultado": "2026-12-06"},
         ]},
    ]}
    ruta = tmp_path / "colectivas.json"
    ruta.write_text(json.dumps(datos), encoding="utf-8")
    monkeypatch.setattr(col, "RUTA", ruta)
    col._datos.cache_clear()
    yield datos
    col._datos.cache_clear()


@pytest.fixture
def json_real():
    col._datos.cache_clear()
    yield DATOS
    col._datos.cache_clear()


# --- matching -------------------------------------------------------------------------------------------------

@pytest.mark.parametrize("nombre", FICTICIOS + ["BANCO ANDINO S.A.", "tienda rubi", "Comercial Valle Sur",
                                                 "RETAIL EJEMPLO SPA", "Banco Austral de Chile"])
def test_ficticio_devuelve_lista_vacia(json_real, nombre):
    assert col.es_ficticio(nombre)
    assert col.colectivas(nombre) == [] and col.colectivas(nombre, todas=True) == []


@pytest.mark.parametrize("nombre,esperado", [
    ("Banco del Estado de Chile", "BancoEstado"), ("BANCOESTADO", "BancoEstado"),
    ("Banco Santander-Chile", "Banco Santander"), ("BANCO SANTANDER CHILE S.A.", "Banco Santander"),
    ("banco de chile s.a.", "Banco de Chile"), ("Promotora CMR Falabella S.A.", "CMR Falabella"),
    ("CAT Administradora de Tarjetas S.A.", "Tarjeta Cencosud"), ("Inversiones LP S.A.", "La Polar"),
    ("CAR S.A.", "CAR S.A. (Tarjeta Ripley)"), ("Banco de Crédito e Inversiones", "Bci"),
])
def test_real_con_alias_devuelve_casos(json_real, nombre, esperado):
    casos = col.colectivas(nombre)
    assert casos, nombre
    for c in casos:
        assert c["acreedor"] == esperado
        assert c["tipo"] in col.TIPOS and c["titulo"] and _es_sernac(c["url_fuente"])


@pytest.mark.parametrize("nombre", [
    "Zurich Santander Seguros de Vida Chile S.A.", "Santander Consumer Finance Ltda.", "BCI Seguros Generales",
    "Falabella Retail S.A.", "Cencosud Retail S.A.", "La Polar Corredores de Seguros Ltda.",
    "ABCDIN Corredores de Seguros", "Itaú Corredores de Seguros", "Scotia Leasing", "Banco Santander Leasing",
])
def test_filial_de_la_marca_no_calza(json_real, nombre):
    assert col.colectivas(nombre, todas=True) == []


@pytest.mark.parametrize("nombre", ["", "   ", "Banco", "Chile", "Tarjeta", "CHILE S.A.", "Caja Desconocida"])
def test_generico_o_desconocido_no_calza(json_real, nombre):
    assert col.colectivas(nombre, todas=True) == []


def test_pvc_sin_acuerdo_no_se_muestra(json_sintetico):
    titulos = [c["titulo"] for c in col.colectivas("Banco Estado")]
    assert "PVC de prueba sin acuerdo" not in titulos and titulos[0] == "Juicio de prueba 1"
    assert "PVC de prueba sin acuerdo" in [c["titulo"] for c in col.colectivas("Banco Estado", todas=True)]


def test_sin_json_no_cae(tmp_path, monkeypatch):
    monkeypatch.setattr(col, "RUTA", tmp_path / "no_existe.json")
    col._datos.cache_clear()
    try:
        assert col.colectivas("Banco Estado") == [] and col.para_plan(["Banco Estado"]) == []
    finally:
        col._datos.cache_clear()


def test_texto_sin_montos_ni_promesas():
    t = col.TEXTO.lower()
    assert not re.search(r"\d|\$|borra|elimina|limpia|garantiza|seguro que", t)
    assert "podrías" in t and "sernac" in t


# --- JSON versionado ------------------------------------------------------------------------------------------

def test_json_versionado_valido_con_fuente_en_sernac():
    assert DATOS["acreedores"], "el JSON debe traer acreedores reales"
    assert set(FICTICIOS) <= set(DATOS["ficticios"])
    assert DATOS["fuentes"] and all(_es_sernac(f["url"]) for f in DATOS["fuentes"])
    claves = set()
    for a in DATOS["acreedores"]:
        assert a["clave"] in cf.ACREEDORES and a["clave"] not in claves, a["clave"]
        claves.add(a["clave"])
        assert a["casos"], a["clave"]
        urls = [c["url_fuente"] for c in a["casos"]]
        assert len(urls) == len(set(urls)), a["clave"]
        for c in a["casos"]:
            assert c["tipo"] in col.TIPOS, c
            assert c["titulo"].strip() and c["proveedor"].strip(), c
            assert _es_sernac(c["url_fuente"]) and re.search(r"/w3-article-\d+\.html$", c["url_fuente"]), c
            assert _es_sernac(c["url_listado"]), c
            date.fromisoformat(c["consultado"])
            assert c.get("fecha") is None or cf.fecha_iso(c["fecha"]), c
            # El proveedor literal nombra a este acreedor (no a una filial de la marca).
            assert a["clave"] in cf.acreedores_de(c["proveedor"]), (a["clave"], c["proveedor"])


def test_json_versionado_cada_alias_resuelve_a_su_acreedor(json_real):
    for a in DATOS["acreedores"]:
        for nombre in [a["acreedor"], *a["alias"]]:
            casos = col.colectivas(nombre, todas=True)
            assert casos and casos[0]["acreedor"] == a["acreedor"], (nombre, casos[:1])
    for f in DATOS["ficticios"]:
        assert col.colectivas(f, todas=True) == [], f


# --- plan -----------------------------------------------------------------------------------------------------

def _plan(acreedores_reales: dict[str, str] | None = None):
    from app.agente.reglas_adapter import diagnosticar
    from app.ocr.mistral_ocr import _mock, _mock_dicom, unir_dicom
    from app.plan.opciones import armar_plan
    c = _mock()
    c.deudas = unir_dicom(c.deudas, _mock_dicom())
    for d in c.deudas:
        d.acreedor = (acreedores_reales or {}).get(d.id, d.acreedor)
    return armar_plan(c.deudas, c.contactos, diagnosticar(c.deudas, c.contactos, HOY), 900_000, 520_000, HOY)


def test_plan_demo_con_ficticios_no_trae_colectivas(json_real):
    p = _plan()
    assert p.colectivas == []


def test_plan_incluye_colectivas_solo_con_coincidencia(json_real):
    from app.plan.opciones import clave_cache, hechos_plan
    sin = _plan()
    con = _plan({"deu_01": "Banco Santander-Chile", "deu_02": "BANCO SANTANDER CHILE S.A."})
    assert con.colectivas, "un acreedor real con casos en el SERNAC debe traer colectivas"
    assert len(con.colectivas) <= col.MAX_POR_ACREEDOR_PLAN  # dos deudas del mismo banco no repiten casos
    urls = [c.url_fuente for c in con.colectivas]
    assert len(urls) == len(set(urls))
    reales = {c["url_fuente"] for c in col.colectivas("Banco Santander")}
    for c in con.colectivas:
        assert c.texto == col.TEXTO and c.tipo in col.TIPOS and c.url_fuente in reales and _es_sernac(c.url_fuente)
        assert c.acreedor in ("Banco Santander-Chile", "BANCO SANTANDER CHILE S.A.")
    assert set(con.model_dump()["colectivas"][0]) >= {"acreedor", "tipo", "titulo", "url_fuente", "texto"}
    # Campo aditivo: no cambia lo que se explica ni la caché de explicaciones.
    assert "colectivas" not in hechos_plan(con)
    assert clave_cache(sin) == clave_cache(sin.model_copy(update={"colectivas": con.colectivas}))


def test_plan_filial_no_trae_colectivas(json_real):
    p = _plan({"deu_01": "Zurich Santander Seguros de Vida Chile S.A.", "deu_02": "Falabella Retail S.A."})
    assert p.colectivas == []


# --- ruta -----------------------------------------------------------------------------------------------------

def test_ruta_sin_invitacion_si_el_unico_pvc_fracaso(json_sintetico):
    entrada = json_sintetico["acreedores"][0]
    entrada["casos"] = [c for c in entrada["casos"] if c.get("estado") == "PVC fracasado"]
    col.RUTA.write_text(json.dumps(json_sintetico), encoding="utf-8")
    app = FastAPI()
    app.include_router(router)
    r = TestClient(app).get("/api/agente/colectivas", params={"acreedor": "Banco Estado"})
    assert r.status_code == 200
    assert r.json() == {"acreedor": "Banco Estado", "colectivas": [], "texto": ""}


def test_ruta_colectivas(json_real):
    app = FastAPI()
    app.include_router(router)
    c = TestClient(app)
    r = c.get("/api/agente/colectivas", params={"acreedor": "Banco Andino"})
    assert r.status_code == 200 and r.json()["colectivas"] == [] and r.json()["texto"] == ""
    real = DATOS["acreedores"][0]
    r = c.get("/api/agente/colectivas", params={"acreedor": real["alias"][0]})
    j = r.json()
    assert r.status_code == 200 and j["colectivas"] and j["texto"] == col.TEXTO
    assert all(_es_sernac(x["url_fuente"]) for x in j["colectivas"])
    assert c.get("/api/agente/colectivas").status_code == 422
    assert c.get("/api/agente/colectivas", params={"acreedor": "x" * 201}).status_code == 422


# --- script (sin red) -----------------------------------------------------------------------------------------

# Mismo formato que devuelve Firecrawl para el listado del SERNAC, con casos inventados.
LISTADO = """[Contenido principal](https://www.sernac.cl/portal/609/w3-propertyvalue-1.html#main)

# Juicios colectivos en proceso

### [2026](https://www.sernac.cl/portal/609/w3-propertyvalue-1.html\\#)

### [Juicio: SERNAC - BANCO DE PRUEBA (2026)](https://www.sernac.cl/portal/609/w3-article-111.html)

Mecanismo de protección: Juicios Colectivos

Proveedor: BANCO SANTANDER CHILE S.A.

Materia: COBROS IMPROCEDENTES \\- CLÁUSULAS ABUSIVAS

Estado JC: EN PROGRESO

Etapa de Juicio: Juicios Colectivos \\- Juicios colectivos en proceso \\- Admisibilidad

Fecha demanda: 19 de febrero de 2026

7

[Resolución apertura PVC con Otra](https://www.sernac.cl/portal/609/articles-1_archivo_01.pdf)

### [PVC: SERNAC con Seguros de Prueba](https://www.sernac.cl/portal/609/w3-article-222.html)

Mecanismo de protección: Procedimientos Voluntarios Colectivos

Proveedor: ZURICH SANTANDER SEGUROS DE VIDA CHILE S.A.

Estado: PVC fracasado

Última actualización: 30 de noviembre de 2026

### [Ficha fuera del SERNAC](https://www.otro-sitio.cl/portal/609/w3-article-333.html)

Mecanismo de protección: Juicios Colectivos

Proveedor: BANCO SANTANDER

## Estado de juicios colectivos y PVC

- [PVC en proceso](https://www.sernac.cl/portal/609/w3-propertyvalue-63400.html)

Proveedor: BANCO SANTANDER
"""


def test_script_parsea_literal_y_solo_fichas_del_sernac():
    listado, casos = cf.parsear(LISTADO, "https://www.sernac.cl/portal/609/w3-propertyvalue-1.html")
    assert listado == "Juicios colectivos en proceso"
    assert [c["url_fuente"] for c in casos] == ["https://www.sernac.cl/portal/609/w3-article-111.html",
                                                "https://www.sernac.cl/portal/609/w3-article-222.html"]
    jc, pvc = casos
    assert jc == {"tipo": "juicio_colectivo", "titulo": "Juicio: SERNAC - BANCO DE PRUEBA (2026)",
                  "proveedor": "BANCO SANTANDER CHILE S.A.", "materia": "COBROS IMPROCEDENTES - CLÁUSULAS ABUSIVAS",
                  "estado": "EN PROGRESO",
                  "etapa": "Juicios Colectivos - Juicios colectivos en proceso - Admisibilidad",
                  "fecha": "19 de febrero de 2026", "fecha_tipo": "Fecha demanda", "listado": listado,
                  "url_listado": "https://www.sernac.cl/portal/609/w3-propertyvalue-1.html",
                  "url_fuente": "https://www.sernac.cl/portal/609/w3-article-111.html"}
    assert pvc["tipo"] == "pvc" and pvc["estado"] == "PVC fracasado" and pvc["fecha_tipo"] == "Última actualización"


def test_script_asigna_solo_a_la_persona_juridica():
    assert cf.acreedores_de("ZURICH SANTANDER SEGUROS DE VIDA CHILE S.A.") == []
    assert cf.acreedores_de("BCI SEGUROS GENERALES") == []
    assert cf.acreedores_de("FALABELLA RETAIL S.A. ( FALABELLA)") == []
    assert cf.acreedores_de("CENCOSUD RETAIL S.A.") == []
    assert cf.acreedores_de("COMERCIAL ECCSA ( RIPLEY)") == []
    assert cf.acreedores_de("COMERCIALIZADORA S.A. (HITES)") == []
    assert set(cf.acreedores_de("CAR S.A. BANCO RIPLEY")) == {"bancoripley", "car"}
    assert set(cf.acreedores_de("BANCO FALABELLA S.A.PROMOTORA CMR FALABELLA S.A.")) == {"bancofalabella", "cmr"}
    assert cf.acreedores_de("Agencias Briner Corredores de Seguros SpAINVERSIONES Y TARJETAS S.A.") == ["hites"]
    assert cf.acreedores_de("BANCO DEL ESTADO DE CHILE") == ["bancoestado"]


def test_script_asignar_agrupa_y_ordena_abiertos_primero():
    viejo = {"tipo": "juicio_colectivo", "titulo": "a", "proveedor": "BANCO ESTADO", "fecha": "01 de enero de 2011",
             "url_listado": cf.FUENTES["jc_en_proceso"], "url_fuente": "https://www.sernac.cl/w3-article-1.html"}
    nuevo = viejo | {"titulo": "b", "fecha": "02 de marzo de 2024",
                     "url_fuente": "https://www.sernac.cl/w3-article-2.html"}
    cerrado = viejo | {"titulo": "c", "fecha": "05 de mayo de 2026", "url_listado": cf.FUENTES["pvc_cerrados"],
                       "url_fuente": "https://www.sernac.cl/w3-article-3.html"}
    consultado = {u: "2026-12-06" for u in cf.FUENTES.values()}
    salida = cf.asignar([cerrado, viejo, nuevo, viejo], consultado)
    assert [a["clave"] for a in salida] == ["bancoestado"]
    assert [c["titulo"] for c in salida[0]["casos"]] == ["b", "a", "c"]
    assert all(c["consultado"] == "2026-12-06" for c in salida[0]["casos"])


def test_script_fecha_iso():
    assert cf.fecha_iso("19 de febrero de 2026") == "2026-02-19"
    assert cf.fecha_iso("05 de junio de 2018") == "2018-06-05"
    assert cf.fecha_iso("31 de febrero de 2026") is None and cf.fecha_iso("") is None


def test_script_leer_listado_con_mock_sin_red():
    vistos = []

    def responder(req: httpx.Request) -> httpx.Response:
        vistos.append(req)
        return httpx.Response(200, json={"success": True, "data": {"markdown": LISTADO}})

    with httpx.Client(transport=httpx.MockTransport(responder)) as cliente:
        datos = cf.leer_listado(cliente, "clave-de-prueba", cf.FUENTES["jc_en_proceso"])
    assert datos["markdown"] == LISTADO
    cuerpo = json.loads(vistos[0].content)
    assert str(vistos[0].url) == cf.API and vistos[0].headers["Authorization"] == "Bearer clave-de-prueba"
    assert cuerpo["url"] == cf.FUENTES["jc_en_proceso"] and cuerpo["formats"] == ["markdown"]


@pytest.mark.parametrize("respuesta", [httpx.Response(402, json={}),
                                       httpx.Response(200, json={"success": True, "data": {"markdown": "  "}})])
def test_script_leer_listado_error(respuesta):
    with httpx.Client(transport=httpx.MockTransport(lambda r: respuesta)) as cliente:
        with pytest.raises(RuntimeError):
            cf.leer_listado(cliente, "k", cf.FUENTES["jc_en_proceso"])


def test_plan_omite_casos_antiguos_y_de_otros_proveedores():
    from app.agente.colectivas import DESDE_ANIO_PLAN, colectivas, para_plan

    titulos = [c.titulo for c in para_plan(["Banco Ripley"])]
    assert titulos and not any("Maratón" in t for t in titulos)
    urls = {c.url_fuente for c in para_plan(["Banco Ripley", "BancoEstado", "La Polar", "Banco Santander"])}
    todos = {c["url_fuente"]: c for a in ["Banco Ripley", "BancoEstado", "La Polar", "Banco Santander"] for c in colectivas(a)}
    import re
    for u in urls:
        anio = int(re.search(r"(20\d\d)", todos[u]["fecha"]).group(1))
        assert anio >= DESDE_ANIO_PLAN
