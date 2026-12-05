"""Firma de las peticiones a Payku (header `Sign`).

Según la documentación oficial (sección "Firma", https://docs.payku.com/ai/payku-docs-es.md):
HMAC-SHA256 en hex, con el token privado, sobre `urlencode(path)&k1=v1&k2=v2...`, con las claves en
orden alfabético y **los valores también codificados para URL** (como `urlencode` de PHP: espacio → `+`,
`@` → `%40`). Los valores que son objeto o arreglo se excluyen. Verificado con el vector oficial en
tests/test_payku_sign.py. Ver docs/decisiones-renato.md (D59) y docs/decisiones-camilo.md.
"""

from __future__ import annotations

import hashlib
import hmac
from collections.abc import Mapping
from typing import Any
from urllib.parse import quote, quote_plus


def _codificar(v: Any) -> str:
    # ⚠ Booleanos como `true`/`false` (igual que el ejemplo JS); PHP daría `1`/``. Evitar booleanos en lo que se firma.
    if isinstance(v, bool):
        texto = "true" if v else "false"
    else:
        texto = "" if v is None else str(v)
    # quote_plus deja `~` sin codificar; PHP urlencode lo codifica.
    return quote_plus(texto, safe="").replace("~", "%7E")


def cadena_a_firmar(path: str, params: Mapping[str, Any]) -> str:
    partes = [quote(path, safe="")]
    partes += [
        f"{k}={_codificar(params[k])}"
        for k in sorted(params)
        if not isinstance(params[k], (Mapping, list, tuple, set))
    ]
    return "&".join(partes)


def firmar(path: str, params: Mapping[str, Any], token_privado: str) -> str:
    mensaje = cadena_a_firmar(path, params).encode("utf-8")
    return hmac.new(token_privado.encode("utf-8"), mensaje, hashlib.sha256).hexdigest()


def verificar(path: str, params: Mapping[str, Any], token_privado: str, firma: str) -> bool:
    candidata = firma.strip().lower()
    if len(candidata) != 64 or any(ch not in "0123456789abcdef" for ch in candidata):
        return False
    return hmac.compare_digest(firmar(path, params, token_privado), candidata)
