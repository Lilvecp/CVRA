"""Límites para internet (D73): topes por IP y globales, subidas y casos que se borran solos."""
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from starlette.requests import Request

from app import limites, puente
from app.eventos.store import store
from app.main import app

PDF = ("cmf.pdf", b"%PDF-1.4", "application/pdf")
PNG = ("cap.png", b"\x89PNG\r\n\x1a\n" + b"0" * 20, "image/png")


@pytest.fixture
def client():
    with TestClient(app) as c:
        c.post("/api/demo/reiniciar")
        yield c


def _peticion(headers: dict[str, str], host: str = "10.0.0.9") -> Request:
    crudos = [(k.lower().encode(), v.encode()) for k, v in headers.items()]
    return Request({"type": "http", "headers": crudos, "client": (host, 1234)})


def test_ip_es_la_que_agrega_render_no_la_que_escribe_quien_llama(monkeypatch):
    monkeypatch.delenv("API_KEY", raising=False)
    assert limites.ip_cliente(_peticion({"X-Forwarded-For": "1.1.1.1, 2.2.2.2, 3.3.3.3"})) == "3.3.3.3"
    assert limites.ip_cliente(_peticion({})) == "10.0.0.9"


def test_ip_del_proxy_del_front_solo_vale_con_la_api_key(monkeypatch):
    monkeypatch.setenv("API_KEY", "clave")
    con_clave = {"X-Api-Key": "clave", "X-Cliente-IP": "7.7.7.7", "X-Forwarded-For": "4.4.4.4"}
    assert limites.ip_cliente(_peticion(con_clave)) == "7.7.7.7"
    sin_clave = {"X-Api-Key": "otra", "X-Cliente-IP": "7.7.7.7", "X-Forwarded-For": "4.4.4.4"}
    assert limites.ip_cliente(_peticion(sin_clave)) == "4.4.4.4"


def test_tope_por_ip_y_global():
    lim = limites.Limite("prueba", por_ip=2, global_por_hora=3)
    lim.revisar("a")
    lim.revisar("a")
    with pytest.raises(HTTPException) as e:
        lim.revisar("a")
    assert e.value.status_code == 429
    lim.revisar("b")  # otra IP sigue pudiendo
    with pytest.raises(HTTPException):
        lim.revisar("c")  # pero el global ya se llenó


def test_muchas_ips_no_reinician_el_tope_de_las_demas():
    lim = limites.Limite("prueba", por_ip=1, global_por_hora=10_000, max_ips=50)
    lim.revisar("victima")
    for i in range(30):
        lim.revisar(f"ip{i}")
    with pytest.raises(HTTPException):
        lim.revisar("victima")
    for i in range(30, 200):
        lim.revisar(f"ip{i}")
    assert len(lim._ips) <= 50


def test_desde_ocr_solo_pdf_e_imagenes(client):
    ruta = "/api/casos/desde-ocr"
    assert client.post(ruta, files={"informe": ("x.pdf", b"MZ\x90\x00", "application/pdf")}).status_code == 415
    assert client.post(ruta, files=[("informe", PDF), ("capturas", ("c.png", b"%PDF-1.4", "image/png"))]).status_code == 415
    assert client.post(ruta, files=[("informe", PDF), ("capturas", PNG)]).status_code == 201


def test_desde_ocr_maximo_de_capturas(client):
    archivos = [("informe", PDF)] + [("capturas", PNG)] * (limites.MAX_CAPTURAS + 1)
    assert client.post("/api/casos/desde-ocr", files=archivos).status_code == 413


def test_desde_ocr_tope_por_ip(client):
    codigos = [client.post("/api/casos/desde-ocr", files={"informe": PDF}).status_code
               for _ in range(limites.OCR.por_ip + 1)]
    assert codigos[:-1] == [201] * limites.OCR.por_ip and codigos[-1] == 429


def test_subida_enorme_se_rechaza_antes_de_leerla(client):
    r = client.post("/api/casos/desde-ocr", content=b"x",
                    headers={"Content-Type": "multipart/form-data; boundary=x",
                             "Content-Length": str(limites.MAX_CUERPO + 1)})
    assert r.status_code == 413


def test_casos_de_internet_se_borran_a_las_24_horas(client, monkeypatch):
    viejo = client.post("/api/casos/desde-ocr", files={"informe": PDF}).json()["id"]
    puente._CASOS_PUBLICOS[viejo] -= puente.VIDA_CASO_PUBLICO_S + 1
    deudas_viejo = list(store.casos[viejo].deudas)
    nuevo = client.post("/api/casos/desde-ocr", files={"informe": PDF}).json()["id"]
    assert viejo not in store.casos and nuevo in store.casos
    assert not any(d in store.deudas for d in deudas_viejo)
    assert "cas_01" in store.casos  # el caso demo no se toca


def test_nunca_mas_de_200_casos_de_internet(client, monkeypatch):
    monkeypatch.setattr(puente, "MAX_CASOS_PUBLICOS", 3)
    ids = [client.post("/api/casos/desde-ocr", files={"informe": PDF}).json()["id"] for _ in range(5)]
    assert [i in store.casos for i in ids] == [False, False, True, True, True]


def test_sinteticos_con_tope_total(client):
    assert client.post("/api/demo/sinteticos?n=500").status_code == 201
    assert client.post("/api/demo/sinteticos?n=1").status_code == 409


def test_sesion_de_voz_con_tope(client):
    codigos = [client.get("/api/voz/sesion-web", params={"caso_id": "cas_01"}).status_code
               for _ in range(limites.VOZ.por_ip + 1)]
    assert codigos[-1] == 429 and 429 not in codigos[:-1]


def test_casos_de_internet_no_se_pueden_adivinar_ni_salen_en_la_bandeja(client):
    a = client.post("/api/casos/desde-ocr", files={"informe": PDF}).json()["id"]
    b = client.post("/api/casos/desde-ocr", files={"informe": PDF}).json()["id"]
    assert a != b and len(a) >= 20 and not a.startswith("cas_0")
    bandeja = {f["caso_id"] for f in client.get("/api/estudio/casos").json()}
    assert "cas_01" in bandeja and a not in bandeja and b not in bandeja
    assert client.get(f"/api/casos/{a}/completo").status_code == 200  # quien tiene el id sí lo ve


def test_subida_sin_largo_declarado_se_rechaza(client):
    def por_partes():
        yield b"--x\r\n"

    r = client.post("/api/casos/desde-ocr", content=por_partes(),
                    headers={"Content-Type": "multipart/form-data; boundary=x"})
    assert r.status_code == 411


def test_pdf_tiene_que_empezar_como_pdf():
    assert limites.es_pdf(b"%PDF-1.7\n...")
    assert not limites.es_pdf(b"<html>%PDF-1.7")


def test_casos_de_internet_se_reconocen_despues_de_reiniciar(client):
    caso = client.post("/api/casos/desde-ocr", files={"informe": PDF}).json()["id"]
    puente._CASOS_PUBLICOS.clear()  # como si el proceso hubiera reiniciado y cargado SQLite
    puente.reconstruir_casos_publicos()
    assert caso in puente._CASOS_PUBLICOS and "cas_01" not in puente._CASOS_PUBLICOS
    assert caso not in {f["caso_id"] for f in client.get("/api/estudio/casos").json()}
