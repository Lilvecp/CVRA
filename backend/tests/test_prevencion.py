"""Prevención: el semáforo verde también sirve (D85)."""
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.plan import prevencion as pv
from app.plan.opciones import prevencion, semaforo


@pytest.fixture
def client():
    with TestClient(app) as c:
        c.post("/api/demo/reiniciar")
        yield c


def test_margen_hasta_el_amarillo():
    p = prevencion(1_000_000, 150_000, semaforo(1_000_000, 150_000))
    assert semaforo(1_000_000, 150_000 + p.margen_cuota_clp).nivel == "verde"
    assert semaforo(1_000_000, 150_000 + p.margen_cuota_clp + 1).nivel == "amarillo"
    assert "20 días" in p.si_te_atrasas and {"norma": "Ley 19.496", "art": "37"} in [n.model_dump() for n in p.normas]


def test_sin_verde_no_hay_prevencion():
    assert prevencion(1_000_000, 400_000, semaforo(1_000_000, 400_000)) is None
    assert prevencion(None, None, semaforo(None, None)) is None


def test_el_plan_trae_prevencion_solo_en_verde(client):
    verde = client.post("/api/plan", json={"caso_id": "cas_01", "ingreso_mensual_clp": 1_000_000,
                                           "cuotas_mensuales_clp": 150_000}).json()
    rojo = client.post("/api/plan", json={"caso_id": "cas_01", "ingreso_mensual_clp": 900_000,
                                          "cuotas_mensuales_clp": 520_000}).json()
    assert verde["prevencion"]["margen_cuota_clp"] > 0 and rojo["prevencion"] is None


def test_tasa_implicita_sobre_la_maxima(client):
    r = client.post("/api/prevencion/simular-credito", json={
        "monto_clp": 1_000_000, "cuotas": 12, "valor_cuota_clp": 110_000, "fecha": "2026-12-06",
        "ingreso_mensual_clp": 1_000_000, "cuotas_mensuales_clp": 150_000}).json()
    assert r["costo_total_clp"] == 1_320_000 and r["intereses_y_costos_clp"] == 320_000
    assert r["supera_tmc"] is True and r["tasa_maxima"]["tmc_anual_pct"] == 41.12
    assert "N° 11/2026" in r["texto"] and "art. 6 de la Ley 18.010" in r["texto"]
    assert r["semaforo_despues"]["carga_pct"] == 26.0


def test_con_cae_bajo_la_maxima(client):
    r = client.post("/api/prevencion/simular-credito", json={
        "monto_clp": 1_000_000, "cuotas": 24, "cae_pct": 28.5, "fecha": "2026-12-06"}).json()
    assert r["supera_tmc"] is False and r["texto"].count("La CAE es 28,50%") == 1


def test_cuota_y_tasa_son_inversas():
    cuota = pv.cuota_frances(1_000_000, 0.03, 18)
    assert abs(pv.tasa_mensual_implicita(1_000_000, cuota, 18) - 0.03) < 1e-4
    assert pv.tasa_mensual_implicita(1_000_000, 50_000, 20) == 0.0  # sin interés


def test_pide_cuota_o_cae(client):
    assert client.post("/api/prevencion/simular-credito", json={"monto_clp": 500_000, "cuotas": 6}).status_code == 422


def test_sin_tabla_para_la_fecha_no_inventa(client):
    r = client.post("/api/prevencion/simular-credito", json={
        "monto_clp": 1_000_000, "cuotas": 12, "valor_cuota_clp": 100_000, "fecha": "2031-01-01"}).json()
    assert r["tasa_maxima"] is None and r["supera_tmc"] is None and "revísala en la CMF" in r["texto"]


def test_trae_el_promedio_del_mercado_del_banco_central(client):
    r = client.post("/api/prevencion/simular-credito", json={
        "monto_clp": 1_000_000, "cuotas": 12, "valor_cuota_clp": 110_000, "fecha": "2026-12-06"}).json()
    prom = r["promedio_mercado"]
    assert prom["serie"] == "F022.CONCUOT.TIP.Z.NO.Z.M" and prom["mes"] == "2026-10" and prom["pct"] == 14.43
    assert "14,43% anual en octubre de 2026 (Banco Central)" in r["texto"] and "sobre ese promedio" in r["texto"]


def test_el_promedio_es_el_ultimo_mes_publicado_hasta_la_fecha():
    assert pv.promedio_mercado(pv.date(2024, 3, 10)).mes == "2024-03"
    assert pv.promedio_mercado(pv.date(2023, 1, 1)) is None  # antes de la primera serie guardada
    assert pv.promedio_mercado(pv.date(2026, 12, 6), serie="NO.EXISTE") is None


def test_bajo_el_promedio_lo_dice(client):
    r = client.post("/api/prevencion/simular-credito", json={
        "monto_clp": 1_000_000, "cuotas": 24, "cae_pct": 10.0, "fecha": "2026-12-06"}).json()
    assert "bajo ese promedio" in r["texto"]


def test_simular_con_ingreso_y_sin_cuotas_actuales_no_falla(client):
    """El ingreso sin cuotas_mensuales_clp daba 500 al armar "Tu carga pasaría de…": hoy cuenta como 0."""
    r = client.post("/api/prevencion/simular-credito",
                    json={"monto_clp": 1_000_000, "cuotas": 24, "cae_pct": 35, "ingreso_mensual_clp": 900_000})
    assert r.status_code == 200
    d = r.json()
    assert d["semaforo_antes"]["carga_pct"] == 0
    assert "Tu carga pasaría de 0% a" in d["texto"]
