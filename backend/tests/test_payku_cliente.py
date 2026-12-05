"""Payku real: cliente, mapa de estados, webhook y verificación. Usa un Payku falso (sin red)."""

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.payku import cliente as payku


@pytest.mark.parametrize(
    "status,esperado",
    [("register", "pending"), ("pending", "pending"), ("success", "success"), ("rejected", "failed"),
     ("failed", "failed"), ("SUCCESS", "success"), (None, "pending"), ("raro", "pending")],
)
def test_mapa_de_estados(status, esperado):
    assert payku.estado_contrato(status) == esperado


class PaykuFalso:
    """Imita la API: crear devuelve register; el estado se cambia con `PaykuFalso.estado`."""

    estado = "pending"
    creadas: list[dict] = []

    def __init__(self, *a, **k):
        pass

    def crear_transaccion(self, **datos):
        PaykuFalso.creadas.append(datos)
        return {"status": "register", "id": "trx_falso_1", "url": "https://des.payku.cl/gateway/cobro?id=trx_falso_1"}

    def obtener_transaccion(self, transaccion_id):
        assert transaccion_id == "trx_falso_1"
        return {"status": PaykuFalso.estado, "id": None}


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(payku, "configurado", lambda: True)
    monkeypatch.setattr(payku, "Payku", PaykuFalso)
    PaykuFalso.estado, PaykuFalso.creadas = "pending", []
    with TestClient(app) as c:
        c.post("/api/demo/reiniciar")
        yield c


def _crear_pago(client) -> dict:
    a = client.post("/api/casos/cas_01/acuerdos", json={"deuda_id": "deu_01", "monto_clp": 620_000}).json()
    r = client.post("/api/casos/cas_01/pagos", json={"acuerdo_id": a["id"], "beneficiario_rut": "97.000.000-3"})
    assert r.status_code == 201
    return r.json()


def test_crear_pago_usa_payku_y_devuelve_url(client):
    pago = _crear_pago(client)
    assert pago["payku_tx"] == "trx_falso_1"
    assert pago["url_pago"].startswith("https://des.payku.cl/")
    assert pago["estado"] == "pending"
    enviado = PaykuFalso.creadas[0]
    assert enviado["monto_clp"] == pago["split"]["total_clp"]
    assert f"pago={pago['id']}" in enviado["url_notificacion"]


def test_webhook_no_confia_en_el_cuerpo(client):
    pago = _crear_pago(client)
    # El cuerpo dice success, pero Payku (GET) sigue en pending: no se marca como pagado.
    r = client.post(f"/api/payku/notificacion?caso=cas_01&pago={pago['id']}", json={"status": "success"})
    assert r.json()["estado"] == "pending"
    assert client.get("/api/casos/cas_01").json()["estado"] != "pagado"


def test_webhook_confirma_cuando_payku_dice_success(client):
    pago = _crear_pago(client)
    PaykuFalso.estado = "success"
    r = client.post(f"/api/payku/notificacion?caso=cas_01&pago={pago['id']}", json={"status": "success"})
    assert r.json()["estado"] == "success"
    assert client.get("/api/casos/cas_01").json()["estado"] == "pagado"
    tipos = [e["tipo"] for e in client.get("/api/casos/cas_01/timeline").json()]
    assert "webhook_recibido" in tipos and "pago_confirmado" in tipos


def test_verificar_marca_rechazado(client):
    pago = _crear_pago(client)
    PaykuFalso.estado = "rejected"
    r = client.post(f"/api/casos/cas_01/pagos/{pago['id']}/verificar")
    assert r.json()["estado"] == "failed"


def test_webhook_no_pide_api_key(client, monkeypatch):
    import app.main as m

    pago = _crear_pago(client)
    monkeypatch.setattr(m, "API_KEY", "secreta")
    assert client.post(f"/api/payku/notificacion?caso=cas_01&pago={pago['id']}").status_code == 200
    assert client.post(f"/api/casos/cas_01/pagos/{pago['id']}/verificar").status_code == 401


def test_error_de_payku_responde_502(client, monkeypatch):
    def falla(self, **datos):
        raise payku.PaykuError("caído")

    monkeypatch.setattr(PaykuFalso, "crear_transaccion", falla)
    a = client.post("/api/casos/cas_01/acuerdos", json={"deuda_id": "deu_01", "monto_clp": 620_000}).json()
    r = client.post("/api/casos/cas_01/pagos", json={"acuerdo_id": a["id"], "beneficiario_rut": "97.000.000-3"})
    assert r.status_code == 502
