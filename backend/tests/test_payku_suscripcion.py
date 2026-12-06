"""Suscripción mensual de Quita con Payku (C23). Usa un Payku falso (sin red)."""

import pytest
from fastapi.testclient import TestClient

import app.main as m
from app.main import app
from app.payku import cliente as payku


@pytest.mark.parametrize(
    "status,esperado",
    [("register", "pending"), ("active", "active"), ("ACTIVE", "active"), ("cancel", "cancelled"),
     ("suspended", "cancelled"), ("finish", "cancelled"), ("delete", "cancelled"), (None, "pending"), ("raro", "pending")],
)
def test_mapa_de_estados(status, esperado):
    assert payku.estado_suscripcion(status) == esperado


class PaykuFalso:
    estado = "register"
    llamadas: list[tuple] = []

    def __init__(self, *a, **k):
        pass

    def crear_cliente(self, **datos):
        PaykuFalso.llamadas.append(("cliente", datos))
        return {"id": "cl_falso_1", "status": "active"}

    def crear_suscripcion(self, **datos):
        PaykuFalso.llamadas.append(("suscripcion", datos))
        return {"id": "su_falsa_1", "status": "register", "url": "https://des.payku.cl/gateway/registrosuscripcion?x=1"}

    def obtener_suscripcion(self, suscripcion_id):
        assert suscripcion_id == "su_falsa_1"
        return {"id": suscripcion_id, "status": PaykuFalso.estado}


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(payku, "configurado", lambda: True)
    monkeypatch.setattr(payku, "plan_suscripcion", lambda: "pl_quita")
    monkeypatch.setattr(payku, "Payku", PaykuFalso)
    PaykuFalso.estado, PaykuFalso.llamadas = "register", []
    m._ultima_consulta_webhook.clear()
    with TestClient(app) as c:
        c.post("/api/demo/reiniciar")
        yield c


def _suscribir(client):
    r = client.post("/api/casos/cas_01/suscripcion", json={"email": "persona@example.com"})
    assert r.status_code == 201, r.text
    return r.json()


def test_crear_suscripcion_usa_el_plan_y_devuelve_url(client):
    sus = _suscribir(client)
    assert sus["payku_id"] == "su_falsa_1" and sus["payku_cliente"] == "cl_falso_1"
    assert sus["estado"] == "pending" and sus["monto_clp"] == 9990
    assert sus["url_registro"].startswith("https://des.payku.cl/")
    assert PaykuFalso.llamadas[0][1]["email"] == "persona@example.com"
    assert PaykuFalso.llamadas[1][1] == {"plan": "pl_quita", "cliente": "cl_falso_1"}
    assert client.get("/api/casos/cas_01").json()["suscripcion"]["payku_id"] == "su_falsa_1"


def test_email_invalido_responde_422(client):
    assert client.post("/api/casos/cas_01/suscripcion", json={"email": "no-es-email"}).status_code == 422


def test_verificar_activa_solo_si_payku_dice_active(client):
    _suscribir(client)
    assert client.post("/api/casos/cas_01/suscripcion/verificar").json()["estado"] == "pending"
    PaykuFalso.estado = "active"
    assert client.post("/api/casos/cas_01/suscripcion/verificar").json()["estado"] == "active"
    tipos = [e["tipo"] for e in client.get("/api/casos/cas_01/timeline").json()]
    assert "suscripcion_creada" in tipos and "suscripcion_confirmada" in tipos
    # ya activa: no se crea otra
    assert client.post("/api/casos/cas_01/suscripcion", json={"email": "persona@example.com"}).status_code == 400


def test_webhook_no_confia_en_el_cuerpo(client, monkeypatch):
    _suscribir(client)
    monkeypatch.setattr(m, "API_KEY", "secreta")
    r = client.post("/api/payku/suscripcion", json={"id": "su_falsa_1", "status": "active"})
    assert r.status_code == 200 and r.json() == {"ok": True}
    monkeypatch.setattr(m, "API_KEY", None)
    assert client.get("/api/casos/cas_01").json()["suscripcion"]["estado"] == "pending"


