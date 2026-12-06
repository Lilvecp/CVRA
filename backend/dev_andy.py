"""App local para ver solo el backend de Andy mientras Renato arma main.py. Uso: cd backend && .venv/bin/uvicorn dev_andy:app --reload"""
from fastapi import FastAPI
from app.agente.router import router as a
from app.voz.router import router as v
from app.ocr.router import router as o
from app.guardia.router import router as g
from app.plan.router import router as pl
app = FastAPI(title="Defensor (Andy, local)")
for r in (a, v, o, g, pl): app.include_router(r)


@app.on_event("startup")
def _precalentar() -> None:
    from app.agente.orquestador import precalentar
    precalentar()


@app.get("/probar-voz", include_in_schema=False)
def _probar_voz():
    """Página local para hablar con el agente (mismo origen: sin CORS; localhost permite el micrófono)."""
    from pathlib import Path
    from fastapi.responses import FileResponse
    return FileResponse(Path(__file__).resolve().parent.parent / "docs" / "andy" / "probar-voz.html")
