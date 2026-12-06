"""/voz: la voz que el juez prueba desde su celular (A-2, D87). Sin red: ElevenLabs se simula."""
import re

import httpx
import pytest
from fastapi.testclient import TestClient

from app import limites, puente
from app.eventos.store import store
from app.main import app, ruta_publica
from app.voz import filtro, juez, llamada

CLAVE = "clave-eleven-que-no-sale"
SECRETO = {"X-Defensor-Secret": "secreto-tools"}


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("VOZ_WEBHOOK_SECRET", SECRETO["X-Defensor-Secret"])
    with TestClient(app) as c:
        c.post("/api/demo/reiniciar")
        yield c


@pytest.fixture
def eleven(monkeypatch):
    """ElevenLabs configurado, pero sin red: token y URL firmada falsos. Guarda lo que se le pidió."""
    monkeypatch.setenv("ELEVENLABS_API_KEY", CLAVE)
    monkeypatch.setenv("ELEVENLABS_AGENT_ID", "agent_demo")
    monkeypatch.setenv("DEFENSOR_MOCK", "0")
    pedidos = []

    def get(url, headers=None, params=None, timeout=None):
        pedidos.append({"url": url, "headers": headers, "params": params})
        cuerpo = ({"token": "tok_falso"} if url.endswith("/conversation/token")
                  else {"signed_url": "wss://api.elevenlabs.io/firmada"})
        return httpx.Response(200, json=cuerpo, request=httpx.Request("GET", url))

    monkeypatch.setattr(llamada.httpx, "get", get)
    return pedidos


def _sesion(client, **kw):
    return client.post("/api/voz/demo/sesion", **kw)


def test_pagina_publica_con_marca_y_sin_promesas(client, monkeypatch):
    from app import main

    monkeypatch.setattr(main, "API_KEY", "estudio")  # con clave general igual se abre: es el QR de la mesa
    r = client.get("/voz")
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/html")
    html = r.text
    assert "Hablar con Quita" in html and "/api/voz/demo/sesion" in html and "/api/voz/demo/eventos" in html
    assert "#0B1020" in html and "#0148F6" in html and "Onest" in html  # misma marca que el front (globals.css)
    assert "18.765.432-1" in html and "$63.300" in html  # las tres tarjetas de qué decirle
    visible = re.sub(r"<script.*?</script>|<style.*?</style>|<[^>]+>", " ", html, flags=re.S)
    assert filtro.revisar(visible) == []  # nunca promete borrar deudas ni el DICOM (R12, docs/marca.md)
    assert client.get("/api/voz/sesion-web", params={"caso_id": "cas_01"}).status_code == 401


def test_rutas_publicas_solo_las_de_la_demo():
    assert ruta_publica("GET", "/voz")
    assert ruta_publica("POST", "/api/voz/demo/sesion")
    assert ruta_publica("GET", "/api/voz/demo/eventos")
    assert not ruta_publica("GET", "/api/voz/sesion-web")
    assert not ruta_publica("POST", "/api/voz/llamadas")


def test_sesion_crea_una_copia_del_caso_demo_con_cuota_fija(client, eleven):
    antes = len(store.timeline(store.caso("cas_01")))
    r = _sesion(client, params={"caso_id": "cas_01"})  # un caso pedido por quien llama se ignora
    assert r.status_code == 200, r.text
    s = r.json()
    assert re.fullmatch(r"cas_[0-9a-f]{16}", s["caso_id"]) and s["caso_id"] != "cas_01"
    assert s["conversation_token"] == "tok_falso" and s["signed_url"].startswith("wss://")
    v = s["dynamic_variables"]
    assert v["caso_id"] == s["caso_id"] and v["cuota_max_clp"] == str(juez.CUOTA_MAX_DEMO) == "40000"
    # nombre_en_representacion (C-17) quita el punto final: el primer mensaje ya pone "... de {{nombre_usuario}}."
    assert v["nombre_usuario"] == "Andrés V" and v["acreedor"] == "Comercial Valle Sur SpA"
    assert "$189.900" in v["deudas_resumen"]  # lo mismo que dice la página
    # La clave de ElevenLabs se usa en el backend y nunca sale.
    assert {p["params"]["agent_id"] for p in eleven} == {"agent_demo"}
    assert all(p["headers"]["xi-api-key"] == CLAVE for p in eleven) and CLAVE not in r.text
    # Caso de internet (D73): fuera de la bandeja, se borra solo; cas_01 queda intacto.
    assert s["caso_id"] in puente._CASOS_PUBLICOS
    assert s["caso_id"] not in {f["caso_id"] for f in client.get("/api/estudio/casos").json()}
    assert len(store.timeline(store.caso("cas_01"))) == antes
    # Cada prueba tiene su propio caso.
    assert _sesion(client).json()["caso_id"] != s["caso_id"]


