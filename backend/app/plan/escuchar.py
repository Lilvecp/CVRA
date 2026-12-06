"""Escuchar mi plan (A-6): la explicación "En simple" que YA aprobó el revisor, leída con la voz de Quita
(ElevenLabs). Accesibilidad para quien lee poco.

    POST /api/plan/escuchar   (mismo cuerpo que POST /api/plan) → audio/mpeg

Calcula el plan con explicar=true por la misma ruta de código que /api/plan. Nunca lee texto sin revisar: si
la explicación viene vacía o nadie la aprobó (revisado_por vacío), responde 409 y no llama a ElevenLabs.

Caché en disco por sha256 del texto que se lee (backend/cache/tts/): la del plan demo se commitea, así la demo
suena sin red. Una lectura en caché se sirve aunque falte ELEVENLABS_API_KEY; sin clave y sin caché, 503.
Si cambia la voz (ELEVENLABS_VOICE_ID) hay que borrar backend/cache/tts/.

Llama a la red: va en RUTAS_CON_RED (sin el candado global) y tiene su propio tope (limites.ESCUCHAR).
Precalentar la caché de la demo:  cd backend && .venv/bin/python -m app.plan.escuchar
"""
from __future__ import annotations

import hashlib
import json
import logging
import os
import re
import threading
from pathlib import Path

import anyio
import httpx
from fastapi import APIRouter, Depends, HTTPException, Response

from app import limites
from app.config import BACKEND_DIR, env, modo_demo
from app.plan.router import SolicitudPlan, plan
from app.voz.prompt import VOZ_POR_DEFECTO

log = logging.getLogger(__name__)

router = APIRouter(prefix="/api/plan", tags=["plan"])

TTS_URL = "https://api.elevenlabs.io/v1/text-to-speech/{voice_id}"
FORMATO = "mp3_44100_64"
# multilingual_v2: la mejor dicción en español; la latencia pesa poco porque cada texto se sintetiza una vez.
# Para bajar latencia: ELEVENLABS_TTS_LECTURA=eleven_flash_v2_5.
MODELO_POR_DEFECTO = "eleven_multilingual_v2"
# Solo los modelos v2.5 aceptan language_code; a los demás ElevenLabs les responde error si se lo mandan.
_CON_IDIOMA = ("eleven_flash_v2_5", "eleven_turbo_v2_5")
TIMEOUT_S = 30.0
MAX_TEXTO = 2500  # la explicación son 4 frases; esto es solo un techo de gasto
CACHE_DIR = BACKEND_DIR / "cache" / "tts"
SIN_EXPLICACION = "Todavía no hay una explicación revisada para leer."

_TTS = anyio.CapacityLimiter(3)  # llamadas simultáneas a ElevenLabs
_LOCKS: dict[str, threading.Lock] = {}
_LOCKS_LOCK = threading.Lock()


# --- Texto legible para voz: montos en pesos y porcentajes en palabras ---

_UNIDADES = (
    "cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis diecisiete "
    "dieciocho diecinueve veinte veintiuno veintidós veintitrés veinticuatro veinticinco veintiséis veintisiete "
    "veintiocho veintinueve"
).split()
_DECENAS = {3: "treinta", 4: "cuarenta", 5: "cincuenta", 6: "sesenta", 7: "setenta", 8: "ochenta", 9: "noventa"}
_CENTENAS = {1: "ciento", 2: "doscientos", 3: "trescientos", 4: "cuatrocientos", 5: "quinientos",
             6: "seiscientos", 7: "setecientos", 8: "ochocientos", 9: "novecientos"}


def _menor_mil(n: int) -> str:
    c, r = divmod(n, 100)
    partes = ["cien" if n == 100 else _CENTENAS[c]] if c else []
    if r:
        d, u = divmod(r, 10)
        partes.append(_UNIDADES[r] if r < 30 else _DECENAS[d] + (f" y {_UNIDADES[u]}" if u else ""))
    return " ".join(partes)


