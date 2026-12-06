"""Canal oficial del acreedor: matching tolerante, ficticios sin canal, JSON versionado con fuente y script sin red."""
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

from app.agente import canal
from app.agente.router import router

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import canales_firecrawl as cf  # noqa: E402

DATOS = json.loads(canal.RUTA.read_text(encoding="utf-8"))
FICTICIOS = ["Banco Andino", "Banco Austral", "Tienda Rubí", "Comercial Valle Sur SpA", "Cobranzas Rápidas SpA"]


@pytest.fixture
def json_sintetico(tmp_path, monkeypatch):
    """JSON de prueba (no depende de lo que haya devuelto Firecrawl)."""
    datos = {"ficticios": FICTICIOS, "acreedores": [
        {"acreedor": "BancoEstado", "alias": ["Banco Estado", "Banco del Estado de Chile"], "tipo": "telefono",
         "valor": "800 000 000", "url_fuente": "https://www.bancoestado.cl/x", "consultado": "2026-12-06",
         "proposito": "repactacion", "cita": "WhatsApp al 800 000 000"},
        {"acreedor": "Banco de Chile", "alias": ["Banco Chile", "BancoChile"], "tipo": "correo",
         "valor": "a@bancochile.cl", "url_fuente": "https://www.bancochile.cl/x", "consultado": "2026-12-06",
         "proposito": "atencion", "cita": "a@bancochile.cl"},
        {"acreedor": "Scotiabank", "alias": ["Scotiabank Chile"], "tipo": "telefono", "valor": "600 000 0000",
         "url_fuente": "https://www.scotiabankchile.cl/x", "consultado": "2026-12-06", "proposito": "atencion",
         "cita": "600 000 0000"},
        {"acreedor": "Tarjeta Cencosud Scotiabank", "alias": ["Cencosud", "Cencosud Scotiabank"], "tipo": "formulario",
         "valor": "https://www.tarjetacencosud.cl/f", "url_fuente": "https://www.tarjetacencosud.cl/x",
         "consultado": "2026-12-06", "proposito": "repactacion", "cita": "Formulario"},
        {"acreedor": "Banco Falabella", "alias": ["CMR Falabella", "Falabella"], "tipo": "formulario",
         "valor": "https://www.bancofalabella.cl/f", "url_fuente": "https://www.bancofalabella.cl/x",
         "consultado": "2026-12-06", "proposito": "repactacion", "cita": "Facilidades de pago"},
    ]}
    ruta = tmp_path / "canales.json"
    ruta.write_text(json.dumps(datos), encoding="utf-8")
    monkeypatch.setattr(canal, "RUTA", ruta)
    canal._datos.cache_clear()
    yield datos
    canal._datos.cache_clear()


# --- matching -------------------------------------------------------------------------------------------------

@pytest.mark.parametrize("nombre", FICTICIOS + ["BANCO ANDINO S.A.", "tienda rubi", "Comercial Valle Sur",
                                                 "COBRANZAS RAPIDAS SPA", "Banco Austral de Chile"])
def test_ficticio_devuelve_none(json_sintetico, nombre):
    assert canal.es_ficticio(nombre)
    assert canal.canal_oficial(nombre) is None
    assert canal.instruccion_envio(nombre) == canal.SIN_CANAL


@pytest.mark.parametrize("nombre,esperado", [
    ("Banco Estado", "BancoEstado"), ("BANCOESTADO", "BancoEstado"), ("Banco del Estado de Chile S.A.", "BancoEstado"),
    ("banco de chile", "Banco de Chile"), ("Banco Chile", "Banco de Chile"), ("BANCO DE CHILE S. A.", "Banco de Chile"),
    ("Scotiabank Chile", "Scotiabank"), ("Cencosud Scotiabank", "Tarjeta Cencosud Scotiabank"),
    ("Promotora CMR Falabella S.A.", "Banco Falabella"), ("Falabella", "Banco Falabella"),
])
def test_real_con_alias_devuelve_canal(json_sintetico, nombre, esperado):
    c = canal.canal_oficial(nombre)
    assert c and c["acreedor"] == esperado
    assert {"acreedor", "tipo", "valor", "url_fuente", "consultado"} <= set(c)


