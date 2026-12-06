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


def _estado_pago(client, pago_id: str) -> str:
    return next(p["estado"] for p in client.get("/api/casos/cas_01/completo").json()["pagos"] if p["id"] == pago_id)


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
    assert r.json() == {"ok": True}  # no le devuelve el estado a quien llama (D64)
    assert _estado_pago(client, pago["id"]) == "pending"
    assert client.get("/api/casos/cas_01").json()["estado"] != "pagado"
    # el cuerpo enviado no queda guardado en la línea de tiempo
    assert '"status": "success"' not in client.get("/api/casos/cas_01/timeline").text


def test_webhook_confirma_cuando_payku_dice_success(client):
    pago = _crear_pago(client)
    PaykuFalso.estado = "success"
    client.post(f"/api/payku/notificacion?caso=cas_01&pago={pago['id']}", json={"status": "success"})
    assert _estado_pago(client, pago["id"]) == "success"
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


def test_webhook_de_pago_inexistente_o_cerrado_no_escribe_nada(client):
    eventos = lambda: len(client.get("/api/casos/cas_01/timeline").json())
    antes = eventos()
    assert client.post("/api/payku/notificacion?caso=cas_01&pago=pag_99").status_code == 400
    assert client.post("/api/payku/notificacion?caso=cas_99&pago=pag_01").status_code == 404
    assert eventos() == antes
    pago = _crear_pago(client)
    PaykuFalso.estado = "success"
    client.post(f"/api/casos/cas_01/pagos/{pago['id']}/verificar")  # ya pagado
    antes = eventos()
    import app.main as m
    m._ultima_consulta_webhook.clear()
    client.post(f"/api/payku/notificacion?caso=cas_01&pago={pago['id']}")
    assert eventos() == antes


def test_webhook_limita_la_frecuencia_por_pago(client):
    pago = _crear_pago(client)
    consultas = []
    original = PaykuFalso.obtener_transaccion
    PaykuFalso.obtener_transaccion = lambda self, tx: consultas.append(tx) or original(self, tx)
    try:
        for _ in range(10):
            client.post(f"/api/payku/notificacion?caso=cas_01&pago={pago['id']}")
    finally:
        PaykuFalso.obtener_transaccion = original
    assert len(consultas) == 1


def test_la_api_sigue_respondiendo_mientras_payku_tarda(client):
    """El candado no se mantiene durante la llamada de red a Payku (D64)."""
    import threading
    import time

    pago = _crear_pago(client)
    liberar = threading.Event()
    original = PaykuFalso.obtener_transaccion

    def lento(self, tx):
        liberar.wait(5)
        return original(self, tx)

    PaykuFalso.obtener_transaccion = lento
    try:
        hilo = threading.Thread(target=lambda: client.post(f"/api/casos/cas_01/pagos/{pago['id']}/verificar"))
        hilo.start()
        time.sleep(0.2)  # la verificación está esperando a Payku
        t0 = time.monotonic()
        assert client.get("/api/casos/cas_01").status_code == 200
        assert time.monotonic() - t0 < 1.0
    finally:
        liberar.set()
        hilo.join(5)
        PaykuFalso.obtener_transaccion = original


def test_webhook_con_pagos_inventados_no_acumula_estado(client):
    """El webhook es público: un `pago` que no existe no deja nada guardado en memoria."""
    import app.main as m

    m._ultima_consulta_webhook.clear()
    for i in range(50):
        assert client.post(f"/api/payku/notificacion?caso=cas_01&pago=inventado_{i}").status_code == 400
    assert m._ultima_consulta_webhook == {}


def test_webhook_de_suscripcion_con_ids_inventados_no_acumula_estado(client):
    import app.main as m

    m._ultima_consulta_webhook.clear()
    for i in range(50):
        assert client.post("/api/payku/suscripcion", json={"id": f"su_inventado_{i}"}).json() == {"ok": True}
    assert m._ultima_consulta_webhook == {}


def test_atajo_de_demo_con_payku_real_marca_el_pago_y_la_verificacion_no_lo_deshace(client):
    """D81: con Payku real y MODO_DEMO, simular-confirmacion confirma sin pasar por Payku y queda marcado."""
    pago = _crear_pago(client)
    r = client.post(f"/api/casos/cas_01/pagos/{pago['id']}/simular-confirmacion").json()
    assert r["estado"] == "success" and r["confirmado_en_demo"] is True and r["payku_tx"] == "trx_falso_1"
    # Payku sigue diciendo pending: ni la verificación ni el webhook lo devuelven atrás
    client.post(f"/api/casos/cas_01/pagos/{pago['id']}/verificar")
    client.post(f"/api/payku/notificacion?caso=cas_01&pago={pago['id']}", json={})
    assert _estado_pago(client, pago["id"]) == "success"
    ev = [e for e in client.get("/api/casos/cas_01/timeline").json() if e["tipo"] == "pago_confirmado"][-1]
    assert ev["payload"]["confirmado_en_demo"] is True and ev["payload"]["payku_real"] is True



def test_atajo_de_demo_no_corre_con_payku_de_produccion(client, monkeypatch):
    pago = _crear_pago(client)
    monkeypatch.setenv("PAYKU_BASE_URL", "https://app.payku.cl/api")
    assert client.post(f"/api/casos/cas_01/pagos/{pago['id']}/simular-confirmacion").status_code == 400
    assert _estado_pago(client, pago["id"]) == "pending"
