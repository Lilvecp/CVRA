"""Cosechador de fallos reales (scripts/fallos_reales.py) sin red: Croma y Mistral falsos."""
import json
import shutil
import subprocess
import sys
from pathlib import Path

import httpx
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import fallos_reales as fr  # noqa: E402

RAIZ_REPO = Path(__file__).resolve().parents[2]

NOMBRE = "Juan Pérez González"
RUT = "12.345.678-9"


def _hechos_r01(**kw):
    h = {"aplica": True, "tipo_procedimiento": "ejecutivo_excepcion", "instancia": "primera", "titulo": "pagare",
         "numero_documentos": 1, "vencimiento_documento": "2018-03-10", "exigible_desde": "2018-03-10",
         "criterio_computo": "vencimiento", "presentacion_demanda_cobro": "2019-02-01",
         "notificacion_demanda_cobro": "2019-06-01", "acto_interruptor_usado_por_tribunal": "notificacion",
         "notificacion_demanda_deudor": None, "reconocimientos": [], "allanamiento": False,
         "prescripcion_acogida": True, "motivo_rechazo": None,
         "razon": f"{NOMBRE} no fue notificado dentro del año; pagaré por $1.500.000, RUT {RUT}."}
    h.update(kw)
    return h


def _hechos_gastos(**kw):
    h = {"aplica": True, "nivel": "cobro_concreto", "fecha_hecho": "2015-05-10",
         "fecha_vencimiento_cuota": "2015-05-04", "fecha_pago_o_cobro": "2015-05-10", "dias_atraso_al_cobro": 6,
         "pct_gastos_sobre_deuda": 27, "base_pct": "cuota_vencida", "tramo_deuda_uf": "hasta_10",
         "cobranza_judicial_en_curso": False, "umbral_dias_citado": 20, "tribunal_resolvio": "cobro_anticipado",
         "falta_prueba": False, "razon": "Cobró gastos con seis días de atraso, antes del plazo legal."}
    h.update(kw)
    return h


# --- Mapeo al motor: R01 ------------------------------------------------------------------------------------


def test_r01_prescrita_coincide():
    f = fr.evaluar_r01(_hechos_r01())["fila"]
    assert f["motor"] == "prescrita" and f["tribunal_resolvio"] == "prescrita" and f["coincide"] is True
    assert f["fecha_evaluacion"] == "2019-06-01" and not f["deriva_a_abogado"]


def test_r01_vigente_por_plazo():
    f = fr.evaluar_r01(_hechos_r01(notificacion_demanda_cobro="2018-12-01", prescripcion_acogida=False,
                                   motivo_rechazo="plazo_no_cumplido"))["fila"]
    assert f["motor"] == "vigente" and f["tribunal_resolvio"] == "vigente" and f["coincide"]


def test_r01_reconocimiento_deriva_y_es_prudente():
    f = fr.evaluar_r01(_hechos_r01(prescripcion_acogida=False, motivo_rechazo="interrupcion",
                                   reconocimientos=[{"fecha": "2018-09-01", "medio": "abono"}]))["fila"]
    assert f["motor"] == "revisar" and f["deriva_a_abogado"] and f["coincide"] is None and f["interrupcion_real"]


def test_r01_reconocimiento_sin_fecha_no_deriva():
    """Que el fallo cite doctrina sobre interrupción no basta (caso Calama): sin fecha no hay R01b."""
    f = fr.evaluar_r01(_hechos_r01(reconocimientos=[{"fecha": None, "medio": "otro"}]))["fila"]
    assert f["motor"] == "prescrita"


def test_r01_peligroso_por_interrupcion():
    f = fr.evaluar_r01(_hechos_r01(prescripcion_acogida=False, motivo_rechazo="interrupcion"))["fila"]
    m = fr.metricas_r01([f])
    assert f["motor"] == "prescrita" and f["coincide"] is False
    assert m["peligrosos_motor_prescrita_tribunal_vigente"] == 1


