"""Configuración compartida: lee backend/.env y decide si un servicio corre real o en modo demo."""
import os
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
REPO_DIR = BACKEND_DIR.parent
FIXTURES_DIR = REPO_DIR / "fixtures"
PLANTILLAS_DIR = REPO_DIR / "plantillas"

load_dotenv(BACKEND_DIR / ".env")


def env(nombre: str, defecto: str = "") -> str:
    return os.getenv(nombre, defecto).strip()


def modo_demo(clave: str) -> bool:
    """True si falta la clave del servicio o si DEFENSOR_MOCK=1."""
    return env("DEFENSOR_MOCK") == "1" or not env(clave)
