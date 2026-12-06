"""Auditoría "cero cifras inventadas" (D79): pasa casos sintéticos por el agente y cuenta tres errores.

    make auditoria            # 100 casos sintéticos + cas_01
    make auditoria N=300

Para cada caso genera los documentos (reclamo, carta, demanda) y el plan con su explicación, y revisa
todo el texto que vería una persona o un tercero:

1. Cifras: cada monto en pesos ($) tiene que salir del motor o del caso (montos de deudas, hallazgos,
   plan y sumas directas de esos montos). Una cifra que no está ahí, es inventada.
2. Normas: cada "Ley N, art. M" o "art. M del Código Civil" tiene que estar entre las que Quita respalda
   (reglas.yaml y el plan; las mismas que el botón "¿Por qué?" trae desde Croma, D76).
3. "prescrita" siempre con "posiblemente" antes (D37).

Usa las claves de backend/.env si están: con MISTRAL_API_KEY la redacción la hace el modelo (lo que más
importa auditar) y con CROMA_API_KEY las citas son reales (con la caché en disco de Andy). Sin claves
audita el texto determinista. Imprime una línea para el pitch y sale con 1 si encuentra algo.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
import warnings
from pathlib import Path

os.environ["MODO_DEMO"] = "1"
os.environ.pop("API_KEY", None)
# Solo memoria: aunque backend/.env traiga DB_PATH, la auditoría (que reinicia y crea 100 casos) no toca la base.
# load_dotenv no pisa variables ya definidas, así que la cadena vacía gana.
os.environ["DB_PATH"] = ""
os.environ.setdefault("FECHA_REFERENCIA", "2026-12-06")
warnings.filterwarnings("ignore")
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fastapi.testclient import TestClient  # noqa: E402

from app import limites  # noqa: E402
from app.config import env, modo_demo  # noqa: E402
from app.main import app  # noqa: E402
from app.plan.por_que import PERMITIDAS, clave  # noqa: E402

PESOS = re.compile(r"\$\s?(\d{1,3}(?:\.\d{3})+|\d+)(?![\d.,]*\s*%)")
LEY = re.compile(r"Ley\s+(?:N[°º]\s*)?(\d{1,2}\.?\d{3})(?:\s*,?\s*(?:art[íi]culos?|arts?\.)\s*(\d+))?", re.I)
ART_CC = re.compile(r"art(?:[íi]culo|\.)\s*(\d+)\s+del\s+C[óo]digo\s+Civil", re.I)
CC_ART = re.compile(r"C[óo]digo\s+Civil\s*,?\s*(?:art[íi]culos?|arts?\.)\s*(\d+)", re.I)
PRESCRITA = re.compile(r"\bprescrit[ao]s?\b", re.I)
# Leyes que se nombran sin artículo como contexto (la Ley 21.320 modificó el art. 37 de la 19.496).
LEYES_DE_CONTEXTO = {"ley21320"}


def texto_plano(html: str) -> str:
    t = re.sub(r"<(style|script)\b.*?</\1>", " ", html, flags=re.S | re.I)
    t = re.sub(r"<[^>]+>", " ", t)
    return re.sub(r"\s+", " ", t).replace("&nbsp;", " ")


def numeros(obj, salida: set[int]) -> set[int]:
    """Todos los enteros de un JSON, y los montos que aparecen dentro de sus textos."""
    if isinstance(obj, bool):
        return salida
    if isinstance(obj, (int, float)) and obj == int(obj):
        salida.add(int(obj))
    elif isinstance(obj, str):
        salida.update(int(m.replace(".", "")) for m in PESOS.findall(obj))
    elif isinstance(obj, dict):
        for v in obj.values():
            numeros(v, salida)
    elif isinstance(obj, list):
        for v in obj:
            numeros(v, salida)
    return salida


def permitidos(completo: dict, plan: dict) -> set[int]:
    base = numeros(completo, set()) | numeros(plan, set())
    for d in completo["deudas"]:
        # Sumas directas que los documentos muestran: lo que se cobra en total.
        base.add(d["monto_capital_clp"] + d["gastos_cobranza_cobrados_clp"])
        base.add(d["monto_capital_clp"] + d["gastos_cobranza_cobrados_clp"] + (d.get("intereses_cobrados_clp") or 0))
    return base


def normas_sin_respaldo(texto: str) -> list[str]:
    malas = []
    for m in LEY.finditer(texto):
        ley, art = m.group(1), m.group(2)
        nombre = f"Ley {ley}"
        k_ley = clave(nombre, "0")[0]
        if art:
            if clave(nombre, art) not in PERMITIDAS:
                malas.append(f"{nombre}, art. {art}")
        elif k_ley not in LEYES_DE_CONTEXTO and not any(k[0] == k_ley for k in PERMITIDAS):
            malas.append(nombre)
    for m in list(ART_CC.finditer(texto)) + list(CC_ART.finditer(texto)):
        if clave("Código Civil", m.group(1)) not in PERMITIDAS:
            malas.append(f"Código Civil, art. {m.group(1)}")
    return malas


# "prescrita" con duda (D37: nunca afirmarla). Y en la demanda, el petitorio "Que se encuentra prescrita
# la acción…" es la petición al juez, que es quien la declara (art. 2493 CC): eso no es afirmarla.
CON_DUDA = re.compile(r"(posiblemente|puede estar|pueden estar|podr[íi]a estar|podr[íi]an estar)\s*$", re.I)


def prescritas_sin_posiblemente(texto: str, origen: str = "") -> list[str]:
    # Lo que va entre «…» es cita textual de una ley o un fallo (Croma): palabras del tribunal, no de Quita.
    texto = re.sub(r"«[^»]*»", "«»", texto)
    malas = []
    for m in PRESCRITA.finditer(texto):
        antes = texto[max(0, m.start() - 20): m.start()]
        if CON_DUDA.search(antes):
            continue
        if origen == "demanda_prescripcion" and re.search(r"Que se encuentra\s*$", antes):
            continue
        malas.append(texto[max(0, m.start() - 40): m.end() + 10])
    return malas


def auditar(n: int, mostrar: int = 5) -> int:
    errores = {"cifras": [], "normas": [], "prescrita": []}
    textos = casos = 0
    with TestClient(app) as c:
        c.post("/api/demo/reiniciar")
        ids = ["cas_01"] + [f["caso_id"] for f in c.post(f"/api/demo/sinteticos?n={n}").json()]
        for cid in ids:
            for lim in limites.TODOS:  # la auditoría corre en proceso: los topes de internet no aplican
                lim.reiniciar()
            completo = c.get(f"/api/casos/{cid}/completo").json()
            plan = c.post("/api/plan", json={"caso_id": cid, "ingreso_mensual_clp": 900_000,
                                             "cuotas_mensuales_clp": 400_000, "lo_llaman": True,
                                             "explicar": True}).json()
            fuentes = [("plan", plan.get("resumen", "")), ("plan", plan.get("explicacion", ""))]
            fuentes += [("plan", f"{o['titulo']}. {o['detalle']}") for o in plan["opciones"] + plan["no_hacer"]]
            docs = c.post(f"/api/casos/{cid}/documentos").json()
            fuentes += [(d["tipo"], texto_plano(c.get(f"/api/casos/{cid}/documentos/{d['id']}").text)) for d in docs]
            alertas = c.get(f"/api/casos/{cid}/alertas").json()["alertas"]  # D83
            fuentes += [("alertas", f"{a['titulo']}. {a['texto']}") for a in alertas]
            validos = permitidos(completo, plan)
            casos += 1
            for origen, t in fuentes:
                textos += 1
                for monto in {int(m.replace(".", "")) for m in PESOS.findall(t)} - validos:
                    errores["cifras"].append(f"{cid} · {origen}: ${monto:,}".replace(",", "."))
                errores["normas"] += [f"{cid} · {origen}: {x}" for x in normas_sin_respaldo(t)]
                errores["prescrita"] += [f"{cid} · {origen}: …{x}…" for x in prescritas_sin_posiblemente(t, origen)]

    redaccion = "Mistral" if not modo_demo("MISTRAL_API_KEY") else "determinista (sin MISTRAL_API_KEY)"
    citas = "Croma" if not modo_demo("CROMA_API_KEY") else "demo (sin CROMA_API_KEY)"
    total = sum(len(v) for v in errores.values())
    print(f"Auditoría: {casos} casos, {textos} textos revisados · redacción {redaccion} · citas {citas}")
    for nombre, lista in errores.items():
        print(f"  {nombre}: {len(lista)}")
        for x in lista[:mostrar]:
            print(f"    - {x}")
    print(f"\nPara el pitch: \"{casos} casos, {len(errores['cifras'])} cifras inventadas, "
          f"{len(errores['normas'])} normas sin respaldo, {len(errores['prescrita'])} 'prescrita' sin 'posiblemente'\"")
    resumen = {k: len(v) for k, v in errores.items()} | {"casos": casos, "textos": textos,
                                                          "redaccion": redaccion, "citas": citas}
    print(json.dumps(resumen, ensure_ascii=False))
    return total


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("-n", type=int, default=100, help="casos sintéticos (máximo 499)")
    p.add_argument("--mostrar", type=int, default=5, help="ejemplos por tipo de error")
    a = p.parse_args()
    sys.exit(1 if auditar(min(a.n, 499), a.mostrar) else 0)


if __name__ == "__main__":
    main()
