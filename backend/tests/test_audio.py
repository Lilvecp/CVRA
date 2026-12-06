"""Audio del cobrador con Voxtral (D75)."""
import pytest
from fastapi.testclient import TestClient

from app import audio
from app.main import app

MP3 = ("llamada.mp3", b"ID3\x04\x00" + b"\x00" * 64, "audio/mpeg")


@pytest.fixture
def client():
    with TestClient(app) as c:
        c.post("/api/demo/reiniciar")
        yield c


def test_audio_de_noche_con_amenazas_entra_al_motor_y_a_la_guardia(client):
    r = client.post("/api/casos/cas_01/audio-cobrador", files={"audio": MP3},
                    data={"deuda_id": "deu_01", "fecha_hora": "2026-12-03T22:30:00"})
    assert r.status_code == 201, r.text
    res = r.json()
    assert res["modo"] == "demo" and "preso" in res["transcripcion"]
    reglas = {a["regla"] for a in res["alertas"]}
    assert {"ILEGAL-terceros", "ILEGAL-carcel", "R08-patron-estafa"} <= reglas
    assert res["veredicto"] == "falso_cobrador"
    nuevos = {(h["regla"], h["deuda_id"]) for h in res["hallazgos_nuevos"]}
    assert ("R05", "deu_01") in nuevos  # 22:30: fuera de horario
    assert ("R04", "deu_01") in nuevos  # tercera llamada de esa semana
    assert all("22:30" in h["texto"] for h in res["hallazgos_nuevos"] if h["regla"] == "R05")
    assert res["contacto"]["fecha_hora"].startswith("2026-12-03T22:30:00")

    eventos = client.get("/api/casos/cas_01/timeline").json()
    ev = next(e for e in eventos if e["tipo"] == "audio_transcrito")
    assert "ILEGAL-carcel" in ev["payload"]["alertas"]
    assert "preso" not in str(ev["payload"])  # el texto de la llamada no se guarda


def test_solo_audio(client):
    r = client.post("/api/casos/cas_01/audio-cobrador", files={"audio": ("x.mp3", b"%PDF-1.4", "audio/mpeg")},
                    data={"deuda_id": "deu_01"})
    assert r.status_code == 415


def test_deuda_de_otro_caso(client):
    r = client.post("/api/casos/cas_01/audio-cobrador", files={"audio": MP3}, data={"deuda_id": "deu_99"})
    assert r.status_code == 400


def test_formatos_de_audio():
    assert audio.es_audio(b"OggS\x00\x02")
    assert audio.es_audio(b"RIFF\x00\x00\x00\x00WAVEfmt ")
    assert audio.es_audio(b"\x00\x00\x00\x20ftypM4A ")
    assert audio.es_audio(b"\x1a\x45\xdf\xa3\x01")  # WebM del navegador
    assert not audio.es_audio(b"\x89PNG\r\n\x1a\n")


def test_con_clave_llama_a_voxtral(monkeypatch):
    monkeypatch.setenv("DEFENSOR_MOCK", "0")
    monkeypatch.setenv("MISTRAL_API_KEY", "clave-falsa")
    pedido = {}

    class Respuesta:
        def raise_for_status(self):
            pass

        def json(self):
            return {"text": " Hola, le llamo por su deuda. "}

    def post(url, **kw):
        pedido.update(url=url, **kw)
        return Respuesta()

    monkeypatch.setattr(audio.httpx, "post", post)
    texto, modo = audio.transcribir(b"ID3", "a.mp3")
    assert (texto, modo) == ("Hola, le llamo por su deuda.", "real")
    assert pedido["url"] == audio.TRANSCRIPCION_URL
    assert pedido["data"]["model"] == "voxtral-mini-latest"
    assert pedido["headers"]["Authorization"] == "Bearer clave-falsa"
