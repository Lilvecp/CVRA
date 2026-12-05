"""Flujo completo por HTTP con el caso simulado de fixtures/ocr_mock.json."""

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture
def client():
    with TestClient(app) as c:
        c.post("/api/demo/reiniciar")
        yield c


def test_demo_sembrado(client):
    r = client.get("/api/casos/cas_01/completo").json()
    assert r["caso"]["estado"] == "analizado"
    assert r["caso"]["plata_defendida_clp"] == 78_090 + 850_000 + 45_000
    reglas = sorted(h["regla"] for h in r["hallazgos"])
    assert reglas == ["R01", "R02", "R03", "R04", "R05"]


def test_flujo_acuerdo_pago_confirmacion(client):
    v = client.post("/api/casos/cas_01/ofertas/validar", json={"deuda_id": "deu_01", "monto_clp": 620_000})
    assert v.json()["ok"] is True

    a = client.post(
        "/api/casos/cas_01/acuerdos",
        json={"deuda_id": "deu_01", "monto_clp": 620_000, "condiciones": ["alzamiento_registro"]},
    )
    assert a.status_code == 201
    acuerdo = a.json()

    p = client.post("/api/casos/cas_01/pagos", json={"acuerdo_id": acuerdo["id"], "beneficiario_rut": "97.000.000-3"})
    assert p.status_code == 201
    pago = p.json()
    assert pago["split"]["acreedor_clp"] + pago["split"]["plataforma_clp"] == 620_000

    c = client.post(f"/api/casos/cas_01/pagos/{pago['id']}/simular-confirmacion")
    assert c.json()["estado"] == "success"
    assert client.get("/api/casos/cas_01").json()["estado"] == "pagado"

    tipos = [e["tipo"] for e in client.get("/api/casos/cas_01/timeline").json()]
    for t in ["caso_creado", "ocr_ok", "regla_disparada", "acuerdo_registrado", "pago_creado", "pago_confirmado"]:
        assert t in tipos


def test_r07_rechaza_acuerdo_sobre_deuda_prescrita(client):
    r = client.post("/api/casos/cas_01/acuerdos", json={"deuda_id": "deu_02", "monto_clp": 100_000})
    assert r.status_code == 422
    assert r.json()["validacion"]["ok"] is False
    assert "guardia_bloqueo" in [e["tipo"] for e in client.get("/api/casos/cas_01/timeline").json()]


def test_r07_rechaza_sobre_techo(client):
    r = client.post("/api/casos/cas_01/acuerdos", json={"deuda_id": "deu_01", "monto_clp": 950_000})
    assert r.status_code == 422


def test_sin_deuda_id_con_varias_negociables_pide_deuda(client):
    r = client.post("/api/casos/cas_01/ofertas/validar", json={"monto_clp": 100_000})
    assert r.status_code == 400 and "deuda_id" in r.json()["detail"]


def test_r08_bloquea_pago_a_tercero(client):
    a = client.post("/api/casos/cas_01/acuerdos", json={"deuda_id": "deu_01", "monto_clp": 600_000}).json()
    r = client.post("/api/casos/cas_01/pagos", json={"acuerdo_id": a["id"], "beneficiario_rut": "15.111.222-6"})
    assert r.status_code == 422


def test_crear_caso_y_cargar_ocr(client):
    c = client.post("/api/casos", json={"usuario": {"rut": "1-9", "telefono": "+56911111111"}}).json()
    deudas = [
        {
            "acreedor": "X",
            "rut_acreedor": "97.000.000-3",
            "tipo": "pagare",
            "monto_capital_clp": 500_000,
            "fecha_vencimiento": "2020-01-01",
        }
    ]
    assert client.post(f"/api/casos/{c['id']}/deudas", json=deudas).status_code == 201
    hs = client.post(f"/api/casos/{c['id']}/diagnostico").json()
    assert [h["regla"] for h in hs] == ["R01"]


def test_404(client):
    assert client.get("/api/casos/cas_99").status_code == 404


def test_deuda_sin_diagnostico_no_se_puede_negociar(client):
    nueva = [{"acreedor": "Z", "rut_acreedor": "96.000.000-5", "tipo": "pagare",
              "monto_capital_clp": 400_000, "fecha_vencimiento": "2020-01-01"}]
    [d] = client.post("/api/casos/cas_01/deudas", json=nueva).json()
    r = client.post("/api/casos/cas_01/acuerdos", json={"deuda_id": d["id"], "monto_clp": 1_000})
    assert r.status_code == 400 and "diagnóstico" in r.json()["detail"]


def test_bandeja_estudio(client):
    [fila] = client.get("/api/estudio/casos").json()
    assert fila["caso_id"] == "cas_01"
    assert fila["posiblemente_prescritas"] == 1
    assert fila["plata_en_juego_clp"] == 1_150_000 + 850_000 + 345_000


def test_evento_de_bloqueo_no_guarda_el_rut_completo(client):
    a = client.post("/api/casos/cas_01/acuerdos", json={"deuda_id": "deu_01", "monto_clp": 600_000}).json()
    client.post("/api/casos/cas_01/pagos", json={"acuerdo_id": a["id"], "beneficiario_rut": "15.111.222-6"})
    texto = client.get("/api/casos/cas_01/timeline").text
    assert "15.111.222" not in texto and "15111222" not in texto


def test_api_key(client, monkeypatch):
    import app.main as m
    monkeypatch.setattr(m, "API_KEY", "secreto")
    assert client.get("/api/salud").status_code == 200
    assert client.get("/api/casos").status_code == 401
    assert client.get("/api/casos", headers={"X-Api-Key": "otro"}).status_code == 401
    assert client.get("/api/casos", headers={"X-Api-Key": "secreto"}).status_code == 200


def test_endpoints_de_demo_apagados_sin_modo_demo(client, monkeypatch):
    import app.main as m
    monkeypatch.setattr(m, "MODO_DEMO", False)
    assert client.post("/api/demo/reiniciar").status_code == 404
    assert client.post("/api/casos/cas_01/pagos/pag_01/simular-confirmacion").status_code == 404
