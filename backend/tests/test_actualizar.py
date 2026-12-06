"""Actualizar los informes de un caso (D98): sin perder el acuerdo ni empezar de cero."""
import pytest
from fastapi.testclient import TestClient

from app import actualizar
from app.main import app
from app.ocr.mistral_ocr import _mock

PDF = ("cmf.pdf", b"%PDF-1.4", "application/pdf")


@pytest.fixture
def client():
    with TestClient(app) as c:
        c.post("/api/demo/reiniciar")
        yield c


def _caso(client):
    cid = client.post("/api/casos/desde-ocr", files={"informe": PDF}).json()["id"]
    return cid, client.get(f"/api/casos/{cid}/completo").json()["deudas"]


def test_el_mismo_informe_actualiza_sin_duplicar_ni_cambiar_ids(client):
    cid, antes = _caso(client)
    r = client.post(f"/api/casos/{cid}/actualizar-informes", files={"informe": PDF})
    assert r.status_code == 200, r.text
    j = r.json()
    assert j["agregadas"] == [] and len(j["actualizadas"]) == len(antes) and j["ya_no_aparecen"] == []
    despues = client.get(f"/api/casos/{cid}/completo").json()["deudas"]
    assert [d["id"] for d in despues] == [d["id"] for d in antes]
    assert any(e["tipo"] == "informes_actualizados" for e in client.get(f"/api/casos/{cid}/timeline").json())


def test_informe_del_mes_siguiente_agrega_actualiza_y_avisa(client, monkeypatch):
    cid, antes = _caso(client)
    nuevo = _mock()
    pagada = nuevo.deudas.pop(0).acreedor
    nuevo.deudas[0].monto_capital_clp += 10_000
    extra = nuevo.deudas[0].model_copy(update={"id": "nueva", "acreedor": "Caja Ficticia", "rut_acreedor": "70.016.160-9"})
    nuevo.deudas.append(extra)
    monkeypatch.setattr(actualizar, "leer_caso", lambda *a: nuevo)
    j = client.post(f"/api/casos/{cid}/actualizar-informes", files={"informe": PDF}).json()
    assert j["agregadas"] == ["Caja Ficticia"] and pagada in j["ya_no_aparecen"]
    despues = {d["id"]: d for d in client.get(f"/api/casos/{cid}/completo").json()["deudas"]}
    assert len(despues) == len(antes) + 1  # la que ya no aparece no se borra
    subio = next(d for d in antes if d["acreedor"] == nuevo.deudas[0].acreedor)
    assert despues[subio["id"]]["monto_capital_clp"] == subio["monto_capital_clp"] + 10_000
    assert len(despues[subio["id"]]["contactos"]) >= len(subio["contactos"])  # no se pierden los de antes


def test_el_acuerdo_sigue_valido_despues_de_actualizar(client):
    cid, antes = _caso(client)
    client.post("/api/plan", json={"caso_id": cid, "ingreso_mensual_clp": 900_000, "cuotas_mensuales_clp": 520_000})
    client.post(f"/api/casos/{cid}/actualizar-informes", files={"informe": PDF})
    ids = {d["id"] for d in client.get(f"/api/casos/{cid}/completo").json()["deudas"]}
    assert {d["id"] for d in antes} <= ids


def test_errores(client):
    assert client.post("/api/casos/no_existe/actualizar-informes", files={"informe": PDF}).status_code == 404
    cid, _ = _caso(client)
    assert client.post(f"/api/casos/{cid}/actualizar-informes").status_code == 422
    assert client.post(f"/api/casos/{cid}/actualizar-informes",
                       files={"informe": ("x.pdf", b"no es pdf", "application/pdf")}).status_code == 415


def test_deuda_del_dicom_no_desaparece_con_un_informe_cmf(client):
    cid = client.post("/api/casos/desde-ocr", files={"informe": PDF, "dicom": ("dicom.pdf", b"%PDF-1.4", "application/pdf")}).json()["id"]
    deudas = client.get(f"/api/casos/{cid}/completo").json()["deudas"]
    solo_dicom = [d["acreedor"] for d in deudas if d["fuente"] and d["fuente"]["origen"] == "dicom"]
    assert solo_dicom
    j = client.post(f"/api/casos/{cid}/actualizar-informes", files={"informe": PDF}).json()
    assert not set(solo_dicom) & set(j["ya_no_aparecen"])


def test_el_dicom_no_pisa_una_deuda_de_la_cmf():
    from app.modelos import DeudaIn
    base = {"acreedor": "Banco Ejemplo", "rut_acreedor": "97.000.000-3", "tipo": "credito_consumo",
            "fecha_vencimiento": "2026-01-01"}
    cmf = DeudaIn(**base, monto_capital_clp=100, fuente={"archivo": "cmf.pdf", "origen": "cmf"})
    dic = DeudaIn(**base, monto_capital_clp=999, fuente={"archivo": "dicom.pdf", "origen": "dicom"})
    assert actualizar._de_dicom(dic) and not actualizar._de_dicom(cmf) and actualizar._clave(cmf) == actualizar._clave(dic)
