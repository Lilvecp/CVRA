"""API de Defensor de Deudas.

Correr: cd backend && .venv/bin/uvicorn app.main:app --reload
Docs interactivas: http://localhost:8000/docs
"""

from __future__ import annotations

import asyncio
import hmac
import json
import os
import uuid
from contextlib import asynccontextmanager
from datetime import date
from pathlib import Path
from typing import Annotated

import anyio
from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app import casos, sinteticos
from app.eventos.persistencia import Persistencia
from app.eventos.store import NoEncontrado, store
from app.modelos import (
    Acuerdo,
    AcuerdoIn,
    Caso,
    CasoCompleto,
    CasoCrear,
    Deuda,
    DeudaIn,
    Evento,
    Hallazgo,
    OfertaIn,
    Pago,
    PagoIn,
    ResumenCaso,
    Validacion,
)

RUTA_MOCK = Path(__file__).resolve().parents[2] / "fixtures" / "ocr_mock.json"
FECHA_DEMO = "2026-12-06"

# Seguridad mínima para el demo (ver docs/decisiones-renato.md, sección Seguridad):
# - MODO_DEMO=1 habilita seed, reinicio y la confirmación simulada de pagos. Por defecto apagado.
# - API_KEY: toda ruta salvo /api/salud exige el header X-Api-Key. Fuera de MODO_DEMO es
#   obligatoria: sin ella la API no arranca (falla cerrado).
MODO_DEMO = os.getenv("MODO_DEMO", "0") == "1"
RUTAS_PUBLICAS = {"/api/salud", "/api/payku/notificacion"}
API_KEY = os.getenv("API_KEY")
# DB_PATH: archivo SQLite donde se guarda el estado tras cada escritura. Sin él, solo memoria.
DB_PATH = os.getenv("DB_PATH")
persistencia: Persistencia | None = None


def sembrar_demo() -> Caso:
    """Carga el caso simulado de fixtures/ocr_mock.json y lo diagnostica."""
    datos = json.loads(RUTA_MOCK.read_text(encoding="utf-8"))
    caso = casos.crear_caso(store, CasoCrear.model_validate(datos), trace_id="seed")
    fecha = casos.hoy() if os.getenv("FECHA_REFERENCIA") else date.fromisoformat(FECHA_DEMO)
    return casos.diagnosticar_caso(store, caso, "seed", fecha)


@asynccontextmanager
async def lifespan(app_: FastAPI):
    global persistencia
    # Candado asíncrono: las peticiones esperan en el event loop sin ocupar hilos (D63). Se crea
    # aquí para quedar ligado al loop que atiende las peticiones.
    app_.state.candado = asyncio.Lock()
    if not MODO_DEMO and not API_KEY:
        raise RuntimeError("Falta API_KEY. Defínela, o usa MODO_DEMO=1 para desarrollo local.")
    cargado = False
    if DB_PATH:
        persistencia = Persistencia(DB_PATH)
        cargado = persistencia.cargar(store)
    if MODO_DEMO and not cargado:
        sembrar_demo()
        if persistencia:
            persistencia.guardar(store)
    try:
        yield
    finally:
        if persistencia:
            persistencia.cerrar()
            persistencia = None


# Lo que llama ElevenLabs (no manda X-Api-Key). Lista explícita: una ruta nueva de voz pide la key por defecto.
RUTAS_ELEVENLABS = {
    "/api/webhooks/elevenlabs",
    "/api/voz/citas",
    "/api/voz/fallos",
    "/api/voz/ofertas/validar",
    "/api/voz/acuerdos",
    "/api/voz/destino/verificar",
}


def ruta_publica(ruta: str) -> bool:
    """Rutas sin X-Api-Key: salud, webhook de Payku y lo que llama ElevenLabs (D64).

    Las tools de voz exigen su propio secreto (X-Defensor-Secret) y el webhook de ElevenLabs
    verifica su firma HMAC. `/api/voz/llamadas` y `/api/voz/sesion-web` las usa el front y sí piden la key.
    """
    return ruta in RUTAS_PUBLICAS or ruta in RUTAS_ELEVENLABS or ruta.startswith("/api/voz/casos/")


