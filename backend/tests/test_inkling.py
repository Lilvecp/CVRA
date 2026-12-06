"""Inkling: plan en palabras simples y segundo revisor. Sin red: todo va con monkeypatch."""
from datetime import date

import httpx
import pytest
from fastapi.testclient import TestClient

from app.agente import mistral
from app.agente.reglas_adapter import _clp, diagnosticar
from app.llm import inkling, revisor
from app.llm.revisor import revisar_texto
from app.ocr.mistral_ocr import _mock, _mock_dicom, unir_dicom
from app.plan.opciones import armar_plan, explicar, hechos_plan

HOY = date(2026, 12, 5)
HECHOS = {"opciones": [{"titulo": "Banco X: te cobran $45.000 de más", "ahorro_estimado_clp": 45000}],
          "total_protegido_clp": 120000}


def _plan():
    c = _mock()
    c.deudas = unir_dicom(c.deudas, _mock_dicom())
    return armar_plan(c.deudas, c.contactos, diagnosticar(c.deudas, c.contactos, HOY), 900_000, 520_000, HOY)


@pytest.fixture(autouse=True)
def cache_aislada(monkeypatch, tmp_path):
    """Cada test con su propia caché de explicaciones y sin calentado en segundo plano."""
    from app.plan import opciones
    monkeypatch.setattr(opciones, "CACHE_DIR", tmp_path / "explicaciones")
    monkeypatch.setattr(opciones, "CALENTAR_EN_FONDO", False)


@pytest.fixture
def sin_red(monkeypatch):
    def prohibido(*a, **k):
        raise AssertionError("no debe tocar la red")
    monkeypatch.setattr(httpx, "post", prohibido)
    monkeypatch.setattr(httpx.Client, "post", prohibido)


def test_sin_clave_no_llama_red(monkeypatch, sin_red):
    monkeypatch.setenv("DEFENSOR_MOCK", "0")
    monkeypatch.setenv("INKLING_API_KEY", "")
    assert inkling.chat_json("s", "u") is None


def test_parseo_robusto():
    assert inkling.parsear_json('```json\n{"a": 1}\n```') == {"a": 1}
    assert inkling.parsear_json('Claro: {"aprobado": true} listo') == {"aprobado": True}
    assert inkling.parsear_json(None) is None
    assert inkling.parsear_json([{"type": "text", "text": '{"b": 2}'}]) == {"b": 2}


def test_sin_clave_cae_a_mistral(monkeypatch):
    p = _plan()
    monkeypatch.setattr(inkling, "chat_json", lambda *a, **k: None)
    monkeypatch.setattr(mistral, "chat_json", lambda *a, **k: {"explicacion": "Tienes varias deudas. Empieza por la primera opción."})
    texto = explicar(p)
    assert texto.startswith("Tienes varias deudas")
    assert p.explicacion_modelo == "mistral"
    assert p.revisado_por == ["reglas"]


def test_sin_ningun_llm_queda_vacio(sin_red):
    p = _plan()  # conftest: DEFENSOR_MOCK=1, ni Inkling ni Mistral llaman
    assert explicar(p) == ""
    assert p.explicacion_modelo == "" and p.revisado_por == []


def test_cifra_inventada_rechazada(monkeypatch):
    monkeypatch.setattr(inkling, "chat_json", lambda *a, **k: pytest.fail("no debe consultar a Inkling"))
    r = revisar_texto("Te cobran $45.000 de más y te ahorras $999.999.", HECHOS)
    assert r["aprobado"] is False and r["revisor"] == "reglas"
    assert "$999.999" in r["motivos"][0]
    monkeypatch.setattr(inkling, "chat_json", lambda *a, **k: None)  # Inkling caído: aprueban las reglas
    assert revisar_texto("Te cobran $45.000 de más.", HECHOS)["aprobado"] is True


def test_prescrita_sola_rechazada():
    assert revisar_texto("Tu deuda con el banco está prescrita.", HECHOS)["aprobado"] is False
    assert revisar_texto("Tu deuda con el banco está posiblemente prescrita.", HECHOS)["aprobado"] is True


def test_promesa_dicom_rechazada():
    r = revisar_texto("Con Quita te vamos a borrar de DICOM.", HECHOS)
    assert r["aprobado"] is False and any("R12-borrar-dicom" in m for m in r["motivos"])
    assert revisar_texto("Vamos a eliminar tus deudas.", HECHOS)["aprobado"] is False


