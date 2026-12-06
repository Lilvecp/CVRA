"""Saca la cifra propia del sondeo (docs/validacion.md) desde el CSV de Google Forms.

Uso: Formularios > Respuestas > Descargar respuestas (.csv), y desde backend/:
    .venv/bin/python ../docs/andy/kit-valentin/cifra-propia.py ~/Downloads/respuestas.csv

Imprime las cifras del sondeo (preguntas 2, 4, 6 y 7) con su denominador.
No extrapola a Chile: es una muestra por conveniencia.
"""
import csv
import sys


def columna(filas: list[dict], empieza: str, *, opcional: bool = False) -> list[str]:
    for nombre in filas[0]:
        if nombre.strip().lower().startswith(empieza.lower()):
            return [(fila.get(nombre) or "").strip() for fila in filas]
    if opcional:
        return []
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

    p1 = columna(filas, "¿Tienes deudas")
    p2 = columna(filas, "Más o menos")
    p4 = [r for r in columna(filas, "¿Sabías") if r]
    p6 = [r for r in columna(filas, "Si una app") if r]
    p7 = [r for r in columna(filas, "Antes de pedir", opcional=True) if r]
    con_cuotas = [carga for paga, carga in zip(p1, p2) if paga == "Sí" and carga not in ("", "No sé")]

    print(f"n total = {len(filas)}")
    print("P2 más de la mitad del sueldo entre quienes pagan cuotas y estimaron su carga:",
          pct(sum(r == "Más de la mitad" for r in con_cuotas), len(con_cuotas)))
    print("P4 no conocía sus dos derechos (prescripción y tope de cobranza):",
          pct(sum(r != "Sabía las dos" for r in p4), len(p4)))
    print("P6 pagaría $9.990:", pct(p6.count("Sí"), len(p6)))
    print("P6 pagaría solo si ahorra más de lo que cuesta:",
          pct(p6.count("Solo si me ahorra más de lo que cuesta"), len(p6)))
    if p7:
        revisan = [r for r in p7 if r != "No he pedido un crédito o avance"]
        print("P7 siempre revisa la carga antes de pedir crédito o avance:",
              pct(revisan.count("Siempre"), len(revisan)))
    print(f'Fuente: "Sondeo propio, Hack Infra Futuro, 6 dic 2026, n = {len(filas)}, '
          'muestra por conveniencia, no representativa."')
