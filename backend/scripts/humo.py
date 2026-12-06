"""Prueba de humo contra el backend desplegado: el recorrido único de la demo, paso a paso.

    make humo URL=https://quita-api.onrender.com KEY=<API_KEY>   (la clave va por entorno, no se imprime)
    make reiniciar-demo URL=... KEY=...      # deja la demo limpia antes de cada mesa

Crea un caso nuevo con el informe de ejemplo (no toca cas_01 ni los casos de otros) y recorre:
salud → clave exigida → informe → plan con semáforo → propuesta de repactación → acuerdo (R07) →
pago al acreedor (R08) → pago confirmado (simulado) → detector público. Si un paso falla, dice cuál,
con el código y el detalle, y sale con 1. El primer pedido puede tardar ~1 min si Render lo despertó.
"""
from __future__ import annotations

import argparse
import os
import sys
import time
from urllib.parse import urlsplit

import httpx

PDF_EJEMPLO = b"%PDF-1.4\n% ejemplo Quita\n"  # el mismo del front: el backend lo reconoce (D72)
MENSAJE_CHANTA = "Te borramos de DICOM en 48 horas por $150.000, paga hoy a esta cuenta"


class Falla(Exception):
    pass


def _detalle(r: httpx.Response) -> str:
    try:
        return str(r.json().get("detail", r.json()))[:300]
    except ValueError:
        return r.text[:300]


def esperar(r: httpx.Response, codigo: int | tuple[int, ...]) -> httpx.Response:
    codigos = (codigo,) if isinstance(codigo, int) else codigo
    if r.status_code not in codigos:
        raise Falla(f"{r.request.method} {r.request.url.path} respondió {r.status_code} (esperaba {codigo}): {_detalle(r)}")
    return r


def url_segura(url: str) -> str:
    """La clave solo viaja cifrada: https, o http a este mismo computador."""
    partes = urlsplit(url)
    if partes.scheme == "https" or (partes.scheme == "http" and partes.hostname in ("localhost", "127.0.0.1")):
        return url.rstrip("/")
    raise Falla(f"la URL tiene que empezar con https:// (o http://localhost): {url}")


def humo(url: str, clave: str) -> None:
    con_clave = {"X-Api-Key": clave}
    c = httpx.Client(base_url=url_segura(url), timeout=httpx.Timeout(30, connect=90), follow_redirects=False)
    pasos = 0

    def paso(titulo: str, f):
        nonlocal pasos
        pasos += 1
        inicio = time.monotonic()
        try:
            resultado = f()
        except httpx.HTTPError as e:
            raise Falla(f"no se pudo conectar: {e}") from e
        except Falla as e:
            raise Falla(f"[{pasos}] {titulo}: {e}") from None
        print(f"  ✓ [{pasos}] {titulo} ({time.monotonic() - inicio:.1f} s)", flush=True)
        return resultado

    paso("Salud", lambda: esperar(c.get("/api/salud", timeout=120), 200))
    paso("La API exige la clave", lambda: esperar(c.get("/api/casos"), 401))
    caso = paso("Informe de ejemplo + DICOM → caso diagnosticado", lambda: esperar(c.post(
        "/api/casos/desde-ocr", headers=con_clave, data={"nombre": "Humo"},
        files=[("informe", ("informe_cmf.pdf", PDF_EJEMPLO, "application/pdf")),
               ("dicom", ("dicom.pdf", PDF_EJEMPLO, "application/pdf"))]), 201).json())
    cid = caso["id"]

    def plan():
        p = esperar(c.post("/api/plan", headers=con_clave, json={
            "caso_id": cid, "ingreso_mensual_clp": 900_000, "cuotas_mensuales_clp": 400_000, "lo_llaman": True}), 200).json()
        rep = next((o for o in p["opciones"] if o["accion"] == "repactar" and o.get("cuota_max_clp")), None)
        if not p.get("semaforo") or rep is None:
            raise Falla(f"el plan no trae semáforo u opción repactar con cuota máxima: {p.get('resumen', '')[:200]}")
        return rep

    rep = paso("Plan con semáforo y opción repactar", plan)
    prop = paso("Propuesta de repactación (R07)", lambda: esperar(c.post(
        f"/api/casos/{cid}/propuesta-repactacion", headers=con_clave,
        json={"deuda_id": rep["deuda_id"], "cuota_max_clp": rep["cuota_max_clp"]}), 201).json()["propuesta"])
    completo = paso("Caso completo", lambda: esperar(c.get(f"/api/casos/{cid}/completo", headers=con_clave), 200).json())
    deuda = next(d for d in completo["deudas"] if d["id"] == rep["deuda_id"])
    acuerdo = paso("Acuerdo validado por el motor", lambda: esperar(c.post(
        f"/api/casos/{cid}/acuerdos", headers=con_clave,
        json={"deuda_id": deuda["id"], "monto_clp": prop["monto_clp"], "cuotas": prop["cuotas"]}), 201).json())
    pago = paso("Pago al acreedor del informe (R08)", lambda: esperar(c.post(
        f"/api/casos/{cid}/pagos", headers=con_clave,
        json={"acuerdo_id": acuerdo["id"], "beneficiario_rut": deuda["rut_acreedor"]}), 201).json())

    def confirmar():
        p = esperar(c.post(f"/api/casos/{cid}/pagos/{pago['id']}/simular-confirmacion", headers=con_clave), 200).json()
        if p["estado"] != "success":
            raise Falla(f"el pago quedó {p['estado']}")

    paso("Pago confirmado (simulado)", confirmar)
    paso("Página del detector, sin clave", lambda: esperar(c.get("/detector"), 200))

    def detector():
        r = esperar(c.post("/api/guardia/revisar", json={"texto": MENSAJE_CHANTA}), 200).json()
        if not r.get("posible_chanta"):
            raise Falla("el detector no marcó el mensaje chanta")

    paso("Detector marca un mensaje chanta, sin clave", detector)
    print(f"\nOK: {pasos} pasos en {url} (caso de prueba {cid}; se borra solo a las 24 h)")


def reiniciar(url: str, clave: str) -> None:
    r = httpx.post(url_segura(url) + "/api/demo/reiniciar", headers={"X-Api-Key": clave},
                   timeout=httpx.Timeout(30, connect=90), follow_redirects=False)
    esperar(r, 200)
    print(f"Demo reiniciada en {url}: queda solo {r.json()['caso']['id']}")


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("url")
    p.add_argument("--reiniciar", action="store_true", help="solo reiniciar la demo")
    a = p.parse_args()
    clave = os.environ.get("QUITA_API_KEY", "")  # por entorno, no como argumento: no queda en pantalla ni en `ps`
    if not clave:
        p.error("falta la clave: QUITA_API_KEY=<API_KEY> python scripts/humo.py URL (o make humo URL=... KEY=...)")
    try:
        (reiniciar if a.reiniciar else humo)(a.url, clave)
    except Falla as e:
        print(f"\nFALLÓ {e}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
