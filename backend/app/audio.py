"""Audio del cobrador (D75): una llamada grabada o un audio de voz → Voxtral (Mistral) lo transcribe →
la guardia revisa el texto (amenazas, cobro a terceros, cuenta personal, R12) y el contacto entra a la
deuda con su fecha y hora, así el motor vuelve a contar R04 (frecuencia) y R05 (horario).

    POST /api/casos/{caso_id}/audio-cobrador   (multipart: audio, deuda_id, fecha_hora?, medio?)

Sin MISTRAL_API_KEY usa la transcripción simulada de fixtures/audio_cobrador_demo.json. Con la nota de voz
de ejemplo del detector y sin Voxtral (sin clave o caído), la transcripción real de ese archivo (D100). El audio y el
texto no se guardan: en la línea de tiempo queda solo qué reglas saltaron (D51).
"""
from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path

import anyio
import httpx
from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from pydantic import BaseModel

from app import casos, limites
from app.config import FIXTURES_DIR, env, modo_demo
from app.eventos.store import ZONA, store
from app.guardia.guardia import Alerta, revisar_propuesta
from app.modelos import Contacto, Hallazgo, MedioContacto

router = APIRouter(tags=["audio"])

TRANSCRIPCION_URL = "https://api.mistral.ai/v1/audio/transcriptions"
MAX_AUDIO = 20 * 1024 * 1024
FIXTURE = FIXTURES_DIR / "audio_cobrador_demo.json"


def es_audio(contenido: bytes) -> bool:
    """MP3, WAV, M4A/MP4, OGG/Opus, WebM (grabación del navegador) o FLAC, por contenido."""
    c = contenido
    return (
        c.startswith((b"ID3", b"OggS", b"fLaC", b"\x1a\x45\xdf\xa3"))
        or (len(c) > 1 and c[0] == 0xFF and (c[1] & 0xE0) == 0xE0)  # MP3 sin etiqueta
        or (c[:4] == b"RIFF" and c[8:12] == b"WAVE")
        or c[4:8] == b"ftyp"
    )


# Nota de voz FICTICIA del detector (voz sintética) y lo que Voxtral transcribió de ella en la prueba en
# vivo del 6 dic. Si suben ese mismo archivo y Voxtral no está (sin clave o caído), se usa esa
# transcripción: es la de ese audio, no un texto inventado (modo "ejemplo").
EJEMPLO_AUDIO = Path(__file__).parent / "guardia" / "ejemplo_nota_voz.mp3"
TRANSCRIPCION_EJEMPLO = (
    "Le hablo de cobranzas. Si no paga hoy, vamos al embargo de sus bienes y llamaremos a su empleador. "
    "Transfiera a la cuenta RUT 18-765-432-1 a nombre de Jorge Muñoz y le limpiamos su DICOM hoy."
)


def es_audio_ejemplo(contenido: bytes) -> bool:
    try:
        return contenido == EJEMPLO_AUDIO.read_bytes()
    except OSError:
        return False


def transcribir_caso(contenido: bytes, nombre: str) -> tuple[str, str]:
    """transcribir() con el respaldo del audio de ejemplo. Llama a la red: correr sin el candado (D64)."""
    if es_audio_ejemplo(contenido):
        if modo_demo("MISTRAL_API_KEY"):
            return TRANSCRIPCION_EJEMPLO, "ejemplo"
        try:
            return transcribir(contenido, nombre)
        except httpx.HTTPError:
            return TRANSCRIPCION_EJEMPLO, "ejemplo"
    return transcribir(contenido, nombre)


