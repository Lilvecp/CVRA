"""Revisar la simulación antes de firmar: lectura (mock y Mistral simulado, sin red), coherencia determinista,
payload del simulador de Renato, norma de seguros solo con texto de Croma, explicación con revisor y endpoint.

Cuentas del fixture (Banco Ejemplo, ficticio): bruto = 3.000.000 + 54.000 + 96.000 + 1.500 + 25.212 = 3.176.712;
cuota francesa al 1,89% mensual sobre el bruto en 36 cuotas = 122.440; costo total = 36 × 122.440 = 4.407.840.
"""
import json
from datetime import date

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.ocr import simulacion as sc
from app.ocr.router import router

app = FastAPI()
app.include_router(router)
cliente = TestClient(app)

PNG = sc.BACKEND_DIR / "fixtures" / "simulacion_credito_ejemplo.png"
PDF = b"%PDF-1.4\n% simulacion\n"
JPG = b"\xff\xd8\xff\xe0" + b"0" * 64
HOY = date(2026, 12, 6)

TEXTO_OCR = """Banco Ejemplo
Simulación de Crédito de Consumo
Fecha de simulación: 06-12-2026
Monto líquido a recibir $3.000.000
Seguro de desgravamen (prima única) $54.000
Seguro de cesantía (prima única) $96.000
Total seguros $150.000
Gastos notariales $1.500
Impuesto de timbres y estampillas $25.212
Monto bruto del crédito $3.176.712
Número de cuotas 36
Valor cuota $122.440
Tasa de interés mensual 1,89%
CAE (Carga Anual Equivalente) 26,98%
Costo total del crédito $4.407.840
"""

RESPUESTA_LLM = {
    "institucion": "Banco Ejemplo", "producto": "Crédito de Consumo", "fecha_simulacion": "06-12-2026",
    "monto_liquido_clp": "$3.000.000", "monto_bruto_clp": 3176712, "cuotas": "36", "valor_cuota_clp": 122440,
    "tasa_interes_mensual_pct": "1,89%", "cae_pct": 26.98, "costo_total_clp": 4407840,
    "seguros": [{"nombre": "Seguro de desgravamen", "costo_clp": "$54.000", "mensual": False},
                {"nombre": "Seguro de cesantía", "costo_clp": 96000, "mensual": "false"}],
    "total_seguros_clp": 150000, "impuesto_timbres_clp": 25212, "gastos_notariales_clp": "$1.500",
    "otros_cargos": [],
}


def _sim(**kw) -> sc.SimulacionCredito:
    return sc._mock().model_copy(update=kw)


@pytest.fixture
def modo_real(monkeypatch):
    """Camino 'real' sin red: Mistral con clave falsa y funciones de red reemplazadas; Inkling y Croma sin clave."""
    monkeypatch.setenv("DEFENSOR_MOCK", "0")
    monkeypatch.setenv("MISTRAL_API_KEY", "clave-de-test")
    monkeypatch.delenv("INKLING_API_KEY", raising=False)
    monkeypatch.delenv("CROMA_API_KEY", raising=False)
    import app.agente.mistral as mistral
    import app.ocr.mistral_ocr as mo

    def sin_red(*a, **k):
        raise AssertionError("el test no debe tocar la red")

    monkeypatch.setattr(mo, "_llamar_ocr", sin_red)
    monkeypatch.setattr(mo, "texto_de_imagen", sin_red)
    monkeypatch.setattr(mistral, "chat_json", sin_red)
    return monkeypatch


# --- Fixtures del ejemplo ------------------------------------------------------------------------

def test_ejemplo_png_existe_y_es_png():
    assert PNG.exists() and PNG.read_bytes()[:8] == b"\x89PNG\r\n\x1a\n"
    assert sc.tipo_archivo(PNG.read_bytes()) == "imagen"


