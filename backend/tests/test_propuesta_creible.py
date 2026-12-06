"""Propuesta creíble (D82): plazo defendible con su porqué, sin marcadores y con formato chileno."""
import pytest
from fastapi.testclient import TestClient

from app import limites
from app.agente.orquestador import CUOTAS_MAX_PROPUESTA, cuotas_sugeridas
from app.main import app

PDF = b"%PDF-1.4\n% ejemplo\n"


@pytest.fixture
def client():
    with TestClient(app) as c:
        c.post("/api/demo/reiniciar")
        yield c


def _propuesta(client, ingreso, cuotas):
    for lim in limites.TODOS:
        lim.reiniciar()
    cid = client.post("/api/casos/desde-ocr", files=[("informe", ("i.pdf", PDF, "application/pdf")),
                                                      ("dicom", ("d.pdf", PDF, "application/pdf"))]).json()["id"]
    plan = client.post("/api/plan", json={"caso_id": cid} | (
        {"ingreso_mensual_clp": ingreso, "cuotas_mensuales_clp": cuotas} if ingreso else {})).json()
    op = next(o for o in plan["opciones"] if o["accion"] == "repactar")
    r = client.post(f"/api/casos/{cid}/propuesta-repactacion",
                    json={"deuda_id": op["deuda_id"], "cuota_max_clp": op.get("cuota_max_clp")})
    assert r.status_code == 201, r.text
    return plan, r.json() | {"caso_id": cid}


def test_sin_espacio_propone_12_cuotas_y_lo_explica(client):
    plan, doc = _propuesta(client, 900_000, 520_000)
    p = doc["propuesta"]
    assert (p["monto_clp"], p["cuotas"], p["cuota_clp"]) == (189_900, 12, 15_825)
    assert "no queda espacio" in p["porque"] and "12 cuotas" in p["porque"]
    assert "57,8%" in plan["semaforo"]["texto"] and "57.8" not in plan["semaforo"]["texto"]


def test_con_espacio_el_menor_plazo_que_cabe(client):
    _, doc = _propuesta(client, 900_000, 400_000)
    p = doc["propuesta"]
    assert p["cuotas"] == 4 and p["cuota_clp"] <= 50_000 and "$50.000" in p["porque"]


def test_sin_datos_12_cuotas(client):
    _, doc = _propuesta(client, None, None)
    assert doc["propuesta"]["cuotas"] == 12 and "plazo habitual" in doc["propuesta"]["porque"]


def test_sin_marcadores_en_el_texto_ni_en_el_documento(client):
    _, doc = _propuesta(client, 900_000, 520_000)
    assert "[" not in doc["texto_corto"] and "por este mismo medio" in doc["texto_corto"]
    r = client.get(f"/api/casos/{doc['caso_id']}/documentos/{doc['id']}")
    assert r.status_code == 200 and "Propuesta" in r.text
    assert "[correo" not in r.text and "por este mismo medio" in r.text


def test_nunca_mas_de_24_cuotas():
    assert min(cuotas_sugeridas(1_000_000, 10_000), CUOTAS_MAX_PROPUESTA) == 24
