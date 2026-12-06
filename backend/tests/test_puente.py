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

    assert ruta_publica("GET", "/api/voz/casos/{caso_id}")
    assert ruta_publica("POST", "/api/webhooks/elevenlabs")
    assert not ruta_publica("POST", "/api/voz/casos/{caso_id}")
    assert not ruta_publica("GET", "/api/voz/casos/{caso_id}/documentos")
    assert not ruta_publica("POST", "/api/voz/llamadas")
    assert not ruta_publica("GET", "/api/voz/sesion-web")


def test_voz_fuera_de_demo(client, monkeypatch):
    from app import main

    monkeypatch.setattr(main, "API_KEY", "estudio")
    monkeypatch.setattr(main, "MODO_DEMO", False)
    monkeypatch.setenv("MODO_DEMO", "0")
    monkeypatch.setenv("DEFENSOR_MOCK", "1")
    monkeypatch.delenv("VOZ_WEBHOOK_SECRET", raising=False)
    monkeypatch.delenv("ELEVENLABS_WEBHOOK_SECRET", raising=False)
    assert client.get("/api/voz/casos/cas_01").status_code == 500
    assert client.post("/api/webhooks/elevenlabs", json={}).status_code == 401
    monkeypatch.setenv("VOZ_WEBHOOK_SECRET", "voz")
    assert client.get("/api/voz/casos/cas_01").status_code == 401
    assert client.get("/api/voz/casos/cas_01", headers={"X-Defensor-Secret": "voz"}).status_code == 200
    assert client.get("/api/voz/sesion-web", params={"caso_id": "cas_01"}).status_code == 401


def test_webhook_con_firma_en_modo_real(client, monkeypatch):
    import hashlib
    import hmac
    import time

    monkeypatch.setenv("MODO_DEMO", "0")
    monkeypatch.setenv("ELEVENLABS_WEBHOOK_SECRET", "prueba-firma")
    cuerpo = b'{"data":{"conversation_initiation_client_data":{"dynamic_variables":{"caso_id":"cas_01"}}}}'
    instante = str(int(time.time()))
    firma = hmac.new(b"prueba-firma", instante.encode() + b"." + cuerpo, hashlib.sha256).hexdigest()
    cabecera = {"ElevenLabs-Signature": f"t={instante},v0={firma}"}
    ruta = "/api/webhooks/elevenlabs"
    assert client.post(ruta, headers=cabecera, content=cuerpo).json() == {"ok": True}
    assert client.post(ruta, headers=cabecera, content=cuerpo + b" ").status_code == 401


def test_api_responde_mientras_espera_ocr(client, monkeypatch):
    from concurrent.futures import ThreadPoolExecutor
    from threading import Event
    from app import puente

    inicio, continuar = Event(), Event()
    leer = puente.leer_caso

    def leer_con_espera(*args):
        inicio.set()
        assert continuar.wait(5)
        return leer(*args)

    monkeypatch.setattr(puente, "leer_caso", leer_con_espera)
    with ThreadPoolExecutor(max_workers=2) as pool:
        creacion = pool.submit(client.post, "/api/casos/desde-ocr")
        try:
            assert inicio.wait(2)
            consulta = pool.submit(client.get, "/api/casos/cas_01")
            assert consulta.result(timeout=2).status_code == 200
        finally:
            continuar.set()
        assert creacion.result(timeout=2).status_code == 201


def test_rutas_con_red_no_toman_el_candado_global():
    """OCR, Croma y redacción hablan por la red: van en RUTAS_CON_RED (D64, D65)."""
    from app.main import RUTAS_CON_RED

    for ruta in ("/api/casos/desde-ocr", "/api/casos/{caso_id}/documentos",
                 "/api/casos/{caso_id}/acuerdos/{acuerdo_id}/documento", "/api/voz/llamadas"):
        assert ruta in RUTAS_CON_RED
    assert "/api/voz/acuerdos" not in RUTAS_CON_RED  # escribe en el store: candado completo


def test_plan_de_opciones_montado_sobre_el_caso_del_store(client):
    """Etapa 1 (Andy, app/plan): POST /api/plan con las 3 preguntas sobre un caso del store de Renato."""
    r = client.post("/api/plan", json={"caso_id": "cas_01", "ingreso_mensual_clp": 900_000,
                                       "cuotas_mensuales_clp": 500_000, "lo_llaman": True})
    assert r.status_code == 200, r.text
    assert r.json()["opciones"]
    assert client.post("/api/plan", json={"caso_id": "no_existe"}).status_code == 404