@pytest.mark.parametrize("nombre", ["", "   ", "Caja Desconocida", "Chilena Consolidada", "Banco", "Chile", "CHILE S.A."])
def test_desconocido_devuelve_none(json_sintetico, nombre):
    assert canal.canal_oficial(nombre) is None


@pytest.mark.parametrize("nombre", ["Santander Consumer Finance Ltda.", "Santander Corredora de Seguros",
                                    "Falabella Corredores de Seguros", "Itaú Administradora General de Fondos",
                                    "Scotia Leasing", "BCI Factoring S.A."])
def test_filial_de_la_marca_no_recibe_el_canal_del_banco(nombre):
    """Otra persona jurídica de la misma marca no es el acreedor del canal guardado (JSON real)."""
    canal._datos.cache_clear()
    assert canal.canal_oficial(nombre) is None
    assert canal.instruccion_envio(nombre) == canal.SIN_CANAL


def test_instruccion_cita_fuente_y_fecha(json_sintetico):
    t = canal.instruccion_envio("Banco Estado")
    assert "800 000 000" in t and "https://www.bancoestado.cl/x" in t and "6-12-2026" in t
    assert "WhatsApp" in t and "para repactar" in t


def test_sin_json_no_cae(tmp_path, monkeypatch):
    monkeypatch.setattr(canal, "RUTA", tmp_path / "no_existe.json")
    canal._datos.cache_clear()
    try:
        assert canal.canal_oficial("Banco Estado") is None
        assert canal.instruccion_envio("Banco Estado") == canal.SIN_CANAL
    finally:
        canal._datos.cache_clear()


# --- JSON versionado ------------------------------------------------------------------------------------------

def test_json_versionado_valido_con_fuente():
    assert DATOS["acreedores"], "el JSON debe traer acreedores reales"
    assert set(FICTICIOS) <= set(DATOS["ficticios"])
    claves = set()
    for e in DATOS["acreedores"]:
        assert e["tipo"] in canal.TIPOS, e
        assert e["proposito"] in ("repactacion", "atencion", "reclamos"), e
        assert e["valor"].strip() and e["cita"].strip(), e
        date.fromisoformat(e["consultado"])
        host = urlsplit(e["url_fuente"]).hostname or ""
        assert e["url_fuente"].startswith("https://"), e
        assert any(host == d or host.endswith("." + d) for d in e["dominios"]), e  # fuente = sitio del acreedor
        if e["tipo"] == "telefono":
            assert 9 <= len(re.sub(r"\D", "", e["valor"])) <= 11, e
        elif e["tipo"] == "correo":
            assert re.fullmatch(r"[\w.+-]+@[\w-]+(\.[\w-]+)+", e["valor"]), e
        else:
            vh = urlsplit(e["valor"]).hostname or ""
            assert e["valor"].startswith("https://") and any(vh == d or vh.endswith("." + d) for d in e["dominios"])
        assert e["clave"] not in claves
        claves.add(e["clave"])


def test_json_versionado_cada_alias_resuelve_a_su_acreedor():
    canal._datos.cache_clear()
    for e in DATOS["acreedores"]:
        for nombre in [e["acreedor"], *e["alias"]]:
            c = canal.canal_oficial(nombre)
            assert c and c["acreedor"] == e["acreedor"], (nombre, c)
    for f in DATOS["ficticios"]:
        assert canal.canal_oficial(f) is None, f


def test_copy_sin_promesas_de_borrar():
    for e in DATOS["acreedores"]:
        t = canal.instruccion_envio(e["acreedor"]).lower()
        assert not re.search(r"borra|elimina|quitar|limpia", t), t
    assert not re.search(r"borra|elimina|quitar|limpia", canal.SIN_CANAL.lower())


# --- ruta -----------------------------------------------------------------------------------------------------

