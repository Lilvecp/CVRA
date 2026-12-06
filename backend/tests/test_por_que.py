"""Botón "¿Por qué?" con Croma (D76)."""
import pytest
from fastapi.testclient import TestClient

from app.croma.cliente import Cita
from app.main import app
from app.plan import por_que

PDF = ("cmf.pdf", b"%PDF-1.4", "application/pdf")


@pytest.fixture
def client():
    por_que._CACHE.clear()
    with TestClient(app) as c:
        c.post("/api/demo/reiniciar")
        yield c


def test_toda_norma_que_cita_el_plan_tiene_su_por_que(client):
    caso = client.post("/api/casos/desde-ocr", files={"informe": PDF, "dicom": ("d.pdf", b"%PDF-1.4", "application/pdf")}).json()
    citadas = set()
    for cid in ("cas_01", caso["id"]):
        for ingreso, cuotas in ((900_000, 400_000), (2_000_000, 100_000), (500_000, 480_000)):
            plan = client.post("/api/plan", json={"caso_id": cid, "ingreso_mensual_clp": ingreso,
                                                  "cuotas_mensuales_clp": cuotas, "lo_llaman": True}).json()
            for o in plan["opciones"] + plan["no_hacer"]:
                citadas |= {(n["norma"], n["art"]) for n in o["normas"] + o.get("normas_ruta", [])}
    assert citadas
    # El front también vuelve clicables las normas de la ruta superir: tienen que estar aunque ningún caso la arme.
    from app.plan.opciones import NORMAS_RUTA_SUPERIR
    citadas |= {(n.norma, n.art) for n in NORMAS_RUTA_SUPERIR}
    for norma, art in citadas:
        r = client.get("/api/plan/por-que", params={"norma": norma, "art": art})
        assert r.status_code == 200, (norma, art, r.text)
        assert r.json()["texto"]


def test_mismo_articulo_con_otro_formato():
    assert por_que.clave("Ley 18.092", "98 y 100") == por_que.clave("ley 18092", "98")
    assert por_que.clave("Ley 19496", "37 (Ley 21320)") == por_que.clave("Ley 19.496", "37")


def test_articulo_que_no_cita_quita(client):
    r = client.get("/api/plan/por-que", params={"norma": "Código Penal", "art": "1"})
    assert r.status_code == 404


def test_sin_texto_en_croma_se_dice_y_se_guarda_en_memoria(client, monkeypatch):
    llamadas = []

    def citar(norma, articulo, tema="", largo=2000):
        llamadas.append((norma, articulo))
        return Cita(norma=norma, articulo=articulo, texto=f"Art. {articulo} de {norma}. Texto no disponible en Croma.",
                    fuente="Referencia (sin texto en Croma)", fecha_consulta="05-12-2026")

    monkeypatch.setattr(por_que, "citar_ley", citar)
    for _ in range(3):
        r = client.get("/api/plan/por-que", params={"norma": "Código Civil", "art": "2518"}).json()
    assert r["disponible"] is False and "no disponible" in r["texto"]
    assert llamadas == [("Código Civil", "2518")]


def test_si_croma_falla_no_se_vuelve_a_pedir_durante_un_minuto(client, monkeypatch):
    import httpx

    llamadas = []

    def citar(norma, articulo, tema="", largo=2000):
        llamadas.append(norma)
        raise httpx.ConnectError("sin red")

    monkeypatch.setattr(por_que, "citar_ley", citar)
    por_que._FALLAS.clear()
    for _ in range(3):
        assert client.get("/api/plan/por-que", params={"norma": "Ley 19.496", "art": "37"}).status_code == 502
    assert len(llamadas) == 1
    por_que._FALLAS.clear()


def test_por_que_pide_el_articulo_completo(monkeypatch):
    """El "¿Por qué?" muestra el inciso que aplica (art. 37: gastos de cobranza, ~6.900 letras): no se corta en 2.000."""
    from app.croma.cliente import LARGO_CITA, LARGO_POR_QUE, Cita
    from app.plan import por_que

    pedido = {}

    def citar(norma, articulo, tema="", largo=LARGO_CITA):
        pedido["largo"] = largo
        return Cita(norma=norma, articulo=articulo, texto="x" * 50, fuente="LeyChile vía Croma", fecha_consulta="2026-12-06")

    monkeypatch.setattr(por_que, "citar_ley", citar)
    por_que.por_que("Ley 19.496", "37")
    assert pedido["largo"] == LARGO_POR_QUE > LARGO_CITA