def _apocope(s: str) -> str:
    """'uno' delante de un sustantivo: 'veintiún mil', 'un millón', 'treinta y un pesos'."""
    if s.endswith("veintiuno"):
        return s[:-len("veintiuno")] + "veintiún"
    if s == "uno" or s.endswith(" uno"):
        return s[:-3] + "un"
    return s


def numero_en_palabras(n: int) -> str:
    """1071910 → 'un millón setenta y un mil novecientos diez'."""
    if n <= 0:
        return "cero"
    millones, resto = divmod(n, 1_000_000)
    miles, unidades = divmod(resto, 1000)
    partes = []
    if millones:
        partes.append("un millón" if millones == 1 else f"{_apocope(numero_en_palabras(millones))} millones")
    if miles:
        partes.append("mil" if miles == 1 else f"{_apocope(_menor_mil(miles))} mil")
    if unidades:
        partes.append(_menor_mil(unidades))
    return " ".join(partes)


def pesos_en_palabras(n: int) -> str:
    """45000 → 'cuarenta y cinco mil pesos'; 2000000 → 'dos millones de pesos'; 1 → 'un peso'."""
    if n == 1:
        return "un peso"
    palabras = _apocope(numero_en_palabras(n))
    return f"{palabras} de pesos" if n and n % 1_000_000 == 0 else f"{palabras} pesos"


_PESOS = re.compile(r"\$\s?(\d{1,3}(?:[. ]\d{3})+|\d+)(?:,\d+)?(?:\s*pesos\b)?", re.IGNORECASE)
_PCT = re.compile(r"(\d+)(?:[.,](\d+))?\s?%")


def _decimales(d: str) -> str:
    return " ".join(_UNIDADES[int(c)] for c in d) if d.startswith("0") else numero_en_palabras(int(d))


def texto_para_voz(texto: str) -> str:
    """'$45.000' → 'cuarenta y cinco mil pesos'; '57,8%' → 'cincuenta y siete coma ocho por ciento'.
    Solo cambia cómo se dicen las cifras: no agrega ni quita contenido."""
    t = _PESOS.sub(lambda m: pesos_en_palabras(int(re.sub(r"\D", "", m.group(1)))), texto)
    t = _PCT.sub(lambda m: numero_en_palabras(int(m.group(1)))
                 + (f" coma {_decimales(m.group(2))}" if m.group(2) else "") + " por ciento", t)
    return re.sub(r"\s+", " ", t).strip()


# --- Síntesis con caché ---

def clave_audio(texto_voz: str) -> str:
    return hashlib.sha256(texto_voz.encode("utf-8")).hexdigest()


def es_mp3(c: bytes) -> bool:
    return c.startswith(b"ID3") or (len(c) > 1 and c[0] == 0xFF and (c[1] & 0xE0) == 0xE0)


def _leer_cache(clave: str, carpeta: Path) -> bytes | None:
    try:
        audio = (carpeta / f"{clave}.mp3").read_bytes()
    except OSError:
        return None
    return audio if es_mp3(audio) else None


def _guardar_cache(clave: str, audio: bytes, carpeta: Path) -> None:
    try:
        carpeta.mkdir(parents=True, exist_ok=True)
        tmp = carpeta / f".{clave}.{threading.get_ident()}.tmp"
        tmp.write_bytes(audio)
        os.replace(tmp, carpeta / f"{clave}.mp3")
    except OSError as e:
        log.warning("No se pudo guardar el audio en caché: %s", type(e).__name__)


class SinVoz(Exception):
    """Falta ELEVENLABS_API_KEY (o DEFENSOR_MOCK=1) y el texto no está en caché."""


