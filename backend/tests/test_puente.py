"""Puente Andy ↔ Renato (app/puente.py): OCR, documentos y voz contra el store y el motor de Renato."""

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture
def client():
    with TestClient(app) as c:
        c.post("/api/demo/reiniciar")
        yield c


def test_ocr_crea_caso_diagnosticado_en_el_store_de_renato(client):
    r = client.post("/api/casos/desde-ocr", files={"informe": ("cmf.pdf", b"%PDF-1.4", "application/pdf")},
                    data={"nombre": "Prueba", "techo_clp": "900000"})
    assert r.status_code == 201
    caso = r.json()
    assert caso["estado"] == "analizado"
    completo = client.get(f"/api/casos/{caso['id']}/completo").json()
    assert completo["deudas"] and completo["hallazgos"]
    # Los contactos de las capturas quedan en su deuda (R04/R05 los usan).
    assert any(d["contactos"] for d in completo["deudas"])
    assert {e["tipo"] for e in completo["eventos"]} >= {"caso_creado", "ocr_ok", "regla_disparada"}


def test_guardia_de_capturas_enmascara_ruts(client):
    caso = client.post("/api/casos/desde-ocr", files={"informe": ("cmf.pdf", b"%PDF-1.4", "application/pdf")}).json()
    eventos = client.get(f"/api/casos/{caso['id']}/timeline").json()
    bloqueos = [e["payload"] for e in eventos if e["tipo"] == "guardia_bloqueo"]
    assert bloqueos and all(b["regla"] == "R08" for b in bloqueos)
    texto = " ".join(m for b in bloqueos for m in b["motivos"])
    assert "18.765.432" not in texto and "***-1" in texto  # D51


def test_documentos_del_caso_demo(client):
    r = client.post("/api/casos/cas_01/documentos")
    assert r.status_code == 201
    tipos = {(d["tipo"], d["deuda_id"]) for d in r.json()}
    assert ("demanda_prescripcion", "deu_02") in tipos
    assert ("reclamo_sernac", "deu_01") in tipos
    doc = r.json()[0]
    html = client.get(f"/api/casos/cas_01/documentos/{doc['id']}")
    assert html.status_code == 200 and "<html" in html.text.lower()
    assert [d["id"] for d in client.get("/api/casos/cas_01/documentos").json()] == [d["id"] for d in r.json()]
    assert client.get("/api/casos/cas_01/documentos/doc_no_existe").status_code == 404


def test_voz_usa_el_techo_y_el_r07_de_renato(client):
    resumen = client.get("/api/voz/casos/cas_01").json()
    assert resumen["deuda_id"] == "deu_01"
    assert resumen["techo_clp"] == 900_000  # min(techo del caso, máximo legal) como R07 (D29)

    alto = client.post("/api/voz/ofertas/validar", json={"caso_id": "cas_01", "monto_clp": 950_000}).json()
    assert alto["ok"] is False and "900.000" in alto["motivo"]

    r = client.post("/api/voz/acuerdos", json={"caso_id": "cas_01", "monto_clp": 850_000}).json()
    assert r["ok"] is True
    acuerdos = client.get("/api/casos/cas_01/completo").json()["acuerdos"]
    assert [a["id"] for a in acuerdos] == [r["acuerdo_id"]]
    assert "alzamiento_registro" in acuerdos[0]["condiciones"]

    doc = client.post(f"/api/casos/cas_01/acuerdos/{r['acuerdo_id']}/documento")
    assert doc.status_code == 201 and doc.json()["tipo"] == "acuerdo_pago"


def test_rutas_de_elevenlabs_sin_api_key_y_llamadas_con_key():
    from app.main import ruta_publica

    assert ruta_publica("/api/voz/casos/cas_01")  # tools: X-Defensor-Secret
    assert ruta_publica("/api/webhooks/elevenlabs")  # firma HMAC
    assert not ruta_publica("/api/voz/llamadas")  # la usa el front
    assert not ruta_publica("/api/voz/sesion-web")  # token WebRTC: la usa el front
    assert not ruta_publica("/api/casos/cas_01/documentos")
    assert not ruta_publica("/api/ocr")


def test_rutas_con_red_no_toman_el_candado_global():
    """OCR, Croma y redacción hablan por la red: van en RUTAS_CON_RED (D64, D65)."""
    from app.main import RUTAS_CON_RED

    for ruta in ("/api/casos/desde-ocr", "/api/casos/{caso_id}/documentos",
                 "/api/casos/{caso_id}/acuerdos/{acuerdo_id}/documento", "/api/voz/llamadas"):
        assert ruta in RUTAS_CON_RED
    assert "/api/voz/acuerdos" not in RUTAS_CON_RED  # escribe en el store: candado completo
