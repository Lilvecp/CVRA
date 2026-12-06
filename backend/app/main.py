"""API de Quita.

Correr: cd backend && .venv/bin/uvicorn app.main:app --reload
Docs interactivas: http://localhost:8000/docs
"""

from __future__ import annotations

import asyncio
import hmac
import json
import os
import time
import uuid
from contextlib import asynccontextmanager
from datetime import date
from pathlib import Path
from typing import Annotated

import anyio
from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app import casos, limites, sinteticos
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
    Suscripcion,
    SuscripcionIn,
    Validacion,
)

RUTA_MOCK = Path(__file__).resolve().parents[2] / "fixtures" / "ocr_mock.json"
FECHA_DEMO = "2026-12-06"

# Seguridad mínima para el demo (ver docs/decisiones-renato.md, sección Seguridad):
# - MODO_DEMO=1 habilita seed, reinicio y la confirmación simulada de pagos. Por defecto apagado.
# - API_KEY: toda ruta salvo /api/salud exige el header X-Api-Key. Fuera de MODO_DEMO es
#   obligatoria: sin ella la API no arranca (falla cerrado).
MODO_DEMO = os.getenv("MODO_DEMO", "0") == "1"
# El detector del QR es público (D69): no guarda el texto, lo corta y limita por IP.
# El webhook de la suscripción también (D70, C23): solo dispara un GET a Payku.
# El detector de links (D78) también: Firecrawl con anti-SSRF y tope propio (limites.LINK); el aviso de ejemplo es estático.
RUTAS_PUBLICAS = {"/api/salud", "/api/payku/notificacion", "/api/payku/suscripcion", "/detector",
                  "/api/guardia/revisar", "/api/guardia/revisar-imagen",
                  "/api/guardia/revisar-link", "/detector/ejemplo-aviso",
                  # A-5: nota de voz del cobrador (Voxtral, tope propio limites.AUDIO_DETECTOR) y su ejemplo estático.
                  "/api/guardia/revisar-audio", "/detector/ejemplo-nota-voz",
                  # A-2 (D87): la voz del QR del juez. La sesión no recibe caso (copia nueva del de demo) y tiene tope propio.
                  "/voz", "/api/voz/demo/sesion", "/api/voz/demo/eventos",
                  # T-11: resumen de la llamada de /voz (Inkling con respaldo determinista, tope VOZ_JUEZ_EVENTOS).
                  "/api/voz/demo/resumen"}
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


# D93: la bandeja del estudio arranca llena (cas_01 + 99 simulados, cas_24 = Camila I., la cuenta demo de
# persona), igual que si el front hubiera pedido POST /api/demo/sinteticos?n=99. Por defecto solo en Render
# (RENDER=true, sin disco: cada deploy borra el estado); en local y en los tests queda apagado salvo
# DEMO_SEMBRAR_BANDEJA=1, para no cambiar los casos que esperan los tests ni `make demo`.
SEMBRAR_BANDEJA = os.getenv("DEMO_SEMBRAR_BANDEJA", "1" if os.getenv("RENDER") == "true" else "0") == "1"
BANDEJA_DEMO_N, BANDEJA_DEMO_SEMILLA = 99, 42  # lo que pide el front (entrar.tsx, lib/api.ts, casos.tsx)


def agregar_sinteticos(n: int, semilla: int, trace_id: str) -> set[str]:
    """n casos SIMULADOS ya diagnosticados (D54). El mismo camino para el endpoint y el arranque."""
    fecha = casos.hoy()
    ids = set()
    for datos in sinteticos.generar(n, fecha, semilla):
        caso = casos.crear_caso(store, datos, trace_id, simulado=True)
        casos.diagnosticar_caso(store, caso, trace_id, fecha)
        ids.add(caso.id)
    return ids


def sembrar_bandeja_demo() -> int:
    """Idempotente: agrega los 99 simulados solo si no hay ninguno y el único caso correlativo es cas_01
    (los de internet tienen id aleatorio y no cuentan). Así quedan los mismos ids que genera el front
    (cas_02..cas_100) y el front, que solo los pide si falta cas_24 o la bandeja no tiene simulados, no
    los duplica. Devuelve cuántos agregó."""
    if any(c.simulado for c in store.casos.values()):
        return 0
    if {cid for cid in store.casos if cid.removeprefix("cas_").isdigit()} != {"cas_01"}:
        return 0
    return len(agregar_sinteticos(BANDEJA_DEMO_N, BANDEJA_DEMO_SEMILLA, "seed"))


