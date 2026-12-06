"""Historial de WhatsApp con el cobrador (fixtures/whatsapp_cobrador.txt) -> contactos, R04 y R05.

Cifras del fixture (sep-nov 2026, Cobranzas Rápidas SpA por Tienda Rubí, persona "Camila"), contadas a mano:
- 46 mensajes: 1 aviso del sistema, 8 de Camila y 37 del cobrador.
- 35 gestiones del cobrador: dos ráfagas (06/09 11:00+11:01 y 15/09 10:00+10:02, con texto multilínea)
  cuentan como una gestión cada una.
- R05, 15 fuera de horario (lunes a sábado 08:00-20:00, sin feriados; el fixture no usa días feriados):
  10 de noche (04/09 21:30, 09/09 23:10, 17/09 21:45, 23/09 22:15, 02/10 20:30, 07/10 21:30, 16/10 23:10,
  27/10 21:30, 11/11 23:10, 13/11 21:30), 1 antes de las 08:00 (24/09 07:30) y 4 en domingo
  (06/09, 27/09, 18/10, 15/11).
- R04, 8 hallazgos: 7 semanas con más de 2 gestiones por mensaje (31/08: 5, 07/09: 4, 21/09: 4, 28/09: 3,
  12/10: 4, 26/10: 3, 09/11: 4) y 1 lapso de menos de 2 días (06/10 y 07/10).
- dias_sobre_frecuencia = 25 (días con gestión dentro de esas semanas o de ese lapso).
"""
import re
from collections import Counter
from pathlib import Path

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.ocr import whatsapp
from app.ocr.router import router

FIXTURE = Path(__file__).resolve().parents[1] / "fixtures" / "whatsapp_cobrador.txt"
TEXTO = FIXTURE.read_text(encoding="utf-8")

app = FastAPI()
app.include_router(router)
cliente = TestClient(app)


def test_parsea_fixture_y_separa_origenes():
    ms = whatsapp.parsear(TEXTO)
    assert Counter(m.origen for m in ms) == {"cobrador": 37, "persona": 8, "sistema": 1}
    assert {m.autor for m in ms if m.origen == "cobrador"} == {"Cobranzas Rápidas SpA"}
    assert {m.autor for m in ms if m.origen == "persona"} == {"Camila"}


def test_contactos_formato_y_rafagas():
    cs = whatsapp.contactos(whatsapp.parsear(TEXTO), "deu_02")
    assert len(cs) == 35
    assert all(c.medio == "whatsapp" and c.deuda_id == "deu_02" and not c.reconoce_deuda for c in cs)
    c = next(c for c in cs if c.fecha == "2026-09-15")
    assert c.hora == "10:00" and "- Pie inmediato\n- Cuotas mensuales" in c.texto
    amenaza = [c for c in cs if "llamar a su jefe" in c.texto]
    assert [(c.fecha, c.hora) for c in amenaza] == [("2026-09-23", "22:15"), ("2026-10-28", "18:40")]


def test_resumen_y_hallazgos_cuentan_exacto():
    r = whatsapp.analizar(TEXTO, deuda_id="deu_02", acreedor="Tienda Rubí", usar_inkling=False)
    assert r["resumen"] == {"total": 35, "fuera_de_horario": 15, "dias_sobre_frecuencia": 25}
    assert Counter(h["regla"] for h in r["hallazgos"]) == {"R05": 15, "R04": 8}
    textos = [h["texto"] for h in r["hallazgos"]]
    # Fechas en formato chileno (D93); el año solo aparece si no es el actual.
    assert any(re.fullmatch(r"Hubo 5 gestiones por mensajes o correo en la semana del 31 ago( 2026)?; "
                            r"la ley permite 2 por semana\.", t) for t in textos)
    assert any(re.search(r"miércoles 9 sept( 2026)? a las 23:10", t) for t in textos)
    assert all(h["deuda_id"] == "deu_02" for h in r["hallazgos"])


def test_nombre_cobrador_explicito():
    ms = whatsapp.parsear(TEXTO, nombre_cobrador="cobranzas rapidas")
    assert sum(m.origen == "cobrador" for m in ms) == 37


def test_formato_ios_segundos_y_multilinea():
    ios = (
        "‎[05/10/26, 21:45:12] Recupera Sur Ltda: Señora, su deuda sigue impaga.\n"
        "Responda hoy.\n"
        "[05/10/26, 21:46:03] Recupera Sur Ltda: <Multimedia omitido>\n"
        "[06/10/26, 9:02:00] Camila: Recibido\n"
        "[11/10/26, 10:00:00] Recupera Sur Ltda: Domingo de recordatorio.\n"
    )
    ms = whatsapp.parsear(ios)
    assert [(m.fecha, m.hora, m.origen) for m in ms] == [
        ("2026-10-05", "21:45", "cobrador"), ("2026-10-05", "21:46", "cobrador"),
        ("2026-10-06", "09:02", "persona"), ("2026-10-11", "10:00", "cobrador")]
    assert ms[0].texto == "Señora, su deuda sigue impaga.\nResponda hoy."
    cs = whatsapp.contactos(ms)
    assert len(cs) == 2 and whatsapp.resumen(cs)["fuera_de_horario"] == 2


def test_formato_am_pm():
    ms = whatsapp.parsear("3/11/26, 9:15 p. m. - Cobranzas Norte SpA: Hola\n")
    assert (ms[0].fecha, ms[0].hora) == ("2026-11-03", "21:15")


def test_archivo_vacio():
    assert whatsapp.parsear("") == []
    assert whatsapp.analizar("", usar_inkling=False)["resumen"] == {
        "total": 0, "fuera_de_horario": 0, "dias_sobre_frecuencia": 0}
    r = cliente.post("/api/ocr/whatsapp", files={"archivo": ("chat.txt", b"", "text/plain")})
    assert r.status_code == 422


def test_endpoint_fixture():
    r = cliente.post("/api/ocr/whatsapp", files={"archivo": ("chat.txt", TEXTO.encode(), "text/plain")},
                     data={"deuda_id": "deu_02", "acreedor": "Tienda Rubí"})
    assert r.status_code == 200
    j = r.json()
    assert j["resumen"] == {"total": 35, "fuera_de_horario": 15, "dias_sobre_frecuencia": 25}
    assert len(j["contactos"]) == 35 and j["contactos"][0]["medio"] == "whatsapp"
    assert Counter(h["regla"] for h in j["hallazgos"]) == {"R05": 15, "R04": 8}


def test_endpoint_rechaza_grande_y_no_txt():
    grande = b"x" * (whatsapp.MAX_BYTES + 1)
    assert cliente.post("/api/ocr/whatsapp", files={"archivo": ("chat.txt", grande, "text/plain")}).status_code == 413
    assert cliente.post("/api/ocr/whatsapp", files={"archivo": ("chat.pdf", b"%PDF", "application/pdf")}).status_code == 415
