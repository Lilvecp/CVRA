"""Informe de Deudas de la CMF en el formato del REDEC (Registro de Deuda Consolidada, Ley 21.680, desde abril
de 2026) y en el antiguo: el OCR no se cae y saca las deudas en mora con montos que están en el papel.

Sin red. La respuesta de Mistral de abajo es la que devolvió mistral-ocr-latest el 6 dic 2026 con
backend/fixtures/redec_ejemplo.pdf (ficticio; ver docs/andy/redec.md), recortada a lo que se usa."""
import json
from datetime import date
from pathlib import Path

import pytest

from app.config import FIXTURES_DIR
from app.ocr import mistral_ocr
from app.ocr.esquema import Deuda
from app.ocr.mistral_ocr import (_anotacion, _mock_dicom, dias_desde_tramo, es_ejemplo, leer_caso,
                                 normalizar_informe, unir_dicom)

PDF = Path(__file__).resolve().parent.parent / "fixtures" / "redec_ejemplo.pdf"

PAGINA_1 = """# Informe de Deudas

Registro de Deuda Consolidada (REDEC) · Ley N° 21.680

VALERIA IGNACIA SOTO FUENTES · RUT 12.345.678-5

Informe emitido el 06/12/2026
Información al 27/11/2026

## Deuda directa

|  Institución | Tipo de crédito | Operación | Fecha de otorgamiento | Monto total | Monto al día | Monto en mora por tramo  |   |   |   |   |   |   |   |   |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
|   |   |   |   |   |   |  Menos de 30 días | 30 a 59 días | 60 a 89 días | 90 a 179 días | 180 días a menos de 1 año | 1 a menos de 2 años | 2 a menos de 3 años | 3 a menos de 4 años | 4 años o más  |
|  Banco Austral S.A. RUT 97.011.000-3 | Créditos de consumo en cuotas | 0045-2231-88 | 14/02/2024 | $850.000 | - | - | - | - | - | - | $850.000 | - | - | -  |
|  Banco Andino S.A. RUT 97.080.000-K | Créditos de consumo en cuotas | 7781-0093-12 | 20/11/2023 | $620.000 | - | - | - | - | - | - | $620.000 | - | - | -  |
|  Banco Andino S.A. RUT 97.080.000-K | Créditos con líneas de crédito o sobregiros en cuentas corrientes | 7781-5520-04 | 02/05/2021 | $148.500 | $148.500 | - | - | - | - | - | - | - | - | -  |
|  Tienda Rubí S.A. RUT 96.509.660-4 | Créditos provenientes de la utilización de tarjetas de crédito | 4410-***-2290 | 03/03/2022 | $1.000.000 | - | $195.000 | $195.000 | $190.000 | $420.000 | - | - | - | - | -  |
|  Caja Los Robles RUT 81.826.800-9 | Créditos de consumo en cuotas | CLR-118204 | 15/01/2026 | $2.300.000 | $2.015.000 | $95.000 | $95.000 | $95.000 | - | - | - | - | - | -  |
|  Comercial Valle Sur SpA RUT 76.354.771-K | Otros créditos de consumo | VS-000318 | 03/07/2026 | $189.900 | - | - | $189.900 | - | - | - | - | - | - | -  |
|  **Total deuda directa** |  |  |  | **$5.108.400** | **$2.163.500** | **$290.000** | **$479.900** | **$285.000** | **$420.000** | **-** | **$1.470.000** | **-** | **-** | **-**  |

## Deuda indirecta
"""

PAGINA_2 = """|  Institución | Tipo de crédito | Operación | Monto total | Monto al día | Monto en mora  |
| --- | --- | --- | --- | --- | --- |
|  Banco Austral S.A. RUT 97.011.000-3 | Créditos de consumo en cuotas | 0045-9902-17 | $1.200.000 | $1.200.000 | -  |

## Créditos disponibles

|  Institución | Tipo | Monto disponible  |
| --- | --- | --- |
|  Banco Andino S.A. | Cupos de líneas de crédito de libre disposición | $351.500  |
|  Tienda Rubí S.A. | Cupos de tarjetas de crédito | $0  |
"""


def _fila(acreedor, rut, op, tipo, total, al_dia, tramos, deudor="directa"):
    return {"acreedor": acreedor, "rut_acreedor": rut, "numero_operacion": op, "tipo_credito": tipo,
            "tipo_deudor": deudor, "monto_total_clp": total, "monto_al_dia_clp": al_dia,
            "tramos_mora": [{"tramo": t, "monto_clp": m} for t, m in tramos], "mora_actual_dias": None,
            "fecha_vencimiento": ""}


