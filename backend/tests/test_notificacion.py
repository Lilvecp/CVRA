"""Notificación de demanda: lectura (mock y Mistral simulado, sin red), plazo determinista y endpoint.

Cuenta a mano del fixture: notificado el jueves 03-12-2026 en juicio ejecutivo. Plazo de 4 días hábiles
desde el día siguiente: vie 4 (1), sáb 5 (2), dom 6 no, lun 7 (3), mar 8 feriado no, mié 9 (4) → 2026-12-09.
"""
import json
from datetime import date

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.ocr import demanda
from app.ocr.esquema import NotificacionDemanda
from app.ocr.router import router

app = FastAPI()
app.include_router(router)
cliente = TestClient(app)

PDF = b"%PDF-1.4\n% notificacion\n"
JPG = b"\xff\xd8\xff\xe0" + b"0" * 64
FERIADOS = frozenset({date(2026, 12, 8), date(2026, 12, 25)})


def _notif(**kw) -> NotificacionDemanda:
    base = dict(tribunal="1° Juzgado Civil de Santiago", rol="C-4821-2026", fecha_notificacion="2026-12-03",
                tipo_juicio="ejecutivo", demandante="Banco Ficticio S.A.")
    return NotificacionDemanda(**{**base, **kw})


# --- Días hábiles y plazo -----------------------------------------------------------------------

def test_plazo_ejecutivo_salta_domingo_y_feriado():
    assert demanda.sumar_habiles(date(2026, 12, 3), 4, FERIADOS) == date(2026, 12, 9)


def test_plazo_sin_feriados_cuenta_el_martes():
    assert demanda.sumar_habiles(date(2026, 12, 3), 4, frozenset()) == date(2026, 12, 8)


def test_plazo_que_cruza_navidad():
    # mar 22 → mié 23 (1), jue 24 (2), vie 25 feriado, sáb 26 (3), dom 27 no, lun 28 (4)
    assert demanda.sumar_habiles(date(2026, 12, 22), 4, FERIADOS) == date(2026, 12, 28)


def test_feriados_de_config_si_existe():
    if not demanda.RUTA_FERIADOS.exists():
        pytest.skip("sin backend/config/feriados.json")
    assert date(2026, 12, 8) in demanda.feriados()


def test_calcular_plazos_y_dias_restantes():
    p = demanda.calcular_plazos(_notif(), hoy=date(2026, 12, 6), libres=FERIADOS)[0]
    assert p["calculado"] and p["hasta"] == "2026-12-09" and p["dias_habiles"] == 4
    assert p["hasta_texto"] == "miércoles 9 de diciembre de 2026"
    assert p["dias_habiles_restantes"] == 2  # dom 6 no, lun 7, mar 8 feriado no, mié 9
    assert p["vencido"] is False
    assert p["norma"] is None  # Croma no trae el CPC: sin artículo


def test_requerimiento_aparte_manda_sobre_la_notificacion():
    p = demanda.calcular_plazos(_notif(fecha_requerimiento="2026-12-04"), date(2026, 12, 4), FERIADOS)[0]
    assert p["desde"] == "2026-12-04" and p["hasta"] == "2026-12-10"


def test_fecha_futura_no_calcula_plazo():
    p = demanda.calcular_plazos(_notif(fecha_notificacion="2027-12-03"), date(2026, 12, 6), FERIADOS)[0]
    assert p["calculado"] is False and "posterior a hoy" in p["motivo"]


def test_deuda_patch_sin_fecha():
    assert demanda.deuda_patch(_notif(fecha_notificacion="")) == {"demanda_notificada": True,
                                                                   "fecha_demanda_notificada": None}


def test_plazo_vencido():
    p = demanda.calcular_plazos(_notif(), hoy=date(2026, 12, 10), libres=FERIADOS)[0]
    assert p["vencido"] is True and p["dias_habiles_restantes"] == 0
    assert "habría vencido" in demanda.mensaje([p])


def test_ordinario_no_calcula_plazo_pero_deriva():
    plazos = demanda.calcular_plazos(_notif(tipo_juicio="ordinario"), date(2026, 12, 6), FERIADOS)
    assert plazos[0]["calculado"] is False and plazos[0]["hasta"] is None
    h = demanda.hallazgo(_notif(tipo_juicio="ordinario"), plazos)
    assert h["derivar_abogado"] and "abogado verificado" in h["texto"]


# --- Normalización ------------------------------------------------------------------------------

@pytest.mark.parametrize("entrada,salida", [
    ("Rol: c - 1234 - 2026", "C-1234-2026"), ("C-01234-2026", "C-1234-2026"), ("ROL N° C-77-2025", "C-77-2025"),
])
def test_normalizar_rol(entrada, salida):
    assert demanda.normalizar_rol(entrada) == salida and demanda.rol_valido(salida)


@pytest.mark.parametrize("entrada,salida", [
    ("2026-12-03", "2026-12-03"), ("03-12-2026", "2026-12-03"), ("3/12/2026", "2026-12-03"),
    ("3 de diciembre de 2026", "2026-12-03"), ("31-02-2026", ""), ("ayer", ""),
])
def test_normalizar_fecha(entrada, salida):
    assert demanda.normalizar_fecha(entrada) == salida


def test_monto_que_no_esta_en_el_texto_se_descarta():
    n = demanda.normalizar(_notif(monto_demandado_clp=9_999_999), texto="la suma de $1.850.000 más intereses")
    assert n.monto_demandado_clp is None
    n = demanda.normalizar(_notif(monto_demandado_clp=1_850_000), texto="la suma de $1.850.000 más intereses")
    assert n.monto_demandado_clp == 1_850_000