def test_ruta_canal():
    canal._datos.cache_clear()
    app = FastAPI()
    app.include_router(router)
    c = TestClient(app)
    r = c.get("/api/agente/canal", params={"acreedor": "Banco Andino"})
    assert r.status_code == 200 and r.json()["canal"] is None and r.json()["texto"] == canal.SIN_CANAL
    real = DATOS["acreedores"][0]
    r = c.get("/api/agente/canal", params={"acreedor": real["alias"][0]})
    assert r.status_code == 200 and r.json()["canal"]["valor"] == real["valor"]
    assert real["url_fuente"] in r.json()["texto"]
    assert c.get("/api/agente/canal").status_code == 422
    assert c.get("/api/agente/canal", params={"acreedor": "x" * 201}).status_code == 422


# --- script (sin red) -----------------------------------------------------------------------------------------

PAGINA = {
    "url": "https://www.banco.cl/repactar",
    "metadata": {"sourceURL": "https://www.banco.cl/repactar"},
    "title": "Repacta tu deuda",
    "markdown": ("## Repacta tu deuda\n\nPuedes repactar llamando al **600 111 2222** de lunes a viernes.\n\n"
                 "En caso de robo o extravío llama al 800 999 999.\n\n[Formulario](https://www.banco.cl/form)\n\n"
                 "Atención clientes 600 333 4444\n"),
    "links": ["https://www.banco.cl/form", "https://evil.example.com/form"],
    "json": {"canales": [
        {"tipo": "telefono", "valor": "800 999 999", "frase": "En caso de robo o extravío"},
        {"tipo": "telefono", "valor": "600 555 6666", "frase": "inventado por el extractor"},
        {"tipo": "formulario", "valor": "https://www.banco.cl/renegociacion", "frase": "link inventado"},
        {"tipo": "formulario", "valor": "https://evil.example.com/form", "frase": "otro dominio"},
        {"tipo": "telefono", "valor": "600 333 4444", "frase": "Atención clientes"},
        {"tipo": "telefono", "valor": "600 111 2222", "frase": "Puedes repactar llamando al 600 111 2222"},
    ]},
}


def test_script_solo_guarda_lo_literal_y_prefiere_repactar():
    md, links, dom = PAGINA["markdown"], PAGINA["links"], ["banco.cl"]
    assert cf.verificar({"tipo": "telefono", "valor": "600 555 6666"}, md, links, dom) is None  # no está en la página
    assert cf.verificar({"tipo": "formulario", "valor": "https://www.banco.cl/renegociacion"}, md, links, dom) is None
    assert cf.verificar({"tipo": "formulario", "valor": "https://evil.example.com/form"}, md, links, dom) is None
    assert cf.verificar({"tipo": "telefono", "valor": "800 999 999", "frase": "robo"}, md, links, dom) is None
    mejor = cf.mejor_canal([PAGINA], dom)
    assert mejor["valor"] == "600 111 2222" and mejor["proposito"] == "repactacion"
    assert "600 111 2222" in mejor["cita"] and mejor["url_fuente"] == PAGINA["url"]


def test_script_descarta_paginas_de_otro_dominio():
    otra = PAGINA | {"url": "https://banco-falso.cl/x", "metadata": {"sourceURL": "https://banco-falso.cl/x"}}
    assert cf.mejor_canal([otra], ["banco.cl"]) is None


def test_script_buscar_con_mock_sin_red():
    vistos = []

    def responder(req: httpx.Request) -> httpx.Response:
        vistos.append(req)
        return httpx.Response(200, json={"success": True, "data": {"web": [PAGINA]}})

    with httpx.Client(transport=httpx.MockTransport(responder)) as cliente:
        res = cf.buscar(cliente, "clave-de-prueba", "Banco repactación", ["banco.cl"])
    assert res == [PAGINA]
    cuerpo = json.loads(vistos[0].content)
    assert str(vistos[0].url) == cf.API and vistos[0].headers["Authorization"] == "Bearer clave-de-prueba"
    assert cuerpo["includeDomains"] == ["banco.cl"] and cuerpo["limit"] == 2
    assert any(isinstance(f, dict) and f.get("type") == "json" for f in cuerpo["scrapeOptions"]["formats"])


def test_script_buscar_error_http():
    with httpx.Client(transport=httpx.MockTransport(lambda r: httpx.Response(402, json={}))) as cliente:
        with pytest.raises(RuntimeError):
            cf.buscar(cliente, "k", "q", ["banco.cl"])
