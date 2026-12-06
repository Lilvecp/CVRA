"""Flujo completo por HTTP con el caso simulado de fixtures/ocr_mock.json."""

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture
def client():
    with TestClient(app) as c:
        c.post("/api/demo/reiniciar")
        yield c


def test_demo_sembrado(client):
    r = client.get("/api/casos/cas_01/completo").json()
    assert r["caso"]["estado"] == "analizado"
    assert r["caso"]["plata_defendida_clp"] == 78_090 + 850_000 + 45_000
    reglas = sorted(h["regla"] for h in r["hallazgos"])
    assert reglas == ["R01", "R02", "R03", "R04", "R05"]
    # R-13: nombre de pila, no "Usuario Demo"; es otro caso que el de /empezar y mantiene su cifra
    assert r["caso"]["usuario"]["nombre"] == "Patricia R."
    assert r["caso"]["cobros_de_mas_clp"] == 123_090


def test_flujo_acuerdo_pago_confirmacion(client):
    v = client.post("/api/casos/cas_01/ofertas/validar", json={"deuda_id": "deu_01", "monto_clp": 620_000})
    assert v.json()["ok"] is True

    a = client.post(
        "/api/casos/cas_01/acuerdos",
        json={"deuda_id": "deu_01", "monto_clp": 620_000, "condiciones": ["alzamiento_registro"]},
    )
    assert a.status_code == 201
    acuerdo = a.json()

    p = client.post("/api/casos/cas_01/pagos", json={"acuerdo_id": acuerdo["id"], "beneficiario_rut": "97.000.000-3"})
    assert p.status_code == 201
    pago = p.json()
    assert pago["split"]["acreedor_clp"] == 620_000  # el acreedor recibe lo acordado, completo
    assert pago["split"]["total_clp"] == 620_000 + pago["split"]["honorarios_estudio_clp"]

    c = client.post(f"/api/casos/cas_01/pagos/{pago['id']}/simular-confirmacion")
    assert c.json()["estado"] == "success"
    assert client.get("/api/casos/cas_01").json()["estado"] == "pagado"

    tipos = [e["tipo"] for e in client.get("/api/casos/cas_01/timeline").json()]
    for t in ["caso_creado", "ocr_ok", "regla_disparada", "acuerdo_registrado", "pago_creado", "pago_confirmado"]:
        assert t in tipos


def test_r07_rechaza_acuerdo_sobre_deuda_prescrita(client):
    r = client.post("/api/casos/cas_01/acuerdos", json={"deuda_id": "deu_02", "monto_clp": 100_000})
    assert r.status_code == 422
    assert r.json()["validacion"]["ok"] is False
    assert "guardia_bloqueo" in [e["tipo"] for e in client.get("/api/casos/cas_01/timeline").json()]


def test_r07_rechaza_sobre_techo(client):
    r = client.post("/api/casos/cas_01/acuerdos", json={"deuda_id": "deu_01", "monto_clp": 950_000})
    assert r.status_code == 422


def test_sin_deuda_id_con_varias_negociables_pide_deuda(client):
    r = client.post("/api/casos/cas_01/ofertas/validar", json={"monto_clp": 100_000})
    assert r.status_code == 400 and "deuda_id" in r.json()["detail"]


def test_r08_bloquea_pago_a_tercero(client):
    a = client.post("/api/casos/cas_01/acuerdos", json={"deuda_id": "deu_01", "monto_clp": 600_000}).json()
    r = client.post("/api/casos/cas_01/pagos", json={"acuerdo_id": a["id"], "beneficiario_rut": "15.111.222-6"})
    assert r.status_code == 422


def test_crear_caso_y_cargar_ocr(client):
    c = client.post("/api/casos", json={"usuario": {"rut": "1-9", "telefono": "+56911111111"}}).json()
    deudas = [
        {
            "acreedor": "X",
            "rut_acreedor": "97.000.000-3",
            "tipo": "pagare",
            "monto_capital_clp": 500_000,
            "fecha_vencimiento": "2020-01-01",
        }
    ]
    assert client.post(f"/api/casos/{c['id']}/deudas", json=deudas).status_code == 201
    hs = client.post(f"/api/casos/{c['id']}/diagnostico").json()
    assert [h["regla"] for h in hs] == ["R01"]


def test_404(client):
    assert client.get("/api/casos/cas_99").status_code == 404


def test_deuda_sin_diagnostico_no_se_puede_negociar(client):
    nueva = [{"acreedor": "Z", "rut_acreedor": "96.000.000-5", "tipo": "pagare",
              "monto_capital_clp": 400_000, "fecha_vencimiento": "2020-01-01"}]
    [d] = client.post("/api/casos/cas_01/deudas", json=nueva).json()
    r = client.post("/api/casos/cas_01/acuerdos", json={"deuda_id": d["id"], "monto_clp": 1_000})
    assert r.status_code == 400 and "diagnóstico" in r.json()["detail"]


