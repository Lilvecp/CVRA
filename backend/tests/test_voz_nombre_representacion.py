"""C-17 en la voz: sin nombre real (vacío, "Demo", "Cliente nuevo"...) el agente habla "en representación de
su cliente", nunca "de Demo". Sin red: caso del OCR simulado y variables armadas en local."""
from datetime import date

import pytest

from app.agente import orquestador
from app.ocr.mistral_ocr import _mock, _mock_dicom, unir_dicom
from app.voz.llamada import variables_dinamicas
from app.voz.prompt import PRIMER_MENSAJE

HOY = date(2026, 12, 6)


@pytest.fixture(autouse=True)
def _cache_redaccion_aislada(monkeypatch, tmp_path):
    from app.agente import redactor
    monkeypatch.setattr(redactor, "CACHE_DIR", tmp_path)
    monkeypatch.setattr(redactor, "CACHE_REDACCION_ARCHIVO", tmp_path / "redaccion.json")
    monkeypatch.setattr(redactor, "_CACHE_REDACCION", {})


@pytest.fixture
def caso():
    # El mismo caso que POST /api/agente/casos/demo: OCR simulado + DICOM simulado (deuda de etapa 1).
    ocr = _mock()
    ocr.deudas = unir_dicom(ocr.deudas, _mock_dicom())
    return orquestador.analizar(ocr, caso_id="cas_nombre", hoy=HOY)


def _primer_mensaje(variables: dict) -> str:
    texto = PRIMER_MENSAJE
    for k, v in variables.items():
        texto = texto.replace("{{" + k + "}}", str(v))
    return texto


@pytest.mark.parametrize("nombre", ["", "   ", "Demo", "demo.", "Cliente nuevo", "Usuario demo", "Persona Quita"])
def test_variables_sin_nombre_real_dicen_su_cliente(caso, nombre):
    caso.usuario.nombre = nombre
    v = variables_dinamicas(caso)
    assert v["nombre_usuario"] == "su cliente"
    saludo = _primer_mensaje(v)
    assert "en representación de su cliente." in saludo
    assert "Demo" not in saludo and "Cliente nuevo" not in saludo


def test_variables_con_nombre_real_lo_conservan(caso):
    caso.usuario.nombre = "María Pérez."
    v = variables_dinamicas(caso)
    assert v["nombre_usuario"] == "María Pérez"
    assert "en representación de María Pérez." in _primer_mensaje(v)


def test_motivo_r11_sin_nombre_real_dice_su_cliente(caso):
    caso.usuario.nombre = "Cliente nuevo"
    orquestador.fijar_cuota_max(caso, 20_000)
    r = orquestador.validar(caso, 189_900, 3)
    assert not r["ok"] and r["regla"] == "R11"
    assert "lo que su cliente puede pagar" in r["motivo"]
    assert "Cliente nuevo" not in r["motivo"]


def test_motivo_r11_con_nombre_real(caso):
    caso.usuario.nombre = "María Pérez"
    orquestador.fijar_cuota_max(caso, 20_000)
    r = orquestador.validar(caso, 189_900, 3)
    assert "lo que María Pérez puede pagar" in r["motivo"]


def test_saludo_avisa_que_es_ia_y_que_graba():
    # docs/dossier.md: el agente se identifica como asistente de IA mandatado y avisa que graba.
    assert "una asistente de IA" in PRIMER_MENSAJE
    assert "en representación de {{nombre_usuario}}" in PRIMER_MENSAJE
    assert "grabada" in PRIMER_MENSAJE
