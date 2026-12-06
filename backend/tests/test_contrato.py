"""Revisar el contrato antes de firmar (A-9): hoja resumen → lectura (mock, Inkling o Mistral simulados, sin red),
tasa vs TMC con el motor (R09), seguros y comisiones para revisar, payload del simulador de Renato, explicación con
revisor y endpoint.

Cuentas del fixture (Banco Ejemplo, ficticio): bruto = 2.500.000 + 37.500 + 62.500 + 15.000 + 1.500 + 20.968 =
2.637.468 (66,43 UF, tramo 2.b); cuota francesa al 3,05% mensual en 24 cuotas = 156.576; costo total = 3.757.824.
Tasa anual 36,60% > TMC 34,12% del certificado CMF N° 11/2026 (vigente del 14-nov al 13-dic de 2026).
"""
from datetime import date

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.llm import revisor
from app.modelos import Deuda
from app.ocr import contrato as ct
from app.ocr import simulacion as sc
from app.ocr.router import router
from app.reglas import motor

app = FastAPI()
app.include_router(router)
cliente = TestClient(app)

PNG = ct.EJEMPLO
JPG = b"\xff\xd8\xff\xe0" + b"0" * 64
HOY = date(2026, 12, 6)

TEXTO_OCR = """Banco Ejemplo
EJEMPLO FICTICIO - NO ES UN CONTRATO REAL
Hoja Resumen - Crédito de Consumo
Fecha: 06-12-2026 N° operación: EJ-000456
1. Producto principal
Monto líquido del crédito $2.500.000
Monto bruto del crédito $2.637.468
Plazo del crédito 24 meses
Número de cuotas 24
Valor de la cuota $156.576
Tasa de interés mensual 3,05%
Tasa de interés anual 36,60%
CAE (Carga Anual Equivalente) 42,65%
Costo total del crédito $3.757.824
Fecha primer vencimiento 05-01-2027
2. Seguros asociados al crédito
Seguro de desgravamen (prima única) $37.500
Seguro de cesantía (prima única) $62.500
3. Comisiones
Comisión de apertura $15.000
4. Gastos e impuestos
Impuesto de timbres y estampillas $20.968
Gastos notariales $1.500
"""

RESPUESTA_LLM = {
    "institucion": "Banco Ejemplo", "producto": "Crédito de Consumo", "fecha": "06-12-2026",
    "monto_liquido_clp": "$2.500.000", "monto_bruto_clp": 2637468, "plazo_meses": "24", "cuotas": 24,
    "valor_cuota_clp": "$156.576", "tasa_interes_mensual_pct": "3,05%", "tasa_interes_anual_pct": 36.6,
    "cae_pct": "42,65", "costo_total_clp": 3757824,
    "seguros": [{"nombre": "Seguro de desgravamen", "costo_clp": "$37.500", "mensual": False},
                {"nombre": "Seguro de cesantía", "costo_clp": 62500, "mensual": "false"}],
    "comisiones": [{"nombre": "Comisión de apertura", "monto_clp": "$15.000", "mensual": False}],
    "impuesto_timbres_clp": 20968, "gastos_notariales_clp": "$1.500", "otros_gastos": [],
}


def _hoja(**kw) -> ct.HojaResumen:
    return ct._mock().model_copy(update=kw)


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
    monkeypatch.setattr(mo, "texto_de_imagen", lambda c, n: TEXTO_OCR)
    monkeypatch.setattr(mistral, "chat_json", sin_red)
    return monkeypatch


def _inkling_extrae(monkeypatch, respuesta):
    from app.llm import inkling

    llamadas = []

    def chat(sistema, usuario, timeout=8.0, deadline=None):
        llamadas.append({"sistema": sistema, "timeout": timeout, "deadline": deadline})
        return respuesta

    monkeypatch.setattr(inkling, "disponible", lambda: True)
    monkeypatch.setattr(inkling, "chat_json", chat)
    return llamadas


# --- Fixtures del ejemplo ------------------------------------------------------------------------

