"""Evaluación del motor de reglas sobre casos sintéticos etiquetados: ¿detecta lo que tiene que detectar y
calla donde no hay nada?

    make evaluacion                 # 100 casos, semilla 42, fecha de hoy
    make evaluacion N=500 SEMILLA=7

Cada deuda sintética nace de un perfil (app/sinteticos.py) que dice qué problema legal se le puso a propósito.
Esa es la verdad. El motor no la ve: solo recibe las deudas, como si vinieran del OCR. Después se compara,
deuda por deuda, la regla que el perfil espera contra las reglas que el motor disparó.

Mide:
- Detección por regla (recall): de las deudas que tienen el problema, en cuántas lo encontró.
- Precisión por regla: de las veces que disparó la regla, cuántas eran deudas con ese problema.
- Falsas alarmas en deudas limpias: hallazgos en deudas sin ningún problema puesto.
- Casos límite: pagarés a días de prescribir no se marcan como prescritos (sería decirle a alguien que no
  pague una deuda que todavía se puede cobrar).
- Velocidad: milisegundos por caso, sin red ni LLM (el motor es determinista).
- Plata: cobros de más y posiblemente prescrito, por separado, como en el pitch.

Escribe config/evaluacion_motor.json y una tabla en la consola. No usa red ni claves.
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import casos, sinteticos  # noqa: E402
from app.eventos.store import Store  # noqa: E402

SALIDA = Path(__file__).resolve().parents[1] / "config" / "evaluacion_motor.json"

# Qué regla debería disparar cada perfil. "limpia" y "pagare_por_prescribir" no deberían disparar
# reglas de prescripción (R01, R06).
ESPERADA = {
    "pagare_prescrito": {"R01"},
    "pagare_reconocido": {"R01b"},
    "civil_prescrita": {"R06"},
    "gastos_sobre_tope": {"R02"},
    "gastos_antes_de_20_dias": {"R03"},
    "cobranza_abusiva": {"R04", "R05"},
    "tasa_alta": {"R09"},
    "pagare_por_prescribir": set(),
    "limpia": set(),
}
PRESCRIPCION = {"R01", "R06"}


def evaluar(n: int, semilla: int, hoy: date) -> dict:
    store = Store()
    etiquetados = sinteticos.generar_etiquetado(n, hoy, semilla)
    verdaderos, disparos, aciertos = Counter(), Counter(), Counter()
    falsas_limpias = deudas_limpias = 0
    por_prescribir = por_prescribir_marcadas = 0
    tiempos = []
    cobros = prescrito = 0
    total_deudas = 0
    for datos, perfiles in etiquetados:
        caso = casos.crear_caso(store, datos, "eval", simulado=True)
        t0 = time.perf_counter()
        casos.diagnosticar_caso(store, caso, "eval", hoy)
        tiempos.append((time.perf_counter() - t0) * 1000)
        cobros += caso.cobros_de_mas_clp
        prescrito += caso.posiblemente_prescrito_clp
        reglas_por_deuda = defaultdict(set)
        for hid in caso.hallazgos:
            h = store.hallazgos[hid]
            reglas_por_deuda[h.deuda_id].add(h.regla)
        for deuda_id, perfil in zip(caso.deudas, perfiles):
            total_deudas += 1
            esperadas, disparadas = ESPERADA[perfil], reglas_por_deuda.get(deuda_id, set())
            for r in esperadas:
                verdaderos[r] += 1
                if r in disparadas:
                    aciertos[r] += 1
            for r in disparadas:
                disparos[r] += 1
            if perfil == "limpia":
                deudas_limpias += 1
                falsas_limpias += bool(disparadas)
            if perfil == "pagare_por_prescribir":
                por_prescribir += 1
                por_prescribir_marcadas += bool(disparadas & PRESCRIPCION)

    reglas = sorted(set(verdaderos) | set(disparos))
    tabla = []
    for r in reglas:
        tabla.append({
            "regla": r,
            "deudas_con_el_problema": verdaderos[r],
            "detectadas": aciertos[r],
            "deteccion_pct": round(100 * aciertos[r] / verdaderos[r], 1) if verdaderos[r] else None,
            "disparos": disparos[r],
            "precision_pct": round(100 * aciertos[r] / disparos[r], 1) if disparos[r] else None,
        })
    tiempos.sort()
    return {
        "casos": n,
        "deudas": total_deudas,
        "semilla": semilla,
        "fecha": hoy.isoformat(),
        "reglas": tabla,
        "falsas_alarmas_en_deudas_limpias": {"deudas": deudas_limpias, "con_hallazgo": falsas_limpias},
        "pagares_a_dias_de_prescribir_marcados_como_prescritos": {"deudas": por_prescribir,
                                                                  "marcados": por_prescribir_marcadas},
        "ms_por_caso": {"mediana": round(tiempos[len(tiempos) // 2], 2), "p95": round(tiempos[int(len(tiempos) * 0.95) - 1], 2)},
        "cobros_de_mas_clp": cobros,
        "posiblemente_prescrito_clp": prescrito,
    }


def bordes(hoy: date) -> list[dict]:
    """Casos límite construidos a mano: el día exacto en que prescribe un pagaré y el peso exacto del tope de
    gastos de cobranza. Un motor que se equivoca por un día le dice a alguien que no pague lo que sí debe."""
    from datetime import timedelta
    from app.modelos import CasoCrear, DeudaIn, Fuente, Usuario
    from app.reglas.motor import sumar_meses, tope_gastos_cobranza

    store = Store()
    base = dict(acreedor="Banco Prueba", rut_acreedor="76.000.000-0", operacion="OP-1", monto_capital_clp=1_000_000,
                fuente=Fuente(archivo="simulado", confianza=1.0))
    limite = sumar_meses(hoy, -12)  # vencido hace justo 12 meses
    tope = tope_gastos_cobranza(1_000_000)
    pruebas = [
        ("Pagaré vencido hace 12 meses menos 1 día", DeudaIn(**base, tipo="pagare", fecha_vencimiento=limite + timedelta(days=1)), "R01", False),
        ("Pagaré vencido hace 12 meses más 1 día", DeudaIn(**base, tipo="pagare", fecha_vencimiento=limite - timedelta(days=1)), "R01", True),
        ("Pagaré con demanda notificada, vencido hace 2 años", DeudaIn(**base, tipo="pagare", fecha_vencimiento=sumar_meses(hoy, -24), demanda_notificada=True), "R01", False),
        ("Gastos de cobranza justo en el tope", DeudaIn(**base, tipo="tarjeta", fecha_vencimiento=sumar_meses(hoy, -3), gastos_cobranza_cobrados_clp=tope, dias_atraso_cobro_gastos=40), "R02", False),
        ("Gastos de cobranza $1.000 sobre el tope", DeudaIn(**base, tipo="tarjeta", fecha_vencimiento=sumar_meses(hoy, -3), gastos_cobranza_cobrados_clp=tope + 1_000, dias_atraso_cobro_gastos=40), "R02", True),
    ]
    salida = []
    for nombre, deuda, regla, debe in pruebas:
        caso = casos.crear_caso(store, CasoCrear(usuario=Usuario(rut="SIM-B", telefono="+56900000000", nombre="Borde"), techo_clp=None, deudas=[deuda]), "eval", simulado=True)
        casos.diagnosticar_caso(store, caso, "eval", hoy)
        disparo = any(store.hallazgos[h].regla == regla for h in caso.hallazgos)
        salida.append({"caso": nombre, "regla": regla, "debe_disparar": debe, "disparo": disparo, "ok": disparo == debe})
    return salida


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=100)
    ap.add_argument("--semilla", type=int, default=42)
    ap.add_argument("--fecha", default=None, help="AAAA-MM-DD (por defecto, hoy en Chile)")
    ap.add_argument("--salida", default=None, help="JSON de salida (por defecto config/evaluacion_motor.json)")
    a = ap.parse_args()
    salida = Path(a.salida).resolve() if a.salida else SALIDA
    hoy = date.fromisoformat(a.fecha) if a.fecha else casos.hoy()
    inicio = time.perf_counter()
    r = evaluar(a.n, a.semilla, hoy)
    # Tiempo de punta a punta: generar los casos, cargarlos y diagnosticarlos (sin red ni LLM).
    r["segundos_total"] = round(time.perf_counter() - inicio, 2)
    r["casos_limite"] = bordes(hoy)
    salida.write_text(json.dumps(r, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"{r['casos']} casos, {r['deudas']} deudas (semilla {r['semilla']}, {r['fecha']})")
    print(f"{'regla':6} {'con problema':>12} {'detectadas':>10} {'detección':>9} {'disparos':>8} {'precisión':>9}")
    for t in r["reglas"]:
        det = f"{t['deteccion_pct']}%" if t["deteccion_pct"] is not None else "-"
        pre = f"{t['precision_pct']}%" if t["precision_pct"] is not None else "-"
        print(f"{t['regla']:6} {t['deudas_con_el_problema']:>12} {t['detectadas']:>10} {det:>9} {t['disparos']:>8} {pre:>9}")
    f, p = r["falsas_alarmas_en_deudas_limpias"], r["pagares_a_dias_de_prescribir_marcados_como_prescritos"]
    print(f"Falsas alarmas en deudas limpias: {f['con_hallazgo']} de {f['deudas']}")
    print(f"Pagarés a días de prescribir marcados como prescritos: {p['marcados']} de {p['deudas']}")
    print(f"Tiempo por caso: mediana {r['ms_por_caso']['mediana']} ms, p95 {r['ms_por_caso']['p95']} ms (sin red ni LLM)")
    print(f"Tiempo total: {r['segundos_total']} s para {r['casos']} casos (generar, cargar y diagnosticar)")
    pesos = lambda n: f"${n:,}".replace(",", ".")
    print(f"Cobros de más: {pesos(r['cobros_de_mas_clp'])} · aparte, posiblemente prescrito: {pesos(r['posiblemente_prescrito_clp'])}")
    for b in r["casos_limite"]:
        print(f"{'OK ' if b['ok'] else 'MAL'} {b['caso']}: {b['regla']} {'disparó' if b['disparo'] else 'no disparó'}")
    print(f"Escrito en {salida}")
    return 0 if all(b["ok"] for b in r["casos_limite"]) else 1


if __name__ == "__main__":
    raise SystemExit(main())
