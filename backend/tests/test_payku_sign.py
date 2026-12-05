"""Firma de Payku. Vector oficial de la documentación (sección "Firma"): ver D59 en docs/decisiones-renato.md."""

from app.payku.firma import cadena_a_firmar, firmar, verificar

PARAMS = {"order": "ord_01", "amount": 620000, "email": "x@ejemplo.cl"}


def test_cadena_path_codificado_y_claves_en_orden_alfabetico():
    assert cadena_a_firmar("/api/transaction", PARAMS) == "%2Fapi%2Ftransaction&amount=620000&email=x%40ejemplo.cl&order=ord_01"


def test_firma_hmac_sha256_hex_verificada_con_openssl():
    # printf '%s' '<cadena>' | openssl dgst -sha256 -hmac 'token_privado_prueba'
    esperado = "f01e30190a0fcf363366a7598bcf18fae6a3548154236481ce4714f699bdac0f"
    assert firmar("/api/transaction", PARAMS, "token_privado_prueba") == esperado


def test_el_orden_de_entrada_no_cambia_la_firma_y_verificar_detecta_cambios():
    invertidos = dict(reversed(list(PARAMS.items())))
    f = firmar("/api/transaction", PARAMS, "t")
    assert firmar("/api/transaction", invertidos, "t") == f
    assert verificar("/api/transaction", PARAMS, "t", f.upper())
    assert not verificar("/api/transaction", {**PARAMS, "amount": 1}, "t", f)


def test_vector_oficial_payku():
    # Ejemplo de la documentación oficial: /api/suclient con el token privado de ejemplo.
    data = {
        "email": "johndoe@example.com",
        "name": "John Doe",
        "phone": "923122312",
        "address": "Moneda 101",
        "country": "Chile",
        "region": "Metropolitana",
        "city": "Santiago",
        "postal_code": "850000",
        "additional_parameters": {"parameter_1": "example", "parameter_2": "example 2"},
    }
    esperado = "c9c86202b1246f6ebeb080d08b3b99a22d36d0e8cffb7fd4e65af0fea4dd12bb"
    assert firmar("/api/suclient", data, "fe551abcef62fcf002dc598922e68f0a") == esperado


def test_valores_codificados_como_php_y_objetos_excluidos():
    cadena = cadena_a_firmar("/api/x", {"b": "a b~c", "a": [1, 2], "c": {"k": 1}})
    assert cadena == "%2Fapi%2Fx&b=a+b%7Ec"


def test_verificar_rechaza_firmas_mal_formadas():
    f = firmar("/api/transaction", PARAMS, "t")
    assert verificar("/api/transaction", PARAMS, "t", f.upper())
    assert not verificar("/api/transaction", PARAMS, "t", "zz" * 32)
    assert not verificar("/api/transaction", PARAMS, "t", "abc")
