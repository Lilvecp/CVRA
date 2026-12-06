"""Prueba de humo contra el backend desplegado: el recorrido único de la demo, paso a paso.

    make humo URL=https://quita-api.onrender.com KEY=<API_KEY>   (la clave va por entorno, no se imprime)
    make reiniciar-demo URL=... KEY=...      # deja la demo limpia y revisa las cifras del guion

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
        j = r.json()
        return str(j.get("detail", j) if isinstance(j, dict) else j)[:300]  # una lista no tiene .get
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


# Cifras del guion (docs/demo-y-pitch.md): "Usar un ejemplo" → Sí me llaman → Analizar.
EJEMPLO = {"ingreso_mensual_clp": 900_000, "cuotas_mensuales_clp": 520_000, "lo_llaman": True}
GUION = {"carga_pct": 57.8, "protegido": 95_181, "rubi": 78_090, "prescrito": 850_000, "cuota": 15_825}


def _clp(n) -> str:
    return "—" if n is None else "$" + f"{n:,}".replace(",", ".")


def cifras_del_guion(p: dict) -> None:
    """Lo que el juez ve en pantalla. Cualquier diferencia dice cuál cifra y cuánto dio."""
    ops = p.get("opciones", [])
    rubi = next((o for o in ops if o["accion"] == "reclamar_exceso" and "Rubí" in o.get("acreedor", "")), {})
    austral = next((o for o in ops if o["accion"] == "no_pagar_derivar" and "Austral" in o.get("acreedor", "")), {})
    rep = next((o for o in ops if o["accion"] == "repactar"), {})
    malas = [f"{que}: dio {dio}, el guion dice {guion}" for que, dio, guion in (
        ("carga", f"{p.get('semaforo', {}).get('carga_pct')}%", f"{GUION['carga_pct']}%"),
        ("protegido", _clp(p.get("total_protegido_clp")), _clp(GUION["protegido"])),
        ("Tienda Rubí", _clp(rubi.get("ahorro_estimado_clp")), _clp(GUION["rubi"])),
        ("posiblemente prescrito (Banco Austral)", _clp(austral.get("monto_a_revisar_clp")), _clp(GUION["prescrito"])),
        ("prescrito aparte", _clp(p.get("total_posiblemente_prescrito_clp")), _clp(GUION["prescrito"])),
        ("cuota de la repactación", _clp(rep.get("cuota_max_clp")), _clp(GUION["cuota"])),
    ) if dio != guion]
    if malas:
        raise Falla("; ".join(malas))


def reiniciar(url: str, clave: str) -> None:
    """Deja cas_01 (y en Render los 99 casos de prueba de la bandeja, D93) y comprueba que la demo da las
    cifras del guion. No crea casos: el plan del ejemplo se pide sin caso_id (el mismo informe de ejemplo
    que usa el front)."""
    base = url_segura(url)
    con_clave = {"X-Api-Key": clave}
    c = httpx.Client(base_url=base, timeout=httpx.Timeout(30, connect=90), follow_redirects=False)
    pasos = 0

    def paso(titulo: str, f):
        nonlocal pasos
        pasos += 1
        try:
            resultado = f()
        except httpx.HTTPError as e:
            raise Falla(f"[{pasos}] {titulo}: no se pudo conectar: {e}") from e
        except Falla as e:
            raise Falla(f"[{pasos}] {titulo}: {e}") from None
        print(f"  ✓ [{pasos}] {titulo}", flush=True)
        return resultado

    cid = paso("Reiniciar la demo", lambda: esperar(
        c.post("/api/demo/reiniciar", headers=con_clave, timeout=httpx.Timeout(120, connect=90)), 200).json()["caso"]["id"])
    paso(f"El caso de la demo ({cid}) existe", lambda: esperar(c.get(f"/api/casos/{cid}/completo", headers=con_clave), 200))
    simulados = paso("Bandeja del estudio", lambda: sum(
        1 for f in esperar(c.get("/api/estudio/casos", headers=con_clave), 200).json() if f.get("simulado")))
    paso("Plan del ejemplo con las cifras del guion (57,8%, $95.181, Tienda Rubí $78.090, $850.000 aparte)",
         lambda: cifras_del_guion(esperar(c.post("/api/plan", headers=con_clave, json=EJEMPLO), 200).json()))
    bandeja = f"{cid} y {simulados} casos de prueba en la bandeja" if simulados else f"solo {cid}"
    print(f"\nDemo reiniciada en {url}: queda {bandeja}, y las cifras calzan con el guion")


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
