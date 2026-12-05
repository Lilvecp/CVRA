"""Firma de las peticiones a Payku (header `Sign`).

Regla según docs/especificacion-tecnica.md: HMAC-SHA256 en hex, con el token privado, sobre
`urlencode(path)&k1=v1&k2=v2...` con las claves en orden alfabético.

⚠ No se encontró la documentación pública de Payku para confirmar el detalle (docs.payku.com
responde 404). Por confirmar en la mesa de Payku: si los valores también van url-encoded y cómo
se aplanan objetos anidados. Ver docs/decisiones-renato.md (D59).
"""

from __future__ import annotations

import hashlib
import hmac
from collections.abc import Mapping
from typing import Any
from urllib.parse import quote


def _valor(v: Any) -> str:
    if isinstance(v, (Mapping, list, tuple, set)):
        raise TypeError("Parámetros anidados no soportados en la firma: aplanarlos antes de firmar.")
    if isinstance(v, bool):
        return "true" if v else "false"
    return "" if v is None else str(v)


def cadena_a_firmar(path: str, params: Mapping[str, Any]) -> str:
    partes = [quote(path, safe="")]
    partes += [f"{k}={_valor(params[k])}" for k in sorted(params)]
    return "&".join(partes)


def firmar(path: str, params: Mapping[str, Any], token_privado: str) -> str:
    mensaje = cadena_a_firmar(path, params).encode("utf-8")
    return hmac.new(token_privado.encode("utf-8"), mensaje, hashlib.sha256).hexdigest()


def verificar(path: str, params: Mapping[str, Any], token_privado: str, firma: str) -> bool:
    candidata = firma.strip().lower()
    if len(candidata) != 64 or any(ch not in "0123456789abcdef" for ch in candidata):
        return False
    return hmac.compare_digest(firmar(path, params, token_privado), candidata)
