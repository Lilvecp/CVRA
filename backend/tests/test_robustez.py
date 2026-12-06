"""Entradas raras a la API no dan 500 (barrido de robustez): 422/404/415 con un motivo claro."""
import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture
def client():
    with TestClient(app) as c:
        c.post("/api/demo/reiniciar")
        yield c


@pytest.mark.parametrize("ruta", ["/api/voz/ofertas/validar", "/api/voz/acuerdos"])
@pytest.mark.parametrize("monto,cuotas", [(0, 0), (-5, -5), (100_000, 0), (-1, 3)])
def test_tool_de_voz_con_cuotas_o_monto_invalidos_es_422(client, ruta, monto, cuotas):
    # Antes: el OfertaIn de la voz aceptaba cuotas 0 o monto negativo y el de casos lo rechazaba adentro → 500.
    r = client.post(ruta, json={"caso_id": "cas_01", "monto_clp": monto, "cuotas": cuotas})
    assert r.status_code == 422


def test_tool_de_voz_con_oferta_valida_sigue_respondiendo(client):
    r = client.post("/api/voz/ofertas/validar", json={"caso_id": "cas_01", "monto_clp": 100_000, "cuotas": 3})
    assert r.status_code == 200


@pytest.mark.parametrize("metodo,ruta", [
    ("GET", "/api/casos/noexiste/completo"), ("GET", "/api/casos/noexiste/alertas"),
    ("GET", "/api/casos/noexiste/documentos"), ("GET", "/api/casos/cas_01/documentos/noexiste"),
    ("POST", "/api/casos/noexiste/pagos/noexiste/verificar"), ("POST", "/api/casos/noexiste/suscripcion/verificar"),
])
def test_ids_inexistentes_no_dan_500(client, metodo, ruta):
    assert client.request(metodo, ruta).status_code in (400, 404)


@pytest.mark.parametrize("texto", ["", "a" * 50_000])
def test_guardia_revisar_texto_vacio_o_enorme_no_da_500(client, texto):
    assert client.post("/api/guardia/revisar", json={"texto": texto}).status_code in (200, 422)


def test_json_invalido_es_422(client):
    r = client.post("/api/plan", content="{malo", headers={"content-type": "application/json"})
    assert r.status_code == 422


@pytest.mark.parametrize("cuerpo", [b"{malo", b"[]", b'{"data": "x"}'])
def test_webhook_elevenlabs_con_cuerpo_raro_es_422(client, cuerpo):
    # Antes: json.loads sin try y .get sobre algo que no era dict → 500 (sin VOZ_WEBHOOK_SECRET la ruta queda abierta).
    r = client.post("/api/webhooks/elevenlabs", content=cuerpo, headers={"content-type": "application/json"})
    assert r.status_code == 422


def test_webhook_elevenlabs_sin_caso_sigue_respondiendo_ok_false(client):
    r = client.post("/api/webhooks/elevenlabs", json={})
    assert r.status_code == 200 and r.json()["ok"] is False



def test_propuesta_repactacion_con_deuda_ajena_es_404(client):
    """Un deuda_id que no es del caso daba 500 (KeyError adentro del orquestador)."""
    r = client.post("/api/casos/cas_01/propuesta-repactacion", json={"deuda_id": "deu_no_existe"})
    assert r.status_code == 404, r.text