CONSUMO = "Créditos de consumo en cuotas"
ANOTACION = {"formato": "redec", "fecha_informacion": "2026-11-27", "deudas": [
    _fila("Banco Austral S.A.", "97.011.000-3", "0045-2231-88", CONSUMO, 850000, 0, [("1 a menos de 2 años", 850000)]),
    _fila("Banco Andino S.A.", "97.080.000-K", "7781-0093-12", CONSUMO, 620000, 0, [("1 a menos de 2 años", 620000)]),
    _fila("Banco Andino S.A.", "97.080.000-K", "7781-5520-04",
          "Créditos con líneas de crédito o sobregiros en cuentas corrientes", 148500, 148500, []),
    _fila("Tienda Rubí S.A.", "96.509.660-4", "4410-***-2290",
          "Créditos provenientes de la utilización de tarjetas de crédito", 1000000, 0,
          [("Menos de 30 días", 195000), ("30 a 59 días", 195000), ("60 a 89 días", 190000), ("90 a 179 días", 420000)]),
    _fila("Caja Los Robles", "81.826.800-9", "CLR-118204", CONSUMO, 2300000, 2015000,
          [("Menos de 30 días", 95000), ("30 a 59 días", 95000), ("60 a 89 días", 95000)]),
    _fila("Comercial Valle Sur SpA", "76.354.771-K", "VS-000318", "Otros créditos de consumo", 189900, 0,
          [("30 a 59 días", 189900)]),
    _fila("Banco Austral S.A.", "97.011.000-3", "0045-9902-17", CONSUMO, 1200000, 1200000, [], deudor="indirecta"),
]}


def _redec():
    return normalizar_informe(ANOTACION, [PAGINA_1, PAGINA_2], "redec_ejemplo.pdf")


def test_pdf_ficticio_es_pdf_y_no_es_el_ejemplo_del_front():
    contenido = PDF.read_bytes()
    assert contenido[:5] == b"%PDF-"
    assert not es_ejemplo((contenido, PDF.name))  # va a Mistral de verdad, no al caso simulado (D72)


@pytest.mark.parametrize("encabezado, dias", [
    ("Menos de 30 días", 1), ("30 a 59 días", 30), ("60 a 89 días", 60), ("90 a 179 días", 90),
    ("180 días a menos de 1 año", 180), ("1 a menos de 2 años", 365), ("2 a menos de 3 años", 730),
    ("3 a menos de 4 años", 1095), ("4 años o más", 1460),                       # REDEC (MSI, RDC01 campos 17-25)
    ("0 a 29 días de atraso", 0), ("90 o más días de atraso", 90), ("Vigente", 0),  # formato antiguo
    ("MONTO MORA 4to TRAMO", 90), ("Tramo 6", 365), ("60-89", 60), ("Monto en mora", None), ("", None),
])
def test_tramo_al_limite_inferior_en_dias(encabezado, dias):
    assert dias_desde_tramo(encabezado) == dias


def test_redec_saca_las_cinco_deudas_en_mora():
    deudas = _redec()
    assert [(d.id, d.acreedor, d.monto_capital_clp, d.dias_mora, d.tipo) for d in deudas] == [
        ("deu_01", "Banco Austral S.A.", 850_000, 365, "credito_consumo"),
        ("deu_02", "Banco Andino S.A.", 620_000, 365, "credito_consumo"),
        ("deu_03", "Tienda Rubí S.A.", 1_000_000, 90, "tarjeta"),       # el tramo más alto con monto
        ("deu_04", "Caja Los Robles", 2_300_000, 60, "credito_consumo"),  # monto total, no solo las cuotas morosas
        ("deu_05", "Comercial Valle Sur SpA", 189_900, 30, "credito_consumo"),
    ]
    assert [d.fecha_vencimiento for d in deudas] == ["2025-11-27", "2025-11-27", "2026-08-29", "2026-09-28", "2026-10-28"]
    assert {d.origen for d in deudas} == {"cmf"}
    assert deudas[2].rut_acreedor == "96.509.660-4" and deudas[0].numero_operacion == "0045-2231-88"
    assert all(d.fuente.pagina == 1 and d.fuente.confianza == 0.7 for d in deudas)  # fecha estimada desde el tramo