def test_inkling_aprueba(monkeypatch):
    monkeypatch.setattr(inkling, "chat_json", lambda *a, **k: {"aprobado": True, "motivos": []})
    r = revisar_texto("Te cobran $45.000 de más.", HECHOS)
    assert r == {"aprobado": True, "revisor": "inkling", "motivos": []}


def test_inkling_rechaza(monkeypatch):
    monkeypatch.setattr(inkling, "chat_json", lambda *a, **k: {"aprobado": False, "motivos": ["Cita una ley que no está"]})
    r = revisar_texto("Te cobran $45.000 de más según la Ley 99.999.", HECHOS)
    assert r["aprobado"] is False and r["revisor"] == "inkling" and r["motivos"] == ["Cita una ley que no está"]


def test_explicacion_de_inkling_revisada(monkeypatch):
    p = _plan()
    cifra = _clp(p.opciones[0].ahorro_estimado_clp)
    respuestas = iter([{"explicacion": f"Puedes proteger hasta {cifra}. Empieza por la primera opción."},
                       {"aprobado": True, "motivos": []}])
    monkeypatch.setattr(inkling, "chat_json", lambda *a, **k: next(respuestas))
    monkeypatch.setattr(mistral, "chat_json", lambda *a, **k: pytest.fail("no debe llegar a Mistral"))
    assert cifra in explicar(p)
    assert p.explicacion_modelo == "inkling" and p.revisado_por == ["reglas", "inkling"]
    assert hechos_plan(p)["opciones"]


def test_explicacion_rechazada_queda_resumen(monkeypatch):
    monkeypatch.setattr(inkling, "chat_json", lambda *a, **k: {"explicacion": "Tu deuda está prescrita y te borramos de DICOM."})
    from fastapi import FastAPI
    from app.plan.router import router
    app = FastAPI()
    app.include_router(router)
    r = TestClient(app).post("/api/plan", json={"explicar": True, "hoy": "2026-12-05"})
    assert r.status_code == 200
    j = r.json()
    assert j["explicacion"] == "" and j["explicacion_modelo"] == "" and j["revisado_por"] == []
    assert j["resumen"]


def test_promesa_de_marca_rechazada_sin_tocar_el_nombre_quita():
    assert revisar_texto("Te quitamos la deuda con el banco.", HECHOS)["aprobado"] is False
    assert revisar_texto("Vamos a limpiarte el DICOM esta semana.", HECHOS)["aprobado"] is False
    ok = revisar_texto("Quita revisó tu deuda: te cobran $45.000 de más y puedes pedir una rebaja negociada.", HECHOS)
    assert ok["aprobado"] is True, ok


# --- Presupuesto de 3 s y caché en disco (plan en menos de 2 segundos) ---

def _lento(segundos, respuesta):
    def f(*a, deadline=None, **k):
        import time
        espera = segundos if deadline is None else min(segundos, max(0.0, deadline - time.monotonic()))
        time.sleep(espera)
        return respuesta if espera >= segundos else None  # como httpx: si se pasa del deadline, corta y None
    return f


def test_inkling_corta_con_timeout_real_de_httpx(monkeypatch):
    """El deadline llega a httpx como timeout (no se mide después)."""
    import time
    monkeypatch.setenv("DEFENSOR_MOCK", "0")
    monkeypatch.setenv("INKLING_API_KEY", "k")
    vistos = []

    def post(self, url, headers=None, json=None, timeout=None):
        vistos.append(timeout)
        raise httpx.ReadTimeout("lento")
    monkeypatch.setattr(httpx.Client, "post", post)
    assert inkling.chat_json("s", "u", deadline=time.monotonic() + 1.0) is None
    assert isinstance(vistos[0], httpx.Timeout) and vistos[0].read <= 1.0
    vistos.clear()
    assert inkling.chat_json("s", "u", deadline=time.monotonic() - 1) is None and vistos == []  # sin plazo, ni llama


def test_explicacion_que_no_cabe_en_el_presupuesto_queda_vacia(monkeypatch):
    import time
    p = _plan()
    monkeypatch.setattr(inkling, "chat_json", _lento(5, {"explicacion": "Empieza por la primera opción."}))
    monkeypatch.setattr(mistral, "chat_json", lambda *a, **k: pytest.fail("sin presupuesto no se llama a Mistral"))
    t = time.monotonic()
    assert explicar(p, presupuesto=0.5) == ""
    assert time.monotonic() - t < 1.0
    assert p.explicacion_modelo == "" and p.revisado_por == []


