"""Segundo revisor (docs/apis-creativas.md): antes de mostrar un texto escrito por un LLM se revisa contra los
hechos del motor de reglas.

1. Siempre, chequeo determinista: cada cifra en $ del texto debe estar en los hechos; "prescrita" siempre con
   "posiblemente"; nada de prometer borrar DICOM o eliminar la deuda (detectar_chanta, R12).
2. Si pasa y hay clave, Inkling da un veredicto JSON. Si rechaza, el texto no se muestra.

El revisor solo aprueba o rechaza: nunca corrige cifras ni normas.
"""
import json
import re

from app.guardia.guardia import _normalizar, detectar_chanta
from app.llm import inkling

PROMESAS = {"R12-borrar-dicom", "R12-eliminar-deuda"}
# docs/marca.md: tampoco "te quitamos/borramos/eliminamos la deuda o el DICOM" (R12 no cubre "quitar" ni "la deuda").
_PROMESA_MARCA = re.compile(
    r"\b(quit|borr|elimin|limpi)(amos|aremos|ar|arte|arle|arlo|arla)\b[^.]{0,30}\b(deudas?|dicom)\b")
_CIFRA = re.compile(r"\$\s?(\d{1,3}(?:[.\u00a0]\d{3})+|\d+)(?:,\d+)?")
_ENTERO = re.compile(r"\d{1,3}(?:\.\d{3})+|\d+")

SISTEMA_REVISOR = (
    "Eres el segundo revisor de Quita, un servicio chileno de defensa de deudores. Recibes un TEXTO escrito por otra IA "
    "y los HECHOS que calculó el motor de reglas. Rechaza el texto si: alguna cifra no coincide con los hechos; menciona "
    "normas, leyes, plazos o hechos que no están en los hechos; dice 'prescrita' sin 'posiblemente'; promete borrar, "
    "eliminar o quitar deudas o DICOM; o garantiza un resultado. No corrijas el texto. "
    'Responde solo JSON: {"aprobado": true|false, "motivos": ["..."]}'
)


def _a_entero(s: str) -> int | None:
    digitos = re.sub(r"\D", "", s)
    return int(digitos) if digitos else None


def cifras_texto(texto: str) -> set[int]:
    """Montos en pesos escritos como $1.234.567 o $ 1234567."""
    return {n for m in _CIFRA.finditer(texto or "") if (n := _a_entero(m.group(1))) is not None}


def cifras_hechos(hechos) -> set[int]:
    """Todos los enteros de los hechos (recorrido recursivo), incluidos los montos dentro de textos."""
    salida: set[int] = set()
    if isinstance(hechos, bool):
        return salida
    if isinstance(hechos, (int, float)):
        salida.add(round(hechos))
    elif isinstance(hechos, str):
        salida |= cifras_texto(hechos)
        salida |= {n for m in _ENTERO.finditer(hechos) if (n := _a_entero(m.group())) is not None}
    elif isinstance(hechos, dict):
        for v in hechos.values():
            salida |= cifras_hechos(v)
    elif isinstance(hechos, (list, tuple, set)):
        for v in hechos:
            salida |= cifras_hechos(v)
    return salida


def chequeo_reglas(texto: str, hechos: dict) -> list[str]:
    """Motivos de rechazo deterministas (lista vacía si pasa)."""
    motivos: list[str] = []
    inventadas = sorted(cifras_texto(texto) - cifras_hechos(hechos))
    if inventadas:
        motivos.append("Cifras que no están en los hechos del motor: " + ", ".join(
            "$" + f"{n:,}".replace(",", ".") for n in inventadas))
    norm = _normalizar(texto or "")
    for m in re.finditer(r"\bprescrit[ao]s?\b", norm):
        if "posiblemente" not in norm[max(0, m.start() - 30):m.start()]:
            motivos.append('Dice "prescrita" sin "posiblemente": solo un tribunal declara la prescripción.')
            break
    for a in detectar_chanta(texto or ""):
        if a.regla in PROMESAS:
            motivos.append(f"Promesa prohibida ({a.regla}): {a.fragmento}")
    if not any(m.startswith("Promesa prohibida") for m in motivos) and (m := _PROMESA_MARCA.search(norm)):
        motivos.append(f"Promesa prohibida (marca): {m.group()}")
    return motivos


def revisar_texto(texto: str, hechos: dict, deadline: float | None = None) -> dict:
    """{aprobado, revisor: "inkling" | "reglas", motivos}. El chequeo determinista corre siempre primero.
    `deadline` (time.monotonic()) corta la consulta a Inkling con timeout de httpx; quien llama decide qué
    hacer si se pasó del presupuesto (explicar() deja la explicación vacía)."""
    motivos = chequeo_reglas(texto, hechos)
    if motivos:
        return {"aprobado": False, "revisor": "reglas", "motivos": motivos}
    usuario = json.dumps({"texto": texto, "hechos": hechos}, ensure_ascii=False, default=str)
    r = inkling.chat_json(SISTEMA_REVISOR, usuario, deadline=deadline)
    if not isinstance(r, dict) or "aprobado" not in r:
        return {"aprobado": True, "revisor": "reglas", "motivos": []}
    aprobado = r.get("aprobado") is True or str(r.get("aprobado")).strip().lower() == "true"
    crudos = r.get("motivos") or []
    motivos = [str(m) for m in (crudos if isinstance(crudos, list) else [crudos])][:5]
    return {"aprobado": aprobado, "revisor": "inkling", "motivos": [] if aprobado else motivos}