def test_sesion_con_tope_por_ip_y_global(client, eleven):
    assert (limites.VOZ_JUEZ.por_ip, limites.VOZ_JUEZ.global_por_hora) == (3, 30)
    codigos = [_sesion(client).status_code for _ in range(4)]
    assert codigos == [200, 200, 200, 429]
    limites.VOZ_JUEZ.reiniciar()
    otras = [_sesion(client, headers={"X-Forwarded-For": f"10.1.0.{i}"}).status_code for i in range(31)]
    assert otras[:30] == [200] * 30 and otras[30] == 429  # el global acota el gasto aunque cambie la IP


def test_sin_claves_503_y_no_crea_caso(client, monkeypatch):
    n = len(store.casos)
    monkeypatch.setenv("DEFENSOR_MOCK", "1")
    assert _sesion(client).status_code == 503
    monkeypatch.setenv("DEFENSOR_MOCK", "0")
    monkeypatch.setenv("ELEVENLABS_API_KEY", "")
    assert _sesion(client).status_code == 503
    monkeypatch.setenv("ELEVENLABS_API_KEY", CLAVE)
    monkeypatch.setenv("ELEVENLABS_AGENT_ID", "")
    assert _sesion(client).status_code == 503
    assert len(store.casos) == n


def test_fuera_de_la_demo_no_existe(client, eleven, monkeypatch):
    monkeypatch.setenv("MODO_DEMO", "0")
    assert _sesion(client).status_code == 404
    assert eleven == []


def test_elevenlabs_caido_502(client, eleven, monkeypatch):
    def caido(*a, **k):
        raise httpx.ConnectError("sin red")

    monkeypatch.setattr(llamada.httpx, "get", caido)
    r = _sesion(client)
    assert r.status_code == 502 and CLAVE not in r.text


def test_el_motor_en_vivo(client, eleven):
    caso_id = _sesion(client).json()["caso_id"]
    base = {"caso_id": caso_id}
    assert client.get(f"/api/voz/casos/{caso_id}", headers=SECRETO).status_code == 200
    no = client.post("/api/voz/ofertas/validar", json={**base, "monto_clp": 189_900, "cuotas": 3}, headers=SECRETO).json()
    assert not no["ok"] and no["regla"] == "R11"
    bloqueo = client.post("/api/voz/destino/verificar", headers=SECRETO, json={
        **base, "rut_destino": "18.765.432-1", "frase": "transfiera a mi cuenta personal"}).json()
    assert bloqueo["permitido"] is False
    assert client.post("/api/voz/ofertas/validar", json={**base, "monto_clp": 189_900, "cuotas": 5}, headers=SECRETO).json()["ok"]
    assert client.post("/api/voz/acuerdos", json={**base, "monto_clp": 189_900, "cuotas": 5}, headers=SECRETO).json()["ok"]

    r = client.get("/api/voz/demo/eventos", params=base)
    assert r.status_code == 200
    datos = r.json()
    titulos = [e["titulo"] for e in datos["eventos"]]
    assert titulos[0] == "Llamada abierta"
    for t in ("Leyó el caso", "Oferta rechazada · R11", "Pago bloqueado · R08", "Oferta aprobada", "Acuerdo registrado"):
        assert t in titulos
    assert titulos.index("Oferta rechazada · R11") < titulos.index("Pago bloqueado · R08") < titulos.index("Acuerdo registrado")
    r11 = next(e for e in datos["eventos"] if e["titulo"] == "Oferta rechazada · R11")
    assert r11["herramienta"] == "validar_oferta" and r11["tono"] == "alto" and "$40.000" in r11["detalle"]
    assert datos["acuerdo"] is True
    # Nada de antes de la llamada (OCR, reglas, capturas) y ningún RUT completo (D51).
    assert "18.765.432" not in r.text and "***-1" in r.text
    assert set(datos["eventos"][0]) == {"id", "hora", "tono", "herramienta", "titulo", "detalle"}


def test_eventos_solo_de_casos_creados_por_voz(client, eleven):
    assert client.get("/api/voz/demo/eventos", params={"caso_id": "cas_01"}).status_code == 404
    assert client.get("/api/voz/demo/eventos", params={"caso_id": "cas_0123456789abcdef"}).status_code == 404


def test_tools_de_voz_escriben_en_la_timeline_del_store(client):
    """Antes se escribían en la copia del caso y se perdían (D87)."""
    client.post("/api/voz/destino/verificar", headers=SECRETO,
                json={"caso_id": "cas_01", "rut_destino": "18.765.432-1", "frase": "a mi cuenta"})
    client.get("/api/voz/sesion-web", params={"caso_id": "cas_01"})
    eventos = client.get("/api/casos/cas_01/timeline").json()
    bloqueo = next(e for e in eventos if e["tipo"] == "guardia_bloqueo" and e["payload"].get("tool") == "verificar_destino")
    assert bloqueo["actor"] == "agente_voz" and bloqueo["payload"]["destino"] == "***-1"
    assert any(e["tipo"] == "llamada_iniciada" for e in eventos)