def test_ejemplo_png_existe_y_es_el_ejemplo():
    assert PNG.exists() and PNG.read_bytes()[:8] == b"\x89PNG\r\n\x1a\n"
    assert ct.es_ejemplo(PNG.read_bytes()) and not ct.es_ejemplo(JPG)


def test_mock_es_coherente_y_ficticio():
    h = ct._mock()
    assert h.institucion == "Banco Ejemplo" and len(h.seguros) == 2 and len(h.comisiones) == 1
    assert ct.revisar_coherencia(h) == []
    assert h.monto_bruto_clp == (h.monto_liquido_clp + sum(s.costo_clp for s in h.seguros)
                                 + sum(c.monto_clp for c in h.comisiones) + h.impuesto_timbres_clp
                                 + h.gastos_notariales_clp)


# --- Lectura: Inkling → Mistral → mock -----------------------------------------------------------

def test_sin_claves_devuelve_mock():
    hoja, descartados, modo, extraccion = ct.leer_hoja(PNG.read_bytes(), "hoja.png")
    assert (modo, extraccion, descartados) == ("demo", "mock", []) and hoja.monto_liquido_clp == 2_500_000


def test_archivo_que_no_es_imagen_ni_pdf():
    with pytest.raises(ct.ArchivoInvalido):
        ct.leer_hoja(b"hola", "hoja.txt")


def test_inkling_extrae_con_deadline(modo_real):
    llamadas = _inkling_extrae(modo_real, RESPUESTA_LLM)
    hoja, descartados, modo, extraccion = ct.leer_hoja(JPG, "foto.jpg")
    assert (modo, extraccion, descartados) == ("real", "inkling", [])
    assert hoja.model_dump(exclude={"fuente"}) == ct._mock().model_dump(exclude={"fuente"})
    assert hoja.fuente.archivo == "foto.jpg"
    assert llamadas[0]["deadline"] is not None and llamadas[0]["timeout"] == ct.DEADLINE_EXTRACCION_S


def test_inkling_falla_usa_mistral(modo_real):
    import app.agente.mistral as mistral

    _inkling_extrae(modo_real, None)
    visto = {}

    def chat(sistema, usuario, temperatura=0.2, modelo=None, timeout=45):
        visto.update(modelo=modelo, timeout=timeout)
        return RESPUESTA_LLM

    modo_real.setattr(mistral, "chat_json", chat)
    hoja, descartados, modo, extraccion = ct.leer_hoja(JPG, "foto.jpg")
    assert (modo, extraccion, descartados) == ("real", "mistral", [])
    assert visto == {"modelo": sc.MODELO_ESTRUCTURA, "timeout": ct.TIMEOUT_MISTRAL_S}
    assert hoja.tasa_interes_anual_pct == 36.6 and hoja.seguros[1].costo_clp == 62_500


def test_inkling_y_mistral_fallan_con_hoja_real_es_error(modo_real):
    import app.agente.mistral as mistral

    _inkling_extrae(modo_real, None)
    modo_real.setattr(mistral, "chat_json", lambda *a, **k: None)
    with pytest.raises(RuntimeError):
        ct.leer_hoja(JPG, "foto.jpg")


def test_inkling_y_mistral_fallan_con_el_ejemplo_usa_el_mock(modo_real):
    import app.agente.mistral as mistral

    _inkling_extrae(modo_real, None)
    modo_real.setattr(mistral, "chat_json", lambda *a, **k: None)
    hoja, _, modo, extraccion = ct.leer_hoja(PNG.read_bytes(), "hoja_resumen_ejemplo.png")
    assert (modo, extraccion) == ("demo", "mock") and hoja.cae_pct == 42.65


def test_cifra_o_fecha_que_no_esta_en_el_texto_se_descarta(modo_real):
    inventada = {**RESPUESTA_LLM, "tasa_interes_anual_pct": 30.0, "fecha": "2026-11-20",
                 "comisiones": [{"nombre": "Comisión de apertura", "monto_clp": 25_000}]}
    _inkling_extrae(modo_real, inventada)
    hoja, descartados, _, _ = ct.leer_hoja(JPG, "foto.jpg")
    assert hoja.tasa_interes_anual_pct is None and hoja.fecha == "" and hoja.comisiones[0].monto_clp is None
    assert set(descartados) == {"tasa_interes_anual_pct", "fecha", "comisiones[0].monto_clp"}


