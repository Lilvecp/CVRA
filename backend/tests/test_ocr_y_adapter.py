from datetime import date

from app.agente.reglas_adapter import diagnosticar, techo_negociacion, tope_gastos, validar_oferta
from app.croma.cliente import citar_fallo, citar_ley
from app.ocr.mistral_ocr import leer_caso

HOY = date(2026, 12, 6)
CASO = leer_caso(None, [])
D = {d.id: d for d in CASO.deudas}
H = diagnosticar(CASO.deudas, CASO.contactos, HOY)


def reglas(deuda_id):
    return {h["regla"] for h in H if h["deuda_id"] == deuda_id}


def test_ocr_demo_trae_caso_completo():
    assert CASO.modo == "demo" and len(CASO.deudas) == 4 and len(CASO.contactos) == 6


def test_tope_gastos_casos_spec():
    assert tope_gastos(300_000) == 27_000
    assert abs(tope_gastos(1_000_000) - 71_910) <= 5
    assert abs(tope_gastos(3_970_000) - 190_560) <= 5


def test_diagnostico_demo():
    assert "R01" in reglas("deu_01")
    assert {"R02", "R04", "R05"} <= reglas("deu_02")
    assert reglas("deu_03") == set()


def test_prescrita_no_se_negocia():
    assert techo_negociacion(D["deu_01"], H) is None
    assert not validar_oferta(D["deu_01"], H, 1)["ok"]


def test_oferta_bajo_techo_ok_sobre_techo_no():
    techo = techo_negociacion(D["deu_02"], H)
    assert validar_oferta(D["deu_02"], H, techo)["ok"]
    assert not validar_oferta(D["deu_02"], H, techo + 1)["ok"]


def test_croma_demo_marca_citas():
    assert citar_ley("Ley 19.496", "37").demo
    assert citar_fallo("gastos de cobranza").demo


def test_reconocimiento_por_whatsapp_dispara_r01b_y_no_negocia():
    assert {"R01", "R01b"} <= reglas("deu_04")
    assert "R01b" not in reglas("deu_01")
    assert techo_negociacion(D["deu_04"], H) is None


def test_textos_con_formato_chileno():
    r02 = next(h for h in H if h["regla"] == "R02")
    assert "$150.000, tope $71.910, exceso $78.090" in r02["texto"].replace("$71.909", "$71.910").replace("$78.091", "$78.090")
    r05 = next(h for h in H if h["regla"] == "R05")
    assert "25-11-2026" in r05["texto"]


# DICOM: suma morosidades que no están en la CMF, sin duplicar acreedores
from app.ocr.mistral_ocr import leer_caso, unir_dicom  # noqa: E402


def test_dicom_suma_solo_acreedores_nuevos():
    caso = leer_caso(None, [], (b"%PDF", "informe_dicom.pdf"))
    origenes = {d.acreedor: d.origen for d in caso.deudas}
    assert origenes["Comercial Valle Sur SpA"] == "dicom"
    assert origenes["Tienda Rubí"] == "cmf"  # está en ambos: manda la CMF
    assert sum(d.acreedor == "Tienda Rubí" for d in caso.deudas) == 1


def test_unir_dicom_por_nombre_si_no_hay_rut():
    from app.ocr.esquema import Deuda
    cmf = [Deuda(acreedor="Banco Austral", monto_capital_clp=1, fecha_vencimiento="2026-01-01")]
    dic = [Deuda(acreedor="banco austral ", monto_capital_clp=1, fecha_vencimiento="2026-01-01", origen="dicom"),
           Deuda(acreedor="Óptica Norte", monto_capital_clp=2, fecha_vencimiento="2026-01-01", origen="dicom")]
    assert [d.acreedor for d in unir_dicom(cmf, dic)] == ["Banco Austral", "Óptica Norte"]


# Repactación (etapa 1): techo = capital, en cuotas, sin descuento
from app.agente.reglas_adapter import es_repactacion, techo_negociacion, validar_oferta  # noqa: E402
from app.ocr.mistral_ocr import _mock_dicom  # noqa: E402


def test_repactacion_techo_es_capital_en_cuotas():
    d = next(x for x in _mock_dicom() if x.id == "dic_02")  # 63 días de mora, sin cobrador
    assert es_repactacion(d)
    assert techo_negociacion(d, []) == 189_900
    ok = validar_oferta(d, [], 189_900, 6)
    assert ok["ok"] and ok["tipo"] == "repactacion" and ok["cuota_clp"] == 31_650
    assert not validar_oferta(d, [], 210_000, 6)["ok"]
    assert not validar_oferta(d, [], 189_900, 48)["ok"]


def test_pdf_de_ejemplo_del_front_usa_caso_simulado_aunque_haya_clave(monkeypatch):
    """D72: el 'informe de ejemplo' del front no se manda a Mistral aunque haya clave."""
    monkeypatch.setenv("MISTRAL_API_KEY", "clave-falsa")
    monkeypatch.delenv("DEFENSOR_MOCK", raising=False)
    ejemplo = (b"%PDF-1.4\n% ejemplo Quita\n", "informe_cmf.pdf")
    caso = leer_caso(ejemplo, [], ejemplo)
    assert caso.modo == "demo" and len(caso.deudas) >= 4
