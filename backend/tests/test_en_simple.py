"""Saneamiento del texto "En simple": sin "te tuteo" ni descargos legales, sin tocar cifras. Sin red."""
import json
from datetime import date
from pathlib import Path

import httpx
import pytest

from app.agente import mistral
from app.agente.reglas_adapter import diagnosticar
from app.llm import inkling
from app.llm.revisor import chequeo_reglas, cifras_texto
from app.ocr.mistral_ocr import _mock, _mock_dicom, unir_dicom
from app.plan import opciones
from app.plan.en_simple import limpiar_explicacion, tiene_anuncio_o_descargo
from app.plan.opciones import SISTEMA_EXPLICAR, armar_plan, explicar, hechos_plan

HOY = date(2026, 12, 5)
CACHE_REPO = Path(opciones.__file__).resolve().parents[2] / "cache" / "explicaciones"
DEMO = ("Estás en rojo: más de la mitad de tu sueldo se va en cuotas, pero todavía estás a tiempo. Lo primero es "
        "repactar con Comercial Valle Sur antes de llegar a los 90 días de mora, así no pasa a cobranza externa. "
        "Tienda Rubí te cobra de más en gastos de cobranza y eso se reclama. La deuda con Banco Austral está "
        "posiblemente prescrita: no la pagues ni la reconozcas por escrito hasta que la revise un abogado.")


@pytest.fixture(autouse=True)
def sin_red(monkeypatch, tmp_path):
    def prohibido(*a, **k):
        raise AssertionError("no debe tocar la red")
    monkeypatch.setattr(httpx, "post", prohibido)
    monkeypatch.setattr(httpx.Client, "post", prohibido)
    monkeypatch.setattr(opciones, "CACHE_DIR", tmp_path / "explicaciones")
    monkeypatch.setattr(opciones, "CALENTAR_EN_FONDO", False)


def _plan():
    c = _mock()
    c.deudas = unir_dicom(c.deudas, _mock_dicom())
    return armar_plan(c.deudas, c.contactos, diagnosticar(c.deudas, c.contactos, HOY), 900_000, 520_000, HOY)


@pytest.mark.parametrize("sucio, limpio", [
    ("Te tuteo: estás en rojo, más de la mitad de tu ingreso se va en cuotas.",
     "Estás en rojo, más de la mitad de tu ingreso se va en cuotas."),
    ("Hola, te explico el plan en simple: falta tu ingreso para medir tu carga, así que no te prometo un ahorro exacto.",
     "Falta tu ingreso para medir tu carga."),
    ("En simple: repacta con Comercial Valle Sur antes de los 90 días de mora.",
     "Repacta con Comercial Valle Sur antes de los 90 días de mora."),
    ("Repacta con Comercial Valle Sur. Ojo, no doy asesoría legal.", "Repacta con Comercial Valle Sur."),
    ("Repacta con Comercial Valle Sur. Esto no es asesoría legal ni financiera.", "Repacta con Comercial Valle Sur."),
    ("Esto no es asesoría legal: el plan dice que repactes con Comercial Valle Sur.",
     "El plan dice que repactes con Comercial Valle Sur."),
    ("El plan sugiere no pagarla ni reconocerla, pero eso no reemplaza una revisión profesional.",
     "El plan sugiere no pagarla ni reconocerla."),
    ("Revisa cada opción. Si no entiendes algo, consulta a un profesional antes de firmar o pagar.",
     "Revisa cada opción."),
    ("Lo importante es revisar cada opción y lo que corresponde por ley, sin prometerte un resultado seguro.",
     "Lo importante es revisar cada opción y lo que corresponde por ley."),
    ("No soy abogado. Tienda Rubí te cobra $78.090 de más.", "Tienda Rubí te cobra $78.090 de más."),
    ("Voy a tutearte para que sea más claro. Tienda Rubí te cobra de más.", "Tienda Rubí te cobra de más."),
])
def test_saca_anuncio_y_descargos(sucio, limpio):
    assert limpiar_explicacion(sucio) == limpio
    assert tiene_anuncio_o_descargo(sucio)


