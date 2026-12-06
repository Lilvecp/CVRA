"""Inkling: plan en palabras simples y segundo revisor. Sin red: todo va con monkeypatch."""
from datetime import date

import httpx
import pytest
from fastapi.testclient import TestClient

from app.agente import mistral
from app.agente.reglas_adapter import _clp, diagnosticar
from app.llm import inkling, revisor
from app.llm.revisor import revisar_texto
from app.ocr.mistral_ocr import _mock, _mock_dicom, unir_dicom
from app.plan.opciones import armar_plan, explicar, hechos_plan

HOY = date(2026, 12, 5)
HECHOS = {"opciones": [{"titulo": "Banco X: te cobran $45.000 de más", "ahorro_estimado_clp": 45000}],
          "total_protegido_clp": 120000}


def _plan():
    c = _mock()
    c.deudas = unir_dicom(c.deudas, _mock_dicom())
    return armar_plan(c.deudas, c.contactos, diagnosticar(c.deudas, c.contactos, HOY), 900_000, 520_000, HOY)


@pytest.fixture
def sin_red(monkeypatch):
    def prohibido(*a, **k):
        raise AssertionError("no debe tocar la red")
    monkeypatch.setattr(httpx, "post", prohibido)
    monkeypatch.setattr(httpx.Client, "post", prohibido)


def test_sin_clave_no_llama_red(monkeypatch, sin_red):
    monkeypatch.setenv("DEFENSOR_MOCK", "0")
    monkeypatch.setenv("INKLING_API_KEY", "")
    assert inkling.chat_json("s", "u") is None


def test_parseo_robusto():
    assert inkling.parsear_json('```json\n{"a": 1}\n```') == {"a": 1}
    assert inkling.parsear_json('Claro: {"aprobado": true} listo') == {"aprobado": True}
    assert inkling.parsear_json(None) is None
    assert inkling.parsear_json([{"type": "text", "text": '{"b": 2}'}]) == {"b": 2}


def test_sin_clave_cae_a_mistral(monkeypatch):
    p = _plan()
    monkeypatch.setattr(inkling, "chat_json", lambda *a, **k: None)
    monkeypatch.setattr(mistral, "chat_json", lambda *a, **k: {"explicacion": "Tienes varias deudas. Empieza por la primera opción."})
    texto = explicar(p)
    assert texto.startswith("Tienes varias deudas")
    assert p.explicacion_modelo == "mistral"
    assert p.revisado_por == ["reglas"]


def test_sin_ningun_llm_queda_vacio(sin_red):
    p = _plan()  # conftest: DEFENSOR_MOCK=1, ni Inkling ni Mistral llaman
    assert explicar(p) == ""
    assert p.explicacion_modelo == "" and p.revisado_por == []


def test_cifra_inventada_rechazada(monkeypatch):
    monkeypatch.setattr(inkling, "chat_json", lambda *a, **k: pytest.fail("no debe consultar a Inkling"))
    r = revisar_texto("Te cobran $45.000 de más y te ahorras $999.999.", HECHOS)
    assert r["aprobado"] is False and r["revisor"] == "reglas"
    assert "$999.999" in r["motivos"][0]
    monkeypatch.setattr(inkling, "chat_json", lambda *a, **k: None)  # Inkling caído: aprueban las reglas
    assert revisar_texto("Te cobran $45.000 de más.", HECHOS)["aprobado"] is True


def test_prescrita_sola_rechazada():
    assert revisar_texto("Tu deuda con el banco está prescrita.", HECHOS)["aprobado"] is False
    assert revisar_texto("Tu deuda con el banco está posiblemente prescrita.", HECHOS)["aprobado"] is True


def test_promesa_dicom_rechazada():
    r = revisar_texto("Con Quita te vamos a borrar de DICOM.", HECHOS)
    assert r["aprobado"] is False and any("R12-borrar-dicom" in m for m in r["motivos"])
    assert revisar_texto("Vamos a eliminar tus deudas.", HECHOS)["aprobado"] is False


def test_inkling_aprueba(monkeypatch):
    monkeypatch.setattr(inkling, "chat_json", lambda *a, **k: {"aprobado": True, "motivos": []})
    r = revisar_texto("Te cobran $45.000 de más.", HECHOS)
    assert r == {"aprobado": True, "revisor": "inkling", "motivos": []}


def test_inkling_rechaza(monkeypatch):
    monkeypatch.setattr(inkling, "chat_json", lambda *a, **k: {"aprobado": False, "motivos": ["Cita una ley que no está"]})
    r = revisar_texto("Te cobran $45.000 de más según la Ley 99.999.", HECHOS)
    assert r["aprobado"] is False and r["revisor"] == "inkling" and r["motivos"] == ["Cita una ley que no está"]


def test_explicacion_de_inkling_revisada(monkeypatch):
    p = _plan()
    cifra = _clp(p.opciones[0].ahorro_estimado_clp)
    respuestas = iter([{"explicacion": f"Puedes proteger hasta {cifra}. Empieza por la primera opción."},
                       {"aprobado": True, "motivos": []}])
    monkeypatch.setattr(inkling, "chat_json", lambda *a, **k: next(respuestas))
    monkeypatch.setattr(mistral, "chat_json", lambda *a, **k: pytest.fail("no debe llegar a Mistral"))
    assert cifra in explicar(p)
    assert p.explicacion_modelo == "inkling" and p.revisado_por == ["reglas", "inkling"]
    assert hechos_plan(p)["opciones"]


def test_explicacion_rechazada_queda_resumen(monkeypatch):
    monkeypatch.setattr(inkling, "chat_json", lambda *a, **k: {"explicacion": "Tu deuda está prescrita y te borramos de DICOM."})
    from fastapi import FastAPI
    from app.plan.router import router
    app = FastAPI()
    app.include_router(router)
    r = TestClient(app).post("/api/plan", json={"explicar": True, "hoy": "2026-12-05"})
    assert r.status_code == 200
    j = r.json()
    assert j["explicacion"] == "" and j["explicacion_modelo"] == "" and j["revisado_por"] == []
    assert j["resumen"]


def test_promesa_de_marca_rechazada_sin_tocar_el_nombre_quita():
    assert revisar_texto("Te quitamos la deuda con el banco.", HECHOS)["aprobado"] is False
    assert revisar_texto("Vamos a limpiarte el DICOM esta semana.", HECHOS)["aprobado"] is False
    ok = revisar_texto("Quita revisó tu deuda: te cobran $45.000 de más y puedes pedir una rebaja negociada.", HECHOS)
    assert ok["aprobado"] is True, ok
