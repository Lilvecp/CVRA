"""A-5: nota de voz del cobrador en el detector público (POST /api/guardia/revisar-audio). Sin red: la
transcripción de Voxtral (app/audio.py) va mockeada."""
import builtins
import tempfile
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient

from app import audio, limites, main
from app.eventos.store import store
from app.guardia import router as gr

# Lo que Voxtral transcribió de verdad de ejemplo_nota_voz.mp3 (prueba en vivo del 6 dic).
TRANSCRIPCION = ("Le hablo de cobranzas. Si no paga hoy, vamos al embargo de sus bienes y llamaremos a su empleador. "
                 "Transfiera a la cuenta RUT 18-765-432-1 a nombre de Jorge Muñoz y le limpiamos su DICOM hoy.")
MP3 = b"ID3\x04\x00" + b"\x00" * 64
OGG = b"OggS\x00\x02" + b"\x00" * 64  # nota de voz de WhatsApp (Opus en Ogg)
EJEMPLO = Path(gr.__file__).parent / "ejemplo_nota_voz.mp3"


@pytest.fixture
def cliente(monkeypatch):
    """App de main con API_KEY (para probar que la ruta es pública) y clave de Mistral falsa."""
    monkeypatch.setattr(main, "API_KEY", "clave-del-servidor")
    monkeypatch.setenv("DEFENSOR_MOCK", "0")
    monkeypatch.setenv("MISTRAL_API_KEY", "clave-falsa")
    llamadas = []

    def falsa(contenido, nombre):
        llamadas.append((len(contenido), nombre))
        return TRANSCRIPCION, "real"

    monkeypatch.setattr(audio, "transcribir", falsa)
    with TestClient(main.app) as c:
        yield c, llamadas


def _subir(c, contenido, nombre="WhatsApp Audio de Juan Perez +56912345678.ogg", tipo="audio/ogg", **kw):
    return c.post("/api/guardia/revisar-audio", files={"audio": (nombre, contenido, tipo)}, **kw)


def test_nota_de_voz_da_rojo_con_varias_alertas_y_la_transcripcion(cliente):
    c, llamadas = cliente
    base = c.get("/api/guardia/estadisticas").json()
    r = _subir(c, OGG)  # sin X-Api-Key: es pública como el resto del detector
    assert r.status_code == 200, r.text
    j = r.json()
    assert j["veredicto"] == "chanta" and j["posible_chanta"] is True  # rojo en la tarjeta
    reglas = {a["regla"] for a in j["alertas"]}
    assert {"R12-borrar-dicom", "ILEGAL-terceros", "ILEGAL-embargo-sin-juicio", "R08-cuenta-mula",
            "R08-patron-estafa"} <= reglas
    assert j["texto_leido"] == TRANSCRIPCION
    # Cuenta una sola revisión incluso cuando coincide con varias alertas.
    assert c.get("/api/guardia/estadisticas").json() == {
        "revisiones": base["revisiones"] + 1, "chanta_o_ilegal": base["chanta_o_ilegal"] + 1,
    }
    assert set(j) == set(gr.Revision.model_fields)  # misma estructura que /api/guardia/revisar
    # El nombre del archivo (puede traer nombre o teléfono) no sale hacia Voxtral: va uno por formato.
    assert llamadas == [(len(OGG), "nota.ogg")]


def test_formato_por_contenido_para_voxtral():
    assert gr._nombre_por_contenido(MP3) == "nota.mp3"
    assert gr._nombre_por_contenido(b"\xff\xfb\x90\x00") == "nota.mp3"
    assert gr._nombre_por_contenido(b"RIFF\x00\x00\x00\x00WAVEfmt ") == "nota.wav"
    assert gr._nombre_por_contenido(b"\x00\x00\x00\x20ftypM4A ") == "nota.m4a"
    assert gr._nombre_por_contenido(b"\x1a\x45\xdf\xa3\x01") == "nota.webm"
    assert gr._nombre_por_contenido(b"fLaC\x00") == "nota.flac"


def test_sin_clave_de_mistral_503(monkeypatch):
    monkeypatch.setattr(main, "API_KEY", "clave-del-servidor")
    monkeypatch.setattr(audio, "transcribir", lambda *a: pytest.fail("sin clave no se llama a Voxtral"))
    with TestClient(main.app) as c:  # en tests DEFENSOR_MOCK=1: sin clave de Mistral
        r = _subir(c, OGG)
    assert r.status_code == 503
    assert r.json()["detail"] == "La lectura de audios necesita la clave de Mistral. Pega el texto."


@pytest.mark.parametrize("contenido", [b"%PDF-1.4 hola", b"\x89PNG\r\n\x1a\n" + b"\x00" * 20, b"hola, soy texto"])
def test_no_audio_415(cliente, monkeypatch, contenido):
    c, llamadas = cliente
    r = _subir(c, contenido, nombre="nota.ogg")  # la extensión no basta: se mira el contenido
    assert r.status_code == 415 and "no parece un audio" in r.json()["detail"]
    assert llamadas == []