def test_no_toca_el_texto_de_la_demo_ni_al_abogado_del_plan():
    """El abogado para lo posiblemente prescrito es una acción del plan (C38), no un descargo."""
    assert limpiar_explicacion(DEMO) == DEMO
    assert not tiene_anuncio_o_descargo(DEMO)
    texto = "Banco Austral está posiblemente prescrita, pero eso no es una garantía. Habla con un abogado."
    assert limpiar_explicacion(texto) == texto


@pytest.mark.parametrize("texto", [
    # C38: la advertencia sobre lo posiblemente prescrito y el abogado son acciones del plan.
    "Como la deuda está posiblemente prescrita, no la pagues: busca a un especialista o abogado que la revise.",
    # "Asesorías" es parte del nombre de un acreedor (agente/canal.py reconoce el tipo "asesorias").
    "Tu carga es alta. Asesorías y Cobranzas del Sur SpA te cobra intereses de más, así que conviene reclamar.",
    # "no reemplaza" suelto no es un descargo.
    "Repactar no reemplaza pagar tu cuota de este mes, así que sigue al día con Comercial Valle Sur.",
    # La asesoría gratuita de la Superir es contenido; además la frase trae un cobro de más.
    "La Superir ofrece asesoría gratuita para la renegociación, y Tienda Rubí te cobró $78.090 de más.",
])
def test_no_borra_contenido_del_plan(texto):
    assert limpiar_explicacion(texto) == texto
    assert not tiene_anuncio_o_descargo(texto)


@pytest.mark.parametrize("sucio, limpio", [
    ("La deuda con Banco Austral está posiblemente prescrita: no la pagues hasta que la revise un abogado, "
     "pero esto no es asesoría legal.",
     "La deuda con Banco Austral está posiblemente prescrita: no la pagues hasta que la revise un abogado."),
    ("Tienda Rubí te cobró $78.090 de más, aunque no te prometo recuperarlo.",
     "Tienda Rubí te cobró $78.090 de más."),
    # Descargo y contenido protegido sin una cláusula separable: la frase queda entera, no se pierde el monto.
    ("No te prometo recuperar los $78.090 de Tienda Rubí.", "No te prometo recuperar los $78.090 de Tienda Rubí."),
])
def test_con_contenido_protegido_solo_recorta_la_clausula(sucio, limpio):
    assert limpiar_explicacion(sucio) == limpio


def test_solo_borra_nunca_agrega_cifras():
    sucio = ("Te tuteo: Tienda Rubí te cobra $78.090 de más. Puedes proteger $95.181, pero no te prometo nada. "
             "No doy asesoría: consulta a un profesional.")
    limpio = limpiar_explicacion(sucio)
    assert cifras_texto(limpio) <= cifras_texto(sucio)
    assert cifras_texto(limpio) == {78_090, 95_181}
    assert "78.090" in limpio and "95.181" in limpio
    assert not tiene_anuncio_o_descargo(limpio)


def test_no_corta_frases_en_cifras_ni_articulos():
    texto = "Tienda Rubí te cobra $78.090 de más según el art. 37 de la Ley 19.496. Reclámalo."
    assert limpiar_explicacion(texto) == texto


def test_todo_descargo_queda_vacio():
    assert limpiar_explicacion("No soy abogado. Esto no es asesoría legal.") == ""
    assert limpiar_explicacion("") == "" and limpiar_explicacion(None) == ""  # type: ignore[arg-type]


def test_prompt_no_pide_anunciar_el_tuteo_ni_descargos():
    assert SISTEMA_EXPLICAR.startswith("Eres Quita")
    assert "te tuteo" in SISTEMA_EXPLICAR and "sin anunciarlo" in SISTEMA_EXPLICAR
    assert "no es asesoría" in SISTEMA_EXPLICAR and "posiblemente prescrita" in SISTEMA_EXPLICAR


