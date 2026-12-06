"""Genera las cifras de la lámina desde el catálogo de reglas y el informe JUnit de la suite completa."""
import json
import re
from pathlib import Path
from xml.etree import ElementTree

BACKEND = Path(__file__).resolve().parents[1]
CATALOGO = BACKEND.parent / "docs/especificacion-tecnica.md"
INFORME = BACKEND / ".pytest_cache/resultados.xml"
SALIDA = BACKEND / "config/metricas_tecnicas.json"


def generar() -> dict:
    reglas = []
    normas = set()
    especificacion = CATALOGO.read_text(encoding="utf-8")
    tabla = especificacion.split("| id | Condición | Salida | Norma |\n", 1)[1].split("\n\n", 1)[0]
    for linea in tabla.splitlines():
        if not re.match(r"^\| R\d+[a-z]? \|", linea):
            continue
        regla, _, _, cita = linea.strip("|").split("|")
        reglas.append(regla.strip())
        for norma in re.findall(r"Ley [\d.]+|Código de Procedimiento Civil|\bCC\b", cita):
            normas.add("Código Civil" if norma == "CC" else norma)

    pruebas = ElementTree.parse(INFORME).findall(".//testcase")
    if not reglas or not normas or not pruebas:
        raise ValueError("Faltan datos del catálogo de reglas o del informe de pytest.")
    return {
        "reglas": len(reglas),
        "ids_reglas": sorted(reglas),
        "normas_citadas": len(normas),
        "normas": sorted(normas),
        "tests_backend": len(pruebas),
    }


if __name__ == "__main__":
    SALIDA.write_text(json.dumps(generar(), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
