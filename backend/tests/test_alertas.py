"""Alertas con fecha y norma (D83)."""
import re

import pytest
from fastapi.testclient import TestClient

from app.main import app

USUARIO = {"rut": "12.345.678-5", "telefono": "+56900000000"}
BASE = {"acreedor": "Banco Ejemplo", "rut_acreedor": "97.000.000-3", "tipo": "credito_consumo",
        "monto_capital_clp": 1_000_000}


@pytest.fixture
def client():
    with TestClient(app) as c:
        c.post("/api/demo/reiniciar")
        yield c


def _caso(client, *deudas):
    cid = client.post("/api/casos", json={"usuario": USUARIO, "deudas": list(deudas)}).json()["id"]
    client.post(f"/api/casos/{cid}/diagnostico")
    return cid


def _alertas(client, cid, hoy="2026-12-06"):
    r = client.get(f"/api/casos/{cid}/alertas", params={"hoy": hoy})
    assert r.status_code == 200, r.text
    return {a["tipo"]: a for a in r.json()["alertas"]}


def test_demanda_notificada_es_urgente_y_no_inventa_dias(client):
    cid = _caso(client, BASE | {"fecha_vencimiento": "2026-06-01", "demanda_notificada": True,
                                "fecha_demanda_notificada": "2026-12-04"})
    a = _alertas(client, cid)["demanda_notificada"]
    assert a["nivel"] == "urgente" and a["fecha"] is None
    assert "04-12-2026" in a["texto"] and "art. 459" in a["texto"]
    assert a["norma"] == a["norma"] | {"norma": "Código de Procedimiento Civil", "art": "459"}
    assert "pocos días hábiles" in a["texto"] and not re.search(r"\d+ días", a["texto"])


def test_cerca_de_los_90_dias_con_fecha_limite(client):
    cid = _caso(client, BASE | {"fecha_vencimiento": "2026-09-27"})  # 70 días al 6 dic
    a = _alertas(client, cid)["mora_90"]
    assert a["fecha"] == "2026-12-26" and "70 días" in a["texto"] and "26-12-2026" in a["texto"]
    assert (a["norma"]["norma"], a["norma"]["art"]) == ("Ley 19.496", "37")
    assert "mora_90" not in _alertas(client, cid, hoy="2026-10-20")  # 23 días: todavía no


def test_con_acuerdo_y_pago_no_avisa_los_90_dias(client):
    """Ya repactó: /listo y /alertas no deben seguir diciendo "te acercas a los 90 días · Ver cómo repactar"."""
    cid = _caso(client, BASE | {"fecha_vencimiento": "2026-09-27"})  # 70 días al 6 dic
    assert "mora_90" in _alertas(client, cid)
    deuda = client.get(f"/api/casos/{cid}/completo").json()["deudas"][0]["id"]
    a = client.post(f"/api/casos/{cid}/acuerdos", json={"deuda_id": deuda, "monto_clp": 500_000, "cuotas": 5})
    assert a.status_code == 201, a.text
    assert "mora_90" not in _alertas(client, cid)
    p = client.post(f"/api/casos/{cid}/pagos", json={"acuerdo_id": a.json()["id"], "beneficiario_rut": "97.000.000-3"})
    client.post(f"/api/casos/{cid}/pagos/{p.json()['id']}/simular-confirmacion")
    assert "mora_90" not in _alertas(client, cid)


def test_cobranza_abusiva_con_fecha_chilena_y_frase_clara(client):
    """Antes: "Hubo 4 llamadas o visitas en la semana del 2026-11-23; el máximo es 1. Y un contacto más." """
    a = _alertas(client, "cas_01")["cobranza_abusiva"]
    assert not re.search(r"\d{4}-\d{2}-\d{2}", a["texto"])
    assert re.search(r"semana del 30 nov( 2026)?; la ley permite 1 por semana\.", a["texto"])
    assert re.search(r"Además, contacto por llamada el martes 1 dic( 2026)? a las 21:30", a["texto"])
    assert "Y un contacto más" not in a["texto"]
    # con tres o más infracciones se dice cuántas más, no "contactos"
    llamadas = [{"fecha_hora": f"2026-11-{d}T{h}:00", "medio": "llamada", "fuente": "relato"}
                for d, h in (("23", "10:00"), ("24", "21:30"), ("25", "22:00"), ("26", "11:00"))]
    cid = _caso(client, BASE | {"fecha_vencimiento": "2026-06-01", "contactos": llamadas})
    t = _alertas(client, cid)["cobranza_abusiva"]["texto"]
    assert t.startswith("Hubo 4 llamadas o visitas en la semana del 23 nov")
    assert t.endswith("Además, hay 2 infracciones más de horario o frecuencia con este acreedor.")


def test_tasa_maxima_usa_el_texto_del_motor(client):
    cid = _caso(client, BASE | {"fecha_vencimiento": "2026-12-02", "fecha_pacto": "2026-12-02",
                                "tasa_interes_anual_pct": 63.70, "intereses_cobrados_clp": 637_000})
    a = _alertas(client, cid)["tasa_maxima"]
    assert "$318.500" in a["titulo"] and "11/2026" in a["texto"]


def test_caso_demo_no_reconocer_cobranza_y_recordatorio(client):
    alertas = _alertas(client, "cas_01")
    assert {"no_reconocer", "cobranza_abusiva", "informe_mensual"} <= alertas.keys()
    assert "posiblemente prescrita" in alertas["no_reconocer"]["texto"].lower()
    assert alertas["informe_mensual"]["nivel"] == "aviso" and alertas["informe_mensual"]["fecha"]


def test_cada_alerta_queda_una_sola_vez_en_la_timeline(client):
    for _ in range(2):
        assert client.get("/api/casos/cas_01/alertas").status_code == 200
    eventos = [e for e in client.get("/api/casos/cas_01/timeline").json() if e["tipo"] == "alerta_emitida"]
    ids = [e["payload"]["alerta"] for e in eventos]
    assert ids and len(ids) == len(set(ids))


def test_caso_inexistente_404(client):
    assert client.get("/api/casos/cas_no_existe/alertas").status_code == 404


def test_fecha_simulada_no_deja_eventos(client):
    for dia in ("2027-01-10", "2027-02-10", "2027-03-10"):
        _alertas(client, "cas_01", hoy=dia)
    assert not [e for e in client.get("/api/casos/cas_01/timeline").json() if e["tipo"] == "alerta_emitida"]


def test_sin_modo_demo_se_ignora_la_fecha_del_cliente(client, monkeypatch):
    import app.main as m
    monkeypatch.setattr(m, "MODO_DEMO", False)
    monkeypatch.setattr(m, "API_KEY", "k")
    r = client.get("/api/casos/cas_01/alertas", params={"hoy": "2030-01-01"}, headers={"X-Api-Key": "k"})
    assert r.status_code == 200 and r.json()["hoy"] != "2030-01-01"