def test_bandeja_estudio(client):
    [fila] = client.get("/api/estudio/casos").json()
    assert fila["caso_id"] == "cas_01"
    assert fila["posiblemente_prescritas"] == 1
    assert fila["plata_en_juego_clp"] == 1_150_000 + 850_000 + 345_000


def test_evento_de_bloqueo_no_guarda_el_rut_completo(client):
    a = client.post("/api/casos/cas_01/acuerdos", json={"deuda_id": "deu_01", "monto_clp": 600_000}).json()
    client.post("/api/casos/cas_01/pagos", json={"acuerdo_id": a["id"], "beneficiario_rut": "15.111.222-6"})
    texto = client.get("/api/casos/cas_01/timeline").text
    assert "15.111.222" not in texto and "15111222" not in texto


def test_api_key(client, monkeypatch):
    import app.main as m
    monkeypatch.setattr(m, "API_KEY", "secreto")
    assert client.get("/api/salud").status_code == 200
    assert client.get("/api/casos").status_code == 401
    assert client.get("/api/casos", headers={"X-Api-Key": "otro"}).status_code == 401
    assert client.get("/api/casos", headers={"X-Api-Key": "secreto"}).status_code == 200


def test_endpoints_de_demo_apagados_sin_modo_demo(client, monkeypatch):
    import app.main as m
    monkeypatch.setattr(m, "MODO_DEMO", False)
    assert client.post("/api/demo/reiniciar").status_code == 401  # sin API_KEY: cerrado
    monkeypatch.setattr(m, "API_KEY", "secreto")
    h = {"X-Api-Key": "secreto"}
    assert client.post("/api/demo/reiniciar", headers=h).status_code == 404
    assert client.post("/api/casos/cas_01/pagos/pag_01/simular-confirmacion", headers=h).status_code == 404


def test_sin_api_key_fuera_de_modo_demo_no_arranca(monkeypatch):
    import app.main as m
    monkeypatch.setattr(m, "MODO_DEMO", False)
    monkeypatch.setattr(m, "API_KEY", None)
    with pytest.raises(RuntimeError, match="API_KEY"):
        with TestClient(m.app):
            pass


def test_sinteticos_para_la_bandeja(client):
    r = client.post("/api/demo/sinteticos?n=100&semilla=7")
    assert r.status_code == 201
    filas = r.json()
    assert len(filas) == 100 and all(f["simulado"] for f in filas)
    assert sum(f["posiblemente_prescritas"] for f in filas) > 10
    assert sum(f["interrupciones_r01b"] for f in filas) > 0
    assert sum(len(f["plazos_por_vencer"]) for f in filas) > 0
    assert sum(f["intereses_sobre_tmc"] for f in filas) > 0
    # tasas creíbles (D91): ninguna sobre 45% anual, aunque R09 se siga disparando
    tasas = [d["tasa_interes_anual_pct"] for f in filas
             for d in client.get(f"/api/casos/{f['caso_id']}/completo").json()["deudas"] if d["tasa_interes_anual_pct"]]
    assert tasas and max(tasas) <= 45
    # sin RUT reales de personas
    assert all(c["usuario"]["rut"].startswith("SIM-") for c in client.get("/api/casos").json() if c["simulado"])
    # misma semilla, mismos casos
    otra = client.post("/api/demo/sinteticos?n=100&semilla=7").json()
    assert [f["plata_en_juego_clp"] for f in otra] == [f["plata_en_juego_clp"] for f in filas]
    bandeja = client.get("/api/estudio/casos").json()
    assert len(bandeja) == 201 and sum(not f["simulado"] for f in bandeja) == 1


def test_caso_de_la_cuenta_demo_con_tasas_creibles(client, monkeypatch):
    """cas_24 (Camila I.) es el caso de "Entrar con la cuenta demo" (frontend/lib/sesion.ts). D91."""
    monkeypatch.setenv("FECHA_REFERENCIA", "2026-12-06")
    assert client.post("/api/demo/sinteticos?n=99").status_code == 201  # lo mismo que pide el front
    c = client.get("/api/casos/cas_24/completo").json()
    assert c["caso"]["usuario"]["nombre"] == "Camila I. (simulado)"
    assert [(d["acreedor"], d["tasa_interes_anual_pct"]) for d in c["deudas"]] == [("Caja Ejemplo Sur", 32.8), ("Tienda Rubí", 34.2)]
    assert sorted((h["regla"], h["exceso_clp"]) for h in c["hallazgos"]) == [("R09", 127_887), ("R09", 387_132)]
    plan = client.post("/api/plan", json={"caso_id": "cas_24", "ingreso_mensual_clp": 900_000,
                                          "cuotas_mensuales_clp": 520_000, "lo_llaman": True}).json()
    assert plan["total_protegido_clp"] == 676_899
    assert any(o["accion"] == "repactar" and o["acreedor"] == "Caja Ejemplo Sur" for o in plan["opciones"])