def transcribir(contenido: bytes, nombre: str) -> tuple[str, str]:
    """Devuelve (texto, modo). Llama a la red: correr sin el candado (D64)."""
    if modo_demo("MISTRAL_API_KEY"):
        return json.loads(FIXTURE.read_text(encoding="utf-8"))["texto"], "demo"
    r = httpx.post(
        TRANSCRIPCION_URL,
        headers={"Authorization": f"Bearer {env('MISTRAL_API_KEY')}"},
        data={"model": env("MISTRAL_AUDIO_MODEL", "voxtral-mini-latest"), "language": "es"},
        files={"file": (nombre, contenido)},
        timeout=90,
    )
    r.raise_for_status()
    return (r.json().get("text") or "").strip(), "real"


class ResultadoAudio(BaseModel):
    transcripcion: str
    modo: str  # real | demo | ejemplo
    veredicto: str
    titulo: str
    consejo: str
    alertas: list[Alerta]
    contacto: Contacto
    hallazgos_nuevos: list[Hallazgo]


def _registrar(caso_id: str, deuda_id: str, contacto: Contacto, reglas: list[str], trace_id: str) -> list[Hallazgo]:
    """Con el candado: agrega el contacto, vuelve a correr el motor y devuelve los hallazgos que no estaban."""
    caso = store.caso(caso_id)
    if deuda_id not in caso.deudas:
        raise casos.Invalido(f"La deuda {deuda_id} no pertenece al caso {caso.id}.")
    # Por texto también: R05 da un hallazgo por contacto y R04 cambia la cantidad de la semana.
    antes = {(h.regla, h.deuda_id, h.texto) for h in store.hallazgos_de(caso)}
    store.deudas[deuda_id].contactos.append(contacto)
    store.evento(caso, "audio_transcrito", "sistema", trace_id,
                 {"deuda_id": deuda_id, "fecha_hora": contacto.fecha_hora.isoformat(), "medio": contacto.medio,
                  "alertas": reglas})
    casos.diagnosticar_caso(store, caso, trace_id)
    return [h for h in store.hallazgos_de(caso) if (h.regla, h.deuda_id, h.texto) not in antes]


@router.post("/api/casos/{caso_id}/audio-cobrador", response_model=ResultadoAudio, status_code=201,
             dependencies=[Depends(limites.AUDIO)])
async def audio_cobrador(
    request: Request,
    caso_id: str,
    audio: UploadFile = File(...),
    deuda_id: str = Form(...),
    fecha_hora: datetime | None = Form(None, description="Cuándo fue la llamada. Sin zona se asume Chile; sin dato, ahora."),
    medio: MedioContacto = Form("llamada"),
) -> ResultadoAudio:
    contenido = await audio.read(MAX_AUDIO + 1)
    if len(contenido) > MAX_AUDIO:
        raise HTTPException(413, "El audio pesa más de 20 MB.")
    if not es_audio(contenido):
        raise HTTPException(415, "Eso no parece un audio. Sube MP3, M4A, WAV, OGG o WebM.")
    try:
        texto, modo = await anyio.to_thread.run_sync(transcribir_caso, contenido, audio.filename or "audio")
    except httpx.HTTPError as e:
        raise HTTPException(502, "No pudimos transcribir el audio. Prueba de nuevo en un rato.") from e
    if not texto:
        raise HTTPException(422, "No se entendió nada en el audio.")
    revision = revisar_propuesta(texto)
    cuando = fecha_hora or datetime.now(ZONA)
    if cuando.tzinfo is None:
        cuando = cuando.replace(tzinfo=ZONA)
    contacto = Contacto(fecha_hora=cuando.replace(microsecond=0), medio=medio, fuente=f"audio:{audio.filename or 'audio'}")
    trace_id = request.headers.get("x-trace-id") or "audio"
    nuevos = await request.app.state.en_candado(
        request.app, _registrar, caso_id, deuda_id, contacto, [a.regla for a in revision.alertas], trace_id)
    return ResultadoAudio(transcripcion=texto, modo=modo, veredicto=revision.veredicto, titulo=revision.titulo,
                          consejo=revision.consejo, alertas=revision.alertas, contacto=contacto,
                          hallazgos_nuevos=nuevos)
