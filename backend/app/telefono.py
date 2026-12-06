"""Celulares chilenos (D95): la persona deja su WhatsApp para la derivación y para las alertas."""
from __future__ import annotations

import re


def celular_chileno(v: str | None) -> str | None:
    """'+56 9 5015 5569', '56950155569' o '950155569' → '+56950155569'. Vacío → None. Otro formato: error."""
    if v is None or not v.strip():
        return None
    digitos = re.sub(r"[\s().-]", "", v.strip())
    m = re.fullmatch(r"(?:\+?56)?(9\d{8})", digitos)
    if not m:
        raise ValueError("Escribe un celular chileno: +56 9 y 8 dígitos.")
    return f"+56{m.group(1)}"
