"""Cliente mínimo de Mistral Large (chat completions). Sin clave devuelve None y el llamador usa su texto fijo."""
import json
import re
import logging

import httpx

from app.config import env, modo_demo

URL = "https://api.mistral.ai/v1/chat/completions"
log = logging.getLogger(__name__)


def _texto(content) -> str:
    """mistral-large-latest razona: content puede ser una lista de chunks (thinking + text). Solo se usan los text."""
    if isinstance(content, list):
        content = "".join(c.get("text", "") for c in content if isinstance(c, dict) and c.get("type") == "text")
    content = (content or "").strip()
    if content.startswith("```"):
        content = re.sub(r"^```(?:json)?\s*|\s*```$", "", content)
    return content


def chat_json(sistema: str, usuario: str, temperatura: float = 0.2, modelo: str | None = None,
              timeout: float = 45) -> dict | None:
    """Pide una respuesta JSON. None si no hay clave o si falla (el llamador cae al texto determinista)."""
    if modo_demo("MISTRAL_API_KEY"):
        return None
    try:
        r = httpx.post(
            URL,
            headers={"Authorization": f"Bearer {env('MISTRAL_API_KEY')}"},
            json={
                "model": modelo or env("MISTRAL_CHAT_MODEL", "mistral-large-latest"),
                "temperature": temperatura,
                "response_format": {"type": "json_object"},
                "messages": [{"role": "system", "content": sistema}, {"role": "user", "content": usuario}],
            },
            timeout=timeout,
        )
        r.raise_for_status()
        return json.loads(_texto(r.json()["choices"][0]["message"]["content"]))
    except Exception as e:  # noqa: BLE001 — la demo no se cae por el LLM
        log.warning("Mistral falló, se usa texto determinista: %s", e)
        return None