@asynccontextmanager
async def lifespan(app_: FastAPI):
    global persistencia
    # Candado asíncrono: las peticiones esperan en el event loop sin ocupar hilos (D63). Se crea
    # aquí para quedar ligado al loop que atiende las peticiones.
    app_.state.candado = asyncio.Lock()
    _ultima_consulta_webhook.clear()
    if not MODO_DEMO and not API_KEY:
        raise RuntimeError("Falta API_KEY. Defínela, o usa MODO_DEMO=1 para desarrollo local.")
    if DB_PATH:
        persistencia = Persistencia(DB_PATH)
        persistencia.cargar(store)
        puente.reconstruir_casos_publicos()
    if MODO_DEMO and (not store.casos or SEMBRAR_BANDEJA):
        antes = store.version
        if not store.casos:
            store.reiniciar()  # un estado vacío puede conservar el contador de un caso ya borrado
            sembrar_demo()
        if SEMBRAR_BANDEJA:
            sembrar_bandeja_demo()  # D93: no-op si ya hay simulados (p. ej. cargados de SQLite)
        if persistencia and store.version != antes:
            persistencia.guardar(store)
    try:
        yield
    finally:
        if persistencia:
            persistencia.cerrar()
            persistencia = None


# Lo que llama ElevenLabs (no manda X-Api-Key). Lista explícita: una ruta nueva de voz pide la key por defecto.
RUTAS_ELEVENLABS = {
    ("GET", "/api/voz/casos/{caso_id}"),
    ("POST", "/api/webhooks/elevenlabs"),
    ("POST", "/api/voz/citas"),
    ("POST", "/api/voz/fallos"),
    ("POST", "/api/voz/ofertas/validar"),
    ("POST", "/api/voz/acuerdos"),
    ("POST", "/api/voz/destino/verificar"),
}


def ruta_publica(metodo: str, plantilla: str) -> bool:
    if metodo == "GET" and plantilla in {"/api/guardia/estadisticas", "/api/metricas/tecnicas"}:
        return True
    return plantilla in RUTAS_PUBLICAS or (metodo, plantilla) in RUTAS_ELEVENLABS


def requiere_api_key(request: Request, x_api_key: Annotated[str | None, Header()] = None) -> None:
    # El webhook de Payku no manda X-Api-Key; es seguro porque solo dispara un GET a Payku (C08).
    if ruta_publica(request.method, request.scope["route"].path) or (API_KEY is None and MODO_DEMO):
        return
    if API_KEY is None:
        raise HTTPException(status_code=401, detail="API sin API_KEY configurada")
    if x_api_key is None or not hmac.compare_digest(x_api_key, API_KEY):
        raise HTTPException(status_code=401, detail="Falta o es incorrecto el header X-Api-Key")


# Rutas que llaman a Payku por la red: no toman el candado global; lo toman solo en tramos
# cortos antes y después de la llamada (D64).
RUTAS_CON_RED = {
    "/api/casos/{caso_id}/pagos",
    "/api/casos/{caso_id}/pagos/{pago_id}/verificar",
    "/api/payku/notificacion",
    "/api/casos/{caso_id}/suscripcion",
    "/api/casos/{caso_id}/suscripcion/verificar",
    "/api/payku/suscripcion",
    "/api/ocr",
    # OCR de Mistral sin tocar el store: no toman el candado global mientras leen (A-9).
    "/api/ocr/contrato",
    "/api/ocr/simulacion-credito",
    "/api/ocr/notificacion",
    "/api/plan",
    # El detector de texto no toca el store; con ?responder=1 espera hasta 4 s a Inkling (T-10, D103).
    "/api/guardia/revisar",
    "/api/guardia/revisar-imagen",
    "/api/guardia/revisar-link",
    "/api/guardia/revisar-audio",
    "/api/casos/desde-ocr",
    "/api/casos/{caso_id}/actualizar-informes",
    "/api/casos/{caso_id}/documentos",
    "/api/casos/{caso_id}/acuerdos/{acuerdo_id}/documento",
    "/api/casos/{caso_id}/propuesta-repactacion",
    "/api/voz/citas",
    "/api/voz/fallos",
    "/api/voz/llamadas",
    "/api/voz/sesion-web",
    "/api/voz/demo/sesion",
    "/api/voz/demo/resumen",  # T-11: solo lee el store; espera hasta 4 s a Inkling sin el candado global
    "/api/casos/{caso_id}/audio-cobrador",
    "/api/plan/por-que",
    "/api/plan/escuchar",
    "/api/casos/{caso_id}/alertas",
    "/api/casos/{caso_id}/derivar",
}
# Los GET de RUTAS_CON_RED que tampoco toman el candado global (solo leen, o no tocan el store).
GETS_CON_RED = {"/api/voz/sesion-web", "/api/plan/por-que", "/api/casos/{caso_id}/alertas"}
ESPERA_MAXIMA_CANDADO_S = 15


