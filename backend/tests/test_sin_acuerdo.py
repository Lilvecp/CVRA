"""D105: cuando el acreedor no acepta, el estudio registra el motivo y recibe los siguientes pasos del motor."""
import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture
def client():
    with TestClient(app) as c:
        c.post("/api/demo/reiniciar")
        yield c


def _tipos(client):
    return [e["tipo"] for e in client.get("/api/casos/cas_01/timeline").json()]


def test_rechazo_queda_en_la_linea_de_tiempo_con_los_siguientes_pasos(client):
    r = client.post("/api/casos/cas_01/sin-acuerdo", json={"deuda_id": "deu_01", "motivo": "rechazo"})
    assert r.status_code == 201
    j = r.json()
    assert j["motivo"] == "rechazo" and j["acreedor"] and j["contraoferta"] is None
    # deu_01 del demo tiene gastos sobre el tope y cobranza abusiva: hay reclamo al SERNAC.
    assert j["reclamo"] is True
    assert isinstance(j["superir"], bool)
    ev = [e for e in client.get("/api/casos/cas_01/timeline").json() if e["tipo"] == "negociacion_sin_acuerdo"]
    assert ev and ev[-1]["payload"]["deuda_id"] == "deu_01" and ev[-1]["payload"]["motivo"] == "rechazo"
    # No crea acuerdos ni cambia el caso.
    assert client.get("/api/casos/cas_01/completo").json()["acuerdos"] == []


def test_contraoferta_legal_se_puede_aceptar(client):
    j = client.post("/api/casos/cas_01/sin-acuerdo",
                    json={"deuda_id": "deu_01", "motivo": "contraoferta", "monto_clp": 620_000, "cuotas": 3}).json()
    assert j["contraoferta"]["ok"] is True and j["monto_clp"] == 620_000 and j["cuotas"] == 3
    a = client.post("/api/casos/cas_01/acuerdos", json={"deuda_id": "deu_01", "monto_clp": 620_000, "cuotas": 3})
    assert a.status_code == 201


def test_contraoferta_sobre_el_techo_no_cumple_la_ley(client):
    j = client.post("/api/casos/cas_01/sin-acuerdo",
                    json={"deuda_id": "deu_01", "motivo": "contraoferta", "monto_clp": 950_000}).json()
    assert j["contraoferta"]["ok"] is False
    assert "negociacion_sin_acuerdo" in _tipos(client)


def test_contraoferta_sin_monto_pide_el_monto(client):
    r = client.post("/api/casos/cas_01/sin-acuerdo", json={"deuda_id": "deu_01", "motivo": "contraoferta"})
    assert r.status_code == 400 and "monto" in r.json()["detail"]
    assert "negociacion_sin_acuerdo" not in _tipos(client)


def test_monto_solo_cuenta_si_es_contraoferta(client):
    j = client.post("/api/casos/cas_01/sin-acuerdo",
                    json={"deuda_id": "deu_01", "motivo": "no_responde", "monto_clp": 1}).json()
    assert j["monto_clp"] is None and j["contraoferta"] is None


def test_deuda_de_otro_caso_o_motivo_inventado(client):
    assert client.post("/api/casos/cas_01/sin-acuerdo", json={"deuda_id": "deu_x", "motivo": "rechazo"}).status_code == 400
    assert client.post("/api/casos/cas_01/sin-acuerdo", json={"deuda_id": "deu_01", "motivo": "otro"}).status_code == 422
    assert client.post("/api/casos/no_existe/sin-acuerdo", json={"deuda_id": "deu_01", "motivo": "rechazo"}).status_code == 404