def test_render_arranca_con_la_bandeja_llena_sin_duplicar(monkeypatch):
    """D93: en Render (sin disco) cada deploy borra el estado. Al arrancar quedan cas_01 + los 99 simulados
    que pedía el front, con los mismos ids (cas_24 = cuenta demo de persona), y nada se duplica."""
    import app.main as m
    from app.eventos.store import store
    monkeypatch.setattr(m, "SEMBRAR_BANDEJA", True)
    monkeypatch.setenv("FECHA_REFERENCIA", "2026-12-06")

    def simulados(c):
        return sum(f["simulado"] for f in c.get("/api/estudio/casos").json())

    store.reiniciar()  # como un deploy nuevo
    with TestClient(m.app) as c:
        assert len(c.get("/api/estudio/casos").json()) == 100 and simulados(c) == 99
        # el front solo pide los sintéticos si cas_24 da 404 (entrar.tsx, lib/api.ts): ya no
        assert c.get("/api/casos/cas_24/completo").json()["caso"]["usuario"]["nombre"] == "Camila I. (simulado)"
        assert c.get("/api/casos/cas_01/completo").json()["caso"]["usuario"]["nombre"] == "Patricia R."
    with TestClient(m.app) as c:  # otro arranque con el mismo estado: no agrega otros 99
        assert simulados(c) == 99
        # make reiniciar-demo deja lo mismo que un deploy recién hecho
        assert c.post("/api/demo/reiniciar").json()["caso"]["id"] == "cas_01"
        assert simulados(c) == 99 and len(c.get("/api/estudio/casos").json()) == 100
    assert m.sembrar_bandeja_demo() == 0  # idempotente
    store.reiniciar()
    m.sembrar_demo()
    m.agregar_sinteticos(1, 7, "t")  # ya hay simulados (alguien generó a mano): no se tocan
    assert m.sembrar_bandeja_demo() == 0


def test_fuera_de_render_no_se_siembra_la_bandeja(client):
    """Local y tests (D93): reiniciar deja solo cas_01, como antes."""
    bandeja = client.get("/api/estudio/casos").json()
    assert [f["caso_id"] for f in bandeja] == ["cas_01"]


def test_r08_dice_a_quien_si_se_paga(client):
    """El bloqueo de R08 nombra al acreedor correcto y deja el destino enmascarado (D51)."""
    a = client.post("/api/casos/cas_01/acuerdos", json={"deuda_id": "deu_01", "monto_clp": 620_000}).json()
    r = client.post("/api/casos/cas_01/pagos", json={"acuerdo_id": a["id"], "beneficiario_rut": "15.111.222-6"})
    assert r.status_code == 422
    deuda = next(d for d in client.get("/api/casos/cas_01/completo").json()["deudas"] if d["id"] == "deu_01")
    motivo = r.json()["validacion"]["motivos"][0]
    assert "***-6" in motivo and "15.111.222" not in motivo
    assert deuda["acreedor"] in motivo and deuda["rut_acreedor"] in motivo
    ev = [e for e in client.get("/api/casos/cas_01/timeline").json()
          if e["tipo"] == "guardia_bloqueo" and e["payload"].get("regla") == "R08"][-1]["payload"]
    assert ev["beneficiario_rut"] == "***-6" and ev["acuerdo_id"] == a["id"] and ev["deuda_id"] == "deu_01"
    assert (ev["acreedor"], ev["rut_acreedor"]) == (deuda["acreedor"], deuda["rut_acreedor"])


def test_cliente_no_puede_marcar_un_caso_como_simulado(client):
    c = client.post("/api/casos", json={"usuario": {"rut": "1-9", "telefono": "+56911111111"}, "simulado": True}).json()
    assert c["simulado"] is False