def test_mock_es_coherente_y_ficticio():
    datos = json.loads(sc.FIXTURE.read_text())
    assert "FICTICIA" in datos["nota"] and datos["simulacion"]["institucion"] == "Banco Ejemplo"
    sim = sc._mock()
    assert sc.revisar_coherencia(sim) == []
    assert sim.cuotas * sim.valor_cuota_clp == sim.costo_total_clp == 4_407_840
    assert sc.cuota_frances(sim.monto_bruto_clp, sim.tasa_interes_mensual_pct / 100, sim.cuotas) == sim.valor_cuota_clp
    assert sc.seguros_van_en_el_credito(sim) is True


# --- Números ------------------------------------------------------------------------------------

def test_numeros_del_texto():
    n = sc.numeros_texto("Monto $3.000.000, tasa 1,89%, CAE 26.98, 36 cuotas, $54.000,00")
    assert {3_000_000, 1.89, 26.98, 36, 54_000} <= n
    assert 89 not in n and 189 not in n  # '1,89' no deja enteros sueltos


def test_conversion_de_cifras_del_llm():
    assert sc.a_entero("$3.000.000") == 3_000_000 and sc.a_entero("$54.000,00") == 54_000
    assert sc.a_entero(None) is None and sc.a_entero(0) is None and sc.a_entero("—") is None
    assert sc.a_porcentaje("1,89%") == 1.89 and sc.a_porcentaje(26.98) == 26.98 and sc.a_porcentaje("n/a") is None


# --- Lectura ------------------------------------------------------------------------------------

def test_sin_clave_devuelve_mock():
    sim, descartados, modo = sc.leer_simulacion(PNG.read_bytes(), "simulacion.png")
    assert modo == "demo" and descartados == [] and sim.monto_liquido_clp == 3_000_000


def test_archivo_que_no_es_imagen_ni_pdf():
    with pytest.raises(sc.ArchivoInvalido):
        sc.leer_simulacion(b"hola", "simulacion.txt")


def test_imagen_real_con_mistral_simulado(modo_real):
    import app.agente.mistral as mistral
    import app.ocr.mistral_ocr as mo

    llamadas = {}

    def chat(sistema, usuario, temperatura=0.2, modelo=None, timeout=45):
        llamadas["modelo"] = modelo
        return RESPUESTA_LLM

    modo_real.setattr(mo, "texto_de_imagen", lambda c, n: TEXTO_OCR)
    modo_real.setattr(mistral, "chat_json", chat)
    sim, descartados, modo = sc.leer_simulacion(JPG, "foto.jpg")
    assert modo == "real" and descartados == [] and llamadas["modelo"] == sc.MODELO_ESTRUCTURA
    esperado = sc._mock().model_dump(exclude={"fuente"})
    assert sim.model_dump(exclude={"fuente"}) == esperado
    assert sim.fuente.archivo == "foto.jpg"


def test_cifra_que_no_esta_en_el_texto_se_descarta(modo_real):
    import app.agente.mistral as mistral
    import app.ocr.mistral_ocr as mo

    inventada = {**RESPUESTA_LLM, "costo_total_clp": 4_500_000, "cae_pct": 31.5,
                 "seguros": [{"nombre": "Seguro de desgravamen", "costo_clp": 77_000}]}
    modo_real.setattr(mo, "texto_de_imagen", lambda c, n: TEXTO_OCR)
    modo_real.setattr(mistral, "chat_json", lambda *a, **k: inventada)
    sim, descartados, _ = sc.leer_simulacion(JPG, "foto.jpg")
    assert sim.costo_total_clp is None and sim.cae_pct is None and sim.seguros[0].costo_clp is None
    assert set(descartados) == {"costo_total_clp", "cae_pct", "seguros[0].costo_clp"}


def test_foto_sin_texto_es_ilegible(modo_real):
    import app.ocr.mistral_ocr as mo

    modo_real.setattr(mo, "texto_de_imagen", lambda c, n: "  ")
    with pytest.raises(sc.ArchivoIlegible):
        sc.leer_simulacion(JPG, "foto.jpg")