def test_foto_sin_texto_es_ilegible(modo_real):
    import app.ocr.mistral_ocr as mo

    modo_real.setattr(mo, "texto_de_imagen", lambda c, n: "  ")
    with pytest.raises(ct.ArchivoIlegible):
        ct.leer_hoja(JPG, "foto.jpg")


# --- 1. Tasa vs TMC: R09 del motor ----------------------------------------------------------------

def test_tasa_sobre_la_tmc_da_r09_del_motor():
    tmc, hallazgos = ct.comparar_tmc(ct._mock(), HOY)
    assert tmc["estado"] == "supera" and tmc["supera_tmc"] is True
    assert (tmc["tasa_anual_pct"], tmc["tmc_anual_pct"], tmc["certificado"], tmc["literal"]) == (
        36.6, 34.12, "N° 11/2026", "2.b")
    assert tmc["vigencia"] == {"desde": "2026-11-14", "hasta": "2026-12-13"}
    assert tmc["fuente"]["url"].startswith("https://www.cmfchile.cl/")
    assert len(hallazgos) == 1 and hallazgos[0]["regla"] == "R09"
    assert hallazgos[0]["articulo"]["norma"] == "Ley 18010" and hallazgos[0]["salida"] == "intereses_excesivos"
    # El texto es el del motor, igual que para una deuda con esa tasa, fecha y monto.
    deuda = Deuda(id="x", acreedor="Banco Ejemplo", rut_acreedor="", tipo="credito_consumo",
                  monto_capital_clp=2_637_468, fecha_vencimiento=date(2028, 12, 6), tasa_interes_anual_pct=36.6,
                  fecha_pacto=HOY)
    esperado = [h.texto for h in motor.diagnosticar_deuda(deuda, HOY) if h.regla == "R09"]
    assert [h["texto"] for h in hallazgos] == esperado == [tmc["texto"]]
    assert "36,6%" in tmc["texto"] and "34,12%" in tmc["texto"] and "certificado N° 11/2026" in tmc["texto"]


def test_tasa_bajo_la_tmc_no_da_r09():
    tmc, hallazgos = ct.comparar_tmc(_hoja(tasa_interes_mensual_pct=2.1, tasa_interes_anual_pct=25.2), HOY)
    assert hallazgos == [] and tmc["estado"] == "no_supera" and tmc["supera_tmc"] is False
    assert tmc["tmc_anual_pct"] == 34.12 and "no supera" in tmc["texto"]


def test_sin_tasa_anual_usa_la_mensual_por_12():
    tmc, hallazgos = ct.comparar_tmc(_hoja(tasa_interes_anual_pct=None), HOY)
    assert tmc["origen_tasa"] == "mensual_x12" and tmc["tasa_anual_pct"] == 36.6 and len(hallazgos) == 1


def test_tramo_con_el_monto_bruto_y_la_uf_del_motor():
    # $1.500.000 = 37,8 UF → tramo 2.a (TMC 41,12%): 36,6% no la supera.
    tmc, hallazgos = ct.comparar_tmc(_hoja(monto_bruto_clp=None, monto_liquido_clp=1_500_000), HOY)
    assert tmc["literal"] == "2.a" and tmc["tmc_anual_pct"] == 41.12 and hallazgos == []
    assert tmc["uf_clp"] == motor.valor_uf()


def test_sin_tabla_para_la_fecha_no_compara():
    tmc, hallazgos = ct.comparar_tmc(_hoja(fecha="2023-06-01"), HOY)
    assert tmc["estado"] == "sin_tabla_para_la_fecha" and hallazgos == [] and tmc["supera_tmc"] is None


