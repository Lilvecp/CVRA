"""Crea o actualiza el agente de ElevenLabs con el prompt y las tools de app/voz/prompt.py.

Uso (cwd=backend):
  .venv/bin/python -m app.voz.configurar_agente --dry-run      # imprime el JSON (pegar en el dashboard si la API cambia)
  .venv/bin/python -m app.voz.configurar_agente                # crea el agente (o lo actualiza si hay ELEVENLABS_AGENT_ID)
Necesita ELEVENLABS_API_KEY, BACKEND_PUBLIC_URL (ngrok o deploy) y VOZ_WEBHOOK_SECRET.
"""
import json
import sys

import httpx

from app.config import env
from app.voz.prompt import config_agente

API = "https://api.elevenlabs.io/v1/convai/agents"


def main() -> None:
    cuerpo = config_agente()
    if "--dry-run" in sys.argv or not env("ELEVENLABS_API_KEY"):
        print(json.dumps(cuerpo, ensure_ascii=False, indent=2))
        return
    if not env("BACKEND_PUBLIC_URL"):
        sys.exit("Falta BACKEND_PUBLIC_URL: ElevenLabs necesita una URL pública para llamar a las tools.")
    headers = {"xi-api-key": env("ELEVENLABS_API_KEY")}
    agente = env("ELEVENLABS_AGENT_ID")
    r = (httpx.patch(f"{API}/{agente}", json=cuerpo, headers=headers, timeout=30) if agente
         else httpx.post(f"{API}/create", json=cuerpo, headers=headers, timeout=30))
    if r.is_error:
        sys.exit(f"ElevenLabs respondió {r.status_code}: {r.text}")
    print("Agente listo:", r.json().get("agent_id", agente), "→ guardar en ELEVENLABS_AGENT_ID")


if __name__ == "__main__":
    main()