def test_pdf_usa_document_annotation(modo_real):
    import app.ocr.mistral_ocr as mo

    visto = {}

    def ocr(contenido, nombre, modelo, esquema, *a, **k):
        visto.update(modelo=modelo, esquema=esquema)
        return {"pages": [{"markdown": TEXTO_OCR}], "document_annotation": json.dumps(RESPUESTA_LLM)}

    modo_real.setattr(mo, "_llamar_ocr", ocr)
    sim, descartados, modo = sc.leer_simulacion(PDF, "simulacion.pdf")
    assert visto == {"modelo": sc._LecturaSimulacion, "esquema": "simulacion_credito"}
    assert "fuente" not in sc._LecturaSimulacion.model_fields
    assert modo == "real" and descartados == [] and sim.valor_cuota_clp == 122_440


# --- Coherencia (dato, no juicio) ----------------------------------------------------------------

def test_costo_total_que_no_cuadra():
    inc = sc.revisar_coherencia(_sim(costo_total_clp=4_457_840))
    assert [i["tipo"] for i in inc] == ["costo_total"]
    assert inc[0]["diferencia_clp"] == 50_000 and "$50.000" in inc[0]["texto"] and "$4.407.840" in inc[0]["texto"]


def test_costo_total_tolera_redondeo_de_la_ultima_cuota():
    assert sc.revisar_coherencia(_sim(costo_total_clp=4_407_840 + 300)) == []


def test_total_de_seguros_que_no_es_la_suma():
    inc = sc.revisar_coherencia(_sim(total_seguros_clp=160_000))
    assert [i["tipo"] for i in inc] == ["total_seguros"] and inc[0]["calculado_clp"] == 150_000


def test_diferencia_bruto_liquido_sin_explicar():
    inc = sc.revisar_coherencia(_sim(monto_bruto_clp=3_196_712, valor_cuota_clp=None))
    assert [i["tipo"] for i in inc] == ["monto_bruto"]
    assert inc[0]["leido_clp"] == 196_712 and inc[0]["calculado_clp"] == 176_712 and inc[0]["diferencia_clp"] == 20_000


def test_seguros_que_no_van_en_el_credito_no_es_incoherencia():
    sim = _sim(monto_bruto_clp=3_026_712, tasa_interes_mensual_pct=None)
    assert sc.seguros_van_en_el_credito(sim) is False
    assert sc.revisar_coherencia(sim) == []  # bruto − líquido = timbres + notariales: cuadra sin los seguros


def test_liquido_mayor_que_bruto():
    inc = sc.revisar_coherencia(_sim(monto_liquido_clp=3_500_000, valor_cuota_clp=None))
    assert inc[0]["tipo"] == "monto_bruto" and "mayor que el monto bruto" in inc[0]["texto"]


def test_cae_menor_que_la_tasa():
    inc = sc.revisar_coherencia(_sim(cae_pct=20.5))
    assert [i["tipo"] for i in inc] == ["cae"] and inc[0]["calculado_pct"] == 22.68


def test_cuota_que_no_calza_con_la_tasa():
    inc = sc.revisar_coherencia(_sim(valor_cuota_clp=130_000, costo_total_clp=36 * 130_000))
    assert [i["tipo"] for i in inc] == ["cuota"] and inc[0]["calculado_clp"] == 122_440


def test_sin_datos_no_marca_nada():
    assert sc.revisar_coherencia(sc.SimulacionCredito()) == []


# --- Payload del simulador de Renato (SimulacionIn de origin/renato/api) --------------------------

def test_para_simulador_usa_el_contrato_de_renato():
    p = sc.para_simulador(sc._mock(), 1_000_000, 150_000, HOY)
    assert p == {"monto_clp": 3_000_000, "cuotas": 36, "valor_cuota_clp": 122_440, "cae_pct": 26.98,
                 "ingreso_mensual_clp": 1_000_000, "cuotas_mensuales_clp": 150_000, "fecha": "2026-12-06"}


