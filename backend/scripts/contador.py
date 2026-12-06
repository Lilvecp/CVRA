"""Contador con informes reales (D79): pasa informes CMF "Conoce tu Deuda" por el OCR y el motor y saca
SOLO el agregado para el pitch (docs/validacion.md, "Contador medido").

    make contador DIR=~/informes_cmf            # una carpeta con un PDF por persona
    make contador DIR=... DICOM=1               # si junto a cada informe hay un "<nombre>_dicom.pdf"

Privacidad: los informes se leen en memoria. No se guarda nada por persona (ni nombre, ni RUT, ni deudas),
no se imprime ningún dato de una persona y el store es uno aparte, que se descarta al terminar. Lo único que
sale es el agregado. Los PDF se quedan donde están: borrarlos al terminar es responsabilidad de quien los
juntó (se pidieron con permiso para esto).

Sin MISTRAL_API_KEY el OCR devuelve el caso simulado: el script se niega a correr salvo con --prueba, y
entonces marca todo como PRUEBA. Nunca mostrar en el pitch una cifra que diga PRUEBA.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import warnings
from datetime import date
from pathlib import Path

warnings.filterwarnings("ignore")
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import casos  # noqa: E402
from app.config import modo_demo  # noqa: E402
from app.eventos.store import Store  # noqa: E402
from app.modelos import CasoCrear, Usuario  # noqa: E402
from app.ocr.mistral_ocr import leer_caso  # noqa: E402
from app.puente import deudas_desde_ocr  # noqa: E402

PRESCRIPCION = {"posiblemente_prescrita"}
COBRO_ILEGAL = {"gastos_excesivos", "gastos_improcedentes", "infraccion_cobranza", "intereses_excesivos"}
ANONIMO = Usuario(rut="11.111.111-1", telefono="+56900000000", nombre=None)


def contar(informes: list[Path], con_dicom: bool, hoy: date) -> dict:
    s = Store()  # aparte del de la API: se descarta al terminar
    personas = leidos = deudas = con_problema = personas_con_problema = 0
    prescripcion = ilegal = exceso = defendida = 0
    fallidos = 0
    for pdf in informes:
        personas += 1
        dicom = pdf.with_name(pdf.stem + "_dicom.pdf") if con_dicom else None
        try:
            ocr = leer_caso((pdf.read_bytes(), pdf.name), [],
                            (dicom.read_bytes(), dicom.name) if dicom and dicom.exists() else None)
            entrada = deudas_desde_ocr(ocr)
            if not entrada:
                raise ValueError("sin deudas")
            caso = casos.crear_caso(s, CasoCrear(usuario=ANONIMO, deudas=entrada), "contador")
            casos.diagnosticar_caso(s, caso, "contador", hoy)
        except Exception:  # noqa: BLE001 - un informe ilegible no corta el conteo; no se dice cuál
            fallidos += 1
            continue
        leidos += 1
        problema_persona = False
        for d in s.deudas_de(caso):
            deudas += 1
            salidas = {h.salida for h in s.hallazgos_de(caso, d.id)}
            prescripcion += bool(salidas & PRESCRIPCION)
            ilegal += bool(salidas & COBRO_ILEGAL)
            if salidas & (PRESCRIPCION | COBRO_ILEGAL):
                con_problema += 1
                problema_persona = True
        exceso += sum(h.exceso_clp or 0 for h in s.hallazgos_de(caso) if h.salida in COBRO_ILEGAL)
        defendida += caso.plata_defendida_clp
        personas_con_problema += problema_persona
        s.borrar_caso(caso.id)

    def pct(a: int, b: int) -> float:
        return round(100 * a / b, 1) if b else 0.0

    return {
        "informes": personas, "leidos": leidos, "ilegibles": fallidos, "deudas": deudas,
        "deudas_con_prescripcion_o_cobro_ilegal": con_problema, "pct_deudas": pct(con_problema, deudas),
        "deudas_posiblemente_prescritas": prescripcion, "deudas_con_cobro_ilegal": ilegal,
        "personas_con_alguna": personas_con_problema, "pct_personas": pct(personas_con_problema, leidos),
        "exceso_detectado_clp": exceso, "plata_defendida_clp": defendida, "fecha": hoy.isoformat(),
    }


def _clp(n: int) -> str:
    return "$" + f"{n:,}".replace(",", ".")


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("carpeta", type=Path)
    p.add_argument("--dicom", action="store_true", help="buscar <nombre>_dicom.pdf junto a cada informe")
    p.add_argument("--prueba", action="store_true", help="permitir correr sin MISTRAL_API_KEY (datos simulados)")
    p.add_argument("--json", type=Path, help="guardar el agregado (solo el agregado) en este archivo")
    a = p.parse_args()

    prueba = modo_demo("MISTRAL_API_KEY")
    if prueba and not a.prueba:
        p.error("sin MISTRAL_API_KEY el OCR devuelve el caso simulado. Pon la clave en backend/.env "
                "o usa --prueba para ver cómo sale (marcado PRUEBA).")
    informes = sorted(x for x in a.carpeta.expanduser().glob("*.pdf") if not x.stem.endswith("_dicom"))
    if not informes:
        p.error(f"no hay PDF en {a.carpeta}")
    os.environ.setdefault("FECHA_REFERENCIA", date.today().isoformat())
    r = contar(informes, a.dicom, date.today())
    r["prueba"] = prueba

    marca = "PRUEBA CON DATOS SIMULADOS · NO USAR EN EL PITCH\n" if prueba else ""
    print(f"{marca}Contador · {r['fecha']} · {r['leidos']} de {r['informes']} informes leídos"
          + (f" ({r['ilegibles']} ilegibles)" if r["ilegibles"] else ""))
    print(f"  {r['deudas']} deudas analizadas")
    print(f"  {r['deudas_con_prescripcion_o_cobro_ilegal']} ({r['pct_deudas']}%) con posible prescripción o cobro ilegal"
          f" · {r['deudas_posiblemente_prescritas']} posiblemente prescritas · {r['deudas_con_cobro_ilegal']} con cobro ilegal")
    print(f"  {r['personas_con_alguna']} de {r['leidos']} personas ({r['pct_personas']}%) con al menos una")
    print(f"  {_clp(r['exceso_detectado_clp'])} en exceso detectado (gastos e intereses sobre lo legal)")
    print(f"\nPara el pitch: \"{r['deudas']} deudas analizadas, {r['pct_deudas']}% con posible prescripción o cobro "
          f"ilegal, {_clp(r['exceso_detectado_clp'])} en exceso detectado\" · Contador propio, n = {r['leidos']} "
          f"informes, muestra por conveniencia, no representativa.")
    if a.json:
        a.json.write_text(json.dumps(r, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