# --- Hallazgo y copy ----------------------------------------------------------------------------

def test_hallazgo_con_forma_de_hallazgo_del_motor():
    plazos = demanda.calcular_plazos(_notif(), date(2026, 12, 6), FERIADOS)
    h = demanda.hallazgo(_notif(), plazos, deuda_id="deu_01")
    campos = {"id", "deuda_id", "regla", "salida", "articulo", "severidad", "monto_recalculado_clp",
              "exceso_clp", "texto", "requiere_revision"}
    assert campos <= h.keys()
    assert h["regla"] == "R13-demanda" and h["alerta"] == "demanda_notificada"
    assert h["salida"] == "requiere_revision" and h["severidad"] == "alta" and h["articulo"]["art"] == ""
    assert h["vence"] == "2026-12-09" and h["deuda_id"] == "deu_01"
    assert h["texto"] == ("Te notificaron una demanda: tienes hasta el miércoles 9 de diciembre de 2026 "
                          "para defenderte. Te derivamos a un abogado verificado.")


def test_copy_sin_promesas():
    for p in (demanda.calcular_plazos(_notif(), date(2026, 12, 6), FERIADOS),
              demanda.calcular_plazos(_notif(), date(2026, 12, 10), FERIADOS),
              demanda.calcular_plazos(_notif(tipo_juicio="otro"), date(2026, 12, 6), FERIADOS)):
        t = demanda.mensaje(p).lower()
        assert "borr" not in t and "dicom" not in t and "459" not in t


# --- Lectura sin red ----------------------------------------------------------------------------

def test_mock_sin_clave():
    n, modo = demanda.leer_notificacion(JPG, "foto.jpg")
    assert modo == "demo" and n.rol == "C-4821-2026" and n.tipo_juicio == "ejecutivo"


def test_archivo_que_no_es_pdf_ni_imagen():
    with pytest.raises(demanda.ArchivoInvalido):
        demanda.leer_notificacion(b"hola", "notificacion.pdf")


def test_pdf_con_mistral_simulado(monkeypatch):
    from app.ocr import mistral_ocr

    monkeypatch.setattr(demanda, "modo_demo", lambda clave: False)
    anotacion = {"tribunal": "2° Juzgado Civil de Valparaíso", "rol": "c-15-2026", "fecha_notificacion": "04/12/2026",
                 "tipo_juicio": "ejecutivo", "demandante": "Cesionaria Ficticia SpA", "monto_demandado_clp": 640000}
    llamado = {}

    def falso(contenido, nombre, modelo, esquema):
        llamado["esquema"] = esquema
        return {"pages": [{"markdown": "por la suma de $640.000"}], "document_annotation": json.dumps(anotacion)}

    monkeypatch.setattr(mistral_ocr, "_llamar_ocr", falso)
    n, modo = demanda.leer_notificacion(PDF, "notif.pdf")
    assert llamado["esquema"] == "notificacion_demanda" and modo == "real"
    assert n.rol == "C-15-2026" and n.fecha_notificacion == "2026-12-04" and n.monto_demandado_clp == 640000


def test_imagen_con_ocr_y_chat_simulados(monkeypatch):
    from app.agente import mistral
    from app.ocr import mistral_ocr

    monkeypatch.setattr(demanda, "modo_demo", lambda clave: False)
    monkeypatch.setattr(mistral_ocr, "texto_de_imagen", lambda c, n: "Rol C-4821-2026 ... notificado el 3 de diciembre")
    monkeypatch.setattr(mistral, "chat_json", lambda *a, **k: {
        "tribunal": "1° Juzgado Civil de Santiago", "rol": "C-4821-2026", "fecha_notificacion": "3 de diciembre de 2026",
        "tipo_juicio": "cobranza", "demandante": "Banco Ficticio S.A.", "monto_demandado_clp": "$1.850.000"})
    n, _ = demanda.leer_notificacion(JPG, "foto.jpg")
    assert n.tipo_juicio == "otro"  # valor fuera de la lista → otro
    assert n.fecha_notificacion == "2026-12-03"
    assert n.monto_demandado_clp is None  # el monto no aparece en el texto leído
    monkeypatch.setattr(mistral, "chat_json", lambda *a, **k: {"rol": "C-4821-2026", "tipo_juicio": " Ejecutivo "})
    assert demanda.leer_notificacion(JPG, "foto.jpg")[0].tipo_juicio == "ejecutivo"


# --- Endpoint -----------------------------------------------------------------------------------

def test_endpoint_mock():
    r = cliente.post("/api/ocr/notificacion", files={"archivo": ("notif.jpg", JPG, "image/jpeg")},
                     data={"deuda_id": "deu_01"})
    assert r.status_code == 200
    j = r.json()
    assert j["modo"] == "demo" and j["notificacion"]["rol"] == "C-4821-2026" and j["rol_valido"]
    assert j["plazos"][0]["dias_habiles"] == 4 and j["hallazgo"]["regla"] == "R13-demanda"
    # la fecha va siempre: sin ella el motor de main da la prescripción por interrumpida
    assert j["deuda_patch"] == {"demanda_notificada": True, "fecha_demanda_notificada": "2026-12-03"}
    assert j["mensaje"].startswith("Te notificaron una demanda")


def test_endpoint_rechaza_archivo_grande_y_tipo():
    grande = b"%PDF-" + b"0" * demanda.MAX_BYTES
    assert cliente.post("/api/ocr/notificacion", files={"archivo": ("a.pdf", grande, "application/pdf")}).status_code == 413
    assert cliente.post("/api/ocr/notificacion", files={"archivo": ("a.txt", b"hola", "text/plain")}).status_code == 415
