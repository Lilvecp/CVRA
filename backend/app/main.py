"""API de Defensor de Deudas.

Correr: cd backend && .venv/bin/uvicorn app.main:app --reload
Docs interactivas: http://localhost:8000/docs
"""

from __future__ import annotations

import json
import os
import uuid
from contextlib import asynccontextmanager
from datetime import date
from pathlib import Path
from typing import Annotated

from fastapi import Depends, FastAPI, Header, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app import casos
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
    Validacion,
)

RUTA_MOCK = Path(__file__).resolve().parents[2] / "fixtures" / "ocr_mock.json"
FECHA_DEMO = "2026-12-06"


def sembrar_demo() -> Caso:
    """Carga el caso simulado de fixtures/ocr_mock.json y lo diagnostica."""
    datos = json.loads(RUTA_MOCK.read_text(encoding="utf-8"))
    caso = casos.crear_caso(store, CasoCrear.model_validate(datos), trace_id="seed")
    fecha = casos.hoy() if os.getenv("FECHA_REFERENCIA") else date.fromisoformat(FECHA_DEMO)
    return casos.diagnosticar_caso(store, caso, "seed", fecha)


@asynccontextmanager
async def lifespan(_: FastAPI):
    if os.getenv("SEMBRAR_DEMO", "1") == "1":
        sembrar_demo()
    yield


app = FastAPI(title="Defensor de Deudas API", version="0.1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(NoEncontrado)
async def _no_encontrado(_: Request, e: NoEncontrado):
    return JSONResponse(status_code=404, content={"detail": f"No existe {e.args[0]}"})


@app.exception_handler(casos.Invalido)
async def _invalido(_: Request, e: casos.Invalido):
    return JSONResponse(status_code=400, content={"detail": str(e)})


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


@app.post("/api/casos/{caso_id}/pagos/{pago_id}/simular-confirmacion")
def simular_confirmacion(caso_id: str, pago_id: str, trace_id: Trace, exito: bool = True) -> Pago:
    """MOCK mientras no está el webhook de Payku: marca el pago como pagado o fallido."""
    return casos.confirmar_pago(store, store.caso(caso_id), pago_id, trace_id, exito)


# --- Línea de tiempo ---------------------------------------------------------


@app.get("/api/casos/{caso_id}/timeline")
def timeline(caso_id: str) -> list[Evento]:
    return store.timeline(store.caso(caso_id))


# --- Demo --------------------------------------------------------------------


@app.post("/api/demo/reiniciar")
def reiniciar_demo() -> CasoCompleto:
    """Borra todo y vuelve a cargar el caso simulado (queda como cas_01)."""
    store.reiniciar()
    return casos.completo(store, sembrar_demo())