def test_webhook_activa_cuando_payku_dice_active(client):
    _suscribir(client)
    PaykuFalso.estado = "active"
    client.post("/api/payku/suscripcion", json={"id": "su_falsa_1"})
    assert client.get("/api/casos/cas_01").json()["suscripcion"]["estado"] == "active"


def test_webhook_desconocido_no_escribe_nada(client):
    antes = len(client.get("/api/casos/cas_01/timeline").json())
    for cuerpo in ({"id": "su_otra"}, {"id": 5}, {}, [1]):
        assert client.post("/api/payku/suscripcion", json=cuerpo).status_code == 200
    assert client.post("/api/payku/suscripcion", content=b"no json").status_code == 200
    assert len(client.get("/api/casos/cas_01/timeline").json()) == antes


def test_error_de_payku_responde_502(client, monkeypatch):
    def falla(self, **datos):
        raise payku.PaykuError("caído")

    monkeypatch.setattr(PaykuFalso, "crear_suscripcion", falla)
    r = client.post("/api/casos/cas_01/suscripcion", json={"email": "persona@example.com"})
    assert r.status_code == 502
    assert "suscripcion_error" in [e["tipo"] for e in client.get("/api/casos/cas_01/timeline").json()]


def test_sin_plan_queda_simulada_y_se_confirma_en_demo(client, monkeypatch):
    monkeypatch.setattr(payku, "plan_suscripcion", lambda: None)
    sus = _suscribir(client)
    assert sus["payku_id"].startswith("mock_") and sus["url_registro"] is None
    assert PaykuFalso.llamadas == []
    # verificar no consulta Payku para una simulada
    assert client.post("/api/casos/cas_01/suscripcion/verificar").json()["estado"] == "pending"
    r = client.post("/api/casos/cas_01/suscripcion/simular-confirmacion")
    assert r.json()["estado"] == "active"


def test_atajo_de_demo_con_payku_real_activa_y_la_verificacion_no_lo_deshace(client):
    """D81: sin inscribir tarjeta, la suscripción real queda activa en la demo; Payku diría pendiente."""
    _suscribir(client)
    r = client.post("/api/casos/cas_01/suscripcion/simular-confirmacion").json()
    assert r["estado"] == "active" and r["confirmada_en_demo"] is True
    assert client.post("/api/casos/cas_01/suscripcion/verificar").json()["estado"] == "active"
    m._ultima_consulta_webhook.clear()
    client.post("/api/payku/suscripcion", json={"id": "su_falsa_1"})
    assert client.get("/api/casos/cas_01").json()["suscripcion"]["estado"] == "active"
    ev = [e for e in client.get("/api/casos/cas_01/timeline").json() if e["tipo"] == "suscripcion_confirmada"]
    assert len(ev) == 1 and ev[0]["payload"]["confirmado_en_demo"] is True and ev[0]["payload"]["payku_real"] is True


def test_carrera_verificar_y_atajo_de_demo_no_vuelve_a_pendiente(client, monkeypatch):
    """Producción: la verificación consulta Payku sin candado; mientras Payku responde "pendiente", el atajo
    de la demo activa la suscripción. Antes la respuesta vieja la devolvía a pending con
    confirmada_en_demo=true."""
    from app import casos
    from app.eventos.store import store

    _suscribir(client)

    def payku_lento(self, suscripcion_id):
        # Llega el atajo de la demo mientras Payku todavía responde (la llamada corre sin candado, D64).
        casos.confirmar_suscripcion(store, store.caso("cas_01"), "active", "otra-peticion", demo=True)
        return {"id": suscripcion_id, "status": "register"}

    monkeypatch.setattr(PaykuFalso, "obtener_suscripcion", payku_lento)
    r = client.post("/api/casos/cas_01/suscripcion/verificar").json()
    assert r["estado"] == "active" and r["confirmada_en_demo"] is True
    sus = client.get("/api/casos/cas_01").json()["suscripcion"]
    assert sus["estado"] == "active" and sus["confirmada_en_demo"] is True


