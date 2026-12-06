"""Derivar a un abogado: cuándo y a quién (D84)."""
import pytest
from fastapi.testclient import TestClient

from app import derivar, limites
from app.main import app

USUARIO = {"rut": "12.345.678-5", "telefono": "+56900000000", "nombre": "Persona Real"}
BASE = {"acreedor": "Banco Ejemplo", "rut_acreedor": "97.000.000-3", "tipo": "credito_consumo",
        "monto_capital_clp": 1_000_000}
PDF = b"%PDF-1.4\n% ejemplo\n"


@pytest.fixture
def client():
    with TestClient(app) as c:
        c.post("/api/demo/reiniciar")
        yield c


def _caso(client, *deudas):
    cid = client.post("/api/casos", json={"usuario": USUARIO, "deudas": list(deudas)}).json()["id"]
    client.post(f"/api/casos/{cid}/diagnostico")
    return cid


def test_sin_consentimiento_no_queda_derivado(client):
    r = client.post("/api/casos/cas_01/derivar").json()
    assert r["derivado"] is True and r["registrado"] is False and r["opciones"]
    assert not next(f for f in client.get("/api/estudio/casos").json() if f["caso_id"] == "cas_01")["derivado"]
    assert not any(e["tipo"] == "caso_derivado" for e in client.get("/api/casos/cas_01/timeline").json())


def test_prescrita_se_deriva_con_ficha_y_opciones(client):
    r = client.post("/api/casos/cas_01/derivar", json={"acepta": True}).json()
    assert r["derivado"] is True and r["registrado"] is True
    assert "prescripcion" in {m["tipo"] for m in r["motivos"]}
    assert r["ficha"]["deudas"] and all(", art. " in h["norma"] for h in r["ficha"]["hallazgos"])
    red = r["opciones"]["red_quita"]
    assert red and all(a["simulado"] and a["precio_fijo_clp"] > 0 for a in red)
    assert "simulados" in r["opciones"]["red_quita_nota"]
    assert {c["url"] for c in r["opciones"]["asistencia_judicial"]} >= {"https://www.cajmetro.cl/"}
    assert "focalización" in r["opciones"]["asistencia_judicial_nota"]
    fila = next(f for f in client.get("/api/estudio/casos").json() if f["caso_id"] == "cas_01")
    assert fila["derivado"] and "prescripcion" in fila["motivos_derivacion"]
    assert any(e["tipo"] == "caso_derivado" for e in client.get("/api/casos/cas_01/timeline").json())


def test_demanda_notificada_trae_defensa_en_juicio(client):
    cid = _caso(client, BASE | {"fecha_vencimiento": "2026-06-01", "demanda_notificada": True})
    r = client.post(f"/api/casos/{cid}/derivar").json()
    assert [m["tipo"] for m in r["motivos"]] == ["demanda"]
    assert any("juicio ejecutivo" in a["servicio"] for a in r["opciones"]["red_quita"])


def test_sin_motivos_no_se_deriva_salvo_que_lo_pida(client):
    cid = _caso(client, BASE | {"fecha_vencimiento": "2026-11-20"})
    r = client.post(f"/api/casos/{cid}/derivar", json={"acepta": True}).json()
    assert r["derivado"] is False and r["registrado"] is False and r["opciones"] is None
    assert not next(f for f in client.get("/api/estudio/casos").json() if f["caso_id"] == cid)["derivado"]
    r = client.post(f"/api/casos/{cid}/derivar", json={"pide": True, "comentario": "quiero hablar con alguien"}).json()
    assert r["derivado"] is True and [m["tipo"] for m in r["motivos"]] == ["persona"]


def test_no_cabe_repactar_ni_en_24_cuotas():
    from app.modelos import Deuda
    d = Deuda(id="deu_x", fecha_vencimiento="2026-11-20", **BASE)
    assert [m.tipo for m in derivar.motivos([d], [], 30_000, False)] == ["no_cabe"]   # 1.000.000/24 > 30.000
    assert derivar.motivos([d], [], 50_000, False) == []                              # 41.667 cabe


def test_la_red_no_muestra_ofertas_que_no_pasan_r12(monkeypatch):
    chanta = {"id": "x", "nombre": "X", "especialidad": ["persona"], "region": "RM", "precio_fijo_clp": 1,
              "servicio": "Borramos tu DICOM en 48 horas", "cobro": "Paga el 50% por adelantado", "incluye": "todo"}
    monkeypatch.setattr(derivar, "_red", lambda: (chanta,))
    assert derivar.red_para({"persona"}) == []


def test_caso_de_internet_derivado_aparece_sin_nombre(client):
    for lim in limites.TODOS:
        lim.reiniciar()
    cid = client.post("/api/casos/desde-ocr", data={"nombre": "Nombre Secreto"},
                      files=[("informe", ("i.pdf", PDF, "application/pdf"))]).json()["id"]
    assert cid not in {f["caso_id"] for f in client.get("/api/estudio/casos").json()}
    client.post(f"/api/casos/{cid}/derivar", json={"pide": True})
    fila = next(f for f in client.get("/api/estudio/casos").json() if f["caso_id"] == cid)
    assert fila["derivado"] and fila["nombre"] == "Persona derivada desde la web"
    assert fila["plata_en_juego_clp"] == 0 and fila["plazos_por_vencer"] == []
    assert "Nombre Secreto" not in client.get("/api/estudio/casos").text


def test_caso_inexistente_404(client):
    assert client.post("/api/casos/cas_no_existe/derivar").status_code == 404


