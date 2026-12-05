"""App local para ver solo el backend de Andy mientras Renato arma main.py. Uso: cd backend && .venv/bin/uvicorn dev_andy:app --reload"""
from fastapi import FastAPI
from app.agente.router import router as a
from app.voz.router import router as v
from app.ocr.router import router as o
from app.guardia.router import router as g
app = FastAPI(title="Defensor (Andy, local)")
for r in (a, v, o, g): app.include_router(r)


@app.on_event("startup")
def _precalentar() -> None:
    from app.agente.orquestador import precalentar
    precalentar()