def test_redec_omite_al_dia_indirecta_y_cupos():
    montos = {d.monto_capital_clp for d in _redec()}
    assert 148_500 not in montos      # línea de Banco Andino al día
    assert 1_200_000 not in montos    # deuda indirecta (aval)
    cupo = {"deudas": [{"acreedor": "Banco Andino S.A.", "tipo_credito": "Cupos de líneas de crédito",
                        "monto_total_clp": 351500, "tramos_mora": [{"tramo": "30 a 59 días", "monto_clp": 351500}]}]}
    assert normalizar_informe(cupo, [PAGINA_2], "x.pdf") == []


def test_redec_coherente_con_los_fixtures_y_nunca_adelanta_la_prescripcion():
    """Mismo acreedor (RUT) y monto que el caso demo; la fecha estimada es igual o posterior a la real."""
    mock = FIXTURES_DIR / "ocr_mock_andy.json"  # en main el caso de Andy está aquí; en la rama, en ocr_mock.json
    datos = json.loads((mock if mock.exists() else FIXTURES_DIR / "ocr_mock.json").read_text())["deudas"]
    reales = {d["rut_acreedor"]: d for d in datos + json.loads((FIXTURES_DIR / "dicom_mock.json").read_text())["deudas"]}
    for d in _redec():
        real = reales[d.rut_acreedor]
        assert d.monto_capital_clp == real["monto_capital_clp"], d.acreedor
        assert d.fecha_vencimiento >= real["fecha_vencimiento"], d.acreedor
        assert (date(2026, 11, 27) - date.fromisoformat(real["fecha_vencimiento"])).days >= d.dias_mora


def test_formato_antiguo_con_montos_como_texto():
    anotacion = {"formato": "cmf_antiguo", "fecha_informacion": "02/07/2023", "deudas": [
        {"acreedor": "Banco Uno", "tipo_credito": "Vivienda", "monto_total_clp": "$5.000.000",
         "monto_al_dia_clp": "$5.000.000", "tramos_mora": []},
        {"acreedor": "Banco Dos", "tipo_credito": "Consumo", "monto_total_clp": "$56.000",
         "tramos_mora": [{"tramo": "60 a 89 días", "monto_clp": "$56.000"}]},
        {"acreedor": "Cooperativa Tres", "tipo_credito": "Otro", "monto_total_clp": 900000, "monto_al_dia_clp": "-",
         "tramos_mora": [{"tramo": "90 o más días de atraso", "monto_clp": 900000}]},
    ]}
    texto = "| Banco Uno | Vivienda | $5.000.000 |\n| Banco Dos | Consumo | $56.000 |\n| Cooperativa Tres | Otro | $900.000 |"
    deudas = normalizar_informe(anotacion, [texto], "informe.pdf")
    assert [(d.acreedor, d.tipo, d.monto_capital_clp, d.dias_mora, d.fecha_vencimiento) for d in deudas] == [
        ("Banco Dos", "credito_consumo", 56_000, 60, "2023-05-03"),
        ("Cooperativa Tres", "otro", 900_000, 90, "2023-04-03"),
    ]


def test_filas_con_la_forma_de_deuda_siguen_igual():
    """El esquema anterior (filas con la forma de Deuda) sigue funcionando: mismo resultado que antes."""
    fila = {"acreedor": "Banco Austral", "rut_acreedor": "97.011.000-3", "cobrador": "Recupera Chile SpA",
            "tipo": "pagare", "monto_capital_clp": 850000, "fecha_vencimiento": "2025-08-14",
            "reconocimientos": [{"fecha": "2025-10-01", "medio": "whatsapp"}, {"medio": "sin fecha"}]}
    [d] = normalizar_informe({"deudas": [fila]}, [], "conoce_tu_deuda.pdf")
    assert (d.id, d.tipo, d.monto_capital_clp, d.fecha_vencimiento, d.dias_mora, d.cobrador) == (
        "deu_01", "pagare", 850_000, "2025-08-14", None, "Recupera Chile SpA")
    assert len(d.reconocimientos) == 1 and d.origen == "cmf" and d.fuente.confianza == 0.9


