"""La auditoría de cifras (D78) detecta lo que tiene que detectar, y el texto actual da 0 en los tres."""
import importlib.util
from pathlib import Path

ruta = Path(__file__).resolve().parents[1] / "scripts" / "auditoria.py"
spec = importlib.util.spec_from_file_location("auditoria", ruta)
auditoria = importlib.util.module_from_spec(spec)
spec.loader.exec_module(auditoria)


def test_detecta_norma_inventada():
    assert auditoria.normas_sin_respaldo("según la Ley 19.496, art. 99") == ["Ley 19.496, art. 99"]
    assert auditoria.normas_sin_respaldo("la Ley 21.999 lo prohíbe") == ["Ley 21.999"]
    assert auditoria.normas_sin_respaldo("art. 2470 del Código Civil") == ["Código Civil, art. 2470"]
    assert auditoria.normas_sin_respaldo("Ley 19.496, art. 37 y art. 2493 del Código Civil") == []


def test_detecta_prescrita_a_secas():
    assert auditoria.prescritas_sin_posiblemente("tu deuda está prescrita")
    assert not auditoria.prescritas_sin_posiblemente("tu deuda está posiblemente prescrita")
    assert not auditoria.prescritas_sin_posiblemente("una deuda que puede estar prescrita")
    assert auditoria.prescritas_sin_posiblemente("Que se encuentra prescrita la acción", "carta_prescripcion")
    assert not auditoria.prescritas_sin_posiblemente("Que se encuentra prescrita la acción", "demanda_prescripcion")


def test_detecta_cifra_inventada():
    completo = {"deudas": [{"monto_capital_clp": 1_000_000, "gastos_cobranza_cobrados_clp": 150_000}],
                "hallazgos": [{"texto": "el tope legal es $71.910. Exceso: $78.090."}]}
    validos = auditoria.permitidos(completo, {"total_protegido_clp": 78_090})
    texto = "Cobran $1.150.000; el tope es $71.910 y te devolvemos $95.000"
    assert {int(m.replace(".", "")) for m in auditoria.PESOS.findall(texto)} - validos == {95_000}


def test_texto_actual_sin_errores(capsys):
    assert auditoria.auditar(20, mostrar=3) == 0, capsys.readouterr().out
