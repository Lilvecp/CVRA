"""Estado en memoria del demo. Los eventos solo se agregan, nunca se editan.

Persistencia real queda para el bloque 23:30 (estado del caso).
"""

from __future__ import annotations

import threading
from collections import defaultdict
from datetime import datetime
from typing import Any
from zoneinfo import ZoneInfo

from app.modelos import Acuerdo, Actor, Caso, Deuda, Evento, Hallazgo, Pago, TipoEvento

ZONA = ZoneInfo("America/Santiago")


class NoEncontrado(KeyError):
    pass


class Store:
    def __init__(self) -> None:
        self._lock = threading.RLock()
        self.reiniciar()

    def reiniciar(self) -> None:
        with self._lock:
            # Sube con cada objeto o evento nuevo: la persistencia solo guarda si cambió.
            self.version = getattr(self, "version", 0) + 1
            self._contadores: dict[str, int] = defaultdict(int)
            self.casos: dict[str, Caso] = {}
            self.deudas: dict[str, Deuda] = {}
            self.hallazgos: dict[str, Hallazgo] = {}
            self.acuerdos: dict[str, Acuerdo] = {}
            self.pagos: dict[str, Pago] = {}
            self.eventos: dict[str, Evento] = {}
            # Deudas que ya pasaron por el motor. R07 se niega a validar las demás.
            self.diagnosticadas: set[str] = set()

    def nuevo_id(self, prefijo: str) -> str:
        with self._lock:
            self._contadores[prefijo] += 1
            self.version += 1
            return f"{prefijo}_{self._contadores[prefijo]:02d}"

    def caso(self, caso_id: str) -> Caso:
        try:
            return self.casos[caso_id]
        except KeyError:
            raise NoEncontrado(f"caso {caso_id}") from None

    def deudas_de(self, caso: Caso) -> list[Deuda]:
        return [self.deudas[i] for i in caso.deudas]

    def hallazgos_de(self, caso: Caso, deuda_id: str | None = None) -> list[Hallazgo]:
        hs = [self.hallazgos[i] for i in caso.hallazgos]
        return hs if deuda_id is None else [h for h in hs if h.deuda_id == deuda_id]

    def evento(
        self,
        caso: Caso,
        tipo: TipoEvento,
        actor: Actor,
        trace_id: str,
        payload: dict[str, Any] | None = None,
    ) -> Evento:
        with self._lock:
            ev = Evento(
                id=self.nuevo_id("evt"),
                caso_id=caso.id,
                ts=datetime.now(ZONA).replace(microsecond=0),
                tipo=tipo,
                actor=actor,
                payload=payload or {},
                trace_id=trace_id,
            )
            self.eventos[ev.id] = ev
            caso.eventos.append(ev.id)
            return ev

    def borrar_caso(self, caso_id: str) -> None:
        """Borra el caso y todo lo suyo. Solo para los casos que se crean desde internet (D73)."""
        with self._lock:
            caso = self.casos.pop(caso_id, None)
            if caso is None:
                return
            for i in caso.deudas:
                self.deudas.pop(i, None)
                self.diagnosticadas.discard(i)
            for coleccion, ids in ((self.hallazgos, caso.hallazgos), (self.acuerdos, caso.acuerdos),
                                   (self.pagos, caso.pagos), (self.eventos, caso.eventos)):
                for i in ids:
                    coleccion.pop(i, None)
            self.version += 1

    def timeline(self, caso: Caso) -> list[Evento]:
        return [self.eventos[i] for i in caso.eventos]

    # --- Persistencia (app/eventos/persistencia.py) ---

    _COLECCIONES = {
        "casos": Caso,
        "deudas": Deuda,
        "hallazgos": Hallazgo,
        "acuerdos": Acuerdo,
        "pagos": Pago,
        "eventos": Evento,
    }

    def exportar(self) -> dict[str, Any]:
        with self._lock:
            datos: dict[str, Any] = {
                nombre: {k: v.model_dump(mode="json") for k, v in getattr(self, nombre).items()}
                for nombre in self._COLECCIONES
            }
            datos["contadores"] = dict(self._contadores)
            datos["diagnosticadas"] = sorted(self.diagnosticadas)
            return datos

    def importar(self, datos: dict[str, Any]) -> None:
        with self._lock:
            self.reiniciar()
            for nombre, modelo in self._COLECCIONES.items():
                setattr(self, nombre, {k: modelo.model_validate(v) for k, v in datos.get(nombre, {}).items()})
            self._contadores.update(datos.get("contadores", {}))
            self.diagnosticadas = set(datos.get("diagnosticadas", []))


store = Store()
