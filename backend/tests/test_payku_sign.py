"""Firma de Payku. El vector oficial de la documentación falta: ver D59 en docs/decisiones-renato.md."""

import pytest

from app.payku.firma import cadena_a_firmar, firmar, verificar

PARAMS = {"order": "ord_01", "amount": 620000, "email": "x@ejemplo.cl"}


def test_cadena_path_codificado_y_claves_en_orden_alfabetico():
    assert cadena_a_firmar("/api/transaction", PARAMS) == "%2Fapi%2Ftransaction&amount=620000&email=x@ejemplo.cl&order=ord_01"


def test_firma_hmac_sha256_hex_verificada_con_openssl():
    # printf '%s' '<cadena>' | openssl dgst -sha256 -hmac 'token_privado_prueba'
    esperado = "eb523366f7b2389c67093908ea7a3b0d33bdc2e2ba66add7059661d65359e8ee"
    assert firmar("/api/transaction", PARAMS, "token_privado_prueba") == esperado


def test_el_orden_de_entrada_no_cambia_la_firma_y_verificar_detecta_cambios():
    invertidos = dict(reversed(list(PARAMS.items())))
    f = firmar("/api/transaction", PARAMS, "t")
    assert firmar("/api/transaction", invertidos, "t") == f
    assert verificar("/api/transaction", PARAMS, "t", f.upper())
    assert not verificar("/api/transaction", {**PARAMS, "amount": 1}, "t", f)


def test_rechaza_anidados_y_firmas_mal_formadas():
    with pytest.raises(TypeError):
        firmar("/api/x", {"a": {"b": 1}}, "t")
    assert not verificar("/api/transaction", PARAMS, "t", "zz" * 32)
    assert not verificar("/api/transaction", PARAMS, "t", "abc")


@pytest.mark.skip(reason="Falta el vector de ejemplo de la documentación de Payku (docs.payku.com da 404); pedirlo en la mesa")
def test_vector_oficial_payku():
    raise NotImplementedError