def test_la_red_trae_whatsapp_del_estudio(client):
    red = client.post("/api/casos/cas_01/derivar").json()["opciones"]["red_quita"]
    assert red and all(derivar.celular_chileno(a["whatsapp"]) == a["whatsapp"] for a in red)


@pytest.mark.parametrize("escrito", ["+56 9 5015 5569", "56950155569", "950155569", "+56-9-5015-5569"])
def test_celular_chileno_se_normaliza(escrito):
    assert derivar.celular_chileno(escrito) == "+56950155569"


@pytest.mark.parametrize("escrito", ["", "   ", None])
def test_celular_vacio_es_none(escrito):
    assert derivar.celular_chileno(escrito) is None


@pytest.mark.parametrize("escrito", ["22345678", "+1 555 123 4567", "+56 2 2345 6789", "9501555", "hola"])
def test_celular_invalido_responde_422(client, escrito):
    r = client.post("/api/casos/cas_01/derivar", json={"acepta": True, "telefono": escrito})
    assert r.status_code == 422
    assert client.get("/api/casos/cas_01").json().get("derivacion") is None


def test_el_telefono_queda_solo_con_consentimiento_y_fuera_de_la_bandeja(client):
    sin = client.post("/api/casos/cas_01/derivar", json={"telefono": "950155569"}).json()
    assert sin["registrado"] is False and sin["telefono_contacto"] is None
    assert client.get("/api/casos/cas_01").json().get("derivacion") is None

    con = client.post("/api/casos/cas_01/derivar", json={"acepta": True, "telefono": "+56 9 5015 5569"}).json()
    assert con["registrado"] is True and con["telefono_contacto"] == "+56950155569"
    assert client.get("/api/casos/cas_01").json()["derivacion"]["telefono_contacto"] == "+56950155569"
    assert "50155569" not in client.get("/api/estudio/casos").text
    evento = next(e for e in client.get("/api/casos/cas_01/timeline").json() if e["tipo"] == "caso_derivado")
    assert evento["payload"]["dejo_telefono"] is True and "50155569" not in str(evento)


def test_derivar_sin_telefono_sigue_igual(client):
    r = client.post("/api/casos/cas_01/derivar", json={"acepta": True}).json()
    assert r["registrado"] is True and r["telefono_contacto"] is None
    assert client.get("/api/casos/cas_01").json()["derivacion"]["telefono_contacto"] is None


def test_al_volver_a_la_pantalla_sigue_derivado(client):
    client.post("/api/casos/cas_01/derivar", json={"acepta": True, "telefono": "950155569"})
    r = client.post("/api/casos/cas_01/derivar").json()
    assert r["registrado"] is True and r["telefono_contacto"] == "+56950155569"
    eventos = [e for e in client.get("/api/casos/cas_01/timeline").json() if e["tipo"] == "caso_derivado"]
    assert len(eventos) == 1


def test_pedido_por_la_persona_sigue_derivado_al_volver(client):
    cid = _caso(client, BASE | {"fecha_vencimiento": "2026-11-20"})
    client.post(f"/api/casos/{cid}/derivar", json={"pide": True, "comentario": "me llegó una carta"})
    r = client.post(f"/api/casos/{cid}/derivar").json()
    assert r["derivado"] is True and r["registrado"] is True
    assert [m["tipo"] for m in r["motivos"]] == ["persona"]


def test_estudio_toma_el_caso_y_la_persona_lo_ve(client):
    """D100: el estudio toma el caso derivado; queda en la derivación (la persona lo lee en /completo) y en la timeline."""
    assert client.post("/api/casos/cas_01/derivacion/tomar", json={"estudio": "Estudio Rivas"}).status_code == 409  # sin derivar
    client.post("/api/casos/cas_01/derivar", json={"acepta": True})
    r = client.post("/api/casos/cas_01/derivacion/tomar", json={"estudio": "  Estudio   Rivas "})
    assert r.status_code == 200 and r.json()["tomada_por"] == "Estudio Rivas"
    d = client.get("/api/casos/cas_01/completo").json()["caso"]["derivacion"]
    assert d["tomada_por"] == "Estudio Rivas" and d["tomada_en"]
    # Idempotente: otro estudio no lo pisa y no se repite el evento.
    assert client.post("/api/casos/cas_01/derivacion/tomar", json={"estudio": "Otro"}).json()["tomada_por"] == "Estudio Rivas"
    assert sum(e["tipo"] == "caso_tomado" for e in client.get("/api/casos/cas_01/timeline").json()) == 1
    # Volver a la pantalla de derivación no borra la toma.
    client.post("/api/casos/cas_01/derivar")
    assert client.get("/api/casos/cas_01/completo").json()["caso"]["derivacion"]["tomada_por"] == "Estudio Rivas"


def test_tomar_sin_nombre_usa_el_de_la_red(client):
    client.post("/api/casos/cas_01/derivar", json={"acepta": True})
    assert client.post("/api/casos/cas_01/derivacion/tomar").json()["tomada_por"] == "Estudio en validación"
    assert client.post("/api/casos/no_existe/derivacion/tomar").status_code == 404


def test_volver_a_aceptar_no_quita_la_toma(client):
    client.post("/api/casos/cas_01/derivar", json={"acepta": True})
    client.post("/api/casos/cas_01/derivacion/tomar", json={"estudio": "Estudio Rivas"})
    client.post("/api/casos/cas_01/derivar", json={"acepta": True, "comentario": "otra vez"})
    assert client.get("/api/casos/cas_01/completo").json()["caso"]["derivacion"]["tomada_por"] == "Estudio Rivas"
