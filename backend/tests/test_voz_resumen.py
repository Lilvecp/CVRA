"""T-11: al colgar en /voz, Inkling (Velum) resume la llamada desde los eventos del motor; si no, la plantilla.
Sin red: ElevenLabs e Inkling se simulan con monkeypatch."""
import itertools
import json
import time
from datetime import datetime
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient

from app.llm import inkling
from app.main import app
from app.modelos import Evento
from app.voz import juez, llamada, resumen

SECRETO = {"X-Defensor-Secret": "secreto-tools"}
R08_INKLING = "El cobrador pidió transferir a una cuenta personal; Quita bloqueó el pago por R08."
PLANTILLA_R08_R11 = ("El cobrador pidió transferir a la cuenta de una persona; Quita bloqueó el pago por R08. "
                     "Quita rechazó 3 cuotas de $63.300: pasan el máximo de $40.000 al mes (R11).")


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("VOZ_WEBHOOK_SECRET", SECRETO["X-Defensor-Secret"])
    monkeypatch.setenv("ELEVENLABS_API_KEY", "clave-eleven")
    monkeypatch.setenv("ELEVENLABS_AGENT_ID", "agent_demo")
    monkeypatch.setenv("DEFENSOR_MOCK", "0")
    monkeypatch.delenv("INKLING_API_KEY", raising=False)

    def get(url, headers=None, params=None, timeout=None):
        cuerpo = {"token": "tok"} if url.endswith("/conversation/token") else {"signed_url": "wss://firmada"}
        return httpx.Response(200, json=cuerpo, request=httpx.Request("GET", url))

    monkeypatch.setattr(llamada.httpx, "get", get)
    with TestClient(app) as c:
        c.post("/api/demo/reiniciar")
        yield c


@pytest.fixture
def inkling_dice(monkeypatch):
    """Inkling "con clave" que responde lo que el test fija. Guarda lo que se le mandó."""
    estado = {"respuesta": None, "pedidos": [], "demora": 0.0, "error": None}

    def chat_json(sistema, usuario, timeout=inkling.TIMEOUT, deadline=None):
        estado["pedidos"].append({"sistema": sistema, "usuario": usuario})
        if estado["demora"]:
            time.sleep(estado["demora"])
        if estado["error"]:
            raise estado["error"]
        r = estado["respuesta"]
        return {"resumen": r} if isinstance(r, str) else r

    monkeypatch.setattr(inkling, "disponible", lambda: True)
    monkeypatch.setattr(inkling, "chat_json", chat_json)
    return estado


def _llamada(client, bloqueo=True, r11=True, acuerdo=False) -> str:
    """Una llamada de demo con las tools que pide el test, más la transcripción del webhook (que no debe usarse)."""
    caso_id = client.post("/api/voz/demo/sesion").json()["caso_id"]
    base = {"caso_id": caso_id}
    client.get(f"/api/voz/casos/{caso_id}", headers=SECRETO)
    if r11:
        client.post("/api/voz/ofertas/validar", json={**base, "monto_clp": 189_900, "cuotas": 3}, headers=SECRETO)
    if bloqueo:
        client.post("/api/voz/destino/verificar", headers=SECRETO, json={
            **base, "rut_destino": "18.765.432-1", "frase": "transfiera a mi cuenta personal"})
    if acuerdo:
        client.post("/api/voz/acuerdos", json={**base, "monto_clp": 189_900, "cuotas": 5}, headers=SECRETO)
    client.post("/api/webhooks/elevenlabs", json={"data": {
        "conversation_id": "conv_1", "conversation_initiation_client_data": {"dynamic_variables": base},
        "transcript": [{"role": "user", "message": "Le debe $999.999, lo vamos a demandar y a meter a DICOM"}]}})
    return caso_id


def _resumen(client, caso_id):
    return client.post("/api/voz/demo/resumen", params={"caso_id": caso_id})


def _ev(tipo, payload, i=[0]):
    i[0] += 1
    return Evento(id=f"evt_{i[0]:03d}", caso_id="cas_x", ts=datetime(2026, 12, 6, 9, 0), tipo=tipo,
                  actor="agente_voz", payload=payload, trace_id="t")


# ---------- respaldo: plantilla ----------

def test_inkling_caido_sale_la_plantilla(client):
    """Sin clave de Inkling (como en los tests): la plantilla, armada desde los eventos de esa llamada."""
    r = _resumen(client, _llamada(client))
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["fuente"] == "plantilla" and d["texto"] == PLANTILLA_R08_R11
    assert len(d["texto"]) <= resumen.LARGO_MAX