async def _tomar_candado(app_: FastAPI) -> None:
    try:
        await asyncio.wait_for(app_.state.candado.acquire(), ESPERA_MAXIMA_CANDADO_S)
    except TimeoutError:
        raise HTTPException(status_code=503, detail="API ocupada, reintente en unos segundos") from None


async def _soltar_y_guardar(app_: FastAPI, antes: int) -> None:
    """Toma la foto con el candado (consistente), lo suelta y escribe en SQLite sin él (D62, D64)."""
    foto = None
    try:
        if persistencia and store.version != antes:
            foto = await anyio.to_thread.run_sync(persistencia.foto, store)
    finally:
        app_.state.candado.release()
    if foto:
        await anyio.to_thread.run_sync(persistencia.escribir, *foto)


async def serializar(request: Request):
    """Una petición a la vez sobre el store (D63). Al terminar guarda en SQLite si el estado cambió,
    también en los rechazos (422), que dejan eventos. Un POST sin efecto (404, 400) no escribe.

    Candado de asyncio: quien espera no ocupa un hilo del pool (sin deadlock), con espera acotada
    (503). Las rutas que hablan con Payku lo toman por tramos, nunca durante la llamada de red."""
    ruta = request.scope.get("route")
    if getattr(ruta, "path", None) in RUTAS_CON_RED and (request.method == "POST" or ruta.path in GETS_CON_RED):
        yield
        return
    await _tomar_candado(request.app)
    antes = store.version
    try:
        yield
    finally:
        await _soltar_y_guardar(request.app, antes)


async def en_candado(app_: FastAPI, fn, *args):
    """Ejecuta `fn` (síncrona, toca el store) con el candado tomado, en un hilo, y guarda si cambió."""
    await _tomar_candado(app_)
    antes = store.version
    try:
        return await anyio.to_thread.run_sync(fn, *args)
    finally:
        await _soltar_y_guardar(app_, antes)


# Webhook público: como mucho una consulta a Payku por pago cada tantos segundos (D64).
_ultima_consulta_webhook: dict[str, float] = {}
INTERVALO_WEBHOOK_S = 5.0


def solo_demo() -> None:
    if not MODO_DEMO:
        raise HTTPException(status_code=404, detail="Solo disponible con MODO_DEMO=1")


app = FastAPI(
    title="Quita API",
    version="0.2.0",
    lifespan=lifespan,
    dependencies=[Depends(requiere_api_key), Depends(serializar)],
    # Las docs no pasan por la API key: solo se publican en modo demo.
    docs_url="/docs" if MODO_DEMO else None,
    redoc_url=None,
    openapi_url="/openapi.json" if MODO_DEMO else None,
)
# Subidas abiertas a internet: un cuerpo enorme se rechaza antes de que FastAPI lo lea (D73).
RUTAS_CON_SUBIDA = {"/api/casos/desde-ocr", "/api/guardia/revisar-imagen", "/api/guardia/revisar-audio"}
PREFIJO_AUDIO = ("/api/casos/", "/audio-cobrador")