def test_fecha_futura_o_ausente_usa_hoy():
    for fecha in ("2027-01-15", ""):
        tmc, _ = ct.comparar_tmc(_hoja(fecha=fecha), HOY)
        assert (tmc["fecha"], tmc["origen_fecha"]) == ("2026-12-06", "hoy")


def test_plazo_menor_a_90_dias_no_compara():
    tmc, hallazgos = ct.comparar_tmc(_hoja(plazo_meses=2, cuotas=2), HOY)
    assert tmc["estado"] == "plazo_menor_a_90_dias" and hallazgos == []


def test_sin_tasa_o_sin_monto_no_compara():
    tmc, _ = ct.comparar_tmc(_hoja(tasa_interes_anual_pct=None, tasa_interes_mensual_pct=None), HOY)
    assert tmc["estado"] == "sin_tasa"
    tmc, _ = ct.comparar_tmc(_hoja(monto_bruto_clp=None, monto_liquido_clp=None), HOY)
    assert tmc["estado"] == "sin_monto"


def test_tasa_anual_que_no_es_la_mensual_por_12_se_marca():
    incoherencias = ct.revisar_coherencia(_hoja(tasa_interes_anual_pct=30.0))
    assert [i["tipo"] for i in incoherencias] == ["tasa_anual"]


# --- 2. Seguros y comisiones para revisar ---------------------------------------------------------

def test_seguros_y_comisiones_marcados_para_revisar_con_su_costo():
    revisar = ct.para_revisar(ct._mock())
    assert [(r["tipo"], r["nombre"], r["costo_clp"], r["estado"]) for r in revisar] == [
        ("seguro", "Seguro de desgravamen", 37_500, "para_revisar"),
        ("seguro", "Seguro de cesantía", 62_500, "para_revisar"),
        ("comision", "Comisión de apertura", 15_000, "para_revisar"),
    ]
    assert "$37.500" in revisar[0]["texto"] and "$15.000" in revisar[2]["texto"]
    for r in revisar:
        assert not any(p in r["texto"].lower() for p in ("voluntari", "obligatori", "opcional", "renunci"))


def test_comision_mensual_no_se_suma_al_bruto_ni_rompe_la_cuota():
    h = _hoja(comisiones=[ct.Comision(nombre="Comisión de administración", monto_clp=1_990, mensual=True)],
              monto_bruto_clp=2_622_468, valor_cuota_clp=156_576 + 1_990, costo_total_clp=24 * (156_576 + 1_990))
    assert "Comisión de administración por $1.990 al mes" in ct.para_revisar(h)[2]["texto"]
    assert ct.revisar_coherencia(h) == []


# --- 3. Simulador de Renato -----------------------------------------------------------------------

def test_payload_del_simulador_con_ingreso():
    r = ct.analizar(PNG.read_bytes(), "hoja.png", 1_000_000, 150_000, hoy=HOY)
    assert r["para_simulador"] == {"monto_clp": 2_500_000, "cuotas": 24, "valor_cuota_clp": 156_576,
                                   "cae_pct": 42.65, "ingreso_mensual_clp": 1_000_000,
                                   "cuotas_mensuales_clp": 150_000, "fecha": "2026-12-06"}
    sim = r["simulador"]
    assert sim["valor_cuota_clp"] == 156_576 and sim["semaforo_antes"]["carga_pct"] == 15.0
    assert sim["semaforo_despues"]["nivel"] == "amarillo"
    assert "30,7%" in r["explicacion"] and "15%" in r["explicacion"]


def test_payload_del_simulador_sin_ingreso():
    r = ct.analizar(PNG.read_bytes(), "hoja.png", hoy=HOY)
    assert "ingreso_mensual_clp" not in r["para_simulador"] and r["simulador"]["semaforo_despues"] is None


# --- Explicación ----------------------------------------------------------------------------------

def _partes(h=None, norma=None):
    h = h or ct._mock()
    tmc, hallazgos = ct.comparar_tmc(h, HOY)
    revisar, incoherencias = ct.para_revisar(h), ct.revisar_coherencia(h)
    return h, tmc, hallazgos, revisar, incoherencias, None, norma