def test_para_simulador_sin_lo_minimo_o_fuera_de_rango():
    assert sc.para_simulador(_sim(valor_cuota_clp=None, cae_pct=None), hoy=HOY) is None
    assert sc.para_simulador(_sim(cuotas=None), hoy=HOY) is None
    assert sc.para_simulador(_sim(cuotas=180), hoy=HOY) is None  # el simulador acepta hasta 120
    assert "fecha" not in sc.para_simulador(_sim(fecha_simulacion="2027-03-01"), hoy=HOY)  # fecha futura: OCR mal leído
    assert "cuotas_mensuales_clp" not in sc.para_simulador(sc._mock(), None, 150_000, HOY)


def test_sin_modulo_de_renato_no_hay_simulador_en_proceso():
    try:
        import app.plan.prevencion  # noqa: F401
    except ImportError:
        assert sc.simular_en_proceso(sc.para_simulador(sc._mock(), hoy=HOY), HOY) is None
    else:
        r = sc.simular_en_proceso(sc.para_simulador(sc._mock(), hoy=HOY), HOY)
        assert r["costo_total_clp"] == 4_407_840


# --- Norma de los seguros (Croma) ----------------------------------------------------------------

TEXTO_17B = ("Artículo 17 B.- Los contratos de adhesión de servicios crediticios, de seguros y, en general, de "
             "cualquier producto financiero (...) deberán especificar como mínimo (...) lo siguiente: a) Un desglose "
             "pormenorizado de todos los cargos. d) Sin perjuicio de lo establecido en el inciso primero del artículo "
             "17 H, (...) deberá insertarse un anexo en que se identifiquen cada uno de los productos o servicios, "
             "estipulándose claramente cuáles son obligatorios por ley y cuáles voluntarios, debiendo ser aprobados "
             "expresa y separadamente (...) mediante su firma en el mismo. e) Si la institución cuenta con un "
             "servicio de atención al cliente. f) Si el contrato cuenta o no con sello SERNAC vigente.")


def test_norma_sin_clave_de_croma():
    assert sc.norma_seguros() == (None, "demo")


def test_norma_con_texto_de_croma(monkeypatch):
    from app.croma import cliente

    monkeypatch.setenv("DEFENSOR_MOCK", "0")
    monkeypatch.setenv("CROMA_API_KEY", "clave-de-test")
    monkeypatch.setattr(cliente, "_post", lambda ruta, consulta, limite: [
        {"name": "3", "text": "Artículo 3°.- Son derechos y deberes básicos del consumidor", "norm_name": "DFL 3"},
        {"name": "17 B", "text": TEXTO_17B, "norm_name": "DFL 3", "norm_id": 1160403, "part_id": 10239843,
         "version_date": "2021-05-31", "repealed": False},
    ])
    cita, estado = sc.norma_seguros()
    assert estado == "ok" and cita["norma"] == "Ley 19.496 (DFL 3)" and cita["articulo"] == "17 B, letra d)"
    assert cita["texto"].startswith("d) Sin perjuicio") and "obligatorios por ley y cuáles voluntarios" in cita["texto"]
    assert "e) Si la institución" not in cita["texto"] and cita["url"].endswith("idNorma=1160403")


def test_norma_sin_resultado_no_inventa(monkeypatch):
    from app.croma import cliente

    monkeypatch.setenv("DEFENSOR_MOCK", "0")
    monkeypatch.setenv("CROMA_API_KEY", "clave-de-test")
    monkeypatch.setattr(cliente, "_post", lambda *a: [{"name": "17 B", "text": "Artículo 17 B.- derogado",
                                                       "repealed": True}])
    assert sc.norma_seguros() == (None, "sin_texto")


def test_croma_caido_se_dice(monkeypatch):
    def caido():
        raise OSError("sin red")

    monkeypatch.setattr(sc, "norma_seguros", caido)
    assert sc._norma_con_espera() == (None, "no_respondio")


# --- Explicación --------------------------------------------------------------------------------