@app.middleware("http")
async def tope_de_subida(request: Request, call_next):
    ruta = request.url.path
    if ruta in RUTAS_CON_SUBIDA or (ruta.startswith(PREFIJO_AUDIO[0]) and ruta.endswith(PREFIJO_AUDIO[1])):
        try:
            largo = int(request.headers["content-length"])
        except (KeyError, ValueError):
            # Sin largo declarado (subida por partes) no se sabe cuánto va a pesar: se pide declararlo.
            return JSONResponse(status_code=411, content={"detail": "Falta el largo de la subida (Content-Length)."})
        if largo > limites.MAX_CUERPO:
            return JSONResponse(status_code=413, content={"detail": "La subida pesa demasiado."})
    return await call_next(request)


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


# HEAD también: UptimeRobot y otros monitores preguntan con HEAD, y un 405 lo marcaba caído (D71).
@app.api_route("/api/salud", methods=["GET", "HEAD"])
def salud() -> dict:
    return {"ok": True, "casos": len(store.casos)}


@app.get("/api/metricas/tecnicas")
def metricas_tecnicas() -> dict:
    archivo = Path(__file__).resolve().parents[1] / "config" / "metricas_tecnicas.json"
    return json.loads(archivo.read_text(encoding="utf-8"))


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
async def crear_pago(request: Request, caso_id: str, datos: PagoIn, trace_id: Trace) -> Pago:
    """R08 y reserva con candado; cobro en Payku sin candado; registro con candado (D64)."""
    plan = await en_candado(request.app, lambda: casos.preparar_pago(store, store.caso(caso_id), datos, trace_id))
    tx, error = None, None
    if plan.params_payku:
        try:
            tx = await anyio.to_thread.run_sync(casos.pedir_cobro_payku, plan)
        except casos.ErrorPasarela as e:
            error = str(e)
    return await en_candado(
        request.app, lambda: casos.registrar_pago(store, store.caso(caso_id), plan, tx, error, trace_id)
    )


@app.post("/api/casos/{caso_id}/pagos/{pago_id}/simular-confirmacion", dependencies=[Depends(solo_demo)])
def simular_confirmacion(caso_id: str, pago_id: str, trace_id: Trace, exito: bool = True) -> Pago:
    """Atajo de la demo (MODO_DEMO=1, D81): marca el pago como pagado o fallido, con el mock o con Payku real.
    Queda como "confirmado en demo" en el pago y en la timeline."""
    return casos.confirmar_pago(store, store.caso(caso_id), pago_id, trace_id, exito, demo=True)


async def _verificar(app_: FastAPI, caso_id: str, pago_id: str, trace_id: str, origen: str | None = None) -> Pago:
    tx_id = await en_candado(app_, lambda: casos.transaccion_pendiente(store, store.caso(caso_id), pago_id))
    if tx_id is None:
        return await en_candado(app_, lambda: store.pagos[pago_id])
    estado = await anyio.to_thread.run_sync(casos.consultar_payku, tx_id)

    def aplicar() -> Pago:
        c = store.caso(caso_id)
        if origen:
            # Solo se registra un aviso que llegó a consultar un pago pendiente; sin el cuerpo crudo
            # (trae claves de Payku) y sin datos que mande el que llama (D64).
            store.evento(c, "webhook_recibido", "sistema", trace_id, {"pago_id": pago_id, "estado_payku": estado})
        return casos.aplicar_estado_payku(store, c, pago_id, estado, trace_id)

    return await en_candado(app_, aplicar)


@app.post("/api/casos/{caso_id}/pagos/{pago_id}/verificar")
async def verificar_pago(request: Request, caso_id: str, pago_id: str, trace_id: Trace) -> Pago:
    """Consulta el estado real en Payku y lo aplica. El front lo usa para refrescar (polling)."""
    return await _verificar(request.app, caso_id, pago_id, trace_id)


@app.post("/api/payku/notificacion")
async def notificacion_payku(request: Request, caso: str, pago: str, trace_id: Trace) -> dict:
    """Webhook `urlnotify` de Payku. Público: no confía en el cuerpo ni lo guarda, solo dispara la
    verificación por GET (C08). No escribe nada si el pago no existe o ya cerró, limita la frecuencia
    por pago y no le devuelve el estado a quien llama."""
    # Solo se recuerdan pagos pendientes que existen: un `pago` inventado responde 404/400 sin dejar
    # estado en memoria (la ruta es pública en internet, D71).
    if await en_candado(request.app, lambda: casos.transaccion_pendiente(store, store.caso(caso), pago)) is None:
        return {"ok": True}
    ahora = time.monotonic()
    if ahora - _ultima_consulta_webhook.get(pago, 0.0) < INTERVALO_WEBHOOK_S:
        return {"ok": True}
    _ultima_consulta_webhook[pago] = ahora
    await _verificar(request.app, caso, pago, trace_id, origen="webhook")
    return {"ok": True}


