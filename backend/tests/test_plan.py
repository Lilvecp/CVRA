from datetime import date

import pytest
from fastapi.testclient import TestClient

from app.agente.reglas_adapter import diagnosticar
from app.ocr.mistral_ocr import _mock, _mock_dicom, unir_dicom
from app.plan.opciones import armar_plan, semaforo

HOY = date(2026, 12, 5)


@pytest.fixture(autouse=True)
def cache_aislada(monkeypatch, tmp_path):
    from app.plan import opciones
    monkeypatch.setattr(opciones, "CACHE_DIR", tmp_path / "explicaciones")
    monkeypatch.setattr(opciones, "CALENTAR_EN_FONDO", False)


def _caso():
    c = _mock()
    c.deudas = unir_dicom(c.deudas, _mock_dicom())
    return c.deudas, c.contactos, diagnosticar(c.deudas, c.contactos, HOY)


def test_semaforo_r10():
    assert semaforo(1_000_000, 250_000).nivel == "verde"
    assert semaforo(1_000_000, 400_000).nivel == "amarillo"
    assert semaforo(1_000_000, 600_000).nivel == "rojo"
    assert semaforo(None, None).nivel == "sin_datos"


def test_plan_demo_ordena_por_ahorro_y_cita_normas():
    deudas, contactos, hallazgos = _caso()
    p = armar_plan(deudas, contactos, hallazgos, 900_000, 520_000, HOY)
    assert p.semaforo.nivel == "rojo"
    acciones = {(o.deuda_id, o.accion) for o in p.opciones}
    assert ("deu_01", "no_pagar_derivar") in acciones          # pagaré posiblemente prescrito
    assert ("deu_04", "revisar_abogado") in acciones           # WhatsApp de reconocimiento (R01b)
    assert ("deu_04", "no_pagar_derivar") not in acciones      # con R01b no se promete la prescripción
    assert next(o for o in p.opciones if o.deuda_id == "deu_04").ahorro_estimado_clp is None
    assert ("deu_02", "reclamar_exceso") in acciones           # gastos de cobranza sobre el tope
    assert ("dic_02", "repactar") in acciones                  # mora de 63 días, sin cobrador
    ahorros = [o.ahorro_estimado_clp or 0 for o in p.opciones]
    assert ahorros == sorted(ahorros, reverse=True)
    assert all(o.normas for o in p.opciones if o.accion != "superir" or o.normas)
    assert [o.orden for o in p.opciones] == list(range(1, len(p.opciones) + 1))
    assert p.no_hacer[0].reglas == ["R01b"]                    # hay prescritas: no reconocer va primero


def test_plan_no_negocia_prescritas_ni_promete_borrar():
    deudas, contactos, hallazgos = _caso()
    p = armar_plan(deudas, contactos, hallazgos, 900_000, 520_000, HOY)
    assert not any(o.deuda_id == "deu_01" and o.accion == "repactar" for o in p.opciones)
    texto = p.model_dump_json().lower()
    for prohibido in ("te quitamos", "borramos tu", "eliminamos tu", "te borramos"):
        assert prohibido not in texto


def test_endpoint_plan_demo():
    from dev_andy import app
    r = TestClient(app).post("/api/plan", json={"ingreso_mensual_clp": 900000, "cuotas_mensuales_clp": 520000,
                                                "hoy": "2026-12-05"})
    assert r.status_code == 200
    j = r.json()
    assert j["semaforo"]["nivel"] == "rojo" and j["opciones"] and j["resumen"]


def test_repactar_trae_cuota_que_cabe():
    from app.plan.opciones import cuota_que_cabe
    assert cuota_que_cabe(900_000, 520_000, 189_900) == 15_825         # sin espacio: capital / 12 (D82)
    assert cuota_que_cabe(900_000, 400_000, 189_900) == 50_000         # espacio hasta el 50%
    assert cuota_que_cabe(None, None, 189_900) is None
    deudas, contactos, hallazgos = _caso()
    p = armar_plan(deudas, contactos, hallazgos, 900_000, 400_000, HOY)
    assert next(o for o in p.opciones if o.accion == "repactar").cuota_max_clp == 50_000


def test_total_protegido_no_cuenta_lo_prescrito():
    deudas, contactos, hallazgos = _caso()
    p = armar_plan(deudas, contactos, hallazgos, 900_000, 520_000, HOY)
    opcion = next(o for o in p.opciones if o.accion == "no_pagar_derivar")
    assert opcion.ahorro_estimado_clp is None
    assert opcion.monto_a_revisar_clp == 850_000
    assert "$945.181" not in p.resumen
    assert p.total_posiblemente_prescrito_clp == 850_000          # Banco Austral
    assert p.total_protegido_clp == 78_090 + 17_091                # exceso Tienda Rubí + gastos evitados Valle Sur


