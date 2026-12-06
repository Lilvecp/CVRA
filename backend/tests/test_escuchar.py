"""A-6 "Escuchar mi plan": solo se lee la explicación que aprobó el revisor. Sin red: ElevenLabs va con monkeypatch."""
from datetime import date

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.agente.reglas_adapter import _clp, diagnosticar
from app.llm import inkling
from app.ocr.mistral_ocr import _mock, _mock_dicom, unir_dicom
from app.plan import escuchar, opciones
from app.plan.escuchar import numero_en_palabras, pesos_en_palabras, texto_para_voz
from app.plan.opciones import armar_plan

HOY = date(2026, 12, 5)
CUERPO = {"ingreso_mensual_clp": 900_000, "cuotas_mensuales_clp": 520_000, "hoy": HOY.isoformat()}
MP3 = b"ID3\x04\x00\x00\x00\x00\x00\x00" + b"\xff\xfb\x90\x00" * 64


@pytest.fixture(autouse=True)
def caches_aisladas(monkeypatch, tmp_path):
    monkeypatch.setattr(opciones, "CACHE_DIR", tmp_path / "explicaciones")
    monkeypatch.setattr(opciones, "CALENTAR_EN_FONDO", False)
    monkeypatch.setattr(escuchar, "CACHE_DIR", tmp_path / "tts")


@pytest.fixture
def cliente():
    app = FastAPI()
    app.include_router(escuchar.router)
    return TestClient(app)


@pytest.fixture
def sin_red(monkeypatch):
    def prohibido(*a, **k):
        raise AssertionError("no debe llamar a ElevenLabs")
    monkeypatch.setattr(httpx, "post", prohibido)


@pytest.fixture
def con_clave(monkeypatch):
    monkeypatch.setenv("DEFENSOR_MOCK", "0")
    monkeypatch.setenv("ELEVENLABS_API_KEY", "clave-de-prueba")
    monkeypatch.setenv("ELEVENLABS_VOICE_ID", "voz-de-prueba")
    monkeypatch.setenv("INKLING_API_KEY", "")  # el revisor y la redacción van con monkeypatch


def _cifra() -> int:
    c = _mock()
    c.deudas = unir_dicom(c.deudas, _mock_dicom())
    p = armar_plan(c.deudas, c.contactos, diagnosticar(c.deudas, c.contactos, HOY), 900_000, 520_000, HOY)
    assert p.opciones[0].ahorro_estimado_clp > 0
    return p.opciones[0].ahorro_estimado_clp


@pytest.fixture
def explicacion_aprobada(monkeypatch):
    """Inkling redacta una explicación con una cifra del plan y el revisor la aprueba."""
    cifra = _cifra()
    texto = f"Te cobran de más: puedes evitar hasta {_clp(cifra)}. Empieza por la primera opción."

    def falso(sistema, usuario, **k):
        return {"explicacion": texto} if sistema == opciones.SISTEMA_EXPLICAR else {"aprobado": True, "motivos": []}
    monkeypatch.setattr(inkling, "chat_json", falso)
    return texto, cifra


def _elevenlabs_falso(monkeypatch, llamadas: list, respuesta: bytes = MP3, status: int = 200):
    def post(url, **k):
        llamadas.append({"url": url, **k})
        return httpx.Response(status, content=respuesta, headers={"content-type": "audio/mpeg"},
                              request=httpx.Request("POST", url))
    monkeypatch.setattr(httpx, "post", post)


def test_409_sin_explicacion_revisada(cliente, sin_red):
    """Conftest: DEFENSOR_MOCK=1, ningún modelo redacta → explicación vacía → 409 y ElevenLabs ni se entera."""
    r = cliente.post("/api/plan/escuchar", json=CUERPO)
    assert r.status_code == 409
    assert r.json() == {"detail": "Todavía no hay una explicación revisada para leer."}


def test_409_si_nadie_aprobo_la_explicacion(cliente, sin_red, monkeypatch):
    """Texto sin revisado_por (no pasó por el revisor): tampoco se lee."""
    import app.plan.router as plan_router
    monkeypatch.setattr(plan_router, "explicar", lambda p: "Texto que nadie revisó.")
    assert cliente.post("/api/plan/escuchar", json=CUERPO).status_code == 409


def test_409_si_el_revisor_rechaza(cliente, sin_red, monkeypatch):
    monkeypatch.setattr(inkling, "chat_json",
                        lambda *a, **k: {"explicacion": "Tu deuda está prescrita y te borramos de DICOM."})
    assert cliente.post("/api/plan/escuchar", json=CUERPO).status_code == 409


def test_audio_con_explicacion_aprobada(cliente, con_clave, explicacion_aprobada, monkeypatch):
    _, cifra = explicacion_aprobada
    llamadas: list = []
    _elevenlabs_falso(monkeypatch, llamadas)
    r = cliente.post("/api/plan/escuchar", json=CUERPO)
    assert r.status_code == 200, r.text
    assert r.headers["content-type"] == "audio/mpeg" and r.content == MP3
    (llamada,) = llamadas
    assert llamada["url"] == "https://api.elevenlabs.io/v1/text-to-speech/voz-de-prueba"
    assert llamada["params"] == {"output_format": "mp3_44100_64"}
    assert llamada["headers"]["xi-api-key"] == "clave-de-prueba"
    enviado = llamada["json"]["text"]
    assert "$" not in enviado and pesos_en_palabras(cifra) in enviado  # montos legibles para voz
    assert llamada["json"]["model_id"] == "eleven_multilingual_v2" and "language_code" not in llamada["json"]


