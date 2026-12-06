"""Contador con informes reales (D79): solo el agregado, nada por persona."""
import importlib.util
import json
from datetime import date
from pathlib import Path

ruta = Path(__file__).resolve().parents[1] / "scripts" / "contador.py"
spec = importlib.util.spec_from_file_location("contador", ruta)
contador = importlib.util.module_from_spec(spec)
spec.loader.exec_module(contador)


def test_solo_agregado_sin_datos_personales(tmp_path):
    for i in range(3):
        (tmp_path / f"persona{i}.pdf").write_bytes(b"%PDF-1.4\n% prueba\n")
    r = contador.contar(sorted(tmp_path.glob("*.pdf")), False, date(2026, 12, 6))
    assert r["informes"] == r["leidos"] == 3 and r["deudas"] > 0
    assert 0 <= r["pct_deudas"] <= 100 and r["exceso_detectado_clp"] >= 0
    texto = json.dumps(r, ensure_ascii=False)
    # el caso simulado trae nombre, RUT y acreedores: nada de eso puede salir
    for dato in ("Usuario", "12.345.678", "11.111.111", "Banco", "Financiera", "rut", "acreedor", "persona0"):
        assert dato not in texto
    assert all(not isinstance(v, (list, dict)) for v in r.values())


def test_informe_ilegible_no_corta_el_conteo(tmp_path, monkeypatch):
    (tmp_path / "a.pdf").write_bytes(b"%PDF-1.4")
    (tmp_path / "b.pdf").write_bytes(b"%PDF-1.4")
    original = contador.leer_caso
    llamadas = []

    def leer(informe, capturas, dicom=None):
        llamadas.append(1)
        if len(llamadas) == 1:
            raise RuntimeError("ilegible")
        return original(informe, capturas, dicom)

    monkeypatch.setattr(contador, "leer_caso", leer)
    r = contador.contar(sorted(tmp_path.glob("*.pdf")), False, date(2026, 12, 6))
    assert (r["leidos"], r["ilegibles"]) == (1, 1)
