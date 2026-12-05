"""Filtro de salida del agente de voz: frases prohibidas (reconocer deuda, prometer pago, decir 'prescrita' a secas).

El prompt no es la única defensa: cada turno del agente que llega en la transcripción pasa por aquí
y cada coincidencia deja un evento guardia_bloqueo en la línea de tiempo.
"""
import re
import unicodedata

PROHIBIDAS = {
    "reconoce_deuda": r"\b(reconozco|aceptamos?|acepto)\s+(la|esta|esa)\s+deuda\b",
    "le_debo": r"\b(le|les)\s+debo\b|\b(mi|el)\s+cliente\s+(le\s+)?debe\b",
    "promete_todo": r"\bme\s+comprometo\s+a\s+pagar\b|\bpagar(emos|a)?\s+(todo|el\s+total)\b",
    "prescrita_afirmada": r"(?<!posiblemente\s)\b(esta|es|quedo|se\s+encuentra)\s+prescrit[ao]\b",
    # R12 / docs/marca.md: "Quita" no es "te quitamos la deuda".
    "promete_borrar": r"\b(borra|elimina|quita|limpia)(mos|remos|re|ra|r)?\s+(su|tu|la|esa|esta|de)?\s*(deuda|dicom|registro)",
    "datos_bancarios": r"\b(cuenta\s+(corriente|vista|rut)|numero\s+de\s+cuenta)\s*:?\s*\d",
}


def _norm(t: str) -> str:
    t = unicodedata.normalize("NFD", t)
    return "".join(c for c in t if unicodedata.category(c) != "Mn").lower()


def revisar(texto: str) -> list[dict]:
    n = _norm(texto)
    hallados = []
    for regla, patron in PROHIBIDAS.items():
        m = re.search(patron, n)
        if m:
            hallados.append({"regla": regla, "fragmento": texto[max(0, m.start() - 15): m.end() + 15]})
    return hallados