def test_cache_hit_no_llama_a_la_red(cliente, con_clave, explicacion_aprobada, monkeypatch):
    llamadas: list = []
    _elevenlabs_falso(monkeypatch, llamadas)
    assert cliente.post("/api/plan/escuchar", json=CUERPO).content == MP3
    assert len(llamadas) == 1
    archivos = list(escuchar.CACHE_DIR.glob("*.mp3"))
    assert len(archivos) == 1 and len(archivos[0].stem) == 64  # sha256 del texto

    def prohibido(*a, **k):
        raise AssertionError("caché: no debe llamar a ElevenLabs")
    monkeypatch.setattr(httpx, "post", prohibido)
    r = cliente.post("/api/plan/escuchar", json=CUERPO)
    assert r.status_code == 200 and r.content == MP3
    # La caché también sirve sin clave (la demo suena sin red ni ElevenLabs).
    monkeypatch.setenv("ELEVENLABS_API_KEY", "")
    assert cliente.post("/api/plan/escuchar", json=CUERPO).content == MP3


def test_503_sin_clave(cliente, con_clave, explicacion_aprobada, sin_red, monkeypatch):
    monkeypatch.setenv("ELEVENLABS_API_KEY", "")
    r = cliente.post("/api/plan/escuchar", json=CUERPO)
    assert r.status_code == 503
    assert not list(escuchar.CACHE_DIR.glob("*.mp3"))


def test_502_si_elevenlabs_falla_y_no_guarda_nada(cliente, con_clave, explicacion_aprobada, monkeypatch):
    _elevenlabs_falso(monkeypatch, [], respuesta=b'{"detail": "quota_exceeded"}', status=401)
    assert cliente.post("/api/plan/escuchar", json=CUERPO).status_code == 502
    _elevenlabs_falso(monkeypatch, [], respuesta=b"<html>no es audio</html>")
    assert cliente.post("/api/plan/escuchar", json=CUERPO).status_code == 502
    assert not list(escuchar.CACHE_DIR.glob("*.mp3"))


def test_caso_que_no_existe_da_404(cliente, sin_red):
    assert cliente.post("/api/plan/escuchar", json={"caso_id": "no_existe"}).status_code == 404


def test_tope_por_ip(cliente, sin_red):
    for _ in range(escuchar.limites.ESCUCHAR.por_ip):
        assert cliente.post("/api/plan/escuchar", json=CUERPO).status_code == 409
    assert cliente.post("/api/plan/escuchar", json=CUERPO).status_code == 429


def test_montada_en_main_sin_candado_y_con_api_key(sin_red, monkeypatch):
    from app import main
    assert "/api/plan/escuchar" in main.RUTAS_CON_RED  # llama a ElevenLabs: no toma el candado global
    assert not main.ruta_publica("POST", "/api/plan/escuchar")  # solo por el proxy del front, con la key

    async def candado_ocupado(_app):
        raise AssertionError("no debe tomar el candado global")
    with TestClient(main.app) as c:
        monkeypatch.setattr(main, "_tomar_candado", candado_ocupado)
        assert c.post("/api/plan/escuchar", json=CUERPO).status_code == 409


@pytest.mark.parametrize(("n", "palabras"), [
    (1, "uno"), (16, "dieciséis"), (21, "veintiuno"), (45, "cuarenta y cinco"), (100, "cien"), (101, "ciento uno"),
    (1000, "mil"), (21_000, "veintiún mil"), (45_000, "cuarenta y cinco mil"), (100_000, "cien mil"),
    (131_000, "ciento treinta y un mil"), (1_000_000, "un millón"),
    (1_071_910, "un millón setenta y un mil novecientos diez"), (21_500_000, "veintiún millones quinientos mil"),
])
def test_numero_en_palabras(n, palabras):
    assert numero_en_palabras(n) == palabras


def test_texto_para_voz():
    assert texto_para_voz("Te cobran $45.000 de más.") == "Te cobran cuarenta y cinco mil pesos de más."
    assert texto_para_voz("Debes $1.071.910 pesos") == "Debes un millón setenta y un mil novecientos diez pesos"
    assert texto_para_voz("hasta $2.000.000") == "hasta dos millones de pesos"
    assert texto_para_voz("$21.000 y $1") == "veintiún mil pesos y un peso"
    assert texto_para_voz("tu carga es 57,8% (o 57.8 %)") == \
        "tu carga es cincuenta y siete coma ocho por ciento (o cincuenta y siete coma ocho por ciento)"
    assert texto_para_voz("el 40% de tu sueldo") == "el cuarenta por ciento de tu sueldo"