def test_r01_accion_declarativa_con_cobro_previo():
    f = fr.evaluar_r01(_hechos_r01(tipo_procedimiento="accion_declarativa", notificacion_demanda_cobro="2018-10-01",
                                   notificacion_demanda_deudor="2023-01-10", prescripcion_acogida=False,
                                   motivo_rechazo="plazo_no_cumplido"))["fila"]
    assert f["fecha_evaluacion"] == "2023-01-10" and f["motor"] == "vigente" and f["coincide"]


def test_r01_sensibilidad_presentacion():
    f = fr.evaluar_r01(_hechos_r01(presentacion_demanda_cobro="2019-01-15", notificacion_demanda_cobro="2019-06-01",
                                   acto_interruptor_usado_por_tribunal="presentacion",
                                   prescripcion_acogida=False, motivo_rechazo="plazo_no_cumplido"))["fila"]
    assert f["motor"] == "prescrita" and f["motor_con_presentacion"] == "vigente"
    assert fr.metricas_r01([f])["sensibilidad_presentacion"]["cambia_el_resultado"] == 1


@pytest.mark.parametrize("cambios, motivo", [
    ({"aplica": False}, "no_trata_del_tema"),
    ({"titulo": "tarjeta_credito"}, "otro_titulo_r06"),
    ({"titulo": "mutuo"}, "otro_titulo_r06"),
    ({"titulo": "credito_aval_estado"}, "cae_o_ley_especial"),
    ({"prescripcion_acogida": False, "motivo_rechazo": "imprescriptible_o_ley_especial"}, "cae_o_ley_especial"),
    ({"numero_documentos": 3}, "varios_pagares"),
    ({"criterio_computo": "cada_cuota"}, "parcial_o_por_cuota"),
    ({"prescripcion_acogida": "parcial"}, "parcial_o_por_cuota"),
    ({"prescripcion_acogida": None}, "sin_fondo"),
    ({"prescripcion_acogida": False, "motivo_rechazo": "falta_prueba_del_titulo"}, "rechazo_no_comparable"),
    ({"prescripcion_acogida": False, "motivo_rechazo": "no_es_pagare"}, "rechazo_no_comparable"),
    ({"exigible_desde": None, "criterio_computo": "aceleracion_primera_cuota_impaga"}, "sin_fechas"),
    ({"notificacion_demanda_cobro": "2017-01-01"}, "sin_fechas"),
    ({"notificacion_demanda_cobro": "no sé"}, "sin_fechas"),
])
def test_r01_descartes(cambios, motivo):
    assert fr.evaluar_r01(_hechos_r01(**cambios))["descarte"] == motivo


def test_r01_usa_vencimiento_documento_si_criterio_vencimiento():
    f = fr.evaluar_r01(_hechos_r01(exigible_desde=None))["fila"]
    assert f["exigible_desde"] == "2018-03-10"


# --- Mapeo al motor: R02/R03 --------------------------------------------------------------------------------


def test_gastos_r03_cobro_anticipado():
    f = fr.evaluar_gastos(_hechos_gastos())["fila"]
    assert f["motor_detalle"] == "ilegal_anticipado" and f["coincide"] and f["coincide_motivo"]


def test_gastos_r03_tapa_r02_pero_coincide_en_escala():
    f = fr.evaluar_gastos(_hechos_gastos(tribunal_resolvio="exceso_sobre_tope"))["fila"]
    assert f["motor_detalle"] == "ilegal_anticipado" and f["coincide"] and not f["coincide_motivo"]


def test_gastos_r02_exceso_sin_dias():
    f = fr.evaluar_gastos(_hechos_gastos(dias_atraso_al_cobro=None, fecha_vencimiento_cuota=None, pct_gastos_sobre_deuda=15,
                                         tramo_deuda_uf=None, tribunal_resolvio="exceso_sobre_tope"))["fila"]
    assert f["motor_detalle"] == "ilegal_exceso" and f["capital_supuesto_uf"] == 5 and f["coincide_motivo"]


def test_gastos_legal_bajo_3_pct():
    f = fr.evaluar_gastos(_hechos_gastos(dias_atraso_al_cobro=40, pct_gastos_sobre_deuda=3, tramo_deuda_uf=None,
                                         tribunal_resolvio="legal"))["fila"]
    assert f["motor"] == "legal" and f["coincide"]