def test_monto_que_no_esta_en_el_texto_no_se_inventa():
    """Probado con Mistral el 6 dic 2026: con la tabla dentro de una imagen, la anotación inventó deudas."""
    inventada = {"deudas": [{"acreedor": "Banco Inventado", "tipo_credito": "Consumo", "monto_total_clp": 1940000,
                             "tramos_mora": [{"tramo": "90 o más días", "monto_clp": 1940000}]}]}
    assert normalizar_informe(inventada, ["# Cómo leer el nuevo Informe de Deudas\n![img-6.jpeg](img-6.jpeg)"], "x.pdf") == []
    assert len(normalizar_informe(inventada, ["Total $1.940.000"], "x.pdf")) == 1
    assert len(normalizar_informe(inventada, [], "x.pdf")) == 1  # sin texto no hay con qué comparar


def test_dias_y_fechas_impresas():
    base = {"acreedor": "Tienda Rubí S.A.", "tipo_credito": "Tarjeta", "monto_total_clp": 1000000,
            "tramos_mora": [{"tramo": "90 a 179 días", "monto_clp": 1000000}]}
    info = {"fecha_informacion": "2026-11-27"}
    [d] = normalizar_informe({**info, "deudas": [{**base, "mora_actual_dias": 170}]}, [], "x.pdf")
    assert (d.dias_mora, d.fecha_vencimiento, d.fuente.confianza) == (170, "2026-06-10", 0.9)
    [d] = normalizar_informe({**info, "deudas": [{**base, "fecha_vencimiento": "10/06/2026"}]}, [], "x.pdf")
    assert (d.dias_mora, d.fecha_vencimiento, d.fuente.confianza) == (90, "2026-06-10", 0.9)
    # una fecha impresa más nueva que el tramo no es la del impago (p. ej. la de otorgamiento): se estima
    [d] = normalizar_informe({**info, "deudas": [{**base, "fecha_vencimiento": "2026-11-01"}]}, [], "x.pdf")
    assert (d.fecha_vencimiento, d.fuente.confianza) == ("2026-08-29", 0.7)


@pytest.mark.parametrize("encabezado, tope", [
    ("Menos de 30 días", 30), ("30 a 59 días", 60), ("90 a 179 días", 180), ("180 días a menos de 1 año", 365),
    ("1 a menos de 2 años", 730), ("3 a menos de 4 años", 1460), ("4 años o más", None),
    ("90 o más días de atraso", None), ("0 a 29 días de atraso", 30), ("60-89", 90), ("MONTO MORA 4to TRAMO", 180),
    ("Tramo 9", None), ("Monto en mora", None), ("", None),
])
def test_tramo_tope_en_dias(encabezado, tope):
    assert mistral_ocr.dias_hasta_tramo(encabezado) == tope


def test_fecha_o_dias_que_contradicen_el_tramo_no_adelantan_la_prescripcion():
    """Si Mistral pone la fecha de otorgamiento (más vieja que el tramo) o unos días que no calzan, manda el tramo:
    la fecha estimada desde el límite inferior nunca es anterior a la real."""
    fila = {"acreedor": "Banco Austral S.A.", "tipo_credito": CONSUMO, "monto_total_clp": 850000,
            "tramos_mora": [{"tramo": "1 a menos de 2 años", "monto_clp": 850000}]}
    info = {"fecha_informacion": "2026-11-27"}
    [d] = normalizar_informe({**info, "deudas": [{**fila, "fecha_vencimiento": "14/02/2024"}]}, [PAGINA_1], "x.pdf")
    assert (d.fecha_vencimiento, d.dias_mora, d.fuente.confianza) == ("2025-11-27", 365, 0.7)
    [d] = normalizar_informe({**info, "deudas": [{**fila, "mora_actual_dias": 2000}]}, [PAGINA_1], "x.pdf")
    assert (d.fecha_vencimiento, d.dias_mora, d.fuente.confianza) == ("2025-11-27", 365, 0.7)
    # dentro del tramo sí se usa lo impreso
    [d] = normalizar_informe({**info, "deudas": [{**fila, "fecha_vencimiento": "2025-06-01"}]}, [PAGINA_1], "x.pdf")
    assert (d.fecha_vencimiento, d.fuente.confianza) == ("2025-06-01", 0.9)
    # "o más" no tiene tope: una fecha vieja impresa se respeta
    viejo = {**fila, "tramos_mora": [{"tramo": "4 años o más", "monto_clp": 850000}], "fecha_vencimiento": "2019-01-10"}
    [d] = normalizar_informe({**info, "deudas": [viejo]}, [PAGINA_1], "x.pdf")
    assert d.fecha_vencimiento == "2019-01-10"