def test_activa_por_payku_no_vuelve_a_pendiente(client):
    """Una suscripción activa nunca vuelve a pending, aunque Payku responda algo que no conocemos."""
    from app import casos
    from app.eventos.store import store

    _suscribir(client)
    PaykuFalso.estado = "active"
    assert client.post("/api/casos/cas_01/suscripcion/verificar").json()["estado"] == "active"
    # Respuesta vieja o desconocida de Payku ("raro" → pending) aplicada después: se ignora.
    sus = casos.confirmar_suscripcion(store, store.caso("cas_01"), "pending", "tarde")
    assert sus.estado == "active"
    # Una cancelación real sí se aplica.
    PaykuFalso.estado = "cancel"
    assert client.post("/api/casos/cas_01/suscripcion/verificar").json()["estado"] == "cancelled"


def test_atajo_de_demo_no_reactiva_una_cancelada_ni_corre_en_produccion(client, monkeypatch):
    _suscribir(client)
    monkeypatch.setenv("PAYKU_BASE_URL", "https://app.payku.cl/api")
    assert client.post("/api/casos/cas_01/suscripcion/simular-confirmacion").status_code == 400
    monkeypatch.delenv("PAYKU_BASE_URL")
    PaykuFalso.estado = "cancel"
    assert client.post("/api/casos/cas_01/suscripcion/verificar").json()["estado"] == "cancelled"
    assert client.post("/api/casos/cas_01/suscripcion/simular-confirmacion").status_code == 400


def test_rut_simulado_no_se_manda_a_payku(client):
    """C-9: Payku rechaza 'SIM-0023'. En un caso simulado la suscripción sale igual, sin RUT."""
    client.post("/api/demo/sinteticos?n=3")
    simulado = next(c for c in client.get("/api/estudio/casos").json() if c["simulado"])
    r = client.post(f"/api/casos/{simulado['caso_id']}/suscripcion", json={"email": "persona@example.com"})
    assert r.status_code == 201, r.text
    assert PaykuFalso.llamadas[0][1]["rut"] is None  # crear_cliente no manda el campo si viene vacío
    PaykuFalso.llamadas.clear()
    _suscribir(client)  # cas_01 tiene un RUT válido: se manda
    assert PaykuFalso.llamadas[0][1]["rut"] == client.get("/api/casos/cas_01").json()["usuario"]["rut"]


def test_por_defecto_las_alertas_van_por_correo(client):
    sus = client.post("/api/casos/cas_01/suscripcion", json={"email": "persona@example.com"}).json()
    assert sus["canal_alertas"] == "correo" and sus["whatsapp_alertas"] is None


def test_alertas_por_whatsapp_guardan_el_celular_y_no_van_a_payku(client):
    PaykuFalso.llamadas.clear()
    sus = client.post("/api/casos/cas_01/suscripcion",
                      json={"email": "persona@example.com", "canal_alertas": "whatsapp", "whatsapp": "+56 9 5015 5569"}).json()
    assert sus["canal_alertas"] == "whatsapp" and sus["whatsapp_alertas"] == "+56950155569"
    assert "50155569" not in str(PaykuFalso.llamadas)
    evento = next(e for e in client.get("/api/casos/cas_01/timeline").json() if e["tipo"] == "suscripcion_creada")
    assert evento["payload"]["canal_alertas"] == "whatsapp" and "50155569" not in str(evento)


@pytest.mark.parametrize("cuerpo", [
    {"canal_alertas": "whatsapp"},
    {"canal_alertas": "whatsapp", "whatsapp": "22345678"},
    {"canal_alertas": "sms", "whatsapp": "950155569"},
])
def test_whatsapp_sin_celular_valido_responde_422(client, cuerpo):
    r = client.post("/api/casos/cas_01/suscripcion", json={"email": "persona@example.com", **cuerpo})
    assert r.status_code == 422