def test_explicacion_determinista_cita_la_tmc_y_pasa_el_revisor():
    partes = _partes()
    texto = ct.explicacion_determinista(*partes)
    assert "36,6%" in texto and "34,12%" in texto and "certificado N° 11/2026" in texto
    assert "Ley 18.010, art. 6 y 8" in texto
    assert "seguro de desgravamen ($37.500)" in texto and "comisión de apertura ($15.000)" in texto
    h = ct.hechos(*partes)
    assert revisor.chequeo_reglas(texto, h) == [] and sc.chequeo_propio(texto, h) == []


def test_explicacion_determinista_bajo_la_tmc():
    texto = ct.explicacion_determinista(*_partes(_hoja(tasa_interes_mensual_pct=2.1, tasa_interes_anual_pct=25.2)))
    assert "no supera la tasa máxima convencional de 34,12%" in texto and "Ojo" not in texto


def test_explicacion_con_norma_de_croma():
    norma = {"norma": "Ley 19.496", "articulo": "17 B, letra d)", "texto": "d) ..."}
    texto = ct.explicacion_determinista(*_partes(norma=norma))
    assert "art. 17 B, letra d" in texto and sc.chequeo_propio(texto, ct.hechos(*_partes(norma=norma))) == []


def _inkling_explica(monkeypatch, texto, veredicto=None):
    from app.llm import inkling

    llamadas = []

    def chat(sistema, usuario, timeout=8.0, deadline=None):
        llamadas.append(sistema)
        return {"explicacion": texto} if len(llamadas) == 1 else veredicto

    monkeypatch.setattr(inkling, "disponible", lambda: True)
    monkeypatch.setattr(inkling, "chat_json", chat)
    return llamadas


def test_explicacion_de_inkling_aprobada(monkeypatch):
    texto = ("Recibes $2.500.000 y pagas 24 cuotas de $156.576. La tasa de 36,6% anual supera la tasa máxima "
             "convencional de 34,12% (CMF, certificado N° 11/2026): pide que la revisen antes de firmar.")
    llamadas = _inkling_explica(monkeypatch, texto, {"aprobado": True, "motivos": []})
    h = ct.hechos(*_partes())
    explicacion, modelo, revision = ct.explicar(h, "determinista")
    assert (explicacion, modelo) == (texto, "inkling") and revision["revisor"] == "inkling" and len(llamadas) == 2


def test_explicacion_de_inkling_con_cifra_propia_cae_a_determinista(monkeypatch):
    llamadas = _inkling_explica(monkeypatch, "Terminas pagando $1.300.000 de intereses; la tasa debería ser 30%.")
    explicacion, modelo, revision = ct.explicar(ct.hechos(*_partes()), "determinista")
    assert (explicacion, modelo) == ("determinista", "determinista") and not revision["aprobado"]
    assert len(llamadas) == 1


def test_explicacion_de_inkling_que_juzga_los_seguros_cae_a_determinista(monkeypatch):
    _inkling_explica(monkeypatch, "El seguro de cesantía es voluntario: puedes rechazarlo.")
    assert ct.explicar(ct.hechos(*_partes()), "det")[:2] == ("det", "determinista")


def test_parafrasis_de_la_norma_solo_con_croma():
    """En vivo Inkling escribe 'qué servicios son obligatorios por ley y cuáles voluntarios' (art. 17 B letra d)."""
    norma = {"norma": "Ley 19.496 (DFL 3)", "articulo": "17 B, letra d)", "texto": "d) ..."}
    texto = ("Pregunta por el seguro de desgravamen $37.500; la Ley 19.496 (DFL 3) pide un anexo que identifique qué "
             "servicios son obligatorios por ley y cuáles voluntarios, y que firmes cada uno por separado.")
    assert ct.chequeo_propio(texto, ct.hechos(*_partes(norma=norma))) == []
    assert ct.chequeo_propio(texto, ct.hechos(*_partes())) != []  # sin norma de Croma no se menciona
    juicio = "El seguro de cesantía es obligatorio, pero el de desgravamen es voluntario."
    assert ct.chequeo_propio(juicio, ct.hechos(*_partes(norma=norma))) != []