def test_recorrido_etapa_1_plan_propuesta_acuerdo_y_pago(client):
    """La demo de 75 s: informe + DICOM -> plan -> propuesta de repactación -> acuerdo -> pago Payku."""
    caso = client.post("/api/casos/desde-ocr", files={
        "informe": ("cmf.pdf", b"%PDF-1.4", "application/pdf"),
        "dicom": ("dicom.pdf", b"%PDF-1.4", "application/pdf")}).json()
    plan = client.post("/api/plan", json={"caso_id": caso["id"], "ingreso_mensual_clp": 900_000,
                                          "cuotas_mensuales_clp": 520_000, "lo_llaman": True}).json()
    assert plan["semaforo"]["nivel"] == "rojo"
    rep = next(o for o in plan["opciones"] if o["accion"] == "repactar")
    r = client.post(f"/api/casos/{caso['id']}/propuesta-repactacion",
                    json={"deuda_id": rep["deuda_id"], "cuota_max_clp": rep["cuota_max_clp"]})
    assert r.status_code == 201, r.text
    prop = r.json()
    assert prop["tipo"] == "propuesta_repactacion" and prop["texto_corto"]
    assert prop["propuesta"]["cuota_clp"] <= rep["cuota_max_clp"]
    acuerdo = client.post(f"/api/casos/{caso['id']}/acuerdos", json={
        "deuda_id": rep["deuda_id"], "monto_clp": prop["propuesta"]["monto_clp"], "cuotas": prop["propuesta"]["cuotas"]})
    assert acuerdo.status_code == 201, acuerdo.text
    docs = client.get(f"/api/casos/{caso['id']}/documentos").json()
    assert any(d["tipo"] == "propuesta_repactacion" for d in docs)
    # El estudio genera las cartas y el borrador: la propuesta y su link "Ver documento" siguen ahí.
    assert client.post(f"/api/casos/{caso['id']}/documentos").status_code == 201
    docs = client.get(f"/api/casos/{caso['id']}/documentos").json()
    assert prop["id"] in [d["id"] for d in docs]
    assert client.get(f"/api/casos/{caso['id']}/documentos/{prop['id']}").status_code == 200


def test_propuesta_de_repactacion_fuera_de_etapa_1_es_409(client):
    caso = client.post("/api/casos/desde-ocr").json()
    deuda = caso["deudas"][0] if isinstance(caso["deudas"][0], str) else caso["deudas"][0]["id"]
    r = client.post(f"/api/casos/{caso['id']}/propuesta-repactacion", json={"deuda_id": deuda})
    assert r.status_code == 409


def test_plan_fija_el_techo_de_cuota_de_la_voz_en_casos_del_store(client):
    """Del plan a la llamada con casos de Renato: el techo vive en el puente y R11 frena la voz."""
    from app import puente
    from app.agente import orquestador
    caso = client.post("/api/casos/desde-ocr", files={
        "informe": ("cmf.pdf", b"%PDF-1.4", "application/pdf"),
        "dicom": ("dicom.pdf", b"%PDF-1.4", "application/pdf")}).json()
    plan = client.post("/api/plan", json={"caso_id": caso["id"], "ingreso_mensual_clp": 900_000,
                                          "cuotas_mensuales_clp": 400_000}).json()
    rep = next(o for o in plan["opciones"] if o["accion"] == "repactar")
    copia = puente.caso_para_andy(caso["id"])
    assert copia.cuota_max_clp == rep["cuota_max_clp"]
    v = orquestador.validar(copia, 189_900, 2, rep["deuda_id"])
    assert v["ok"] is False and v["regla"] == "R11"


def test_detector_publico_sin_api_key(monkeypatch):
    from app import main
    monkeypatch.setattr(main, "API_KEY", "clave-de-prueba")
    with TestClient(main.app) as c:
        assert c.get("/detector").status_code == 200
        r = c.post("/api/guardia/revisar", json={"texto": "Te borramos de DICOM en 48 horas por $150.000"})
        assert r.status_code == 200 and r.json()["posible_chanta"] is True
        assert c.get("/api/casos").status_code == 401


def test_webhook_elevenlabs_sin_firma_se_rechaza_en_render(client, monkeypatch):
    """En Render (RENDER=true) el webhook nunca acepta eventos sin firma, aunque falten las claves (D71)."""
    monkeypatch.setenv("MODO_DEMO", "1")
    monkeypatch.delenv("ELEVENLABS_WEBHOOK_SECRET", raising=False)
    monkeypatch.delenv("ELEVENLABS_API_KEY", raising=False)
    monkeypatch.setenv("RENDER", "true")
    assert client.post("/api/webhooks/elevenlabs", json={}).status_code == 401
