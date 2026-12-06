"""Llamada saliente: ElevenLabs Conversational AI + Twilio.

POST https://api.elevenlabs.io/v1/convai/twilio/outbound-call
Sin ELEVENLABS_API_KEY (o DEFENSOR_MOCK=1) devuelve ids de demo y no llama a nadie.
"""
import uuid

import httpx

from app.agente.casos import Caso
from app.agente.orquestador import deudas_resumen, objetivo
from app.agente.redactor import ESTUDIO, nombre_en_representacion
from app.agente.reglas_adapter import techo_negociacion
from app.config import env, modo_demo
from app.voz import eventos

API = "https://api.elevenlabs.io/v1"


def variables_dinamicas(caso: Caso) -> dict:
    d = caso.deuda()
    techo = techo_negociacion(d, caso.hallazgos)
    # nombre_estudio se mantiene por compatibilidad con el agente ya creado hasta re-correr configurar_agente.
    # nombre_usuario: sin nombre real (vacío, "Demo", "Cliente nuevo"...) el agente dice "en representación
    # de su cliente", nunca "de Demo" (C-17).
    return {"caso_id": caso.id, "nombre_usuario": nombre_en_representacion(caso.usuario.nombre), "nombre_estudio": ESTUDIO["nombre"],
            "acreedor": d.acreedor, "objetivo": objetivo(caso),
            # Siempre presente (ElevenLabs exige toda variable usada en el prompt): "0" = sin límite de cuota.
            "cuota_max_clp": str(caso.cuota_max_clp or 0),
            "techo_clp": str(techo or 0), "deudas_resumen": deudas_resumen(caso)}


class TelefoniaNoConfigurada(Exception):
    pass


def sesion_web(caso: Caso, cuota_max_clp: int | None = None) -> dict:
    """Credenciales de un solo uso para hablar con el agente desde el navegador (sin telefonía).

    conversation_token: WebRTC (recomendado). signed_url: WebSocket (respaldo). La API key nunca sale del backend.
    """
    if not caso.deuda_objetivo:
        raise ValueError("El caso no tiene una deuda negociable: no hay negociación por voz.")
    if cuota_max_clp:
        from app.agente.orquestador import fijar_cuota_max
        fijar_cuota_max(caso, cuota_max_clp)
    variables = variables_dinamicas(caso)
    if modo_demo("ELEVENLABS_API_KEY") or not env("ELEVENLABS_AGENT_ID"):
        r = {"conversation_token": "", "signed_url": "", "conversation_id": f"conv_demo_{uuid.uuid4().hex[:6]}", "demo": True}
    else:
        h = {"xi-api-key": env("ELEVENLABS_API_KEY")}
        q = {"agent_id": env("ELEVENLABS_AGENT_ID")}
        tok = httpx.get(f"{API}/convai/conversation/token", headers=h, params=q, timeout=15)
        url = httpx.get(f"{API}/convai/conversation/get-signed-url", headers=h, params=q, timeout=15)
        tok.raise_for_status()
        url.raise_for_status()
        r = {"conversation_token": tok.json()["token"], "signed_url": url.json()["signed_url"],
             "conversation_id": tok.json().get("conversation_id", ""), "demo": False}
    caso.estado = "negociando"
    eventos.evento(caso, "llamada_iniciada", "agente_voz",
                 {"canal": "web", "conversation_id": r["conversation_id"], "deuda_id": caso.deuda_objetivo,
                  "techo_clp": variables["techo_clp"], "demo": r["demo"]})
    return {**r, "dynamic_variables": variables}


def iniciar(caso: Caso, telefono_destino: str) -> dict:
    if not caso.deuda_objetivo:
        raise ValueError("El caso no tiene una deuda negociable: no se llama.")
    if not modo_demo("ELEVENLABS_API_KEY") and not env("ELEVENLABS_PHONE_NUMBER_ID"):
        raise TelefoniaNoConfigurada("Telefonía no configurada (falta ELEVENLABS_PHONE_NUMBER_ID): usar la sesión web, GET /api/voz/sesion-web.")
    variables = variables_dinamicas(caso)
    if modo_demo("ELEVENLABS_API_KEY"):
        r = {"success": True, "conversation_id": f"conv_demo_{uuid.uuid4().hex[:6]}",
             "callSid": f"CA_demo_{uuid.uuid4().hex[:8]}", "demo": True}
    else:
        resp = httpx.post(
            f"{API}/convai/twilio/outbound-call",
            headers={"xi-api-key": env("ELEVENLABS_API_KEY")},
            json={"agent_id": env("ELEVENLABS_AGENT_ID"),
                  "agent_phone_number_id": env("ELEVENLABS_PHONE_NUMBER_ID"),
                  "to_number": telefono_destino,
                  "conversation_initiation_client_data": {"dynamic_variables": variables}},
            timeout=30,
        )
        resp.raise_for_status()
        r = {**resp.json(), "demo": False}
    caso.estado = "negociando"
    eventos.evento(caso, "llamada_iniciada", "agente_voz",
                 {"conversation_id": r.get("conversation_id"), "callSid": r.get("callSid"),
                  "deuda_id": caso.deuda_objetivo, "techo_clp": variables["techo_clp"], "demo": r["demo"]})
    return r