def test_no_se_cae_con_respuestas_raras():
    assert normalizar_informe({}, [], "x.pdf") == []
    assert normalizar_informe({"deudas": "nada"}, [], "x.pdf") == []
    raras = {"fecha_informacion": "ayer", "deudas": [
        "fila suelta", {"acreedor": ""}, {"acreedor": "Sin Monto", "monto_total_clp": "sin dato"},
        {"acreedor": "Tramos Raros", "monto_total_clp": "75.000", "tramos_mora": [None, {"tramo": None, "monto_clp": "75.000"}]},
    ]}
    [d] = normalizar_informe(raras, [], "x.pdf")
    assert (d.acreedor, d.monto_capital_clp, d.dias_mora) == ("Tramos Raros", 75_000, None)
    assert date.fromisoformat(d.fecha_vencimiento)  # siempre una fecha válida para el motor
    assert _anotacion({"document_annotation": 'Aquí va: {"deudas": []} listo'}) == {"deudas": []}
    assert _anotacion({"document_annotation": "no es json"}) == {}
    assert _anotacion({"document_annotation": '[{"acreedor": "X"}]'}) == {"deudas": [{"acreedor": "X"}]}
    assert _anotacion({}) == {}


class _Resp:
    def __init__(self, codigo, datos=None):
        self.status_code, self._datos = codigo, datos or {}

    def json(self):
        return self._datos

    def raise_for_status(self):
        if self.status_code >= 400:
            raise mistral_ocr.httpx.HTTPStatusError("error", request=None, response=None)


@pytest.fixture
def con_clave(monkeypatch):
    monkeypatch.setenv("MISTRAL_API_KEY", "clave-falsa")
    monkeypatch.delenv("DEFENSOR_MOCK", raising=False)
    llamadas = []

    def usar(*respuestas):
        cola = list(respuestas)

        def post(url, json=None, headers=None, timeout=None):
            llamadas.append(dict(json))  # copia: _llamar_ocr reusa el cuerpo al reintentar
            return cola.pop(0)

        monkeypatch.setattr(mistral_ocr.httpx, "post", post)
        return llamadas
    return usar


RESPUESTA = {"pages": [{"index": 0, "markdown": PAGINA_1}, {"index": 1, "markdown": PAGINA_2}],
             "document_annotation": json.dumps(ANOTACION, ensure_ascii=False)}


def test_leer_caso_con_el_pdf_redec_manda_esquema_y_prompt(con_clave):
    llamadas = con_clave(_Resp(200, RESPUESTA))
    caso = leer_caso((PDF.read_bytes(), PDF.name), [])
    assert caso.modo == "real" and len(caso.deudas) == 5
    cuerpo = llamadas[0]
    assert cuerpo["document"]["type"] == "document_url"
    assert cuerpo["document_annotation_format"]["json_schema"]["name"] == "informe_cmf"
    esquema = json.dumps(cuerpo["document_annotation_format"]["json_schema"]["schema"])
    assert all(c in esquema for c in ("tramos_mora", "monto_al_dia_clp", "fecha_informacion", "tipo_deudor"))
    assert "REDEC" in cuerpo["document_annotation_prompt"]


def test_si_mistral_rechaza_el_prompt_reintenta_sin_el(con_clave):
    llamadas = con_clave(_Resp(422), _Resp(200, RESPUESTA))
    caso = leer_caso((PDF.read_bytes(), PDF.name), [])
    assert len(caso.deudas) == 5 and len(llamadas) == 2
    assert "document_annotation_prompt" in llamadas[0] and "document_annotation_prompt" not in llamadas[1]


def test_dicom_no_duplica_acreedores_del_redec():
    unidas = unir_dicom(_redec(), _mock_dicom())  # DICOM trae Tienda Rubí y Comercial Valle Sur, ya en el REDEC
    assert len(unidas) == 5 and {d.origen for d in unidas} == {"cmf"}
    sin_rut = [Deuda(acreedor="Tienda Rubí S.A.", monto_capital_clp=1, fecha_vencimiento="2026-06-10")]
    assert [d.acreedor for d in unir_dicom(sin_rut, _mock_dicom())] == ["Tienda Rubí S.A.", "Comercial Valle Sur SpA"]
    otro_rut = [Deuda(acreedor="Tienda Rubí", rut_acreedor="11.111.111-1", monto_capital_clp=1, fecha_vencimiento="2026-06-10")]
    assert len(unir_dicom(otro_rut, _mock_dicom())) == 3  # mismo nombre, RUT distinto: son acreedores distintos
