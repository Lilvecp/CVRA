"""El motor contra el juez: fallos reales de prescripción de pagarés (PJUD vía Croma) pasados por R01.

    make fallos N=40          # necesita CROMA_API_KEY y MISTRAL_API_KEY (red)

1. Busca en Croma sentencias donde se alegó la prescripción de la acción cambiaria de un pagaré (art. 98
   Ley 18.092), en juzgados civiles, Cortes de Apelaciones y Corte Suprema.
2. Lee cada sentencia completa (Mistral OCR sobre el documento público del Poder Judicial).
3. Mistral Large extrae SOLO hechos: desde cuándo era exigible el pagaré, cuándo se notificó la demanda, si
   se alegó una interrupción y qué resolvió el tribunal sobre la prescripción. Sin nombres ni RUT.
4. Esos hechos entran al motor (R01 y R01b), evaluados a la fecha de la notificación, y se compara lo que
   dice el motor con lo que resolvió el tribunal.

Anonimización: no se guarda la carátula, ni nombres, ni RUT, ni montos de las partes. Solo el rol público,
el tribunal, el año, las fechas que usa la regla y los dos resultados. Lo que no se puede leer o no trata de
un pagaré se descarta y se cuenta aparte, no se adivina.

Escribe config/fallos_vs_motor.json e imprime el agregado para el pitch.
"""
from __future__ import annotations

import argparse
import json
import sys
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from dotenv import load_dotenv  # noqa: E402

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

import httpx  # noqa: E402

from app import casos  # noqa: E402
from app.agente.mistral import chat_json  # noqa: E402
from app.config import env, modo_demo  # noqa: E402
from app.croma.cliente import RUTAS_TRIBUNAL, _post  # noqa: E402
from app.eventos.store import Store  # noqa: E402
from app.modelos import CasoCrear, DeudaIn, Fuente, Reconocimiento, Usuario  # noqa: E402

SALIDA = Path(__file__).resolve().parents[1] / "config" / "fallos_vs_motor.json"
OCR_URL = "https://api.mistral.ai/v1/ocr"
CONSULTAS = [
    ("civil", "excepción de prescripción pagaré artículo 98 Ley 18.092 acción cambiaria"),
    ("apelaciones", "prescripción acción cambiaria pagaré artículo 98 Ley 18.092"),
    ("suprema", "prescripción acción cambiaria pagaré artículo 98 Ley 18.092"),
]
SISTEMA = (
    "Eres un asistente jurídico chileno. Lees una sentencia y extraes solo hechos, sin nombres, RUT ni montos de "
    "las partes. Responde JSON con estas claves:\n"
    '"aplica": true solo si el tribunal se pronuncia sobre la prescripción de la acción cambiaria o ejecutiva de un '
    "pagaré (art. 98 o 100 de la Ley 18.092);\n"
    '"exigible_desde": fecha AAAA-MM-DD desde la que el pagaré era exigible según la sentencia (vencimiento, o la '
    "cuota impaga si hubo aceleración), o null si la sentencia no la dice;\n"
    '"notificacion": fecha AAAA-MM-DD en que se notificó la demanda al deudor, o null si no la dice;\n'
    '"interrupcion_alegada": true si se discute un reconocimiento, abono, repactación u otra interrupción;\n'
    '"prescripcion_acogida": true si el tribunal declara prescrita la acción, false si la rechaza, null si no '
    "resuelve el fondo (por ejemplo, inadmisible o por forma);\n"
    '"razon": una frase de menos de 25 palabras, sin nombres, con el motivo del tribunal.\n'
    "No inventes fechas: si no están, null."
)


def texto_sentencia(url: str) -> str:
    r = httpx.post(OCR_URL, json={"model": env("MISTRAL_OCR_MODEL", "mistral-ocr-latest"),
                                  "document": {"type": "document_url", "document_url": url}},
                   headers={"Authorization": f"Bearer {env('MISTRAL_API_KEY')}"}, timeout=120)
    r.raise_for_status()
    return "\n".join(p.get("markdown", "") for p in r.json().get("pages", []))


def _fecha(s) -> date | None:
    try:
        return date.fromisoformat(s) if s else None
    except ValueError:
        return None