def requiere_api_key(request: Request, x_api_key: Annotated[str | None, Header()] = None) -> None:
    # El webhook de Payku no manda X-Api-Key; es seguro porque solo dispara un GET a Payku (C08).
    if ruta_publica(request.url.path) or (API_KEY is None and MODO_DEMO):
        return
    if API_KEY is None:
        raise HTTPException(status_code=401, detail="API sin API_KEY configurada")
    if x_api_key is None or not hmac.compare_digest(x_api_key, API_KEY):
        raise HTTPException(status_code=401, detail="Falta o es incorrecto el header X-Api-Key")


async def serializar(request: Request):
    """Una petición a la vez sobre el store (D63), y al terminar guarda en SQLite si el estado cambió
    (D62), con el candado todavía tomado: la foto nunca queda a medio escribir. También guarda los
    rechazos (422), que dejan eventos. Un POST sin efecto (404, 400) no escribe.

    El candado es de asyncio: quien espera no bloquea un hilo del pool, así que no hay deadlock
    aunque lleguen más peticiones que hilos."""
    async with request.app.state.candado:
        antes = store.version
        try:
            yield
        finally:
            if persistencia and store.version != antes:
                await anyio.to_thread.run_sync(persistencia.guardar, store)


def solo_demo() -> None:
    if not MODO_DEMO:
        raise HTTPException(status_code=404, detail="Solo disponible con MODO_DEMO=1")


app = FastAPI(
    title="Defensor de Deudas API",
    version="0.2.0",
    lifespan=lifespan,
    dependencies=[Depends(requiere_api_key), Depends(serializar)],
    # Las docs no pasan por la API key: solo se publican en modo demo.
    docs_url="/docs" if MODO_DEMO else None,
    redoc_url=None,
    openapi_url="/openapi.json" if MODO_DEMO else None,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("CORS_ORIGINS", "http://localhost:3000").split(","),
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "X-Api-Key", "X-Trace-Id"],
)


@app.exception_handler(NoEncontrado)
async def _no_encontrado(_: Request, e: NoEncontrado):
    return JSONResponse(status_code=404, content={"detail": f"No existe {e.args[0]}"})


@app.exception_handler(casos.Invalido)
async def _invalido(_: Request, e: casos.Invalido):
    return JSONResponse(status_code=400, content={"detail": str(e)})


@app.exception_handler(casos.ErrorPasarela)
async def _pasarela(_: Request, e: casos.ErrorPasarela):
    return JSONResponse(status_code=502, content={"detail": f"Error con Payku: {e}"})


@app.exception_handler(casos.Rechazado)
async def _rechazado(_: Request, e: casos.Rechazado):
    return JSONResponse(status_code=422, content={"detail": str(e), "validacion": e.validacion.model_dump()})


def trace(x_trace_id: Annotated[str | None, Header()] = None) -> str:
    return x_trace_id or uuid.uuid4().hex[:16]


Trace = Annotated[str, Depends(trace)]


@app.get("/api/salud")
def salud() -> dict:
    return {"ok": True, "casos": len(store.casos)}


# --- Caso --------------------------------------------------------------------


@app.post("/api/casos", status_code=201)
def crear_caso(datos: CasoCrear, trace_id: Trace) -> Caso:
    return casos.crear_caso(store, datos, trace_id)


@app.get("/api/casos")
def listar_casos() -> list[Caso]:
    return list(store.casos.values())


@app.get("/api/casos/{caso_id}")
def obtener_caso(caso_id: str) -> Caso:
    return store.caso(caso_id)


@app.get("/api/casos/{caso_id}/completo")
def caso_completo(caso_id: str) -> CasoCompleto:
    return casos.completo(store, store.caso(caso_id))


@app.post("/api/casos/{caso_id}/deudas", status_code=201)
def cargar_deudas(caso_id: str, deudas: list[DeudaIn], trace_id: Trace) -> list[Deuda]:
    """Recibe el JSON del OCR (Andy)."""
    return casos.agregar_deudas(store, store.caso(caso_id), deudas, trace_id)


# --- Diagnóstico -------------------------------------------------------------


@app.post("/api/casos/{caso_id}/diagnostico")
def diagnosticar(caso_id: str, trace_id: Trace) -> list[Hallazgo]:
    caso = casos.diagnosticar_caso(store, store.caso(caso_id), trace_id)
    return store.hallazgos_de(caso)


@app.get("/api/casos/{caso_id}/diagnostico")
def ver_diagnostico(caso_id: str) -> list[Hallazgo]:
    return store.hallazgos_de(store.caso(caso_id))


# --- Ofertas y acuerdos (R07) ------------------------------------------------