def test_explicacion_rechazada_por_el_revisor(monkeypatch):
    _inkling_explica(monkeypatch, "Recibes $2.500.000 en 24 cuotas de $156.576.", {"aprobado": False, "motivos": ["x"]})
    assert ct.explicar(ct.hechos(*_partes()), "det")[:2] == ("det", "determinista")


# --- Punto de entrada y endpoint ------------------------------------------------------------------

def test_analizar_en_demo():
    r = ct.analizar(PNG.read_bytes(), "hoja.png", hoy=HOY)
    assert (r["modo"], r["extraccion_modelo"], r["explicacion_modelo"], r["croma"]) == (
        "demo", "mock", "determinista", "demo")
    assert r["tasa_vs_tmc"]["estado"] == "supera" and [h["regla"] for h in r["hallazgos"]] == ["R09"]
    assert len(r["para_revisar"]) == 3 and r["incoherencias"] == [] and r["norma_seguros"] is None
    for palabra in ("borr", "elimin", "quitamos", "voluntari", "obligatori"):
        assert palabra not in r["explicacion"].lower()


def test_endpoint_png_en_demo():
    with PNG.open("rb") as f:
        r = cliente.post("/api/ocr/contrato", files={"archivo": ("hoja.png", f, "image/png")},
                         data={"ingreso_mensual_clp": "1000000", "cuotas_mensuales_clp": "150000"})
    assert r.status_code == 200, r.text
    j = r.json()
    assert {"hoja", "tasa_vs_tmc", "hallazgos", "para_revisar", "para_simulador", "simulador", "explicacion"} <= set(j)
    assert j["hallazgos"][0]["regla"] == "R09" and j["para_simulador"]["ingreso_mensual_clp"] == 1_000_000


def test_endpoint_rechaza_otro_tipo_y_archivo_grande():
    r = cliente.post("/api/ocr/contrato", files={"archivo": ("a.txt", b"hola", "text/plain")})
    assert r.status_code == 415
    grande = b"\x89PNG\r\n\x1a\n" + b"0" * ct.MAX_BYTES
    r = cliente.post("/api/ocr/contrato", files={"archivo": ("a.png", grande, "image/png")})
    assert r.status_code == 413


def test_endpoint_contrato_ilegible_no_devuelve_cifras_de_demo(modo_real):
    from app.ocr import mistral_ocr
    modo_real.setattr(mistral_ocr, "texto_de_imagen", lambda *args: "  ")
    r = cliente.post("/api/ocr/contrato", files={"archivo": ("hoja.jpg", JPG, "image/jpeg")})
    assert r.status_code == 422
    assert set(r.json()) == {"detail"}


def test_endpoint_mistral_caido_da_502(modo_real):
    import app.ocr.mistral_ocr as mo

    def caido(*a, **k):
        raise RuntimeError("Mistral caído")

    modo_real.setattr(mo, "texto_de_imagen", caido)
    r = cliente.post("/api/ocr/contrato", files={"archivo": ("f.jpg", JPG, "image/jpeg")})
    assert r.status_code == 502 and "hoja resumen" in r.json()["detail"]


def test_ruta_montada_en_main_sin_candado_global(monkeypatch):
    from app import main

    assert {"/api/ocr/contrato", "/api/ocr/simulacion-credito", "/api/ocr/notificacion"} <= main.RUTAS_CON_RED

    async def candado(app_):
        raise AssertionError("el OCR del contrato no debe tomar el candado global")

    with TestClient(main.app) as c:
        monkeypatch.setattr(main, "_tomar_candado", candado)
        with PNG.open("rb") as f:
            r = c.post("/api/ocr/contrato", files={"archivo": ("hoja.png", f, "image/png")})
    assert r.status_code == 200, r.text
    assert r.json()["hallazgos"][0]["regla"] == "R09"