def test_sobre_10_mb_413(cliente):
    c, llamadas = cliente
    # Un poco sobre 10 MB: pasa el Content-Length (con holgura para el multipart) y lo corta el tamaño del audio.
    r = _subir(c, MP3 + b"\x00" * (gr.MAX_NOTA_VOZ + 1 - len(MP3)), nombre="a.mp3", tipo="audio/mpeg")
    assert r.status_code == 413 and r.json()["detail"] == gr.ERROR_PESO_AUDIO
    # Mucho más: se rechaza por el Content-Length, antes de leer el cuerpo.
    r = _subir(c, MP3 + b"\x00" * (12 * 1024 * 1024), nombre="a.mp3", tipo="audio/mpeg")
    assert r.status_code == 413
    assert llamadas == []
    # Justo en el máximo sí pasa.
    assert _subir(c, MP3 + b"\x00" * (gr.MAX_NOTA_VOZ - len(MP3)), nombre="a.mp3").status_code == 200


def test_falta_el_audio_o_no_es_multipart(cliente):
    c, _ = cliente
    assert c.post("/api/guardia/revisar-audio", data={"otro": "x"}, files={"x": ("a.txt", b"x")}).status_code == 422
    assert c.post("/api/guardia/revisar-audio", json={"audio": "x"}).status_code == 422


def test_voxtral_falla_502_y_vacio_422(cliente, monkeypatch):
    c, _ = cliente

    def cae(*a):
        raise httpx.ConnectTimeout("sin red")

    monkeypatch.setattr(audio, "transcribir", cae)
    assert _subir(c, OGG).status_code == 502
    monkeypatch.setattr(audio, "transcribir", lambda *a: ("", "real"))
    assert _subir(c, OGG).status_code == 422


def test_tope_por_ip_429(cliente):
    c, llamadas = cliente
    assert limites.AUDIO_DETECTOR in limites.TODOS
    codigos = [_subir(c, OGG).status_code for _ in range(limites.AUDIO_DETECTOR.por_ip + 1)]
    assert codigos[:-1] == [200] * limites.AUDIO_DETECTOR.por_ip and codigos[-1] == 429
    assert len(llamadas) == limites.AUDIO_DETECTOR.por_ip  # el 429 no gasta Voxtral


def test_tope_global_aunque_cambie_la_ip(cliente, monkeypatch):
    c, _ = cliente
    monkeypatch.setattr(limites.AUDIO_DETECTOR, "global_por_hora", 5)
    codigos = [_subir(c, OGG, headers={"x-forwarded-for": f"200.1.1.{i}"}).status_code for i in range(6)]
    assert codigos == [200] * 5 + [429]


def test_no_escribe_nada_a_disco_ni_al_store(cliente, monkeypatch):
    """3 MB: sobre el 1 MB con que Starlette pasa una subida a un archivo temporal. Aquí queda en memoria."""
    c, llamadas = cliente

    def prohibido(*a, **k):
        raise AssertionError("se intentó escribir a disco")

    abrir = builtins.open

    def abrir_solo_lectura(archivo, modo="r", *a, **k):
        if any(m in modo for m in "wax+"):
            raise AssertionError(f"se intentó escribir {archivo}")
        return abrir(archivo, modo, *a, **k)

    for nombre in ("TemporaryFile", "NamedTemporaryFile", "mkstemp", "mkdtemp"):
        monkeypatch.setattr(tempfile, nombre, prohibido)
    monkeypatch.setattr(builtins, "open", abrir_solo_lectura)
    version, eventos = store.version, len(store.eventos)
    r = _subir(c, OGG + b"\x00" * (3 * 1024 * 1024), headers={"x-api-key": "clave-del-servidor"})
    assert r.status_code == 200, r.text
    assert llamadas == [(len(OGG) + 3 * 1024 * 1024, "nota.ogg")]
    assert store.version == version and len(store.eventos) == eventos  # ni el audio ni el texto quedan


def test_es_publica_sin_candado_y_con_tope_de_subida():
    """Igual que revisar-link (D78): pública, y Voxtral no se llama con el candado global tomado (D64)."""
    assert "/api/guardia/revisar-audio" in main.RUTAS_PUBLICAS
    assert "/detector/ejemplo-nota-voz" in main.RUTAS_PUBLICAS
    assert "/api/guardia/revisar-audio" in main.RUTAS_CON_RED
    assert "/api/guardia/revisar-audio" in main.RUTAS_CON_SUBIDA


def test_sin_content_length_411(cliente):
    c, _ = cliente

    def partes():
        yield b"--x\r\nContent-Disposition: form-data; name=\"audio\"; filename=\"a.ogg\"\r\n\r\n"
        yield OGG + b"\r\n--x--\r\n"

    r = c.post("/api/guardia/revisar-audio", content=partes(),
               headers={"content-type": "multipart/form-data; boundary=x"})
    assert r.status_code == 411


def test_ejemplo_nota_voz_publica_y_liviana(monkeypatch):
    monkeypatch.setattr(main, "API_KEY", "clave-del-servidor")
    with TestClient(main.app) as c:
        r = c.get("/detector/ejemplo-nota-voz")
        assert r.status_code == 200 and r.headers["content-type"] == "audio/mpeg"
        assert audio.es_audio(r.content) and len(r.content) < 300 * 1024
        assert r.content == EJEMPLO.read_bytes()
        html = c.get("/detector").text
    assert "Probar con una nota de voz de ejemplo" in html and "/api/guardia/revisar-audio" in html
    assert 'src="/detector/ejemplo-nota-voz"' in html