# --- Suscripción de Quita (C23) ----------------------------------------------


@app.post("/api/casos/{caso_id}/suscripcion", status_code=201)
async def crear_suscripcion(request: Request, caso_id: str, datos: SuscripcionIn, trace_id: Trace) -> Suscripcion:
    """Crea la suscripción mensual en Payku y devuelve `url_registro`, donde la persona inscribe su tarjeta.
    Sin `PAYKU_PLAN_ID` (o sin tokens) queda simulada y pendiente."""
    params = await en_candado(request.app, lambda: casos.preparar_suscripcion(store, store.caso(caso_id), datos))
    resp, error = None, None
    if params:
        try:
            resp = await anyio.to_thread.run_sync(casos.pedir_suscripcion_payku, params)
        except casos.ErrorPasarela as e:
            error = str(e)
    return await en_candado(
        request.app, lambda: casos.registrar_suscripcion(store, store.caso(caso_id), datos, resp, error, trace_id)
    )


async def _verificar_suscripcion(app_: FastAPI, caso_id: str, trace_id: str) -> Suscripcion:
    sus_id = await en_candado(app_, lambda: casos.suscripcion_pendiente(store.caso(caso_id)))
    if sus_id is None:
        return await en_candado(app_, lambda: store.caso(caso_id).suscripcion)
    estado = await anyio.to_thread.run_sync(casos.consultar_suscripcion_payku, sus_id)
    return await en_candado(app_, lambda: casos.confirmar_suscripcion(store, store.caso(caso_id), estado, trace_id))


@app.post("/api/casos/{caso_id}/suscripcion/verificar")
async def verificar_suscripcion(request: Request, caso_id: str, trace_id: Trace) -> Suscripcion:
    """Consulta el estado real en Payku y lo aplica. El front lo usa al volver de Payku (polling)."""
    return await _verificar_suscripcion(request.app, caso_id, trace_id)


@app.post("/api/casos/{caso_id}/suscripcion/simular-confirmacion", dependencies=[Depends(solo_demo)])
def simular_suscripcion(caso_id: str, trace_id: Trace) -> Suscripcion:
    """Atajo de la demo (MODO_DEMO=1, D52, D81): activa la suscripción, simulada o real en Payku, sin inscribir
    tarjeta. Queda como "confirmado en demo" y la verificación con Payku ya no la devuelve a pendiente."""
    return casos.confirmar_suscripcion(store, store.caso(caso_id), "active", trace_id, demo=True)


@app.post("/api/payku/suscripcion")
async def notificacion_suscripcion(request: Request, trace_id: Trace) -> dict:
    """Webhook `url_notify_suscription` del plan (se configura en el panel de Payku). Público: del cuerpo
    solo toma el id `su…` para encontrar el caso; el estado se consulta por GET (C08). Frecuencia limitada."""
    try:
        cuerpo = await request.json()
    except ValueError:
        return {"ok": True}
    sus_id = cuerpo.get("id") if isinstance(cuerpo, dict) else None
    if not isinstance(sus_id, str) or not sus_id.startswith("su"):
        return {"ok": True}
    # Primero el caso: un id inventado no deja estado en memoria (la ruta es pública en internet, D71).
    caso = await en_candado(request.app, lambda: casos.caso_de_suscripcion(store, sus_id))
    if caso is None:
        return {"ok": True}
    ahora = time.monotonic()
    if ahora - _ultima_consulta_webhook.get(sus_id, 0.0) < INTERVALO_WEBHOOK_S:
        return {"ok": True}
    _ultima_consulta_webhook[sus_id] = ahora
    await _verificar_suscripcion(request.app, caso.id, trace_id)
    return {"ok": True}


# --- Bandeja del estudio -----------------------------------------------------