def test_explicacion_en_vivo_sale_saneada_y_se_guarda_saneada(monkeypatch):
    p = _plan()
    revisados = []

    def chat(s, u, **k):
        if s.startswith("Eres Quita"):
            return {"explicacion": "Te tuteo: empieza por la primera opción. Ojo, no doy asesoría legal."}
        revisados.append(json.loads(u)["texto"])
        return {"aprobado": True, "motivos": []}
    monkeypatch.setattr(inkling, "chat_json", chat)
    monkeypatch.setattr(mistral, "chat_json", lambda *a, **k: pytest.fail("no debe llegar a Mistral"))
    assert explicar(p) == "Empieza por la primera opción."
    assert revisados == ["Empieza por la primera opción."]  # el revisor ve el texto final
    guardado = json.loads(next(opciones.CACHE_DIR.glob("*.json")).read_text(encoding="utf-8"))
    assert guardado["explicacion"] == "Empieza por la primera opción."


def test_explicacion_que_era_solo_descargo_queda_vacia(monkeypatch):
    monkeypatch.setattr(inkling, "chat_json", lambda *a, **k: {"explicacion": "No soy abogado ni doy asesoría."})
    monkeypatch.setattr(mistral, "chat_json", lambda *a, **k: None)
    assert explicar(_plan()) == ""


def test_cache_vieja_con_descargo_sale_saneada(monkeypatch):
    p = _plan()
    opciones.CACHE_DIR.mkdir(parents=True)
    (opciones.CACHE_DIR / f"{opciones.clave_cache(p)}.json").write_text(json.dumps(
        {"explicacion": "Hola, te explico en simple: empieza por la primera opción. Consulta a un profesional.",
         "modelo": "inkling", "revisado_por": ["reglas", "inkling"]}), encoding="utf-8")
    monkeypatch.setattr(inkling, "chat_json", lambda *a, **k: pytest.fail("debe salir de la caché"))
    assert explicar(p) == "Empieza por la primera opción."
    assert p.revisado_por == ["reglas", "inkling"]


def test_cache_del_repo_sin_anuncio_ni_descargo_y_sin_cifras_inventadas():
    """Todas las explicaciones commiteadas (incluida la de /empezar → "Usar un ejemplo") ya vienen limpias."""
    archivos = sorted(CACHE_REPO.glob("*.json"))
    assert archivos
    for f in archivos:
        texto = json.loads(f.read_text(encoding="utf-8"))["explicacion"]
        assert not tiene_anuncio_o_descargo(texto), f.name
    c = _mock()
    c.deudas = unir_dicom(c.deudas, _mock_dicom())
    h = diagnosticar(c.deudas, c.contactos, HOY)
    for ingreso, cuotas in ((900_000, 520_000), (900_000, 400_000), (None, None)):
        p = armar_plan(c.deudas, c.contactos, h, ingreso, cuotas, HOY)
        r = opciones._leer_cache(opciones.clave_cache(p), hechos_plan(p), CACHE_REPO)
        assert r and not chequeo_reglas(r["explicacion"], hechos_plan(p)), (ingreso, cuotas)


# PENDIENTE (6 dic, noche): los textos saneados aún no tienen mp3; en este árbol no hay ELEVENLABS_API_KEY para
# regenerarlos. Quien tenga la clave: correr el comando de abajo, commitear los mp3 nuevos y BORRAR este xfail.
@pytest.mark.xfail(reason="falta regenerar backend/cache/tts con ElevenLabs (python -m app.plan.escuchar)",
                   strict=False)
def test_explicaciones_revisadas_del_repo_tienen_su_audio():
    """"Escuchar mi plan" suena sin red solo si backend/cache/tts trae el mp3 del texto que se sirve (el saneado).
    Si cambia una explicación en caché: cd backend && .venv/bin/python -m app.plan.escuchar (con
    ELEVENLABS_API_KEY) y commitear los mp3 nuevos."""
    from app.plan.escuchar import CACHE_DIR as TTS, clave_audio, texto_para_voz

    faltan = []
    for f in sorted(CACHE_REPO.glob("*.json")):
        r = json.loads(f.read_text(encoding="utf-8"))
        texto = limpiar_explicacion(r.get("explicacion"))
        if texto and r.get("revisado_por") and not (TTS / f"{clave_audio(texto_para_voz(texto))}.mp3").is_file():
            faltan.append(f.stem)
    assert not faltan, f"sin audio en backend/cache/tts: {faltan}"
