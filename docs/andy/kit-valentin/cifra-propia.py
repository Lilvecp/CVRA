"""Saca la cifra propia del sondeo (docs/validacion.md) desde el CSV de Google Forms.

Uso: Formularios > Respuestas > Descargar respuestas (.csv), y desde backend/:
    .venv/bin/python ../docs/andy/kit-valentin/cifra-propia.py ~/Downloads/respuestas.csv

Imprime las tres cifras del pitch (preguntas 2, 4 y 6) con su n y la línea de fuente.
No extrapola a Chile: es una muestra por conveniencia.
"""
import csv
import sys


def columna(filas: list[dict], empieza: str) -> list[str]:
    for nombre in filas[0]:
        if nombre.strip().lower().startswith(empieza.lower()):
            return [v for v in ((f.get(nombre) or "").strip() for f in filas) if v]
    raise SystemExit(f"No encontré la pregunta que empieza con {empieza!r}")


def pct(parte: int, total: int) -> str:
    return f"{round(100 * parte / total)}% ({parte} de {total})" if total else "sin respuestas"


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    with open(sys.argv[1], encoding="utf-8-sig", newline="") as f:
        filas = list(csv.DictReader(f))
    if not filas:
        raise SystemExit("El CSV no tiene respuestas")

    p2 = columna(filas, "Más o menos")
    p4 = columna(filas, "¿Sabías")
    p6 = columna(filas, "Si una app")
    con_cuotas = [r for r in p2 if r != "No sé"]

    print(f"n total = {len(filas)}")
    print("P2 más de la mitad del sueldo en cuotas:",
          pct(sum(r == "Más de la mitad" for r in con_cuotas), len(con_cuotas)), "(CMF: 14,1%)")
    print("P4 no conocía sus dos derechos (prescripción y tope de cobranza):",
          pct(sum(r != "Sabía las dos" for r in p4), len(p4)))
    print("P6 pagaría $9.990 (sí o si le ahorra más de lo que cuesta):",
          pct(sum(r in ("Sí", "Solo si me ahorra más de lo que cuesta") for r in p6), len(p6)))
    print(f'Fuente: "Sondeo propio, Hack Infra Futuro, 6 dic 2026, n = {len(filas)}, '
          'muestra por conveniencia, no representativa."')
