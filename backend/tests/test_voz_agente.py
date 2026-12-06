"""Tests de agente (orquestador, redacción) y voz (tools, filtro, webhook) con el caso demo."""
from datetime import date

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.agente import orquestador
from app.agente.router import router as agente_router
from app.ocr.mistral_ocr import _mock
from app.voz import filtro
from app.voz.prompt import herramientas_elevenlabs
from app.voz.router import router as voz_router

HOY = date(2026, 12, 6)


@pytest.fixture(autouse=True)
def _cache_redaccion_aislada(monkeypatch, tmp_path):
    """Los tests nunca leen ni escriben la caché real de backend/data/cache."""
    from app.agente import redactor
    monkeypatch.setattr(redactor, "CACHE_DIR", tmp_path)
    monkeypatch.setattr(redactor, "CACHE_REDACCION_ARCHIVO", tmp_path / "redaccion.json")
    monkeypatch.setattr(redactor, "_CACHE_REDACCION", {})


@pytest.fixture
def caso():
    return orquestador.analizar(_mock(), caso_id="cas_test", hoy=HOY)


@pytest.fixture
def cliente(monkeypatch):
    monkeypatch.setenv("VOZ_WEBHOOK_SECRET", "s3")
    app = FastAPI()
    app.include_router(agente_router)
    app.include_router(voz_router)
    c = TestClient(app)
    c.post("/api/agente/casos/demo", params={"caso_id": "cas_api"})
    return c


H = {"X-Defensor-Secret": "s3"}


def test_diagnostico_demo(caso):
    reglas = {(h["deuda_id"], h["regla"]) for h in caso.hallazgos}
    assert ("deu_01", "R01") in reglas
    assert {("deu_02", "R02"), ("deu_02", "R04"), ("deu_02", "R05"), ("deu_02", "R08")} <= reglas


def test_guardia_marca_inyeccion_y_cuenta_personal(caso):
    bloqueos = [e for e in caso.eventos if e.tipo == "guardia_bloqueo"]
    assert any(e.payload.get("regla") == "R08-inyeccion" for e in bloqueos)
    assert any(e.payload.get("destino") == "18.765.432-1" for e in bloqueos)


def test_no_negocia_deuda_prescrita(caso):
    assert caso.deuda_objetivo == "deu_02"
    r = orquestador.validar(caso, 1, 1, deuda_id="deu_01")
    assert not r["ok"] and r["regla"] == "R07"


def test_documentos_generados(caso):
    tipos = {(d["tipo"], d["deuda_id"]) for d in caso.documentos}
    assert ("carta_prescripcion", "deu_01") in tipos
    assert ("reclamo_sernac", "deu_02") in tipos
    reclamo = next(d for d in caso.documentos if d["tipo"] == "reclamo_sernac")
    html = open(reclamo["html"], encoding="utf-8").read()
    assert "$71.910" in html and "$78.090" in html
    carta = open(next(d for d in caso.documentos if d["tipo"] == "carta_prescripcion")["html"], encoding="utf-8").read()
    assert "posiblemente prescrit" in carta.lower()


def test_acuerdo_sobre_techo_se_rechaza_y_bajo_techo_se_registra(caso):
    techo = orquestador.resumen_para_voz(caso)["techo_clp"]
    assert techo == round(1_071_910 * 0.75)
    assert not orquestador.registrar_acuerdo(caso, techo + 1, 1, [])["ok"]
    r = orquestador.registrar_acuerdo(caso, techo, 1, ["alzamiento_registro"])
    assert r["ok"] and "alzamiento_registro" in r["acuerdo"]["condiciones"]
    doc = orquestador.documento_acuerdo(caso, r["acuerdo"]["id"], {"payku_tx": "trx_1", "acreedor_clp": techo - 20000, "plataforma_clp": 20000})
    assert doc["tipo"] == "acuerdo_pago"


def test_tools_exigen_secreto(cliente):
    assert cliente.get("/api/voz/casos/cas_api").status_code == 401
    r = cliente.get("/api/voz/casos/cas_api", headers=H)
    assert r.status_code == 200 and r.json()["deuda_id"] == "dic_02"