def test_persistencia_sobrevive_reinicio(tmp_path, monkeypatch):
    import app.main as m
    from app.eventos.store import store
    db = tmp_path / "defensor.db"
    monkeypatch.setattr(m, "DB_PATH", str(db))
    store.reiniciar()
    with TestClient(m.app) as c:
        a = c.post("/api/casos/cas_01/acuerdos", json={"deuda_id": "deu_01", "monto_clp": 600_000}).json()
        eventos = len(c.get("/api/casos/cas_01/timeline").json())
    store.reiniciar()  # simula que el proceso murió
    with TestClient(m.app) as c:  # no vuelve a sembrar: carga lo guardado
        caso = c.get("/api/casos/cas_01/completo").json()
        assert caso["caso"]["estado"] == "acordado"
        assert [x["id"] for x in caso["acuerdos"]] == [a["id"]]
        assert len(caso["eventos"]) == eventos
        assert c.post("/api/casos", json={"usuario": {"rut": "1-9", "telefono": "+1"}}).json()["id"] == "cas_02"
        # un POST que no cambia nada no reescribe la base
        guardado = db.stat().st_mtime_ns
        assert c.post("/api/casos/cas_99/diagnostico").status_code == 404
        assert db.stat().st_mtime_ns == guardado
        # R07 sigue fallando cerrado tras recargar
        v = c.post("/api/casos/cas_01/ofertas/validar", json={"deuda_id": "deu_01", "monto_clp": 1})
        assert v.status_code == 200


def test_peticiones_concurrentes_no_corrompen_el_estado(tmp_path, monkeypatch):
    import concurrent.futures
    import app.main as m
    from app.eventos.store import store
    db = tmp_path / "c.db"
    monkeypatch.setattr(m, "DB_PATH", str(db))
    store.reiniciar()
    with TestClient(m.app) as c:
        def crear(i):
            return c.post("/api/casos", json={"usuario": {"rut": "1-9", "telefono": str(i)}}).status_code
        def leer(_):
            return c.get("/api/estudio/casos").status_code
        with concurrent.futures.ThreadPoolExecutor(16) as ex:
            codigos = list(ex.map(lambda i: crear(i) if i % 2 else leer(i), range(200)))
        assert set(codigos) <= {200, 201}
        assert len(c.get("/api/casos").json()) == 1 + 100
    assert oct(db.stat().st_mode & 0o777) == "0o600"


def test_salud_responde_a_head_para_los_monitores():
    from fastapi.testclient import TestClient
    from app.main import app
    with TestClient(app) as c:
        assert c.head("/api/salud").status_code == 200


def test_plata_defendida_desglosada_en_caso_y_bandeja(client):
    """D89: el front muestra las dos partes sin sumarlas; el total sigue siendo la suma."""
    caso = client.get("/api/casos/cas_01/completo").json()["caso"]
    assert caso["cobros_de_mas_clp"] == 78_090 + 45_000
    assert caso["posiblemente_prescrito_clp"] == 850_000
    assert caso["plata_defendida_clp"] == caso["cobros_de_mas_clp"] + caso["posiblemente_prescrito_clp"]
    fila = next(f for f in client.get("/api/estudio/casos").json() if f["caso_id"] == "cas_01")
    assert (fila["cobros_de_mas_clp"], fila["posiblemente_prescrito_clp"]) == (123_090, 850_000)


def test_metricas_tecnicas_publican_el_alcance(client):
    r = client.get("/api/metricas/tecnicas")
    assert r.status_code == 200
    m = r.json()
    assert m["tests_backend"] > 0
    assert m["reglas"] == len(set(m["ids_reglas"]))
    assert {"R01", "R01b", "R13"} <= set(m["ids_reglas"])
    assert m["normas_citadas"] == len(set(m["normas"]))
    assert {"Ley 19.496", "Código Civil"} <= set(m["normas"])
    assert "Política interna" not in m["normas"]


def test_contador_detector_cuenta_revisiones_completas_y_sobrevive_reinicio_demo(client):
    ruta = "/api/guardia/estadisticas"
    antes = client.get(ruta)
    assert antes.status_code == 200
    textos = ["Hola", "Te borramos de DICOM en 48 horas", "Llamaremos a tu empleador"]
    for texto in textos:
        assert client.post("/api/guardia/revisar", json={"texto": texto}).status_code == 200
    assert client.post("/api/guardia/revisar", json={}).status_code == 422
    assert client.post("/api/demo/reiniciar").status_code == 200
    base = antes.json()
    assert client.get(ruta).json() == {
        "revisiones": base["revisiones"] + 3,
        "chanta_o_ilegal": base["chanta_o_ilegal"] + 2,
    }


def test_arranque_demo_con_estado_vacio_y_segundo_arranque(tmp_path, monkeypatch):
    from app import main
    from app.eventos.persistencia import Persistencia
    from app.eventos.store import Store

    ruta = tmp_path / "demo.db"
    db = Persistencia(ruta)
    vacio = Store()
    vacio.nuevo_id("cas")  # contador que dejó un caso ya borrado
    db.guardar(vacio)
    db.cerrar()
    monkeypatch.setattr(main, "DB_PATH", str(ruta))
    monkeypatch.setattr(main, "store", Store())
    for _ in range(2):
        with TestClient(main.app) as c:
            casos = c.get("/api/casos").json()
            assert [caso["id"] for caso in casos] == ["cas_01"]
            assert casos[0]["estado"] == "analizado"
