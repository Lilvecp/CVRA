"""Transparencia del crédito (D97): tabla de desarrollo, CAE, costo total y la contraoferta."""
from datetime import date

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.plan.prevencion import SimulacionIn, simular, tabla_desarrollo
from app.plan.transparencia import ContraofertaIn, PropuestaRef, comparar, ficha

HOY = date(2026, 12, 6)
USUARIO = {"rut": "12.345.678-5", "telefono": "+56900000000", "nombre": "Persona Real"}
VIGENTE = {"acreedor": "Banco Ejemplo", "rut_acreedor": "97.000.000-3", "tipo": "credito_consumo",
           "monto_capital_clp": 189_900, "fecha_vencimiento": "2026-10-01"}


@pytest.fixture
def client():
    with TestClient(app) as c:
        c.post("/api/demo/reiniciar")
        yield c


@pytest.mark.parametrize("monto,tasa,n,costos", [(500_000, 0.025, 36, 4000), (189_900, 0.0, 12, 0), (1_000, 0.03, 7, 0)])
def test_la_tabla_paga_exacto_el_capital(monto, tasa, n, costos):
    t = tabla_desarrollo(monto, tasa, n, costos, HOY)
    assert len(t) == n and sum(f.capital_clp for f in t) == monto and t[-1].saldo_final_clp == 0
    assert all(f.cuota_clp == f.interes_clp + f.capital_clp + f.costos_clp for f in t)
    assert all(a.saldo_final_clp == b.saldo_inicial_clp for a, b in zip(t, t[1:]))
    assert t[0].fecha == date(2027, 1, 6)


def test_sistema_frances_al_comienzo_casi_todo_es_interes():
    t = tabla_desarrollo(500_000, 0.025, 36, 4000)
    assert (t[0].interes_clp, t[0].capital_clp, t[0].cuota_clp) == (12_500, 8_726, 25_226)
    assert t[17].saldo_final_clp > 250_000  # a mitad de plazo se debe más de la mitad


def test_la_cae_incluye_seguros_y_la_tasa_no():
    f = ficha(500_000, 36, 25_226, 4000, HOY)
    assert f.tasa_mensual_pct == 2.5 and f.tasa_anual_pct == 30.0
    assert 43 < f.cae_pct < 45
    assert f.costos_clp == 144_000 and f.costo_total_clp == 908_136
    assert f.intereses_clp + f.costos_clp == f.sobre_capital_clp


def test_el_simulador_trae_la_tabla():
    s = simular(SimulacionIn(monto_clp=500_000, cuotas=36, valor_cuota_clp=21_226), HOY)
    assert len(s.tabla) == 36 and sum(f.capital_clp for f in s.tabla) == 500_000


def _oferta(cuotas, cuota, costos=0):
    return ContraofertaIn(deuda_id="x", cuotas=cuotas, valor_cuota_clp=cuota, costos_mensuales_clp=costos,
                          propuesta=PropuestaRef(cuotas=12, cuota_clp=15_825))


def test_menos_cuota_mas_plazo_paga_mas():
    c = comparar(189_900, _oferta(24, 11_000, 1500), HOY, False, 15_825)
    assert c.veredicto == "revisa" and c.pagas_de_mas_vs_propuesta_clp == 74_100
    assert any("12 meses más" in m for m in c.motivos) and any("CAE" in m for m in c.motivos)
    assert all(f.cuota_clp == 11_000 for f in c.oferta.tabla[:-1])  # la cuota ofrecida, no una recalculada
    assert sum(f.capital_clp for f in c.oferta.tabla) == 189_900


def test_interes_sobre_la_tmc_no_se_firma():
    c = comparar(189_900, _oferta(12, 22_000), HOY, False, None)
    assert c.oferta.supera_tmc and c.veredicto == "no_firmes"
    assert any("tasa máxima convencional" in m for m in c.motivos)


def test_cuota_que_no_cabe_no_se_firma():
    c = comparar(189_900, _oferta(6, 31_650), HOY, False, 15_825)
    assert c.veredicto == "no_firmes" and any("no cabe" in m for m in c.motivos)


def test_la_propuesta_de_quita_conviene_y_el_descuento_tambien():
    assert comparar(189_900, _oferta(12, 15_825), HOY, False, 15_825).veredicto == "conviene"
    c = comparar(189_900, _oferta(10, 15_000), HOY, False, 15_825)
    assert c.veredicto == "conviene" and "te perdonan $39.900" in c.motivos[0]
    assert sum(f.capital_clp for f in c.oferta.tabla) == 150_000


def test_deuda_prescrita_no_se_negocia():
    assert comparar(189_900, _oferta(12, 15_825), HOY, True, None).veredicto == "no_negocies"


def test_endpoint_compara_contra_lo_que_se_debe(client):
    cid = client.post("/api/casos", json={"usuario": USUARIO, "deudas": [VIGENTE]}).json()["id"]
    client.post(f"/api/casos/{cid}/diagnostico")
    deuda = client.get(f"/api/casos/{cid}/completo").json()["deudas"][0]["id"]
    r = client.post(f"/api/casos/{cid}/ofertas/comparar",
                    json={"deuda_id": deuda, "cuotas": 24, "valor_cuota_clp": 11_000, "costos_mensuales_clp": 1500,
                          "propuesta": {"cuotas": 12, "cuota_clp": 15_825}})
    assert r.status_code == 200, r.text
    j = r.json()
    assert j["debes_clp"] == 189_900 and j["veredicto"] == "revisa" and len(j["oferta"]["tabla"]) == 24
    assert not any(e["tipo"] == "oferta_validada" for e in client.get(f"/api/casos/{cid}/timeline").json())


def test_endpoint_errores(client):
    assert client.post("/api/casos/cas_01/ofertas/comparar",
                       json={"deuda_id": "no_existe", "cuotas": 12, "valor_cuota_clp": 10_000}).status_code == 404
    deuda = client.get("/api/casos/cas_01/completo").json()["deudas"][0]["id"]
    assert client.post("/api/casos/cas_01/ofertas/comparar",
                       json={"deuda_id": deuda, "cuotas": 12, "valor_cuota_clp": 1000,
                             "costos_mensuales_clp": 1000}).status_code == 422
