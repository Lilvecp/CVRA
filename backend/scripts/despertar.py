"""Mantiene despierto el backend de Render (plan gratis: se duerme y la primera carga tarda ~1 min).

    make despertar URL=https://quita-api-7ier.onrender.com          # GET /api/salud cada 10 min
    make despertar URL=... CADA=60                                  # cada 60 s

Muestra hora, código y latencia de cada ping. Si uno falla, lo avisa y sigue: solo para con Ctrl+C.
No necesita clave: /api/salud es pública. Dejarlo corriendo en una terminal desde las 13:15.
"""
from __future__ import annotations

import argparse
import sys
import time
from datetime import datetime
from urllib.parse import urlsplit

import httpx

FALLAS_PARA_ALARMA = 2  # dos pings seguidos fallidos: avisar fuerte (ver docs/checklist-mesas.md)


def base(url: str) -> str:
    partes = urlsplit(url)
    if partes.scheme not in ("http", "https") or not partes.hostname:
        raise SystemExit(f"URL inválida (tiene que empezar con https://): {url}")
    return url.rstrip("/")


def ping(c: httpx.Client, url: str) -> bool:
    hora = datetime.now().strftime("%H:%M:%S")
    inicio = time.monotonic()
    try:
        r = c.get(url + "/api/salud")
        ms = (time.monotonic() - inicio) * 1000
        ok = r.status_code == 200
        lento = "  (lento: se estaba durmiendo)" if ms > 10_000 else ""
        print(f"{hora}  {r.status_code}  {ms:7.0f} ms  {'ok' if ok else 'FALLA'}{lento}", flush=True)
        return ok
    except httpx.HTTPError as e:
        ms = (time.monotonic() - inicio) * 1000
        print(f"{hora}  ---  {ms:7.0f} ms  FALLA: {type(e).__name__}: {str(e)[:120]}", flush=True)
        return False


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("url")
    p.add_argument("--cada", type=int, default=600, help="segundos entre pings (por defecto 600 = 10 min)")
    p.add_argument("--veces", type=int, default=0, help="parar después de N pings (0 = hasta Ctrl+C)")
    a = p.parse_args()
    if a.cada < 1:
        p.error("--cada tiene que ser al menos 1 segundo")
    url = base(a.url)
    print(f"Despertando {url}/api/salud cada {a.cada} s. Ctrl+C para parar.", flush=True)
    seguidas = 0
    n = 0
    # El primer ping puede tardar ~1 min si Render estaba dormido: timeout holgado.
    with httpx.Client(timeout=httpx.Timeout(120, connect=90), follow_redirects=True) as c:
        try:
            while True:
                n += 1
                seguidas = 0 if ping(c, url) else seguidas + 1
                if seguidas >= FALLAS_PARA_ALARMA:
                    print(f"  ¡OJO! {seguidas} pings seguidos fallaron. Abre la URL en el navegador; si no responde, "
                          "plan B: docs/plan-b-sin-red.md", file=sys.stderr, flush=True)
                if a.veces and n >= a.veces:
                    break
                time.sleep(a.cada)
        except KeyboardInterrupt:
            print("\nListo, dejé de despertar.", flush=True)


if __name__ == "__main__":
    main()
