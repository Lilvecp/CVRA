"""Recorre el caso completo sin claves ni servicios externos (make demo).

Usa la API en proceso con los fixtures: caso simulado, diagnóstico, bloqueos R07 y R08,
acuerdo, pago (Payku simulado), línea de tiempo y la bandeja con 100 casos sintéticos.
"""

import os
import sys
import warnings

os.environ["MODO_DEMO"] = "1"
os.environ.pop("API_KEY", None)
warnings.filterwarnings("ignore")
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402
from app.reglas.motor import clp  # noqa: E402


def paso(n: int, titulo: str) -> None:
    print(f"\n[{n}] {titulo}")


def main() -> None:
    with TestClient(app) as c:
        c.post("/api/demo/reiniciar")
        caso = c.get("/api/casos/cas_01/completo").json()

        paso(1, "Caso simulado cargado desde fixtures/ocr_mock.json")
        for d in caso["deudas"]:
            print(f"    {d['id']}  {d['tipo']:<16} {d['acreedor']:<20} capital ${clp(d['monto_capital_clp'])}")

        paso(2, "Diagnóstico del motor de reglas")
        for h in caso["hallazgos"]:
            print(f"    {h['regla']:<4} {h['deuda_id']}  {h['articulo']['norma']} art. {h['articulo']['art']}")
            print(f"         {h['texto']}")
        print(f"    Plata defendida: ${clp(caso['caso']['plata_defendida_clp'])}")

        paso(3, "R07: intentar un acuerdo sobre la deuda posiblemente prescrita")
        r = c.post("/api/casos/cas_01/acuerdos", json={"deuda_id": "deu_02", "monto_clp": 100_000})
        print(f"    {r.status_code} bloqueado: {r.json()['validacion']['motivos'][0]}")

        paso(4, "R07: oferta sobre el techo")
        r = c.post("/api/casos/cas_01/ofertas/validar", json={"deuda_id": "deu_01", "monto_clp": 950_000}).json()
        print(f"    ok={r['ok']}  {r['motivos'][0]}")

        paso(5, "Acuerdo válido sobre la deuda exigible")
        acuerdo = c.post(
            "/api/casos/cas_01/acuerdos",
            json={"deuda_id": "deu_01", "monto_clp": 620_000, "condiciones": ["alzamiento_registro"]},
        ).json()
        print(f"    {acuerdo['id']}  ${clp(acuerdo['monto_clp'])}  techo ${clp(acuerdo['validacion']['techo_clp'])}")

        paso(6, "R08: un supuesto cobrador pide pagar a otra cuenta")
        r = c.post("/api/casos/cas_01/pagos", json={"acuerdo_id": acuerdo["id"], "beneficiario_rut": "15.111.222-6"})
        print(f"    {r.status_code} bloqueado: {r.json()['validacion']['motivos'][0]}")

        paso(7, "Pago al acreedor del informe CMF (Payku simulado)")
        pago = c.post("/api/casos/cas_01/pagos", json={"acuerdo_id": acuerdo["id"], "beneficiario_rut": "97.000.000-3"}).json()
        s = pago["split"]
        print(f"    {pago['id']}  acreedor ${clp(s['acreedor_clp'])} + honorarios ${clp(s['honorarios_estudio_clp'])}")
        pago = c.post(f"/api/casos/cas_01/pagos/{pago['id']}/simular-confirmacion").json()
        print(f"    estado: {pago['estado']}  caso: {c.get('/api/casos/cas_01').json()['estado']}")

        paso(8, "Línea de tiempo")
        for e in c.get("/api/casos/cas_01/timeline").json():
            print(f"    {e['id']}  {e['tipo']:<20} {e['actor']}")

        paso(9, "Bandeja del estudio con 100 casos SIMULADOS")
        filas = c.post("/api/demo/sinteticos?n=100").json()
        print(f"    posiblemente prescritas: {sum(f['posiblemente_prescritas'] for f in filas)}")
        print(f"    interrupciones (R01b):   {sum(f['interrupciones_r01b'] for f in filas)}")
        print(f"    intereses sobre la TMC:  {sum(f['intereses_sobre_tmc'] for f in filas)}")
        print(f"    plazos por vencer (90d): {sum(len(f['plazos_por_vencer']) for f in filas)}")
        print(f"    plata en juego:          ${clp(sum(f['plata_en_juego_clp'] for f in filas))}")
        print(f"    plata defendida:         ${clp(sum(f['plata_defendida_clp'] for f in filas))}")
        print("\nDemo completo sin claves.")


if __name__ == "__main__":
    main()