NORMA = {"norma": "Ley 19.496 (DFL 3)", "articulo": "17 B, letra d)",
         "texto": "d) (...) cuáles son obligatorios por ley y cuáles voluntarios (...)"}


def test_explicacion_determinista_muestra_seguros_como_dato():
    t = sc.explicacion_determinista(sc._mock(), [], None)
    assert "Recibirías $3.000.000" in t and "36 cuotas de $122.440: $4.407.840 en total" in t
    assert "$1.407.840 más de lo que recibes" in t and "La CAE es 26,98%" in t
    assert "seguro de desgravamen por $54.000 y seguro de cesantía por $96.000" in t
    assert "voluntari" not in t and "obligatori" not in t


def test_explicacion_determinista_con_norma_e_incoherencias():
    inc = sc.revisar_coherencia(_sim(costo_total_clp=4_457_840, total_seguros_clp=160_000))
    t = sc.explicacion_determinista(_sim(costo_total_clp=4_457_840, total_seguros_clp=160_000), inc, NORMA)
    assert "Ojo: el costo total informado" in t and "Hay 1 dato más que no cuadra." in t
    assert "Ley 19.496 (art. 17 B, letra d)" in t
    assert "Pagarías 36 cuotas de $122.440." in t and "en total" not in t  # no repite un total que no cuadra


def test_explicacion_determinista_pasa_el_revisor():
    from app.llm import revisor

    for norma in (None, NORMA):
        sim = sc._mock()
        texto = sc.explicacion_determinista(sim, [], norma)
        assert revisor.chequeo_reglas(texto, sc.hechos(sim, [], norma)) == []
        assert sc.chequeo_propio(texto, sc.hechos(sim, [], norma)) == []


def test_chequeo_propio_atrapa_cifras_y_juicios():
    h = sc.hechos(sc._mock(), [], None)
    assert sc.chequeo_propio("Pagarías 36 cuotas de $122.440 con CAE 26,98%.", h) == []
    assert sc.chequeo_propio("Pagarías unos 3 millones más.", h)            # cifra propia
    assert sc.chequeo_propio("La tasa anual es 22,68%.", h)                 # porcentaje calculado por el LLM
    assert sc.chequeo_propio("El seguro de cesantía es voluntario.", h)     # juicio sin norma
    con_norma = sc.hechos(sc._mock(), [], NORMA)
    assert sc.chequeo_propio("La ley pide un anexo con cuáles servicios son obligatorios por ley y cuáles "
                             "voluntarios, y que firmes cada uno por separado.", con_norma) == []
    assert sc.chequeo_propio("Estos seguros son voluntarios.", con_norma)   # ni con norma se afirma


def _inkling_falso(monkeypatch, texto_explicacion: str, veredicto: dict | None = None):
    from app.llm import inkling

    llamadas = []

    def chat(sistema, usuario, timeout=8.0, deadline=None):
        llamadas.append(sistema)
        if sistema == sc._SISTEMA_EXPLICAR:
            assert deadline is not None and timeout <= sc.DEADLINE_EXPLICACION_S
            return {"explicacion": texto_explicacion}
        return veredicto

    monkeypatch.setattr(inkling, "disponible", lambda: True)
    monkeypatch.setattr(inkling, "chat_json", chat)
    return llamadas


def test_explicacion_de_inkling_aprobada(monkeypatch):
    texto = "Recibes $3.000.000 y pagas $4.407.840 en 36 cuotas de $122.440; la CAE es 26,98%."
    llamadas = _inkling_falso(monkeypatch, texto, {"aprobado": True, "motivos": []})
    sim = sc._mock()
    det = sc.explicacion_determinista(sim, [], None)
    explicacion, modelo, revision = sc.explicar(sim, [], None, det)
    assert (explicacion, modelo) == (texto, "inkling") and revision["revisor"] == "inkling"
    assert len(llamadas) == 2  # escribe y revisa