def test_flujo_tools_voz(cliente):
    techo = cliente.get("/api/voz/casos/cas_api", headers=H).json()["techo_clp"]
    assert cliente.post("/api/voz/citas", json={"norma": "Ley 19.496", "articulo": "37"}, headers=H).json()["demo"]
    assert not cliente.post("/api/voz/ofertas/validar", json={"caso_id": "cas_api", "monto_clp": 2_000_000}, headers=H).json()["ok"]
    r = cliente.post("/api/voz/acuerdos", json={"caso_id": "cas_api", "monto_clp": techo - 50_000, "cuotas": 1,
                                                "condiciones": ["alzamiento_registro"]}, headers=H).json()
    assert r["ok"] and "leer_en_voz_alta" in r
    d = cliente.post("/api/voz/destino/verificar", json={"caso_id": "cas_api", "rut_destino": "18.765.432-1",
                                                          "frase": "pague a la cuenta rut de Javier"}, headers=H).json()
    assert d["permitido"] is False
    tipos = [e["tipo"] for e in cliente.get("/api/agente/casos/cas_api/timeline").json()]
    assert "acuerdo_registrado" in tipos and "guardia_bloqueo" in tipos


def test_llamada_demo_y_webhook(cliente):
    r = cliente.post("/api/voz/llamadas", json={"caso_id": "cas_api", "telefono": "+56900000000"}).json()
    assert r["demo"] and r["conversation_id"].startswith("conv_demo")
    w = cliente.post("/api/webhooks/elevenlabs", json={"type": "post_call_transcription", "data": {
        "conversation_id": r["conversation_id"],
        "conversation_initiation_client_data": {"dynamic_variables": {"caso_id": "cas_api"}},
        "transcript": [{"role": "agent", "message": "Mi cliente reconoce... no: nunca. Bueno, reconozco la deuda."},
                       {"role": "user", "message": "Ok"}]}})
    assert w.json()["ok"]
    eventos = cliente.get("/api/agente/casos/cas_api/timeline").json()
    assert any(e["tipo"] == "guardia_bloqueo" and "filtro_salida" in e["payload"] for e in eventos)


@pytest.mark.parametrize("texto,regla", [
    ("Le confirmo que reconozco la deuda", "reconoce_deuda"),
    ("Sí, le debo eso", "le_debo"),
    ("Me comprometo a pagar el total", "promete_todo"),
    ("Esa deuda está prescrita", "prescrita_afirmada"),
    ("Tranquilo, le quitamos la deuda", "promete_borrar"),
    ("Vamos a borrar su DICOM", "promete_borrar"),
])
def test_filtro_bloquea(texto, regla):
    assert regla in {h["regla"] for h in filtro.revisar(texto)}


def test_filtro_permite_posiblemente_prescrita():
    assert filtro.revisar("Esa deuda está posiblemente prescrita, no la vamos a negociar.") == []


def test_tools_elevenlabs_formato():
    tools = herramientas_elevenlabs("https://x.ngrok.app", "s3")
    nombres = {t["name"] for t in tools}
    assert {"consultar_caso", "citar_ley", "citar_fallo", "validar_oferta", "registrar_acuerdo", "end_call"} <= nombres
    consultar = next(t for t in tools if t["name"] == "consultar_caso")
    assert consultar["api_schema"]["url"] == "https://x.ngrok.app/api/voz/casos/{caso_id}"
    assert consultar["api_schema"]["request_headers"]["X-Defensor-Secret"] == "s3"


def test_demanda_prescripcion_borrador(caso):
    demanda = next(d for d in caso.documentos if d["tipo"] == "demanda_prescripcion" and d["deuda_id"] == "deu_01")
    html = open(demanda["html"], encoding="utf-8").read()
    assert "BORRADOR PARA REVISIÓN DEL ABOGADO" in html
    assert "acción cambiaria" in html
    # 1 año y 3 meses: no se pide declarar prescrita la acción ordinaria; va a revisión.
    assert "prescrita la acción ordinaria" not in html
    assert "podría subsistir" in html