def test_gastos_dias_desde_fechas():
    f = fr.evaluar_gastos(_hechos_gastos(dias_atraso_al_cobro=None, fecha_vencimiento_cuota="2015-05-01",
                                         fecha_pago_o_cobro="2015-05-04"))["fila"]
    assert f["dias_atraso_al_cobro"] == 3 and f["motor_detalle"] == "ilegal_anticipado"


@pytest.mark.parametrize("cambios, motivo", [
    ({"aplica": False}, "no_trata_del_tema"),
    ({"falta_prueba": True}, "sin_fondo"),
    ({"tribunal_resolvio": None}, "sin_fondo"),
    ({"dias_atraso_al_cobro": None, "fecha_vencimiento_cuota": None, "pct_gastos_sobre_deuda": None}, "sin_datos"),
    ({"dias_atraso_al_cobro": 40, "pct_gastos_sobre_deuda": 6, "tramo_deuda_uf": None}, "sin_datos"),
    ({"dias_atraso_al_cobro": 40, "pct_gastos_sobre_deuda": None}, "sin_datos"),
])
def test_gastos_descartes(cambios, motivo):
    assert fr.evaluar_gastos(_hechos_gastos(**cambios))["descarte"] == motivo


@pytest.mark.parametrize("cambios, motivo", [
    ({"fecha_hecho": "2010-01-01", "dias_atraso_al_cobro": 17}, "plazo_15_dias_antes_de_2012"),
    ({"fecha_hecho": "1998-01-01"}, "sin_tope_antes_de_1999"),
    ({"cobranza_judicial_en_curso": True}, "cobranza_judicial_en_curso"),
    ({"base_pct": "monto_pagado"}, "base_distinta_del_capital"),
    ({"umbral_dias_citado": 15, "dias_atraso_al_cobro": 16}, "umbral_contractual_menor_a_20"),
])
def test_gastos_deriva_a_abogado(cambios, motivo):
    f = fr.evaluar_gastos(_hechos_gastos(**cambios))["fila"]
    assert f["deriva_a_abogado"] and motivo in f["motivos_derivacion"]
    assert fr.metricas_gastos([f])["motor_decide"] == 0


def test_gastos_clausula_va_aparte():
    f = fr.evaluar_gastos(_hechos_gastos(nivel="clausula"))["fila"]
    m = fr.metricas_gastos([f])
    assert m["cobros_concretos"] == 0 and m["clausulas"]["total"] == 1


# --- Anonimización ------------------------------------------------------------------------------------------


def test_anonimizar_quita_nombres_rut_y_montos():
    t = fr.anonimizar(f"{NOMBRE} pagó $1.250.000 y 45 UF; RUT {RUT}. Banco Estado S.A. cobró. Pérez opuso.")
    for prohibido in ("Juan", "Pérez", "González", "1.250.000", RUT, "Banco", "45 UF"):
        assert prohibido not in t
    assert "[rut]" in t and "[monto]" in t


def test_anonimizar_conserva_normas_y_porcentajes():
    t = "El tribunal declaró prescrita la acción del art. 98 de la Ley 18.092; gastos del 27% sobre la Ley 19.496."
    assert fr.anonimizar(t) == t


# --- Corrida completa con Croma y Mistral falsos --------------------------------------------------------------


def _resultado(i, **kw):
    r = {"id": i, "case_number": f"C-{i}-2020", "case_year": 2020, "ruling_date": "2021-05-01",
         "court": "1º Juzgado Civil de Santiago", "matters": ["PAGARÉ, COBRO DE"], "document_url": None,
         "document_status": "not_downloadable", "appeal_type": None, "outcome": None,
         "excerpt": "cobro de pagaré, excepción de prescripción", "case_title": f"BANCO CON {NOMBRE.upper()}"}
    r.update(kw)
    return r


