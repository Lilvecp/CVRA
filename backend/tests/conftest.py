import os

# Los tests corren en modo demo (seed, reinicio, pago simulado) y sin API key.
os.environ["MODO_DEMO"] = "1"
os.environ.pop("API_KEY", None)

# Sin Payku real en los tests: se usa el pago simulado, o un Payku falso en test_payku_cliente.py.
for _k in ("PAYKU_TOKEN_PUBLICO", "PAYKU_TOKEN_PRIVADO"):
    os.environ.pop(_k, None)