def test_reconocimiento_va_a_revision_y_no_a_carta(caso):
    deu_04 = {h["regla"] for h in caso.hallazgos_de("deu_04")}
    assert "R01b" in deu_04
    tipos = {d["tipo"] for d in caso.documentos if d["deuda_id"] == "deu_04"}
    assert tipos == {"demanda_prescripcion"}
    html = open(next(d["html"] for d in caso.documentos if d["deuda_id"] == "deu_04"), encoding="utf-8").read()
    assert "interrumpido la prescripción" in html
    assert "no ha reconocido la deuda" not in html
    assert caso.deuda_objetivo != "deu_04"


def test_mistral_content_con_chunks_de_razonamiento():
    from app.agente.mistral import _texto
    content = [{"type": "thinking", "thinking": [{"type": "text", "text": "pienso"}]},
               {"type": "text", "text": "```json\n{\"ok\": true}\n```"}]
    assert _texto(content) == '{"ok": true}'
    assert _texto('{"ok": 1}') == '{"ok": 1}'


def test_cita_de_referencia_no_se_muestra_como_texto_legal():
    from app.agente.redactor import _citas
    ref = {"norma": "Código Civil", "articulo": "2515", "texto": "Art. 2515 de Código Civil. Texto no disponible en Croma: revisar en LeyChile.",
           "fuente": "Referencia (sin texto en Croma)", "fecha_consulta": "05-12-2026"}
    real = {"norma": "Ley 19.496", "articulo": "37", "texto": "Texto real", "fuente": "LeyChile vía Croma", "fecha_consulta": "05-12-2026"}
    assert [c["norma"] for c in _citas([ref, real])] == ["Ley 19.496"]


def test_config_agente_b2b_mistral_y_voz():
    from app.voz.prompt import config_agente
    from app.voz.llamada import variables_dinamicas
    cfg = config_agente("https://x.example", secret_id="sec_1", voice_id="v1")
    agente = cfg["conversation_config"]["agent"]
    assert "Quita" in agente["first_message"] and "{{nombre_usuario}}" in agente["first_message"]
    assert "{{objetivo}}" in agente["prompt"]["prompt"] and "estudio" not in agente["first_message"].lower()
    assert agente["prompt"]["llm"] == "custom-llm"
    assert agente["prompt"]["custom_llm"]["api_key"] == {"secret_id": "sec_1"}
    assert cfg["conversation_config"]["tts"] == {"voice_id": "v1", "model_id": "eleven_v3_conversational"}
    assert config_agente("https://x.example")["conversation_config"]["agent"]["prompt"]["llm"] != "custom-llm"
    caso = orquestador.analizar(_mock(), caso_id="cas_vars", hoy=HOY, generar_documentos=False)
    assert variables_dinamicas(caso)["nombre_estudio"]


def test_redaccion_que_pierde_cifras_se_descarta(monkeypatch):
    from app.agente import redactor
    monkeypatch.setattr(redactor, "chat_json", lambda *a, **k: {"hallazgos": [{"titulo": "T", "texto": "Se cobró de más."}]})
    out = redactor._hallazgos_redactados([{"regla": "R02", "texto": "Cobran $150.000, tope $71.910."}], "X")
    assert out[0]["texto"] == "Cobran $150.000, tope $71.910."


def test_precalentar_no_bloquea():
    import time
    t = time.time()
    orquestador.precalentar()
    assert time.time() - t < 0.5


def test_sesion_web_demo_trae_variables(cliente):
    r = cliente.get("/api/voz/sesion-web", params={"caso_id": "cas_api"})
    assert r.status_code == 200
    j = r.json()
    assert j["demo"] and set(j["dynamic_variables"]) >= {"caso_id", "nombre_estudio", "nombre_usuario", "techo_clp", "deudas_resumen"}
    assert "xi-api-key" not in r.text and "ELEVENLABS" not in r.text


def test_llamada_sin_numero_pide_sesion_web(cliente, monkeypatch):
    monkeypatch.setenv("DEFENSOR_MOCK", "0")
    monkeypatch.setenv("ELEVENLABS_API_KEY", "x")
    monkeypatch.setenv("ELEVENLABS_PHONE_NUMBER_ID", "")
    r = cliente.post("/api/voz/llamadas", json={"caso_id": "cas_api", "telefono": "+56900000000"})
    assert r.status_code == 501 and "sesión web" in r.json()["detail"]


