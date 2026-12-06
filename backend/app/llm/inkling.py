"""Cliente mínimo de Inkling 2 Mini (Velum), compatible con OpenAI /chat/completions.

Ver docs/apis-creativas.md. Sin clave (o con DEFENSOR_MOCK=1) devuelve None sin tocar la red y el
llamador cae a Mistral y luego al texto determinista. Inkling razona siempre: los tokens de
razonamiento se descuentan de max_tokens, por eso se piden 2000 con reasoning_effort "low".
"""
import json
import logging
import re
import time

import httpx

from app.config import env, modo_demo

log = logging.getLogger(__name__)

BASE_URL = "https://inkling.velum.sh/v1"
MODELO = "inkling-2-mini"
TIMEOUT = 8.0
MAX_TOKENS = 2000


def disponible() -> bool:
    return not modo_demo("INKLING_API_KEY")


def _texto(content) -> str:
    """content puede venir como string, como lista de chunks o null (si se acabaron los tokens razonando)."""
    if isinstance(content, list):
        content = "".join(c.get("text", "") for c in content if isinstance(c, dict) and c.get("type") in ("text", "output_text"))
    content = (content or "").strip()
    if content.startswith("```"):
        content = re.sub(r"^```(?:json)?\s*|\s*```$", "", content).strip()
    return content


def parsear_json(content) -> dict | None:
    """Parseo robusto: JSON directo, sin cercas de código, o el primer objeto {...} dentro del texto."""
    texto = _texto(content)
    if not texto:
        return None
    try:
        r = json.loads(texto)
        return r if isinstance(r, dict) else None
    except ValueError:
        pass
    ini, fin = texto.find("{"), texto.rfind("}")
    if ini == -1 or fin <= ini:
        return None
    try:
        r = json.loads(texto[ini:fin + 1])
        return r if isinstance(r, dict) else None
    except ValueError:
        return None


def _restante(timeout: float, deadline: float | None) -> float:
    """Segundos que le quedan a la próxima petición: el menor entre `timeout` y lo que falta para `deadline`
    (time.monotonic()). Así el reintento sin response_format no suma otro timeout completo."""
    return timeout if deadline is None else min(timeout, deadline - time.monotonic())


def _timeout_httpx(segundos: float) -> httpx.Timeout:
    return httpx.Timeout(segundos, connect=min(segundos, 2.0))


def chat_json(sistema: str, usuario: str, timeout: float = TIMEOUT, deadline: float | None = None) -> dict | None:
    """Pide una respuesta JSON a Inkling. None si no hay clave, si tarda más de `timeout`, si se pasa de
    `deadline` (time.monotonic()) o si falla. Los cortes son timeouts reales de httpx, no medición después."""
    if not disponible():
        return None
    if _restante(timeout, deadline) <= 0.1:
        return None
    url = env("INKLING_BASE_URL", BASE_URL).rstrip("/") + "/chat/completions"
    cuerpo = {
        "model": env("INKLING_MODEL", MODELO),
        "max_tokens": MAX_TOKENS,
        "reasoning_effort": "low",
        "temperature": 0.2,
        "response_format": {"type": "json_object"},
        "messages": [{"role": "system", "content": sistema}, {"role": "user", "content": usuario}],
    }
    headers = {"Authorization": f"Bearer {env('INKLING_API_KEY')}"}
    try:
        with httpx.Client() as cliente:
            r = cliente.post(url, headers=headers, json=cuerpo, timeout=_timeout_httpx(_restante(timeout, deadline)))
            if r.status_code in (400, 422):
                # Si el endpoint no acepta response_format o reasoning_effort, reintenta una vez sin ellos.
                cuerpo.pop("response_format", None)
                cuerpo.pop("reasoning_effort", None)
                if (queda := _restante(timeout, deadline)) <= 0.1:
                    return None
                r = cliente.post(url, headers=headers, json=cuerpo, timeout=_timeout_httpx(queda))
            r.raise_for_status()
            return parsear_json(r.json()["choices"][0]["message"].get("content"))
    except Exception as e:  # noqa: BLE001 — la demo no se cae por el LLM
        log.warning("Inkling falló, sigue el respaldo: %s", type(e).__name__)
        return None
