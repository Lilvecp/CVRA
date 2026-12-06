"""Bloque "Jurisprudencia" de la demanda de prescripción: fallos reales de la Corte Suprema vía Croma, sin red."""
import json

import httpx

from app.agente import redactor
from app.croma import cliente

FALLO_ART98 = {
    "id": "1", "case_number": "15289-2025", "ruling_date": "2026-01-20", "court": "Corte Suprema",
    "chamber": "PRIMERA, CIVIL", "case_title": "SOLVENTA CON AEDO", "appeal_type": "(CIVIL) CASACIÓN FONDO",
    "outcome": "ACOGIDA CASACIÓN FONDO", "descriptors": ["Excepción de prescripción extintiva", "Cobro de pagaré"],
    "cited_norms": ["LEY 18092 ART. 98"],
    "excerpt": "Santiago, veinte de enero de dos mil veintiséis. VISTO: En estos autos sobre cobro de pagaré se acogió "
               "la excepción de prescripción de la acción ejecutiva...",
}
FALLO_CAE = {**FALLO_ART98, "case_number": "7220-2026", "descriptors": ["Crédito con aval del estado (CAE)",
                                                                         "Excepción de prescripción extintiva"]}
FALLO_OTRO_TEMA = {**FALLO_ART98, "case_number": "1-2026", "descriptors": ["Hipoteca"], "cited_norms": [],
                   "excerpt": "Juicio de desposeimiento hipotecario."}


def _sin_red(*a, **k):
    raise httpx.ConnectError("sin internet")


def _cachear(tmp_path, resultados):
    archivo = cliente._ruta_cache(cliente.RUTA_FALLOS, redactor.CONSULTA_FALLOS_PAGARE, 20)
    (tmp_path / archivo.name).write_text(json.dumps({"resultados": resultados}, ensure_ascii=False))


def test_fallos_desde_cache_sin_red(tmp_path, monkeypatch):
    monkeypatch.setattr(cliente, "CACHE_DIR", tmp_path)
    monkeypatch.setattr(cliente, "_post_red", _sin_red)
    _cachear(tmp_path, [FALLO_OTRO_TEMA, FALLO_CAE, FALLO_ART98, {**FALLO_ART98, "outcome": "SENTENCIA DE REEMPLAZO"}])
    fallos = redactor.jurisprudencia_prescripcion_pagare()
    assert [f["rol"] for f in fallos] == ["15289-2025"]  # sin CAE, sin otro tema, sin repetir rol
    f = fallos[0]
    assert f["fecha"] == "20-01-2026" and f["tribunal"] == "Corte Suprema, Primera Sala"
    assert f["fuente"] == "PJUD vía Croma"
    assert f["extracto"].startswith("En estos autos") and f["extracto"].endswith("…")


def test_maximo_tres_fallos(tmp_path, monkeypatch):
    monkeypatch.setattr(cliente, "CACHE_DIR", tmp_path)
    monkeypatch.setattr(cliente, "_post_red", _sin_red)
    _cachear(tmp_path, [{**FALLO_ART98, "case_number": f"{i}-2026"} for i in range(5)])
    assert len(redactor.jurisprudencia_prescripcion_pagare()) == 3


def test_sin_croma_ni_cache_se_omite(tmp_path, monkeypatch):
    monkeypatch.setattr(cliente, "CACHE_DIR", tmp_path)
    monkeypatch.setattr(cliente, "_post_red", _sin_red)
    monkeypatch.setenv("DEFENSOR_MOCK", "0")
    monkeypatch.setenv("CROMA_API_KEY", "x")
    assert redactor.jurisprudencia_prescripcion_pagare() == []
    monkeypatch.setenv("DEFENSOR_MOCK", "1")  # modo demo sin caché: ni siquiera intenta la red
    monkeypatch.setattr(cliente, "_post_red", lambda *a: (_ for _ in ()).throw(AssertionError("no debía llamar")))
    assert redactor.jurisprudencia_prescripcion_pagare() == []


def _datos_demanda(**extra):
    base = {"marca": redactor.MARCA, "estudio": redactor.ABOGADO_VERIFICADO,
            "cliente": {"nombre": "Andrés V.", "rut": "12.345.678-5", "fecha_mandato": "05-12-2026"},
            "documento": {"ciudad": "Santiago", "fecha": "05-12-2026", "trace_id": "t"}, "caso": {"id": "cas_t"},
            "deuda": {"acreedor": "Banco X", "rut_acreedor": "", "cobrador": "", "tipo_articulo": "un pagaré",
                      "es_pagare": True, "operacion": "123", "hay_reconocimiento": False, "monto_cobrado": "$1.000",
                      "fecha_vencimiento": "01-01-2020", "tiempo_transcurrido": "6 años", "fuente": "página 1"},
            "demanda": {"procedimiento": "ordinario", "tribunal_nota": "", "peticiones": ["Que se encuentra prescrita."]},
            "revision": [], "citas": [], "adjuntos": []}
    return {**base, **extra}


def test_plantilla_con_y_sin_jurisprudencia(tmp_path, monkeypatch):
    monkeypatch.setattr(cliente, "CACHE_DIR", tmp_path)
    monkeypatch.setattr(cliente, "_post_red", _sin_red)
    _cachear(tmp_path, [FALLO_ART98])
    html = redactor.render("demanda_prescripcion", _datos_demanda(jurisprudencia=redactor.jurisprudencia_prescripcion_pagare()))
    assert "Jurisprudencia" in html and "15289-2025" in html and "PJUD vía Croma" in html
    vacio = redactor.render("demanda_prescripcion", _datos_demanda(jurisprudencia=[]))
    assert "Jurisprudencia" not in vacio and "Rol" not in vacio


def test_cache_del_repo_tiene_fallos_reales(monkeypatch):
    """La consulta quedó cacheada en backend/cache/croma: la demo saca los fallos sin internet."""
    monkeypatch.setattr(cliente, "_post_red", _sin_red)
    fallos = redactor.jurisprudencia_prescripcion_pagare()
    assert 1 <= len(fallos) <= 3
    assert all(f["rol"] and f["tribunal"].startswith("Corte Suprema") for f in fallos)