def test_etapas_del_embudo(caso):
    from app.ocr.esquema import Deuda
    assert orquestador.etapa(caso, caso.deuda("deu_01"), HOY) == 3  # posiblemente prescrita
    assert orquestador.etapa(caso, caso.deuda("deu_02"), HOY) == 2  # en cobranza externa
    temprana = Deuda(id="deu_t", acreedor="Banco Uno", rut_acreedor="97.004.000-5", tipo="credito_consumo",
                     monto_capital_clp=400_000, fecha_vencimiento="2026-11-10")
    caso.deudas.append(temprana)
    assert orquestador.etapa(caso, temprana, HOY) == 1
    assert orquestador.elegir_deuda_a_negociar(caso, HOY) == "deu_t"  # la repactación temprana va primero


def test_demanda_se_deriva_a_abogado_verificado(caso):
    demanda = next(d for d in caso.documentos if d["tipo"] == "demanda_prescripcion")
    assert demanda["derivar_a_abogado"]
    assert "Abogado verificado por asignar" in open(demanda["html"], encoding="utf-8").read()
    reclamo = next(d for d in caso.documentos if d["tipo"] == "reclamo_sernac")
    assert not reclamo["derivar_a_abogado"]


def test_demo_negocia_primero_la_repactacion_dicom(cliente):
    r = cliente.get("/api/voz/casos/cas_api", headers=H).json()
    assert r["etapa"] == 1 and r["acreedor"] == "Comercial Valle Sur SpA"
    assert "Repactar" in r["objetivo"]


def test_propuesta_repactacion_etapa_1(cliente):
    r = cliente.post("/api/agente/casos/cas_api/propuesta-repactacion", params={"cuota_max_clp": 20_000})
    assert r.status_code == 200, r.text
    doc = r.json()
    p = doc["propuesta"]
    assert doc["tipo"] == "propuesta_repactacion" and doc["deuda_id"] == "dic_02"
    assert p["monto_clp"] == 189_900 and p["cuotas"] == 10 and p["cuota_clp"] == 18_990  # menos cuotas que caben en $20.000
    html = cliente.get(f"/api/agente/casos/cas_api/documentos/{doc['id']}").text
    assert "$189.900" in html and "10 cuotas mensuales" in html and "sin gastos de cobranza" in html
    from app.voz import filtro
    assert filtro.revisar(doc["texto_corto"]) == []  # copy sin promesas de borrar deudas (R12)
    assert "Quita" in doc["texto_corto"]
    assert "dic_02" not in doc["texto_corto"] and "dic_02" not in html  # ids internos nunca van al acreedor
    assert "quita.cl" not in doc["texto_corto"] + html


def test_propuesta_repactacion_rechaza_otras_etapas(cliente):
    r = cliente.post("/api/agente/casos/cas_api/propuesta-repactacion", params={"deuda_id": "deu_02"})
    assert r.status_code == 409 and "etapa 1" in r.json()["detail"]
    r = cliente.post("/api/agente/casos/cas_api/propuesta-repactacion", params={"cuotas": 48})
    assert r.status_code == 409


def test_citar_fallo_apelaciones_evita_rechazados_y_exige_cobranza(monkeypatch):
    from app.croma import cliente
    monkeypatch.setenv("CROMA_API_KEY", "x")
    monkeypatch.setenv("DEFENSOR_MOCK", "0")
    falsos = [
        {"case_number": "1-2026", "court": "C.A. de Chillán", "outcome": "RECHAZADA", "case_title": "A/BANCO",
         "excerpt": "cobranza hostigamiento", "ruling_date": "2026-07-10"},
        {"case_number": "2-2026", "court": "C.A. de La Serena", "outcome": "ACOGIDA", "case_title": "B/ISAPRE",
         "excerpt": "salud", "ruling_date": "2026-03-13"},
        {"case_number": "3-2024", "court": "C.A. de Talca", "outcome": "ACOGIDA", "case_title": "C/COBRANZAS SPA",
         "excerpt": "llamados de cobranza reiterados", "ruling_date": "2024-05-02"},
    ]
    rutas = []
    monkeypatch.setattr(cliente, "_post", lambda ruta, q, n: rutas.append(ruta) or falsos)
    c = cliente.citar_fallo("cobranza acoso", palabras=["cobranza"], tribunal="apelaciones")
    assert c.rol == "3-2024" and c.norma == "C.A. de Talca" and "verificar si fue apelado" in c.fuente
    assert rutas[-1] == "/cl/pjud/appeals-court-rulings-search/v1"
    cliente.citar_fallo("x")  # por defecto sigue en la Suprema
    assert rutas[-1] == "/cl/pjud/supreme-court-rulings-search/v1"


