"""R09 con una deuda pactada en diciembre de 2026: la tasa vigente es la del certificado CMF N° 11/2026
(Diario Oficial 14-nov-2026, vigente hasta el 13-dic). El motor, el plan y el reclamo citan la tasa y
su fuente (D77). Cuando se publique el certificado de diciembre (~14-dic) se suma a config/tmc.json y
este test sigue valiendo para pactos del 1 al 13 de diciembre."""
import pytest
from fastapi.testclient import TestClient

from app.main import app

DEUDA_DICIEMBRE = {
    "acreedor": "Banco Ejemplo", "rut_acreedor": "97.000.000-3", "tipo": "credito_consumo",
    "monto_capital_clp": 1_000_000, "gastos_cobranza_cobrados_clp": 0,
    "fecha_vencimiento": "2026-12-02", "fecha_pacto": "2026-12-02",
    # 25,19 UF: tramo 2.a, TMC 41,12 %, corriente 31,85 % (certificado 11/2026)
    "tasa_interes_anual_pct": 63.70, "intereses_cobrados_clp": 637_000,
}


@pytest.fixture
def caso(monkeypatch):
    monkeypatch.setenv("FECHA_REFERENCIA", "2026-12-05")
    with TestClient(app) as c:
        c.post("/api/demo/reiniciar")
        cid = c.post("/api/casos", json={"usuario": {"rut": "12.345.678-5", "telefono": "+56900000000"},
                                         "deudas": [DEUDA_DICIEMBRE]}).json()["id"]
        c.post(f"/api/casos/{cid}/diagnostico")
        yield c, cid


def test_r09_de_diciembre_cita_el_certificado_vigente(caso):
    c, cid = caso
    [h] = [h for h in c.get(f"/api/casos/{cid}/completo").json()["hallazgos"] if h["regla"] == "R09"]
    assert "41,12" in h["texto"] and "certificado N° 11/2026" in h["texto"] and "31,85" in h["texto"]
    assert h["exceso_clp"] == 318_500


def test_el_plan_cita_la_tasa_y_su_fuente(caso):
    c, cid = caso
    plan = c.post("/api/plan", json={"caso_id": cid, "ingreso_mensual_clp": 1_500_000, "cuotas_mensuales_clp": 200_000}).json()
    [op] = [o for o in plan["opciones"] if o["accion"] == "reclamar_exceso" and "R09" in o["reglas"]]
    assert op["ahorro_estimado_clp"] == 318_500
    assert "41,12" in op["detalle"] and "11/2026" in op["detalle"]
    assert {"norma": "Ley 18.010", "art": "6"} in op["normas"]


def test_el_reclamo_cita_la_tasa_y_su_fuente(caso):
    c, cid = caso
    docs = c.post(f"/api/casos/{cid}/documentos").json()
    [reclamo] = [d for d in docs if d["tipo"] == "reclamo_sernac"]
    html = c.get(f"/api/casos/{cid}/documentos/{reclamo['id']}").text
    assert "41,12" in html and "11/2026" in html
