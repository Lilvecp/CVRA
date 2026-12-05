"""Llamada saliente: ElevenLabs Conversational AI + Twilio.

POST https://api.elevenlabs.io/v1/convai/twilio/outbound-call
Sin ELEVENLABS_API_KEY (o DEFENSOR_MOCK=1) devuelve ids de demo y no llama a nadie.
"""
import uuid

import httpx

from app.agente import casos
from app.agente.casos import Caso
from app.agente.orquestador import deudas_resumen
from app.agente.redactor import ESTUDIO
from app.agente.reglas_adapter import techo_negociacion
from app.config import env, modo_demo

API = "https://api.elevenlabs.io/v1"


def variables_dinamicas(caso: Caso) -> dict:
    d = caso.deuda()
    techo = techo_negociacion(d, caso.hallazgos)
    return {"caso_id": caso.id, "nombre_usuario": caso.usuario.nombre, "nombre_estudio": ESTUDIO["nombre"],
            "acreedor": d.acreedor,
            "techo_clp": str(techo or 0), "deudas_resumen": deudas_resumen(caso)}


def iniciar(caso: Caso, telefono_destino: str) -> dict:
    if not caso.deuda_objetivo:
        raise ValueError("El caso no tiene una deuda negociable: no se llama.")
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
    casos.evento(caso, "llamada_iniciada", "agente_voz",
                 {"conversation_id": r.get("conversation_id"), "callSid": r.get("callSid"),
                  "deuda_id": caso.deuda_objetivo, "techo_clp": variables["techo_clp"], "demo": r["demo"]})
    return r