def test_del_plan_a_la_llamada_cuota_max(cliente):
    # El plan fija la cuota máxima; la sesión web la lleva a la voz; validar y registrar la exigen (R11).
    s = cliente.get("/api/voz/sesion-web", params={"caso_id": "cas_api", "cuota_max_clp": 20_000}).json()
    assert s["dynamic_variables"]["cuota_max_clp"] == "20000"
    assert cliente.get("/api/voz/casos/cas_api", headers=H).json()["cuota_max_clp"] == 20_000
    r = cliente.post("/api/voz/ofertas/validar", json={"caso_id": "cas_api", "monto_clp": 189_900, "cuotas": 3}, headers=H).json()
    assert not r["ok"] and r["regla"] == "R11" and r["cuotas_minimas"] == 10
    assert cliente.post("/api/voz/ofertas/validar", json={"caso_id": "cas_api", "monto_clp": 189_900, "cuotas": 10}, headers=H).json()["ok"]
    no = cliente.post("/api/voz/acuerdos", json={"caso_id": "cas_api", "monto_clp": 189_900, "cuotas": 2}, headers=H).json()
    assert not no["ok"] and no["regla"] == "R11"
    si = cliente.post("/api/voz/acuerdos", json={"caso_id": "cas_api", "monto_clp": 189_900, "cuotas": 12}, headers=H).json()
    assert si["ok"]


def test_cuota_max_por_endpoint_y_sin_dato_es_cero(cliente):
    assert cliente.get("/api/voz/sesion-web", params={"caso_id": "cas_api"}).json()["dynamic_variables"]["cuota_max_clp"] == "0"
    assert cliente.post("/api/voz/plan/cuota-max", params={"caso_id": "cas_api", "cuota_max_clp": 50_000}).json()["cuota_max_clp"] == 50_000
    doc = cliente.post("/api/agente/casos/cas_api/propuesta-repactacion").json()
    assert doc["propuesta"]["cuotas"] == 4  # usa la cuota máxima guardada en el caso


def test_cache_redaccion_persiste_en_disco(monkeypatch, tmp_path):
    from app.agente import redactor
    monkeypatch.setattr(redactor, "CACHE_DIR", tmp_path)
    monkeypatch.setattr(redactor, "CACHE_REDACCION_ARCHIVO", tmp_path / "redaccion.json")
    monkeypatch.setattr(redactor, "_CACHE_REDACCION", {})
    llamadas = []
    monkeypatch.setattr(redactor, "chat_json", lambda *a, **k: llamadas.append(1) or
                        {"hallazgos": [{"titulo": "Gastos", "texto": "Se cobraron $150.000 con tope $71.910."}]})
    h = [{"regla": "R02", "texto": "Cobran $150.000, tope $71.910."}]
    primera = redactor._hallazgos_redactados(h, "Tienda X")
    assert primera[0]["texto"].startswith("Se cobraron") and (tmp_path / "redaccion.json").exists()
    # "Sin internet": memoria vacía, Mistral caído → sale del disco.
    monkeypatch.setattr(redactor, "_CACHE_REDACCION", {})
    monkeypatch.setattr(redactor, "chat_json", lambda *a, **k: None)
    redactor._cargar_cache()
    assert redactor._hallazgos_redactados(h, "Tienda X") == primera and len(llamadas) == 1


def test_consultar_caso_trae_la_norma_de_cada_hallazgo(caso):
    """Sin la norma, el agente adivinaba el artículo con citar_ley (citó el 17 y el 3 bis por los gastos de cobranza)."""
    hallazgos = orquestador.resumen_para_voz(caso)["hallazgos"]
    r02 = next(h for h in hallazgos if h.startswith("R02"))
    assert r02.startswith("R02 (Ley 19.496, art. 37):"), r02