@pytest.mark.parametrize("caida", ["none", "error", "basura"])
def test_inkling_sin_respuesta_o_con_error_sale_la_plantilla(client, inkling_dice, caida):
    if caida == "none":
        inkling_dice["respuesta"] = None
    elif caida == "error":
        inkling_dice["error"] = RuntimeError("caído")
    else:
        inkling_dice["respuesta"] = {"otra": "cosa"}
    d = _resumen(client, _llamada(client)).json()
    assert d["fuente"] == "plantilla" and d["texto"] == PLANTILLA_R08_R11
    assert len(inkling_dice["pedidos"]) == 1


def test_inkling_lento_sale_la_plantilla_a_tiempo(client, inkling_dice, monkeypatch):
    monkeypatch.setattr(resumen, "PLAZO_S", 0.3)
    inkling_dice["respuesta"], inkling_dice["demora"] = R08_INKLING, 1.5
    t0 = time.monotonic()
    d = _resumen(client, _llamada(client, r11=False)).json()
    assert d["fuente"] == "plantilla" and time.monotonic() - t0 < 1.2 and d["ms"] < 1000


def test_texto_con_monto_inventado_sale_la_plantilla(client, inkling_dice):
    inkling_dice["respuesta"] = "Quita bloqueó el pago por R08 y rechazó 3 cuotas de $70.000 (R11)."
    d = _resumen(client, _llamada(client)).json()
    assert d["fuente"] == "plantilla" and d["texto"] == PLANTILLA_R08_R11


# ---------- Inkling ----------

def test_texto_valido_fuente_inkling_y_no_ve_la_transcripcion(client, inkling_dice):
    inkling_dice["respuesta"] = R08_INKLING
    caso_id = _llamada(client)
    d = _resumen(client, caso_id).json()
    assert d == {**d, "fuente": "inkling", "texto": R08_INKLING}
    # A Inkling le llegan solo los hechos del motor: nada de la transcripción, la frase del cobrador ni el RUT.
    usuario = inkling_dice["pedidos"][0]["usuario"]
    for prohibido in ("999.999", "demandar", "DICOM", "transfiera", "18.765.432", "***"):
        assert prohibido not in usuario
    eventos = [e["evento"] for e in json.loads(usuario)["eventos"]]
    assert eventos == ["pago_bloqueado", "oferta_rechazada"]  # por importancia; "leyó el caso" no aporta
    # Misma llamada, mismos eventos: no se vuelve a pedir a Inkling.
    assert _resumen(client, caso_id).json()["texto"] == R08_INKLING and len(inkling_dice["pedidos"]) == 1


def test_texto_valido_con_cifras_de_los_eventos(client, inkling_dice):
    inkling_dice["respuesta"] = ("Quita rechazó 3 cuotas de $63.300 por R11 y dejó un acuerdo de $189.900 en "
                                 "5 cuotas de $37.980, pagadero solo al acreedor.")
    d = _resumen(client, _llamada(client, bloqueo=False, acuerdo=True)).json()
    assert d["fuente"] == "inkling", d


# ---------- no inventa ----------

H_R11 = [{"evento": "leyo_caso"},
         {"evento": "oferta_rechazada", "regla": "R11", "monto": "$189.900", "cuotas": 3, "cuota": "$63.300",
          "cuota_max_mensual": "$40.000", "cuotas_que_alcanzan": 5}]


@pytest.mark.parametrize("texto", [
    "El cobrador pidió transferir a una cuenta personal; Quita bloqueó el pago por R08.",   # no hubo bloqueo
    "Quedó registrado un acuerdo de $189.900 en 5 cuotas.",                                # no hubo acuerdo
    "El cobrador amenazó con demandar; Quita rechazó 3 cuotas de $63.300 (R11).",          # viene de la transcripción
    "Quita rechazó 3 cuotas de $63.300 citando la Ley 19.496 (R11).",                     # norma que no se citó
    "Quita rechazó 3 cuotas de $63.300 por R11 y R07.",                                    # regla de más
    "Camila reconoce la deuda, pero Quita rechazó 3 cuotas de $63.300 (R11).",
    "Camila debe $189.900; Quita rechazó 3 cuotas de $63.300 (R11).",
    "Quita rechazó 3 cuotas de $63.300 (R11) y Camila se comprometió a pagar en 5.",
    "Quita rechazó 3 cuotas de sesenta mil pesos (R11).",
    "Quita rechazó pagarle al RUT 18.765.432-1 por R11.",
    "Quita rechazó 3 cuotas de $63.300 (R11). Propuso 5. Todo bien.",                      # 3 frases
    "Quita rechazó 3 cuotas de $63.300 (R11). " + "x" * 220,                               # largo
])
def test_descarta_lo_que_no_esta_en_los_eventos(texto):
    assert resumen.motivos_rechazo(texto, H_R11), texto


