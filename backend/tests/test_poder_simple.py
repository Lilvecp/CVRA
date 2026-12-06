"""Borrador de poder simple: facultades acotadas, sin reconocer la deuda ni renunciar a la prescripción."""
from datetime import date

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.agente import orquestador, redactor
from app.agente.router import router as agente_router
from app.ocr.mistral_ocr import _mock, _mock_dicom, unir_dicom

HOY = date(2026, 12, 6)


@pytest.fixture
def caso():
    ocr = _mock()
    ocr.deudas = unir_dicom(ocr.deudas, _mock_dicom())
    return orquestador.analizar(ocr, caso_id="cas_01", hoy=HOY, generar_documentos=False)


def _html(caso, **kw):
    doc = orquestador.poder_simple(caso, hoy=HOY, **kw)
    assert doc["tipo"] == "poder_simple" and doc in caso.documentos
    with open(doc["html"], encoding="utf-8") as f:
        return doc, f.read()


def test_poder_simple_cas_01_exclusiones(caso):
    doc, html = _html(caso)
    assert caso.usuario.nombre in html and caso.usuario.rut in html
    assert "[nombre del mandatario]" in html
    assert "Borrador. Revísalo con el abogado antes de firmar; algunos trámites piden firma ante notario." in html
    for e in redactor.EXCLUSIONES_PODER:
        assert e in html
    assert "Renunciar a la prescripción" in html and "Transigir" in html and "Percibir dinero" in html
    assert "reconoce la deuda" not in html.lower()
    d = caso.deuda(doc["deuda_id"])
    assert d.acreedor in html
    assert doc["deuda_id"] not in html  # ids internos nunca van a un tercero
    assert "art. 2116" not in html  # sin texto literal de Croma, sin norma


def test_poder_simple_deuda_posiblemente_prescrita_avisa(caso):
    prescrita = next(h["deuda_id"] for h in caso.hallazgos if h["regla"] in ("R01", "R06"))
    _, html = _html(caso, deuda_id=prescrita)
    assert "posiblemente prescrita" in html
    assert "reconoce la deuda" not in html.lower()
    # en una deuda posiblemente prescrita el poder no da facultades de negociar ni proponer repactaciones
    for f in redactor.FACULTADES_PODER_PRESCRITA:
        assert f in html
    assert "Proponer repactaciones" not in html and "Negociar con el acreedor" not in html


def test_poder_simple_deuda_no_prescrita_permite_negociar(caso):
    reglas = {}
    for h in caso.hallazgos:
        reglas.setdefault(h["deuda_id"], set()).add(h["regla"])
    sana = next(d.id for d in caso.deudas if not reglas.get(d.id, set()) & {"R01", "R01b", "R06"})
    _, html = _html(caso, deuda_id=sana)
    assert "Proponer repactaciones" in html and "aprobar por escrito" in html
    assert "posiblemente prescrita" not in html


def test_poder_simple_con_mandatario(caso):
    _, html = _html(caso, mandatario={"nombre": "Abogada Verificada", "rut": "11.111.111-1"})
    assert "Abogada Verificada" in html and "11.111.111-1" in html and "[nombre del mandatario]" not in html


def test_poder_simple_por_la_ruta_de_documentos():
    app = FastAPI()
    app.include_router(agente_router)
    c = TestClient(app)
    # id propio: en main, importar app.main conecta el puente y cas_01 pasa a leerse del store de Renato
    c.post("/api/agente/casos/demo", params={"caso_id": "cas_poder"})
    r = c.post("/api/agente/casos/cas_poder/poder-simple")
    assert r.status_code == 200, r.text
    doc = r.json()
    html = c.get(f"/api/agente/casos/cas_poder/documentos/{doc['id']}").text
    assert "Poder simple" in html and "Transigir" in html
    assert any(d["id"] == doc["id"] for d in c.get("/api/agente/casos/cas_poder").json()["documentos"])
    assert c.post("/api/agente/casos/cas_poder/poder-simple", params={"deuda_id": "no_existe"}).status_code == 404
