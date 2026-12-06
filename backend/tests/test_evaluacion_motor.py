from datetime import date

from scripts.evaluacion_motor import bordes, evaluar

HOY = date(2026, 12, 6)


def test_evaluacion_sin_falsas_alarmas_ni_prescripciones_adelantadas():
    r = evaluar(100, 42, HOY)
    assert r["falsas_alarmas_en_deudas_limpias"]["con_hallazgo"] == 0
    assert r["pagares_a_dias_de_prescribir_marcados_como_prescritos"]["marcados"] == 0
    assert all(t["precision_pct"] in (None, 100.0) for t in r["reglas"])


def test_casos_limite_del_motor():
    assert all(b["ok"] for b in bordes(HOY)), bordes(HOY)