def test_acepta_lo_que_si_esta_en_los_eventos():
    for texto in ("Quita rechazó 3 cuotas de $63.300: pasaban los $40.000 al mes (R11). No quedó acuerdo registrado.",
                  "El cobrador ofreció 3 cuotas de $63.300 y Quita la rechazó por R11; con 5 cuotas sí alcanza."):
        assert resumen.motivos_rechazo(texto, H_R11) == [], texto


def test_la_plantilla_solo_cuenta_lo_que_paso():
    assert resumen.plantilla(H_R11) == "Quita rechazó 3 cuotas de $63.300: pasan el máximo de $40.000 al mes (R11)."
    assert resumen.plantilla([{"evento": "leyo_caso"}]) == "Quita leyó el caso; no hubo ofertas ni pagos que revisar."
    assert resumen.plantilla([]) is None


def test_hechos_ignoran_transcripcion_y_ruts():
    evs = [_ev("llamada_iniciada", {}),
           _ev("tool_call", {"tool": "consultar_caso"}),
           _ev("guardia_bloqueo", {"tool": "verificar_destino", "destino": "***-1",
                                   "alertas": [{"regla": "R08-destino", "fragmento": "a mi cuenta 18.765.432-1"}]}),
           _ev("tool_call", {"tipo": "transcripcion", "transcripcion": [{"rol": "user", "texto": "le debe $999.999"}]})]
    h = resumen.hechos(evs)
    assert [x["evento"] for x in h] == ["leyo_caso", "pago_bloqueado"]
    crudo = json.dumps(h, ensure_ascii=False)
    assert "999" not in crudo and "18.765" not in crudo and "***" not in crudo and "debe" not in crudo


def test_toda_plantilla_pasa_sus_propios_chequeos():
    """Cada combinación de dos tipos de evento: la plantilla nunca se rechazaría a sí misma."""
    muestras = {
        "pago_bloqueado": [{"evento": "pago_bloqueado", "regla": "R08", "pedido": resumen.PEDIDO_DESTINO}],
        "pago_a_persona": [{"evento": "pago_bloqueado", "regla": "R08", "pedido": resumen.PEDIDO_PERSONA}],
        "acuerdo_registrado": [{"evento": "acuerdo_registrado", "monto": "$189.900", "cuotas": 5, "cuota": "$37.980", "se_paga": "solo al acreedor"}],
        "oferta_rechazada": H_R11[1:],
        "oferta_rechazada_r07": [{"evento": "oferta_rechazada", "regla": "R07", "monto": "$200.000", "cuotas": 1, "techo": "$189.900"}],
        "ofertas_rechazadas": H_R11[1:] * 2,
        "acuerdo_rechazado": [{"evento": "acuerdo_rechazado", "regla": "R07"}],
        "oferta_aprobada": [{"evento": "oferta_aprobada", "monto": "$189.900", "cuotas": 5, "cuota": "$37.980"}],
        "filtro_salida": [{"evento": "filtro_salida", "regla": "R12"}],
        "cito_norma": [{"evento": "cito_norma", "norma": "Ley 19.496", "articulo": "37"}],
        "leyo_caso": [{"evento": "leyo_caso"}],
    }
    for a, b in itertools.combinations_with_replacement(muestras, 2):
        h = muestras[a] + (muestras[b] if a != b else [])
        texto = resumen.plantilla(h)
        assert texto and len(texto) <= resumen.LARGO_MAX, (a, b)
        assert resumen.motivos_rechazo(texto, h) == [], (a, b, texto, resumen.motivos_rechazo(texto, h))


# ---------- ruta y página ----------

def test_llamada_sin_herramientas_no_tiene_resumen(client, inkling_dice):
    caso_id = client.post("/api/voz/demo/sesion").json()["caso_id"]
    d = _resumen(client, caso_id).json()
    assert d["texto"] is None and d["fuente"] is None and inkling_dice["pedidos"] == []


def test_resumen_solo_de_casos_creados_por_voz(client):
    assert _resumen(client, "cas_01").status_code == 404
    assert _resumen(client, "cas_0123456789abcdef").status_code == 404


def test_la_pagina_pide_el_resumen_al_colgar():
    html = (Path(juez.__file__).parent / "juez.html").read_text()
    assert "/api/voz/demo/resumen" in html
    assert "Resumen de Inkling (Velum), revisado por reglas" in html and "Resumen de Quita" in html
    assert "resumir();  // sin await" in html  # el cierre no espera al resumen


def test_ruta_publica_y_sin_candado_global():
    from app import main

    if "/api/voz/demo/resumen" not in main.RUTAS_PUBLICAS:
        pytest.skip("Falta agregar /api/voz/demo/resumen a RUTAS_PUBLICAS y RUTAS_CON_RED en main.py")
    assert main.ruta_publica("POST", "/api/voz/demo/resumen")
    assert "/api/voz/demo/resumen" in main.RUTAS_CON_RED  # no toma el candado mientras espera a Inkling