class CromaFalso:
    def __init__(self, paginas: dict, textos: dict, fallar_429: int = 0):
        self.paginas, self.textos, self.fallar_429 = paginas, textos, fallar_429
        self.llamadas = []

    def post(self, url, json=None, headers=None, timeout=None):  # noqa: A002
        self.llamadas.append((url, json))
        req = httpx.Request("POST", url)
        if self.fallar_429:
            self.fallar_429 -= 1
            return httpx.Response(429, request=req, json={})
        if "rulings-search" in url:
            tribunal = next(t for t, r in fr.RUTAS_TRIBUNAL.items() if url.endswith(r))
            res = self.paginas.get((tribunal, json["query"], json["page"]), [])
            total_pages = max([p for (t, q, p) in self.paginas if t == tribunal and q == json["query"]] or [1])
            return httpx.Response(200, request=req, json={"data": {"results": res, "total": 50 * total_pages,
                                                                   "total_pages": total_pages}})
        if "court-ruling/v1" in url:
            texto = self.textos.get(str(json["ruling_id"]), "")
            return httpx.Response(200, request=req, json={"data": {"ruling": {
                "case_title": f"BANCO CON {NOMBRE.upper()}", "content": {"text": texto, "has_more": False}}}})
        if "chat/completions" in url:
            usuario = json["messages"][1]["content"]
            hechos = json_respuestas[usuario.split("|")[0]]
            return httpx.Response(200, request=req, json={"choices": [{"message": {"content": _json.dumps(hechos)}}]})
        raise AssertionError(url)


_json = json
json_respuestas: dict = {}


@pytest.fixture
def entorno(tmp_path, monkeypatch):
    monkeypatch.setattr(fr, "CACHE", tmp_path / "cache")
    monkeypatch.setattr(fr, "SALIDA_DIR", tmp_path / "salida")
    monkeypatch.setattr(fr, "_dormir", lambda s: None)
    monkeypatch.setattr(fr, "_presupuesto", fr.Presupuesto(1000))
    json_respuestas.clear()
    return tmp_path


def _tema_mini(clave="r01-pagare", consultas=None):
    t = fr.TEMAS[clave]
    return fr.Tema(t.clave, t.descripcion, t.prompt, t.evaluar, t.metricas,
                   consultas or [fr.Consulta("civil", "q1"), fr.Consulta("suprema", "q2", exige_extracto=("pagar",))])


def test_corrida_completa_dedup_descartes_y_salida_anonima(entorno, monkeypatch):
    paginas = {
        ("civil", "q1", 1): [_resultado(1), _resultado(2), _resultado(1),  # id repetido en la misma consulta
                             _resultado(3, outcome="INADMISIBLE"), _resultado(4), _resultado(5)],
        ("suprema", "q2", 1): [_resultado(1, court="Corte Suprema"),  # mismo id que civil: otro tribunal, se lee
                               _resultado(6, excerpt="juicio de arrendamiento", matters=[]),  # otra materia
                               _resultado(7)],
    }
    textos = {"1": "1|texto", "2": "2|texto", "4": "4|texto", "5": "", "7": "7|texto"}
    json_respuestas.update({
        "1": _hechos_r01(),
        "2": _hechos_r01(prescripcion_acogida=False, motivo_rechazo="falta_prueba_del_titulo"),
        "4": _hechos_r01(titulo="credito_aval_estado", prescripcion_acogida=False,
                         motivo_rechazo="imprescriptible_o_ley_especial"),
        "7": _hechos_r01(notificacion_demanda_cobro="2018-12-01", prescripcion_acogida=False,
                         motivo_rechazo="plazo_no_cumplido"),
    })
    falso = CromaFalso(paginas, textos)
    monkeypatch.setattr(fr.httpx, "post", falso.post)
    r = fr.correr(_tema_mini(), n=10, concurrencia=2)

    assert r["sentencias_leidas"] == 6  # civil 1,2,4,5 + suprema 1,7
    assert r["saltadas_sin_leer"] == {"no_es_de_fondo": 1, "otra_materia": 1}
    assert r["usables"] == 3
    assert r["descartes"] == {"cae_o_ley_especial": 1, "no_descargable": 1, "rechazo_no_comparable": 1}
    assert len(r["vacios_del_motor"]) == 1
    assert r["metricas"]["coinciden"] == 3 and r["metricas"]["motor_decide"] == 3

    archivo = fr.escribir(r)
    salida = archivo.read_text()
    resumen = (fr.SALIDA_DIR / "resumen.json").read_text()
    for texto in (salida, resumen):
        assert "case_title" not in texto and RUT not in texto
        for parte in NOMBRE.split():
            assert parte not in texto and parte.upper() not in texto
        assert "1.500.000" not in texto and "|texto" not in texto
    assert json.loads(resumen)["temas"]["r01-pagare"]["usables"] == 3

    # La caché local tiene búsquedas sin case_title, texto y extracciones.
    busquedas = list((fr.CACHE / "busquedas").glob("*.json"))
    assert busquedas and all("case_title" not in p.read_text() for p in busquedas)
    assert (fr.CACHE / "texto" / "civil_1.txt").exists() and (fr.CACHE / "extraccion").exists()

    # Reanudar: segunda corrida no vuelve a llamar a la red.
    antes = len(falso.llamadas)
    r2 = fr.correr(_tema_mini(), n=10)
    nuevas = [u for u, _ in falso.llamadas[antes:]]
    assert all("court-ruling/v1" in u for u in nuevas)  # solo el texto vacío (id 5) se reintenta
    assert r2["usables"] == 3