def test_plan_con_caso_fija_cuota_para_la_voz():
    from app.agente import casos
    from dev_andy import app
    c = TestClient(app)
    # Id propio: "cas_01" choca con el store de Renato cuando otro test ya montó el puente (app.main).
    caso_id = c.post("/api/agente/casos/demo", params={"caso_id": "cas_plan_voz"}).json()["id"]
    r = c.post("/api/plan", json={"caso_id": caso_id, "ingreso_mensual_clp": 900000, "cuotas_mensuales_clp": 400000})
    assert r.status_code == 200
    assert casos.obtener(caso_id).cuota_max_clp == 50_000


def test_endpoint_plan_responde_rapido_con_y_sin_explicar(monkeypatch):
    """Semáforo y opciones al tiro; la explicación nunca pasa del presupuesto aunque Inkling se cuelgue."""
    import time
    from app.llm import inkling
    from app.plan import opciones
    from dev_andy import app

    def colgado(*a, deadline=None, **k):
        time.sleep(max(0.0, (deadline or time.monotonic() + 5) - time.monotonic()))
        return None
    monkeypatch.setattr(inkling, "chat_json", colgado)
    monkeypatch.setattr(opciones, "PRESUPUESTO_S", 0.5)
    c = TestClient(app)
    cuerpo = {"ingreso_mensual_clp": 900000, "cuotas_mensuales_clp": 520000, "hoy": "2026-12-05"}
    t = time.monotonic()
    assert c.post("/api/plan", json=cuerpo).json()["semaforo"]["nivel"] == "rojo"
    assert time.monotonic() - t < 0.5
    t = time.monotonic()
    j = c.post("/api/plan", json={**cuerpo, "explicar": True}).json()
    assert time.monotonic() - t < 1.0
    assert j["explicacion"] == "" and j["explicacion_modelo"] == "" and j["opciones"] and j["resumen"]


def test_tarifa_gratis_si_califica_superir(monkeypatch):
    from app.plan import opciones
    monkeypatch.setattr(opciones, "TARIFA_SOCIAL", True)
    deudas, contactos, hallazgos = _caso()
    p = armar_plan(deudas, contactos, hallazgos, 900_000, 520_000, HOY)
    sup = next(o for o in p.opciones if o.accion == "superir")
    assert p.tarifa.gratis and "Superir" in p.tarifa.motivo
    assert [n.art for n in sup.normas] == ["260"] and [n.art for n in sup.normas_ruta] == ["255", "57"]
    assert "posiblemente prescrita" in sup.ruta      # avisa antes de declarar una deuda que puede estar prescrita


def test_tarifa_apagada_por_defecto():
    deudas, contactos, hallazgos = _caso()
    assert not armar_plan(deudas, contactos, hallazgos, 900_000, 520_000, HOY).tarifa.gratis


def test_tarifa_normal_sin_superir():
    deudas, contactos, hallazgos = _caso()
    p = armar_plan(deudas[:1], contactos, hallazgos, 1_000_000, 200_000, HOY)
    assert not any(o.accion == "superir" for o in p.opciones)
    assert not p.tarifa.gratis


def test_explicacion_revisada_queda_en_la_linea_de_tiempo(monkeypatch):
    """C-11: si la explicación pasa el revisor, el caso registra quién la aprobó, una sola vez."""
    from app.eventos.store import store
    from app.main import app
    from app.plan import router as plan_router

    def explicar_falso(p, presupuesto=None):
        p.explicacion_modelo, p.revisado_por = "inkling", ["reglas", "inkling"]
        return "Te cobran de más en una deuda."
    monkeypatch.setattr(plan_router, "explicar", explicar_falso)
    with TestClient(app) as c:
        c.post("/api/demo/reiniciar")
        cuerpo = {"caso_id": "cas_01", "ingreso_mensual_clp": 900000, "cuotas_mensuales_clp": 520000, "explicar": True}
        assert c.post("/api/plan", json=cuerpo).json()["revisado_por"] == ["reglas", "inkling"]
        c.post("/api/plan", json=cuerpo)
        revisados = [e for e in store.timeline(store.caso("cas_01")) if e.tipo == "texto_revisado"]
    assert len(revisados) == 1
    assert revisados[0].payload == {"texto": "explicacion_plan", "revisado_por": ["reglas", "inkling"], "modelo": "inkling"}