def test_explicacion_de_inkling_con_cifra_propia_cae_a_determinista(monkeypatch):
    llamadas = _inkling_falso(monkeypatch, "Terminas pagando $1.500.000 más de lo que recibes.")
    sim = sc._mock()
    det = sc.explicacion_determinista(sim, [], None)
    explicacion, modelo, revision = sc.explicar(sim, [], None, det)
    assert (explicacion, modelo) == (det, "determinista") and not revision["aprobado"]
    assert len(llamadas) == 1  # ni siquiera llega al revisor


def test_explicacion_rechazada_por_el_revisor(monkeypatch):
    _inkling_falso(monkeypatch, "Recibes $3.000.000 en 36 cuotas de $122.440.", {"aprobado": False, "motivos": ["x"]})
    sim = sc._mock()
    det = sc.explicacion_determinista(sim, [], None)
    assert sc.explicar(sim, [], None, det)[:2] == (det, "determinista")


def test_inkling_sin_respuesta_cae_a_determinista(monkeypatch):
    from app.llm import inkling

    monkeypatch.setattr(inkling, "disponible", lambda: True)
    monkeypatch.setattr(inkling, "chat_json", lambda *a, **k: None)
    sim = sc._mock()
    det = sc.explicacion_determinista(sim, [], None)
    assert sc.explicar(sim, [], None, det)[:2] == (det, "determinista")


# --- Punto de entrada y endpoint ------------------------------------------------------------------

def test_analizar_en_demo():
    r = sc.analizar(PNG.read_bytes(), "simulacion.png", hoy=HOY)
    assert r["modo"] == "demo" and r["incoherencias"] == [] and r["croma"] == "demo" and r["norma_seguros"] is None
    assert r["para_simulador"]["monto_clp"] == 3_000_000 and r["explicacion_modelo"] == "determinista"
    assert r["explicacion"] == r["explicacion_determinista"] and r["seguros_sumados_al_credito"] is True
    for palabra in ("borr", "elimin", "quitamos"):
        assert palabra not in r["explicacion"].lower()


def test_analizar_con_norma(monkeypatch):
    monkeypatch.setattr(sc, "norma_seguros", lambda: (dict(NORMA, fuente="LeyChile vía Croma", url=""), "ok"))
    r = sc.analizar(PNG.read_bytes(), "simulacion.png", hoy=HOY)
    assert r["croma"] == "ok" and "art. 17 B, letra d" in r["explicacion"]


def test_endpoint_png_en_demo():
    with PNG.open("rb") as f:
        r = cliente.post("/api/ocr/simulacion-credito", files={"archivo": ("simulacion.png", f, "image/png")},
                         data={"ingreso_mensual_clp": "1000000", "cuotas_mensuales_clp": "150000"})
    assert r.status_code == 200, r.text
    j = r.json()
    assert {"simulacion", "incoherencias", "para_simulador", "explicacion", "explicacion_modelo"} <= set(j)
    assert j["para_simulador"]["ingreso_mensual_clp"] == 1_000_000 and j["simulacion"]["cuotas"] == 36


def test_endpoint_rechaza_otro_tipo_y_archivo_grande():
    r = cliente.post("/api/ocr/simulacion-credito", files={"archivo": ("a.txt", b"hola", "text/plain")})
    assert r.status_code == 415
    grande = b"\x89PNG\r\n\x1a\n" + b"0" * sc.MAX_BYTES
    r = cliente.post("/api/ocr/simulacion-credito", files={"archivo": ("a.png", grande, "image/png")})
    assert r.status_code == 413


def test_endpoint_mistral_caido_da_502(modo_real):
    import app.ocr.mistral_ocr as mo

    def caido(*a, **k):
        raise RuntimeError("Mistral caído")

    modo_real.setattr(mo, "texto_de_imagen", caido)
    r = cliente.post("/api/ocr/simulacion-credito", files={"archivo": ("f.jpg", JPG, "image/jpeg")})
    assert r.status_code == 502 and "simulación" in r.json()["detail"]