@app.get("/api/estudio/casos")
def bandeja_estudio(dias_alerta: int = 90) -> list[ResumenCaso]:
    """Todos los casos con prescritas, plazos por vencer, interrupciones (R01b) y plata en juego.
    Sin los casos de personas creados desde internet: la ruta está abierta por el front (D73)."""
    # Un caso de internet aparece solo si la persona pidió o aceptó la derivación (D84), y sin su nombre.
    publicos = set(puente._CASOS_PUBLICOS)
    derivados = {cid for cid in publicos if cid in store.casos and store.casos[cid].derivacion}
    filas = casos.bandeja(store, dias_alerta=dias_alerta, excluir=publicos - derivados)
    for f in filas:
        if f.caso_id in derivados:
            # La bandeja es pública por el front (D73): sin nombre, montos ni fechas; el estudio abre la ficha.
            f.nombre = "Persona derivada desde la web"
            f.plazos_por_vencer, f.plata_en_juego_clp, f.plata_defendida_clp = [], 0, 0
            f.cobros_de_mas_clp = f.posiblemente_prescrito_clp = 0
    return filas


# --- Línea de tiempo ---------------------------------------------------------


@app.get("/api/casos/{caso_id}/timeline")
def timeline(caso_id: str) -> list[Evento]:
    return store.timeline(store.caso(caso_id))


# --- Demo --------------------------------------------------------------------


MAX_SIMULADOS = 500


@app.post("/api/demo/sinteticos", status_code=201, dependencies=[Depends(solo_demo)])
def generar_sinteticos(trace_id: Trace, n: int = Query(100, ge=1, le=500), semilla: int = 42) -> list[ResumenCaso]:
    """Agrega n casos SIMULADOS (simulado=true) ya diagnosticados, para la bandeja del estudio.
    Nunca más de 500 en total: la ruta queda abierta a internet por el front (D73)."""
    simulados = sum(1 for c in store.casos.values() if c.simulado)
    if simulados + n > MAX_SIMULADOS:
        raise HTTPException(status_code=409, detail=f"Ya hay {simulados} casos simulados (máximo {MAX_SIMULADOS}).")
    ids = agregar_sinteticos(n, semilla, trace_id)
    return [f for f in casos.bandeja(store) if f.caso_id in ids]


@app.post("/api/demo/reiniciar", dependencies=[Depends(solo_demo)])
def reiniciar_demo() -> CasoCompleto:
    """Borra todo y vuelve a cargar el caso simulado (queda como cas_01). Con SEMBRAR_BANDEJA (Render, D93)
    también vuelven los 99 simulados de la bandeja: queda igual que recién desplegado."""
    puente.limpiar_documentos()
    store.reiniciar()
    caso = sembrar_demo()
    if SEMBRAR_BANDEJA:
        sembrar_bandeja_demo()
    return casos.completo(store, caso)


# --- Parte de Andy: OCR, guardia, voz y documentos (vía app/puente.py, D65) ---

from app import puente  # noqa: E402
from app.audio import router as audio_router  # noqa: E402
from app.plan.por_que import router as por_que_router  # noqa: E402
from app.alertas import router as alertas_router  # noqa: E402
from app.derivar import router as derivar_router  # noqa: E402
from app.plan.prevencion import router as prevencion_router  # noqa: E402
from app.plan.transparencia import router as transparencia_router  # noqa: E402
from app.actualizar import router as actualizar_router  # noqa: E402
from app.guardia.router import router as guardia_router  # noqa: E402
from app.ocr.router import router as ocr_router  # noqa: E402
from app.plan.router import router as plan_router  # noqa: E402
from app.voz.router import router as voz_router  # noqa: E402
from app.sin_acuerdo import router as sin_acuerdo_router  # noqa: E402

app.state.en_candado = en_candado
puente.conectar()
for _r in (puente.router, ocr_router, guardia_router, voz_router, plan_router, audio_router, por_que_router, alertas_router, derivar_router, prevencion_router, transparencia_router, actualizar_router, sin_acuerdo_router):
    app.include_router(_r)

# A-6 "Escuchar mi plan": la explicación ya revisada, en la voz de Quita (ElevenLabs). Con API key (vía el proxy).
from app.plan.escuchar import router as escuchar_router  # noqa: E402

app.include_router(escuchar_router)

# A-2 (D87): /voz, la voz que el juez prueba desde su celular. Pública, con tope propio (limites.VOZ_JUEZ).
from app.voz.juez import router as voz_juez_router  # noqa: E402

app.include_router(voz_juez_router)