def test_dedup_entre_temas(entorno, monkeypatch):
    paginas = {("civil", "q1", 1): [_resultado(1), _resultado(2)]}
    json_respuestas.update({"1": _hechos_r01(), "2": _hechos_r01()})
    monkeypatch.setattr(fr.httpx, "post", CromaFalso(paginas, {"1": "1|x", "2": "2|x"}).post)
    fr.correr(_tema_mini(consultas=[fr.Consulta("civil", "q1")]), n=1)  # toma el id 1 para r01
    json_respuestas.update({"2": _hechos_gastos()})
    r = fr.correr(_tema_mini("r02-r03-gastos", [fr.Consulta("civil", "q1")]), n=5)
    assert r["saltadas_sin_leer"] == {"ya_usada_en_otro_tema": 1} and r["sentencias_leidas"] == 1


def test_reintenta_429_y_un_fallo_no_detiene_la_corrida(entorno, monkeypatch):
    paginas = {("civil", "q1", 1): [_resultado(1), _resultado(2)]}
    json_respuestas.update({"1": _hechos_r01()})  # el 2 no tiene respuesta: la extracción falla
    falso = CromaFalso(paginas, {"1": "1|x", "2": "2|x"}, fallar_429=2)
    monkeypatch.setattr(fr.httpx, "post", falso.post)
    r = fr.correr(_tema_mini(consultas=[fr.Consulta("civil", "q1")]), n=5, concurrencia=1)
    assert r["usables"] == 1 and r["descartes"] == {"no_se_pudo_leer": 1}


def test_presupuesto_agotado_es_descarte(entorno, monkeypatch):
    monkeypatch.setattr(fr, "_presupuesto", fr.Presupuesto(1))  # alcanza solo para la búsqueda
    paginas = {("civil", "q1", 1): [_resultado(1)]}
    monkeypatch.setattr(fr.httpx, "post", CromaFalso(paginas, {"1": "1|x"}).post)
    r = fr.correr(_tema_mini(consultas=[fr.Consulta("civil", "q1")]), n=5)
    assert r["descartes"] == {"presupuesto_agotado": 1}


def test_verificar_salida_bloquea_rut():
    with pytest.raises(ValueError):
        fr.verificar_salida(json.dumps({"razon": f"RUT {RUT}"}))
    with pytest.raises(ValueError):
        fr.verificar_salida(json.dumps({"case_title": "x"}))


# --- La caché queda fuera de git -----------------------------------------------------------------------------


def test_cache_fuera_de_git():
    assert fr.CACHE == RAIZ_REPO / "backend" / "cache" / "fallos"
    assert "backend/cache/fallos/" in (RAIZ_REPO / ".gitignore").read_text().splitlines()
    if shutil.which("git"):
        p = subprocess.run(["git", "check-ignore", "-q", "backend/cache/fallos/texto/civil_1.txt"],
                           cwd=RAIZ_REPO, capture_output=True)
        if p.returncode in (0, 1):  # 128 = no es un repo git (p. ej. copia exportada)
            assert p.returncode == 0


def test_temas_y_alias():
    assert set(fr.TEMAS) == {"r01-pagare", "r02-r03-gastos"}
    assert fr.main(["--tema", "inexistente"]) == 2