@app.post("/api/casos/{caso_id}/ofertas/validar")
def validar_oferta(caso_id: str, oferta: OfertaIn, trace_id: Trace) -> Validacion:
    _, validacion = casos.validar_oferta(store, store.caso(caso_id), oferta, trace_id, "usuario")
    return validacion


@app.post("/api/casos/{caso_id}/acuerdos", status_code=201)
def registrar_acuerdo(caso_id: str, datos: AcuerdoIn, trace_id: Trace) -> Acuerdo:
    return casos.registrar_acuerdo(store, store.caso(caso_id), datos, trace_id, "usuario")


# --- Pagos (R08) -------------------------------------------------------------


@app.post("/api/casos/{caso_id}/pagos", status_code=201)
def crear_pago(caso_id: str, datos: PagoIn, trace_id: Trace) -> Pago:
    return casos.crear_pago(store, store.caso(caso_id), datos, trace_id)


@app.post("/api/casos/{caso_id}/pagos/{pago_id}/simular-confirmacion", dependencies=[Depends(solo_demo)])
def simular_confirmacion(caso_id: str, pago_id: str, trace_id: Trace, exito: bool = True) -> Pago:
    """MOCK mientras no está el webhook de Payku: marca el pago como pagado o fallido."""
    return casos.confirmar_pago(store, store.caso(caso_id), pago_id, trace_id, exito)


@app.post("/api/casos/{caso_id}/pagos/{pago_id}/verificar")
def verificar_pago(caso_id: str, pago_id: str, trace_id: Trace) -> Pago:
    """Consulta el estado real en Payku y lo aplica. El front lo usa para refrescar (polling)."""
    return casos.verificar_pago(store, store.caso(caso_id), pago_id, trace_id)


@app.post("/api/payku/notificacion")
async def notificacion_payku(request: Request, caso: str, pago: str, trace_id: Trace) -> dict:
    """Webhook `urlnotify` de Payku. No confía en el cuerpo: solo dispara la verificación por GET (C08)."""
    c = store.caso(caso)
    cuerpo = (await request.body())[:2000].decode(errors="replace")
    store.evento(c, "webhook_recibido", "sistema", trace_id, {"pago_id": pago, "cuerpo": cuerpo})
    p = casos.verificar_pago(store, c, pago, trace_id)
    return {"ok": True, "estado": p.estado}


# --- Bandeja del estudio -----------------------------------------------------


@app.get("/api/estudio/casos")
def bandeja_estudio(dias_alerta: int = 90) -> list[ResumenCaso]:
    """Todos los casos con prescritas, plazos por vencer, interrupciones (R01b) y plata en juego."""
    return casos.bandeja(store, dias_alerta=dias_alerta)


# --- Línea de tiempo ---------------------------------------------------------


@app.get("/api/casos/{caso_id}/timeline")
def timeline(caso_id: str) -> list[Evento]:
    return store.timeline(store.caso(caso_id))


# --- Demo --------------------------------------------------------------------


@app.post("/api/demo/sinteticos", status_code=201, dependencies=[Depends(solo_demo)])
def generar_sinteticos(trace_id: Trace, n: int = Query(100, ge=1, le=500), semilla: int = 42) -> list[ResumenCaso]:
    """Agrega n casos SIMULADOS (simulado=true) ya diagnosticados, para la bandeja del estudio."""
    fecha = casos.hoy()
    ids = set()
    for datos in sinteticos.generar(n, fecha, semilla):
        caso = casos.crear_caso(store, datos, trace_id, simulado=True)
        casos.diagnosticar_caso(store, caso, trace_id, fecha)
        ids.add(caso.id)
    return [f for f in casos.bandeja(store) if f.caso_id in ids]


@app.post("/api/demo/reiniciar", dependencies=[Depends(solo_demo)])
def reiniciar_demo() -> CasoCompleto:
    """Borra todo y vuelve a cargar el caso simulado (queda como cas_01)."""
    store.reiniciar()
    return casos.completo(store, sembrar_demo())


# --- Parte de Andy: OCR, guardia, voz y documentos (vía app/puente.py, D63) ---

from app import puente  # noqa: E402
from app.guardia.router import router as guardia_router  # noqa: E402
from app.ocr.router import router as ocr_router  # noqa: E402
from app.voz.router import router as voz_router  # noqa: E402

puente.conectar()
for _r in (puente.router, ocr_router, guardia_router, voz_router):
    app.include_router(_r)
