"""El agente de voz recibe el pasaje del art. 37 que habla de gastos de cobranza, no el comienzo (precio al contado)."""
from app.voz.router import LARGO_EXTRACTO, extracto

ART_37 = ("Artículo 37.- En toda operación de consumo en que se conceda crédito directo al consumidor, el proveedor deberá "
          "informar: a) El precio al contado del bien. " + "x" * 2500 + ". No podrá cobrarse, por concepto de gastos de "
          "cobranza extrajudicial, cantidades que excedan de los porcentajes que a continuación se indican: 9% ...")


def test_art_37_trae_el_pasaje_de_gastos_de_cobranza():
    e = extracto("Ley 19.496 (DFL 3)", "37", ART_37)
    assert e.startswith("No podrá cobrarse, por concepto de gastos de cobranza extrajudicial")
    assert "9%" in e


def test_otro_articulo_trae_el_comienzo():
    assert extracto("Ley 19.496", "17", "Artículo 17.- " + "y" * 1000) == ("Artículo 17.- " + "y" * 1000)[:LARGO_EXTRACTO]


def test_si_no_encuentra_el_pasaje_trae_el_comienzo():
    assert extracto("Ley 19.496", "37", "Artículo 37.- " + "z" * 1000).startswith("Artículo 37.-")
