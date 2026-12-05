import os

# Los tests corren en modo demo (seed, reinicio, pago simulado) y sin API key.
os.environ["MODO_DEMO"] = "1"
os.environ.pop("API_KEY", None)
