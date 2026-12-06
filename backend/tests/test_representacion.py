"""C-17: la propuesta nunca dice "en representación de Demo"; va el nombre de la persona o una fórmula neutra."""
import pytest
from fastapi.testclient import TestClient

from app import limites
from app.agente.redactor import nombre_en_representacion
from app.main import app

PDF = b"%PDF-1.4\n% ejemplo\n"


@pytest.fixture
def client():
    with TestClient(app) as c:
        c.post("/api/demo/reiniciar")
        yield c


def _texto(client, **form):
    for lim in limites.TODOS:
        lim.reiniciar()
    cid = client.post("/api/casos/desde-ocr", data=form, files=[("informe", ("i.pdf", PDF, "application/pdf")),
                                                                 ("dicom", ("d.pdf", PDF, "application/pdf"))]).json()["id"]
    plan = client.post("/api/plan", json={"caso_id": cid, "ingreso_mensual_clp": 900_000,
                                          "cuotas_mensuales_clp": 520_000}).json()
    op = next(o for o in plan["opciones"] if o["accion"] == "repactar")
    r = client.post(f"/api/casos/{cid}/propuesta-repactacion",
                    json={"deuda_id": op["deuda_id"], "cuota_max_clp": op.get("cuota_max_clp")})
    assert r.status_code == 201, r.text
    doc = r.json()
    html = client.get(f"/api/casos/{cid}/documentos/{doc['id']}")
    assert html.status_code == 200, html.text
    return {**doc, "html": html.text}


@pytest.mark.parametrize("relleno", ["Demo", "Usuario Demo", "Test", "Cliente nuevo", "", None, "  demo. "])
def test_nombres_de_relleno_no_se_leen(relleno):
    assert nombre_en_representacion(relleno) == "su cliente"


def test_nombre_real_se_respeta():
    assert nombre_en_representacion("Camila") == "Camila"
    assert nombre_en_representacion("Camila I.") == "Camila I"


def test_propuesta_con_el_nombre_de_la_sesion(client):
    doc = _texto(client, nombre="Camila")
    assert "en representación de Camila." in doc["texto_corto"]
    assert "en representación de Camila," in doc["html"] and "en representación de Camila<" in doc["html"]
    p = doc["propuesta"]
    assert (p["monto_clp"], p["cuotas"], p["cuota_clp"]) == (189_900, 12, 15_825)


def test_propuesta_sin_nombre_no_dice_cliente_nuevo(client):
    doc = _texto(client)
    texto, html = doc["texto_corto"], doc["html"]
    assert "en representación de su cliente." in texto
    # La carta formal (HTML/PDF) tampoco: ni en el cuerpo ni en la firma.
    assert "Les escribimos en representación de su cliente," in html
    assert "en representación de su cliente<" in html
    assert "[nombre del cliente]" in html
    for relleno in ("Cliente nuevo", "Demo", "Test"):
        assert relleno not in texto and relleno not in html
