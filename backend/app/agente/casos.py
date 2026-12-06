"""Almacén de casos en memoria y línea de tiempo de eventos (append-only).

Suficiente para la demo: un proceso, sin base de datos. Si Renato publica `app.eventos`
o una capa de persistencia, se reemplaza aquí sin tocar voz ni agente.
"""
import threading
import uuid
from datetime import datetime, timedelta, timezone

from pydantic import BaseModel, Field

from app.ocr.esquema import Contacto, Deuda, ResultadoOCR

CHILE = timezone(timedelta(hours=-3))


class Usuario(BaseModel):
    nombre: str = "Andrés V."
    rut: str = "12.345.678-5"
    telefono: str = ""


class Evento(BaseModel):
    id: str
    caso_id: str
    ts: str
    tipo: str
    actor: str
    payload: dict = {}
    trace_id: str


class Caso(BaseModel):
    id: str
    usuario: Usuario = Field(default_factory=Usuario)
    estado: str = "analizado"
    deudas: list[Deuda] = []
    contactos: list[Contacto] = []
    hallazgos: list[dict] = []
    citas: dict[str, list[dict]] = {}  # deuda_id -> citas usadas en documentos
    documentos: list[dict] = []
    acuerdos: list[dict] = []
    eventos: list[Evento] = []
    deuda_objetivo: str = ""  # deuda que negocia la voz
    trace_id: str = ""
    plata_defendida_clp: int = 0
    # Cuota mensual máxima que la persona puede pagar (opción "repactar" del plan, R10/R11).
    # La voz la usa como techo de cuota y validar/registrar la exigen. None = sin dato.
    cuota_max_clp: int | None = None

    def deuda(self, deuda_id: str | None = None) -> Deuda:
        buscado = deuda_id or self.deuda_objetivo
        for d in self.deudas:
            if d.id == buscado:
                return d
        raise KeyError(f"Deuda {buscado} no existe en el caso {self.id}")

    def hallazgos_de(self, deuda_id: str) -> list[dict]:
        return [h for h in self.hallazgos if h["deuda_id"] == deuda_id]


_CASOS: dict[str, Caso] = {}
_LOCK = threading.Lock()


def _id(prefijo: str) -> str:
    return f"{prefijo}_{uuid.uuid4().hex[:6]}"


def ahora() -> str:
    return datetime.now(CHILE).isoformat(timespec="seconds")


def crear(ocr: ResultadoOCR, usuario: Usuario | None = None, caso_id: str | None = None) -> Caso:
    caso = Caso(id=caso_id or _id("cas"), usuario=usuario or Usuario(), deudas=ocr.deudas,
                contactos=ocr.contactos, trace_id=_id("tr"))
    with _LOCK:
        _CASOS[caso.id] = caso
    evento(caso, "ocr_ok", "sistema", {"deudas": len(ocr.deudas), "contactos": len(ocr.contactos), "modo": ocr.modo})
    return caso


def obtener(caso_id: str) -> Caso:
    try:
        return _CASOS[caso_id]
    except KeyError:
        raise KeyError(f"Caso {caso_id} no existe") from None


def listar() -> list[Caso]:
    return list(_CASOS.values())


def evento(caso: Caso, tipo: str, actor: str, payload: dict | None = None) -> Evento:
    e = Evento(id=_id("evt"), caso_id=caso.id, ts=ahora(), tipo=tipo, actor=actor,
               payload=payload or {}, trace_id=caso.trace_id)
    with _LOCK:
        caso.eventos.append(e)
    return e


def nuevo_id(prefijo: str) -> str:
    return _id(prefijo)


def clp(monto: int | float | None) -> str:
    """1071910 -> '$1.071.910'."""
    return "$" + f"{round(monto or 0):,}".replace(",", ".")