def motor_dice(store: Store, exigible: date, notificacion: date, interrupcion: bool) -> str:
    """Lo que diría Quita el día de la notificación: "prescrita" (R01), "revisar" (R01b) o "vigente"."""
    reco = [Reconocimiento(fecha=exigible + timedelta(days=1), medio="abono")] if interrupcion else []
    deuda = DeudaIn(acreedor="Acreedor", rut_acreedor="76.000.000-0", operacion="fallo", tipo="pagare",
                    monto_capital_clp=1_000_000, fecha_vencimiento=exigible, reconocimientos=reco,
                    fuente=Fuente(archivo="fallo", confianza=1.0))
    caso = casos.crear_caso(store, CasoCrear(usuario=Usuario(rut="SIM-F", telefono="+56900000000", nombre="Fallo"),
                                             techo_clp=None, deudas=[deuda]), "fallos", simulado=True)
    casos.diagnosticar_caso(store, caso, "fallos", notificacion)
    reglas = {store.hallazgos[h].regla for h in caso.hallazgos}
    return "revisar" if "R01b" in reglas else "prescrita" if "R01" in reglas else "vigente"


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("-n", type=int, default=40, help="máximo de sentencias a leer")
    a = ap.parse_args()
    if modo_demo("CROMA_API_KEY") or modo_demo("MISTRAL_API_KEY"):
        print("Faltan CROMA_API_KEY o MISTRAL_API_KEY: este script usa fallos reales y no corre en modo demo.")
        return 2

    vistos, fallos = set(), []
    for tribunal, consulta in CONSULTAS:
        for f in _post(RUTAS_TRIBUNAL[tribunal], consulta, 50 if tribunal != "suprema" else 20):
            if f.get("id") in vistos or not f.get("document_url"):
                continue
            vistos.add(f.get("id"))
            fallos.append((tribunal, f))
    fallos = fallos[: a.n]

    store, filas, descartes = Store(), [], {"no_trata_de_pagare": 0, "sin_fechas": 0, "sin_fondo": 0, "no_se_pudo_leer": 0}
    for tribunal, f in fallos:
        try:
            texto = texto_sentencia(f["document_url"])
        except Exception:  # noqa: BLE001
            descartes["no_se_pudo_leer"] += 1
            continue
        h = chat_json(SISTEMA, texto[:40_000], temperatura=0)
        if not h:
            descartes["no_se_pudo_leer"] += 1
            continue
        if not h.get("aplica"):
            descartes["no_trata_de_pagare"] += 1
            continue
        if h.get("prescripcion_acogida") is None:
            descartes["sin_fondo"] += 1
            continue
        exigible, notif = _fecha(h.get("exigible_desde")), _fecha(h.get("notificacion"))
        if not exigible or not notif or notif <= exigible:
            descartes["sin_fechas"] += 1
            continue
        motor = motor_dice(store, exigible, notif, bool(h.get("interrupcion_alegada")))
        juez = "prescrita" if h["prescripcion_acogida"] else "vigente"
        filas.append({
            "rol": f.get("case_number", ""), "tribunal": f.get("court") or tribunal, "anio": f.get("case_year"),
            "exigible_desde": exigible.isoformat(), "notificacion": notif.isoformat(),
            "interrupcion_alegada": bool(h.get("interrupcion_alegada")),
            "motor": motor, "tribunal_resolvio": juez,
            "coincide": motor == juez, "deriva_a_abogado": motor == "revisar",
            "razon": (h.get("razon") or "")[:200],
        })

    decididos = [x for x in filas if not x["deriva_a_abogado"]]
    coinciden = sum(x["coincide"] for x in decididos)
    peligrosos = sum(1 for x in decididos if x["motor"] == "prescrita" and x["tribunal_resolvio"] == "vigente")
    r = {
        "fecha": date.today().isoformat(), "sentencias_leidas": len(fallos), "usables": len(filas),
        "descartadas": descartes, "motor_decide": len(decididos), "coinciden_con_el_tribunal": coinciden,
        "motor_dijo_prescrita_y_el_tribunal_no": peligrosos,
        "derivadas_a_abogado_por_interrupcion": len(filas) - len(decididos), "fallos": filas,
    }
    SALIDA.write_text(json.dumps(r, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"{len(fallos)} sentencias leídas, {len(filas)} usables (descartadas: {descartes})")
    print(f"El motor coincide con el tribunal en {coinciden} de {len(decididos)} fallos donde decide solo")
    print(f"Dijo 'posiblemente prescrita' donde el tribunal dijo vigente: {peligrosos}")
    print(f"Derivados a abogado por posible interrupción: {len(filas) - len(decididos)}")
    for x in filas:
        if not x["coincide"] and not x["deriva_a_abogado"]:
            print(f"  No coincide: rol {x['rol']} ({x['tribunal']}): motor {x['motor']}, tribunal {x['tribunal_resolvio']}. {x['razon']}")
    print(f"Escrito en {SALIDA.relative_to(SALIDA.parents[1])}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