def test_revisor_que_no_alcanza_deja_vacio(monkeypatch):
    import time
    p = _plan()
    redaccion = {"explicacion": "Empieza por la primera opción."}
    monkeypatch.setattr(inkling, "chat_json",
                        lambda s, u, **k: redaccion if s.startswith("Eres Quita") else _lento(5, {"aprobado": True})(**k))
    t = time.monotonic()
    assert explicar(p, presupuesto=0.6) == ""
    assert time.monotonic() - t < 1.1


def test_mistral_solo_si_queda_presupuesto(monkeypatch):
    p = _plan()
    monkeypatch.setattr(inkling, "chat_json", lambda *a, **k: None)  # Inkling falla rápido
    llamadas = []
    monkeypatch.setattr(mistral, "chat_json", lambda *a, **k: llamadas.append(k["timeout"]) or {"explicacion": "Empieza por la primera opción."})
    assert explicar(p).startswith("Empieza")
    assert p.explicacion_modelo == "mistral" and 0 < llamadas[0] <= 3.0


def test_revisor_rechaza_reintenta_una_vez(monkeypatch):
    p = _plan()
    respuestas = iter([{"explicacion": "Primera versión."}, {"aprobado": False, "motivos": ["no"]},
                       {"explicacion": "Segunda versión."}, {"aprobado": True, "motivos": []}])
    monkeypatch.setattr(inkling, "chat_json", lambda *a, **k: next(respuestas))
    assert explicar(p) == "Segunda versión."
    assert p.revisado_por == ["reglas", "inkling"]


def test_revisor_rechaza_dos_veces_queda_resumen(monkeypatch):
    p = _plan()
    llamadas = []

    def chat(s, u, **k):
        llamadas.append(s[:9])
        return {"explicacion": "Una versión."} if s.startswith("Eres Quita") else {"aprobado": False, "motivos": ["no"]}
    monkeypatch.setattr(inkling, "chat_json", chat)
    assert explicar(p) == ""
    assert len(llamadas) == 4  # 2 redacciones + 2 revisiones, no más


def test_cache_en_disco_responde_sin_red(monkeypatch, tmp_path):
    from app.plan import opciones
    p = _plan()
    respuestas = iter([{"explicacion": "Empieza por la primera opción."}, {"aprobado": True, "motivos": []}])
    monkeypatch.setattr(inkling, "chat_json", lambda *a, **k: next(respuestas))
    assert explicar(p) == "Empieza por la primera opción."
    assert list(opciones.CACHE_DIR.glob("*.json"))
    # Segunda vez: desde disco, sin llamar a ningún modelo.
    monkeypatch.setattr(inkling, "chat_json", lambda *a, **k: pytest.fail("debe salir de la caché"))
    monkeypatch.setattr(mistral, "chat_json", lambda *a, **k: pytest.fail("debe salir de la caché"))
    q = _plan()
    assert explicar(q) == "Empieza por la primera opción."
    assert q.explicacion_modelo == "inkling" and q.revisado_por == ["reglas", "inkling"]


def test_cache_por_contenido_del_plan():
    from app.plan.opciones import clave_cache
    a, b = _plan(), _plan()
    assert clave_cache(a) == clave_cache(b)
    b.opciones[0].ahorro_estimado_clp += 1
    assert clave_cache(a) != clave_cache(b)
    b = _plan()
    b.semaforo.nivel = "verde"
    assert clave_cache(a) != clave_cache(b)


def test_cache_que_no_calza_con_los_hechos_se_ignora(monkeypatch):
    import json as _json
    from app.plan import opciones
    p = _plan()
    opciones.CACHE_DIR.mkdir(parents=True)
    (opciones.CACHE_DIR / f"{opciones.clave_cache(p)}.json").write_text(_json.dumps(
        {"explicacion": "Te ahorras $999.999 y te borramos de DICOM.", "modelo": "inkling", "revisado_por": ["reglas"]}))
    assert explicar(p) == ""  # conftest: sin modelos


def test_cache_demo_commiteada_sin_red(sin_red):
    """El caso demo (900.000/520.000, 900.000/400.000 de make humo y sin ingreso) responde desde la caché del repo, sin red."""
    from pathlib import Path
    from app.plan import opciones
    carpeta = Path(opciones.__file__).resolve().parents[2] / "cache" / "explicaciones"
    c = _mock()
    c.deudas = unir_dicom(c.deudas, _mock_dicom())
    h = diagnosticar(c.deudas, c.contactos, HOY)
    for ingreso, cuotas in ((900_000, 520_000), (900_000, 400_000), (None, None)):
        p = armar_plan(c.deudas, c.contactos, h, ingreso, cuotas, HOY)
        assert opciones._leer_cache(opciones.clave_cache(p), hechos_plan(p), carpeta), (ingreso, cuotas)
