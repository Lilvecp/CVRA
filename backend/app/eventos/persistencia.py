"""Persistencia del estado en SQLite (una foto del store tras cada escritura).

Suficiente para el demo: sobrevive a reinicios del servidor en la máquina donde corre.
En Vercel el disco es efímero: ahí haría falta una base de datos de verdad (D62).
"""

from __future__ import annotations

import json
import os
import sqlite3
import threading
from datetime import datetime
from pathlib import Path

from app.eventos.store import ZONA, Store


class Persistencia:
    def __init__(self, ruta: str | Path) -> None:
        self.ruta = Path(ruta)
        self.ruta.parent.mkdir(parents=True, exist_ok=True)
        os.chmod(self.ruta.parent, 0o700)  # mkdir(mode=) no aplica si la carpeta ya existía
        self._lock = threading.Lock()
        self._ultima_version = -1
        self.ruta.touch(mode=0o600, exist_ok=True)
        os.chmod(self.ruta, 0o600)  # trae RUT y deudas de personas: solo el dueño lee
        self._con = sqlite3.connect(self.ruta, check_same_thread=False)
        self._con.execute(
            "CREATE TABLE IF NOT EXISTS estado ("
            " id INTEGER PRIMARY KEY CHECK (id = 1), json TEXT NOT NULL, actualizado TEXT NOT NULL)"
        )
        self._con.commit()

    def foto(self, store: Store) -> tuple[int, str]:
        """Con el candado de peticiones tomado: foto consistente del estado y su versión."""
        return store.version, json.dumps(store.exportar(), ensure_ascii=False)

    def escribir(self, version: int, foto: str) -> None:
        """Sin el candado de peticiones: escribe la foto si es más nueva que la última escrita."""
        with self._lock:
            if version <= self._ultima_version:
                return
            self._ultima_version = version
            self._con.execute(
                "INSERT OR REPLACE INTO estado (id, json, actualizado) VALUES (1, ?, ?)",
                (foto, datetime.now(ZONA).isoformat(timespec="seconds")),
            )
            self._con.commit()

    def guardar(self, store: Store) -> None:
        """Foto y escritura seguidas: solo antes de atender peticiones (arranque)."""
        self.escribir(*self.foto(store))

    def cargar(self, store: Store) -> bool:
        """Carga la foto guardada en el store. False si no había nada."""
        with self._lock:
            fila = self._con.execute("SELECT json FROM estado WHERE id = 1").fetchone()
        if not fila:
            return False
        store.importar(json.loads(fila[0]))
        return True

    def cerrar(self) -> None:
        with self._lock:
            self._con.close()
