from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.guardia.router import router as guardia_router
from app.ocr.router import router as ocr_router

app = FastAPI()
app.include_router(ocr_router)
app.include_router(guardia_router)
c = TestClient(app)


def test_ocr_endpoint_demo():
    r = c.post("/api/ocr")
    assert r.status_code == 200 and len(r.json()["deudas"]) == 4


def test_guardia_endpoint_bloquea_cuenta_personal():
    deuda = c.post("/api/ocr").json()["deudas"][1]
    r = c.post("/api/guardia/verificar", json={"deuda": deuda, "rut_destino": "18.765.432-1"})
    assert r.status_code == 200 and r.json()["permitido"] is False


def test_guardia_revisar_endpoint():
    from fastapi.testclient import TestClient
    from dev_andy import app
    r = TestClient(app).post("/api/guardia/revisar", json={"texto": "Te sacamos de DICOM, pago inicial de $90.000"})
    assert r.status_code == 200 and r.json()["posible_chanta"]
