"""D100: deudas escritas a mano, audio de ejemplo del cobrador y el estudio que toma un caso derivado."""
import httpx
import pytest
from fastapi.testclient import TestClient

from app import audio, puente
from app.main import app

DEUDA = {"acreedor": "Banco Ejemplo", "rut_acreedor": "97.000.000-3", "tipo": "tarjeta",
         "monto_capital_clp": 1_000_000, "gastos_cobranza_cobrados_clp": 150_000, "fecha_vencimiento": "2026-09-01"}


@pytest.fixture
def client():
    with TestClient(app) as c:
        c.post("/api/demo/reiniciar")
        yield c


# --- Deudas a mano ------------------------------------------------------------


def test_manual_crea_caso_publico_diagnosticado(client):
    r = client.post("/api/casos/manual", json={"nombre": "Ana", "deudas": [DEUDA]})
    assert r.status_code == 201
    caso = r.json()
    assert caso["id"].startswith("cas_") and len(caso["id"]) == 20  # id aleatorio, como desde-ocr (D73)
    assert caso["id"] in puente._CASOS_PUBLICOS
    assert caso["usuario"]["nombre"] == "Ana" and caso["estado"] == "analizado"
    completo = client.get(f"/api/casos/{caso['id']}/completo").json()
    assert completo["deudas"][0]["fuente"]["archivo"] == "escrita_por_la_persona"
    assert any(h["regla"] == "R02" for h in completo["hallazgos"])  # gastos sobre el tope
    # No sale en la bandeja del estudio: es un caso de internet.
    assert caso["id"] not in {f["caso_id"] for f in client.get("/api/estudio/casos").json()}


def test_manual_sin_rut_se_acepta(client):
    r = client.post("/api/casos/manual", json={"deudas": [DEUDA | {"rut_acreedor": ""}]})
    assert r.status_code == 201 and r.json()["usuario"]["nombre"] == "Cliente nuevo"


@pytest.mark.parametrize("cambio", [{"rut_acreedor": "97.000.000-4"}, {"fecha_vencimiento": "2099-01-01"}])
def test_manual_rechaza_rut_invalido_y_fecha_futura(client, cambio):
    r = client.post("/api/casos/manual", json={"deudas": [DEUDA | cambio]})
    assert r.status_code == 400


@pytest.mark.parametrize("deudas", [[], [DEUDA] * 11, [DEUDA | {"monto_capital_clp": 0}]])
def test_manual_valida_el_cuerpo(client, deudas):
    assert client.post("/api/casos/manual", json={"deudas": deudas}).status_code == 422


def test_manual_tiene_tope_por_ip(client):
    codigos = [client.post("/api/casos/manual", json={"deudas": [DEUDA]}).status_code for _ in range(11)]
    assert codigos[:10] == [201] * 10 and codigos[10] == 429


# --- Audio de ejemplo ---------------------------------------------------------


def _subir(client, contenido: bytes, nombre="ejemplo.mp3"):
    return client.post("/api/casos/cas_01/audio-cobrador", data={"deuda_id": "deu_01"},
                       files={"audio": (nombre, contenido, "audio/mpeg")})


def test_audio_de_ejemplo_sin_clave_usa_su_transcripcion_real(client):
    r = _subir(client, audio.EJEMPLO_AUDIO.read_bytes())
    assert r.status_code == 201
    j = r.json()
    assert j["modo"] == "ejemplo" and j["transcripcion"] == audio.TRANSCRIPCION_EJEMPLO
    assert j["alertas"]  # embargo hoy, llamar al empleador, transferir a una persona


def test_audio_de_ejemplo_con_voxtral_caido_usa_su_transcripcion_real(client, monkeypatch):
    monkeypatch.setattr(audio, "modo_demo", lambda clave: False)

    def caido(*_):
        raise httpx.ConnectError("sin red")

    monkeypatch.setattr(audio, "transcribir", caido)
    assert _subir(client, audio.EJEMPLO_AUDIO.read_bytes()).json()["modo"] == "ejemplo"


def test_otro_audio_con_voxtral_caido_sigue_dando_502(client, monkeypatch):
    monkeypatch.setattr(audio, "modo_demo", lambda clave: False)

    def caido(*_):
        raise httpx.ConnectError("sin red")

    monkeypatch.setattr(audio, "transcribir", caido)
    assert _subir(client, b"ID3\x04\x00" + b"\x00" * 64).status_code == 502


# --- El estudio toma el caso --------------------------------------------------


def test_tomar_caso_derivado(client):
    client.post("/api/casos/cas_01/derivar", json={"acepta": True})
    r = client.post("/api/casos/cas_01/derivacion/tomar", json={"estudio": "Estudio Pérez"})
    assert r.status_code == 200
    d = r.json()
    assert d["tomada_en"] and d["tomada_por"] == "Estudio Pérez"
    # Idempotente: la segunda vez no cambia ni agrega otro evento.
    assert client.post("/api/casos/cas_01/derivacion/tomar", json={"estudio": "Otro"}).json() == d
    eventos = [e for e in client.get("/api/casos/cas_01/timeline").json() if e["tipo"] == "caso_tomado"]
    assert len(eventos) == 1
    assert client.get("/api/casos/cas_01/completo").json()["caso"]["derivacion"]["tomada_por"] == "Estudio Pérez"
    assert next(f for f in client.get("/api/estudio/casos").json() if f["caso_id"] == "cas_01")["tomado"]


def test_tomar_sin_derivacion_es_409(client):
    assert client.post("/api/casos/cas_01/derivacion/tomar").status_code == 409
    assert client.post("/api/casos/cas_99/derivacion/tomar").status_code == 404


def test_volver_a_derivarse_no_borra_la_toma(client):
    client.post("/api/casos/cas_01/derivar", json={"acepta": True})
    client.post("/api/casos/cas_01/derivacion/tomar", json={"estudio": "Estudio Pérez"})
    client.post("/api/casos/cas_01/derivar", json={"pide": True, "telefono": "+56912345678"})
    d = client.get("/api/casos/cas_01/completo").json()["caso"]["derivacion"]
    assert d["tomada_por"] == "Estudio Pérez" and d["telefono_contacto"] == "+56912345678"