def sintetizar(texto_voz: str) -> bytes:
    """MP3 de ElevenLabs con la voz de Quita. Llama a la red: correr sin el candado (D64)."""
    modelo = env("ELEVENLABS_TTS_LECTURA", MODELO_POR_DEFECTO)
    cuerpo: dict = {"text": texto_voz, "model_id": modelo,
                    "voice_settings": {"stability": 0.5, "similarity_boost": 0.75}}
    if modelo in _CON_IDIOMA:
        cuerpo["language_code"] = "es"
    r = httpx.post(
        TTS_URL.format(voice_id=env("ELEVENLABS_VOICE_ID", VOZ_POR_DEFECTO)),
        params={"output_format": FORMATO},
        headers={"xi-api-key": env("ELEVENLABS_API_KEY"), "Accept": "audio/mpeg"},
        json=cuerpo,
        timeout=TIMEOUT_S,
    )
    r.raise_for_status()
    if not es_mp3(r.content):
        raise httpx.DecodingError("ElevenLabs no devolvió un MP3")
    return r.content


def audio_de(texto: str, carpeta: Path | None = None) -> bytes:
    """Audio de un texto ya revisado: de la caché en disco o, si no está, de ElevenLabs (y queda en caché)."""
    carpeta = carpeta or CACHE_DIR
    texto_voz = texto_para_voz(texto)[:MAX_TEXTO]
    clave = clave_audio(texto_voz)
    if (audio := _leer_cache(clave, carpeta)) is not None:
        return audio
    if modo_demo("ELEVENLABS_API_KEY"):
        raise SinVoz
    with _LOCKS_LOCK:
        lock = _LOCKS.setdefault(clave, threading.Lock())
    with lock:  # dos personas con el mismo plan: una sola llamada a ElevenLabs
        if (audio := _leer_cache(clave, carpeta)) is not None:
            return audio
        audio = sintetizar(texto_voz)
        _guardar_cache(clave, audio, carpeta)
        return audio


def explicacion_revisada(s: SolicitudPlan) -> str:
    """El texto "En simple" del plan, solo si el revisor lo aprobó. "" si no hay."""
    p = plan(s.model_copy(update={"explicar": True}))
    texto = (p.explicacion or "").strip()
    return texto if texto and p.revisado_por else ""


@router.post(
    "/escuchar",
    response_class=Response,
    dependencies=[Depends(limites.ESCUCHAR)],
    responses={200: {"content": {"audio/mpeg": {}}, "description": "La explicación revisada, en MP3"},
               409: {"description": SIN_EXPLICACION},
               503: {"description": "Sin ELEVENLABS_API_KEY y sin el audio en caché"}},
)
async def escuchar(s: SolicitudPlan) -> Response:
    texto = await anyio.to_thread.run_sync(explicacion_revisada, s)
    if not texto:
        raise HTTPException(409, SIN_EXPLICACION)
    try:
        audio = await anyio.to_thread.run_sync(audio_de, texto, limiter=_TTS)
    except SinVoz:
        raise HTTPException(503, "La lectura en voz no está disponible en este momento.") from None
    except httpx.HTTPError as e:
        log.warning("ElevenLabs TTS falló: %s", type(e).__name__)
        raise HTTPException(502, "No pudimos generar el audio. Prueba de nuevo en un rato.") from e
    return Response(audio, media_type="audio/mpeg", headers={"Cache-Control": "private, max-age=3600"})


def precalentar(carpeta_explicaciones: Path | None = None) -> None:
    """Audio de cada explicación aprobada que ya está en backend/cache/explicaciones (las de la demo se
    commitean junto con backend/cache/tts). Para sumar un plan: ábrelo una vez con la app corriendo."""
    from app.plan import opciones
    from app.plan.en_simple import limpiar_explicacion

    for f in sorted((carpeta_explicaciones or opciones.CACHE_DIR).glob("*.json")):
        try:
            r = json.loads(f.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        # El mismo texto que sirve opciones._leer_cache (saneado), si no la clave del audio no calza.
        texto = limpiar_explicacion(r.get("explicacion")) if isinstance(r, dict) else ""
        if not texto or not r.get("revisado_por"):
            continue
        audio = audio_de(texto)
        print(f"{f.stem} → tts/{clave_audio(texto_para_voz(texto))[:12]}….mp3 ({len(audio)} bytes)")


if __name__ == "__main__":
    precalentar()
