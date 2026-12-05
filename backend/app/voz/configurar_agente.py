"""Crea o actualiza el agente de ElevenLabs con el prompt, las tools, la voz y el LLM de app/voz/prompt.py.

Uso (cwd=backend):
  .venv/bin/python -m app.voz.configurar_agente --dry-run   # imprime el JSON, no toca la cuenta
  .venv/bin/python -m app.voz.configurar_agente             # crea el agente (o lo actualiza si hay ELEVENLABS_AGENT_ID)
  ... --sin-mistral                                          # usa el LLM nativo de ElevenLabs (respaldo)

Necesita ELEVENLABS_API_KEY, BACKEND_PUBLIC_URL (túnel o deploy), VOZ_WEBHOOK_SECRET y MISTRAL_API_KEY.
Solo toca el agente ELEVENLABS_AGENT_ID o crea uno nuevo: nunca otros agentes de la cuenta.
"""
import json
import sys

import httpx

from app.config import env
from app.voz.prompt import VOZ_POR_DEFECTO, config_agente

API = "https://api.elevenlabs.io/v1"
NOMBRE_SECRETO = "defensor_mistral_api_key"


def _h() -> dict:
    return {"xi-api-key": env("ELEVENLABS_API_KEY")}


def _secreto_mistral() -> str:
    """Guarda MISTRAL_API_KEY como secreto del workspace (una vez) y devuelve su secret_id."""
    r = httpx.get(f"{API}/convai/secrets", headers=_h(), timeout=30)
    r.raise_for_status()
    for s in r.json().get("secrets", []):
        if s.get("name") == NOMBRE_SECRETO:
            return s["secret_id"]
    r = httpx.post(f"{API}/convai/secrets", headers=_h(), timeout=30,
                   json={"type": "new", "name": NOMBRE_SECRETO, "value": env("MISTRAL_API_KEY")})
    r.raise_for_status()
    return r.json()["secret_id"]


def _asegurar_voz(voice_id: str) -> str:
    """Las voces de la biblioteca compartida hay que agregarlas a 'Mis voces' antes de usarlas en un agente."""
    if httpx.get(f"{API}/voices/{voice_id}", headers=_h(), timeout=30).status_code == 200:
        return voice_id
    r = httpx.get(f"{API}/shared-voices", headers=_h(), params={"search": voice_id, "page_size": 5}, timeout=30)
    compartida = next((v for v in r.json().get("voices", []) if v["voice_id"] == voice_id), None)
    if not compartida:
        sys.exit(f"La voz {voice_id} no existe en la cuenta ni en la biblioteca compartida. Fija ELEVENLABS_VOICE_ID.")
    if compartida.get("live_moderation_enabled"):
        sys.exit(f"La voz {voice_id} tiene live moderation y ElevenLabs no la permite en agentes. Elige otra.")
    r = httpx.post(f"{API}/voices/add/{compartida['public_owner_id']}/{voice_id}", headers=_h(), timeout=30,
                   json={"new_name": f"Defensor - {compartida['name']}"})
    r.raise_for_status()
    return r.json().get("voice_id", voice_id)


def main() -> None:
    dry = "--dry-run" in sys.argv
    usar_mistral = "--sin-mistral" not in sys.argv
    if dry:
        if not env("BACKEND_PUBLIC_URL"):
            print("AVISO: BACKEND_PUBLIC_URL vacío; las URLs de las tools salen relativas.", file=sys.stderr)
        cuerpo = config_agente(secret_id="<secret_id de MISTRAL_API_KEY>" if usar_mistral else None)
        print(json.dumps(cuerpo, ensure_ascii=False, indent=2))
        return

    faltan = [v for v in ("ELEVENLABS_API_KEY", "BACKEND_PUBLIC_URL", "VOZ_WEBHOOK_SECRET") if not env(v)]
    if usar_mistral and not env("MISTRAL_API_KEY"):
        faltan.append("MISTRAL_API_KEY (o usa --sin-mistral)")
    if faltan:
        sys.exit("Faltan variables en backend/.env: " + ", ".join(faltan))
    if not env("BACKEND_PUBLIC_URL").startswith("https://"):
        sys.exit("BACKEND_PUBLIC_URL debe ser https:// pública (túnel o deploy): ElevenLabs llama a las tools desde internet.")

    secret_id = _secreto_mistral() if usar_mistral else None
    voice_id = _asegurar_voz(env("ELEVENLABS_VOICE_ID", VOZ_POR_DEFECTO))
    cuerpo = config_agente(secret_id=secret_id, voice_id=voice_id)
    agente = env("ELEVENLABS_AGENT_ID")
    r = (httpx.patch(f"{API}/convai/agents/{agente}", json=cuerpo, headers=_h(), timeout=30) if agente
         else httpx.post(f"{API}/convai/agents/create", json=cuerpo, headers=_h(), timeout=30))
    if r.is_error:
        sys.exit(f"ElevenLabs respondió {r.status_code}: {r.text}")
    print("Agente listo:", r.json().get("agent_id", agente), "→ guardar en ELEVENLABS_AGENT_ID")
    print("LLM:", "Mistral (custom-llm)" if secret_id else "nativo ElevenLabs", "· voz:", voice_id)


if __name__ == "__main__":
    main()
