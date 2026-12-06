import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

# Los tests corren en modo demo (seed, reinicio, pago simulado) y sin API key.
os.environ["PYTHON_DOTENV_DISABLED"] = "1"
os.environ.pop("VOZ_WEBHOOK_SECRET", None)
os.environ["MODO_DEMO"] = "1"
os.environ.pop("API_KEY", None)
# La bandeja de 99 simulados al arrancar (D93) es para Render: los tests esperan solo cas_01 tras reiniciar.
os.environ["DEMO_SEMBRAR_BANDEJA"] = "0"

# Sin Payku real en los tests: se usa el pago simulado, o un Payku falso en test_payku_cliente.py.
for _k in ("PAYKU_TOKEN_PUBLICO", "PAYKU_TOKEN_PRIVADO", "PAYKU_PLAN_ID"):
    os.environ.pop(_k, None)

# Parte de Andy sin claves: OCR, Croma, Mistral y voz en modo demo.
os.environ["DEFENSOR_MOCK"] = "1"


import pytest  # noqa: E402


@pytest.fixture(autouse=True)
def _limites_limpios():
    """Cada test parte con los topes de internet en cero (D73): son globales del proceso."""
    from app import limites

    for limite in limites.TODOS:
        limite.reiniciar()
    yield
