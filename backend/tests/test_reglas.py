"""Los 12 casos de prueba de docs/especificacion-tecnica.md, más R06, R07 y R08."""

from datetime import date, datetime
from zoneinfo import ZoneInfo

import pytest

from app.modelos import Contacto, Deuda, Reconocimiento
from app.reglas import motor

HOY = date(2026, 12, 6)  # domingo
CL = ZoneInfo("America/Santiago")
UF = 39_700


def deuda(**kw) -> Deuda:
    base = dict(
        id="deu_01",
        acreedor="Banco X",
        rut_acreedor="97.000.000-3",
        cobrador="Cobranzas Y SpA",
        rut_cobrador="76.000.000-0",
        tipo="tarjeta",
        monto_capital_clp=1_000_000,
        gastos_cobranza_cobrados_clp=0,
        fecha_vencimiento=date(2026, 9, 1),
    )
    base.update(kw)
    return Deuda(**base)


def llamada(y, m, d, hh, mm, medio="llamada") -> Contacto:
    return Contacto(fecha_hora=datetime(y, m, d, hh, mm, tzinfo=CL), medio=medio)


def reglas_de(d: Deuda) -> dict[str, list]:
    out: dict[str, list] = {}
    for h in motor.diagnosticar_deuda(d, HOY, UF):
        out.setdefault(h.regla, []).append(h)
    return out


# --- Casos 1 a 4: prescripción del pagaré (R01, R01b) ------------------------


def test_caso_01_pagare_11_meses_no_dispara():
    assert "R01" not in reglas_de(deuda(tipo="pagare", fecha_vencimiento=date(2026, 1, 6)))


def test_caso_02_pagare_13_meses_posiblemente_prescrita():
    r = reglas_de(deuda(tipo="pagare", fecha_vencimiento=date(2025, 11, 6)))
    [h] = r["R01"]
    assert h.salida == "posiblemente_prescrita"
    assert h.severidad == "alta"
    assert h.articulo.norma == "Ley 18092"
    assert "R01b" not in r


def test_caso_03_pagare_13_meses_con_reconocimiento_requiere_revision():
    r = reglas_de(
        deuda(
            tipo="pagare",
            fecha_vencimiento=date(2025, 11, 6),
            reconocimientos=[Reconocimiento(fecha=date(2026, 10, 6), medio="whatsapp")],
        )
    )
    [h] = r["R01b"]
    assert h.salida == "requiere_revision"
    assert h.requiere_revision is True
    assert "R01" not in r


def test_caso_04_pagare_13_meses_con_demanda_al_mes_10_no_dispara():
    r = reglas_de(
        deuda(
            tipo="pagare",
            fecha_vencimiento=date(2025, 11, 6),
            demanda_notificada=True,
            fecha_demanda_notificada=date(2026, 9, 6),
        )
    )
    assert "R01" not in r and "R01b" not in r


def test_demanda_notificada_despues_del_plazo_no_interrumpe():
    r = reglas_de(
        deuda(
            tipo="pagare",
            fecha_vencimiento=date(2025, 11, 6),
            demanda_notificada=True,
            fecha_demanda_notificada=date(2026, 11, 20),
        )
    )
    assert "R01" in r


# --- Casos 5 a 8: frecuencia y horario (R04, R05) ----------------------------


def test_caso_05_una_llamada_en_la_semana_ok():
    assert "R04" not in reglas_de(deuda(contactos=[llamada(2026, 12, 15, 10, 0)]))


def test_caso_06_dos_llamadas_en_la_misma_semana_infraccion():
    r = reglas_de(deuda(contactos=[llamada(2026, 12, 15, 10, 0), llamada(2026, 12, 17, 11, 0)]))
    [h] = r["R04"]
    assert h.salida == "infraccion_cobranza" and h.severidad == "media"


def test_dos_llamadas_en_semanas_distintas_ok():
    # sábado 12 y lunes 14 caen en semanas distintas
    assert "R04" not in reglas_de(deuda(contactos=[llamada(2026, 12, 12, 10, 0), llamada(2026, 12, 14, 10, 0)]))


def test_caso_07_martes_21_30_infraccion():
    [h] = reglas_de(deuda(contactos=[llamada(2026, 12, 15, 21, 30)]))["R05"]
    assert "21:30" in h.texto and "martes" in h.texto


def test_caso_08_martes_19_59_ok():
    assert "R05" not in reglas_de(deuda(contactos=[llamada(2026, 12, 15, 19, 59)]))


def test_domingo_infraccion_y_hora_en_utc_se_convierte():
    assert "R05" in reglas_de(deuda(contactos=[llamada(2026, 12, 6, 12, 0)]))
    # 2026-12-15T23:00Z = 20:00 en Chile (verano, UTC-3): fuera de horario
    utc = Contacto(fecha_hora=datetime.fromisoformat("2026-12-15T23:00:00+00:00"), medio="llamada")
    assert "R05" in reglas_de(deuda(contactos=[utc]))


# --- Casos 9 a 12: gastos de cobranza (R02, R03) -----------------------------


def test_caso_09_menos_de_10_uf():
    [h] = reglas_de(deuda(monto_capital_clp=300_000, gastos_cobranza_cobrados_clp=45_000))["R02"]
    assert h.monto_recalculado_clp == 27_000
    assert h.exceso_clp == 18_000


def test_caso_10_25_uf():
    assert motor.tope_gastos_cobranza(1_000_000, UF) == 35_730 + 36_180
    [h] = reglas_de(deuda(monto_capital_clp=1_000_000, gastos_cobranza_cobrados_clp=150_000))["R02"]
    assert h.monto_recalculado_clp == 71_910
    assert h.exceso_clp == 78_090


def test_caso_11_100_uf():
    assert motor.tope_gastos_cobranza(3_970_000, UF) == 35_730 + 95_280 + 59_550 == 190_560


def test_caso_12_gastos_al_dia_15_son_cero():
    r = reglas_de(deuda(gastos_cobranza_cobrados_clp=50_000, dias_atraso_cobro_gastos=15))
    [h] = r["R03"]
    assert h.monto_recalculado_clp == 0 and h.exceso_clp == 50_000
    assert "R02" not in r


def test_gastos_bajo_el_tope_no_disparan():
    assert "R02" not in reglas_de(deuda(monto_capital_clp=1_000_000, gastos_cobranza_cobrados_clp=71_910))


# --- R06: deuda civil ----------------------------------------------------------


def test_r06_civil_mas_de_5_anos_alta():
    [h] = reglas_de(deuda(fecha_vencimiento=date(2021, 1, 1)))["R06"]
    assert h.salida == "posiblemente_prescrita" and h.severidad == "alta"


def test_r06_civil_entre_3_y_5_anos_media():
    [h] = reglas_de(deuda(fecha_vencimiento=date(2023, 6, 1)))["R06"]
    assert h.severidad == "media" and "ordinaria podría seguir" in h.texto


def test_r06_no_aplica_a_pagare_ni_a_deuda_reciente():
    assert "R06" not in reglas_de(deuda(tipo="pagare", fecha_vencimiento=date(2021, 1, 1)))
    assert "R06" not in reglas_de(deuda(fecha_vencimiento=date(2024, 1, 1)))


# --- R07: validar oferta -------------------------------------------------------


def test_r07_bloquea_deuda_posiblemente_prescrita():
    d = deuda(tipo="pagare", fecha_vencimiento=date(2025, 11, 6))
    v = motor.validar_oferta(d, motor.diagnosticar_deuda(d, HOY, UF), 100_000, None)
    assert not v.ok and "R01" in v.motivos[0]


def test_r07_bloquea_sobre_el_techo_del_caso_y_el_legal():
    d = deuda(monto_capital_clp=1_000_000, gastos_cobranza_cobrados_clp=150_000)
    hs = motor.diagnosticar_deuda(d, HOY, UF)
    assert motor.validar_oferta(d, hs, 1_071_910, None).ok  # capital + tope legal
    assert not motor.validar_oferta(d, hs, 1_071_911, None).ok
    v = motor.validar_oferta(d, hs, 650_000, techo_caso_clp=620_000)
    assert not v.ok and v.techo_clp == 620_000
    assert motor.validar_oferta(d, hs, 620_000, techo_caso_clp=620_000).ok


# --- R08: anti-estafa ------------------------------------------------------------


def test_r08_permite_acreedor_y_cobrador_con_cualquier_formato():
    d = deuda()
    assert motor.verificar_beneficiario(d, "97000000-3").ok
    assert motor.verificar_beneficiario(d, "76.000.000-0").ok


def test_r08_bloquea_cuenta_de_tercero():
    assert not motor.verificar_beneficiario(deuda(), "15.111.222-6").ok


# --- Lenguaje ------------------------------------------------------------------


def test_nunca_dice_prescrita_a_secas():
    casos = [
        deuda(tipo="pagare", fecha_vencimiento=date(2024, 1, 1)),
        deuda(fecha_vencimiento=date(2020, 1, 1)),
        deuda(fecha_vencimiento=date(2023, 6, 1)),
    ]
    for d in casos:
        for h in motor.diagnosticar_deuda(d, HOY, UF):
            texto = h.texto.lower()
            assert texto.count("prescrit") == texto.count("posiblemente prescrit"), h.texto


def test_plata_defendida():
    deudas = [
        deuda(id="a", monto_capital_clp=1_000_000, gastos_cobranza_cobrados_clp=150_000),
        deuda(id="b", tipo="pagare", monto_capital_clp=850_000, fecha_vencimiento=date(2024, 8, 15)),
    ]
    assert motor.plata_defendida(deudas, motor.diagnosticar(deudas, HOY, UF)) == 78_090 + 850_000


# --- R04 por otros medios y R05 con feriados (cambios del 5 dic) ----------------


def mensaje(y, m, d, hh=12, medio="whatsapp") -> Contacto:
    return llamada(y, m, d, hh, 0, medio=medio)


def test_r04_dos_mensajes_con_dos_dias_entre_ellos_ok():
    assert "R04" not in reglas_de(deuda(contactos=[mensaje(2026, 12, 14), mensaje(2026, 12, 16)]))


def test_r04_dos_mensajes_con_menos_de_dos_dias_infraccion():
    [h] = reglas_de(deuda(contactos=[mensaje(2026, 12, 14), mensaje(2026, 12, 15, medio="sms")]))["R04"]
    assert "menos de 2 días" in h.texto


def test_r04_tres_mensajes_en_la_semana_infraccion():
    contactos = [mensaje(2026, 12, 14), mensaje(2026, 12, 16), mensaje(2026, 12, 18, medio="email")]
    [h] = reglas_de(deuda(contactos=contactos))["R04"]
    assert "3 gestiones" in h.texto


def test_r04_una_llamada_y_dos_mensajes_espaciados_ok():
    contactos = [llamada(2026, 12, 14, 10, 0), mensaje(2026, 12, 15), mensaje(2026, 12, 17)]
    assert "R04" not in reglas_de(deuda(contactos=contactos))


def test_caso_08b_domingo_11_00_infraccion():
    assert "R05" in reglas_de(deuda(contactos=[llamada(2026, 12, 13, 11, 0)]))


def test_r05_feriado_en_horario_habil_infraccion():
    # 8 de diciembre (Inmaculada Concepción), martes a las 11:00
    [h] = reglas_de(deuda(contactos=[llamada(2026, 12, 8, 11, 0)]))["R05"]
    assert "feriado" in h.texto


def test_r05_sabado_en_horario_ok():
    assert "R05" not in reglas_de(deuda(contactos=[llamada(2026, 12, 12, 10, 0)]))


# --- R09: tasa sobre la máxima convencional -------------------------------------

TMC_PRUEBA = [  # valores de prueba, NO son la TMC real de la CMF
    {
        "desde": "2024-01-01",
        "hasta": "2024-12-31",
        "tramos": [{"hasta_uf": 50, "tmc_anual_pct": 45.0}, {"hasta_uf": None, "tmc_anual_pct": 30.0}],
    }
]


def r09(d: Deuda) -> list:
    return motor._r09(d, UF, lambda regla, **c: motor.Hallazgo(
        id="hal_x", deuda_id=d.id, regla=regla["id"], salida=regla["salida"],
        articulo=motor.Articulo(**regla["articulo"]), severidad=regla["severidad"], **c), TMC_PRUEBA)


def test_r09_tasa_sobre_tmc_con_intereses_calcula_exceso():
    d = deuda(monto_capital_clp=1_000_000, fecha_pacto=date(2024, 6, 1),
              tasa_interes_anual_pct=60.0, intereses_cobrados_clp=600_000)
    [h] = r09(d)
    # tramo <= 50 UF: TMC 45%, corriente 30%: 600.000 * 30/60 = 300.000
    assert h.salida == "intereses_excesivos" and h.severidad == "alta"
    assert h.monto_recalculado_clp == 300_000 and h.exceso_clp == 300_000


def test_r09_tasa_bajo_tmc_no_dispara():
    assert r09(deuda(fecha_pacto=date(2024, 6, 1), tasa_interes_anual_pct=40.0)) == []


def test_r09_moratoria_sobre_tmc_sin_exceso_calculado():
    [h] = r09(deuda(monto_capital_clp=5_000_000, fecha_pacto=date(2024, 6, 1), tasa_moratoria_anual_pct=35.0))
    assert "moratoria" in h.texto and h.exceso_clp is None  # tramo > 50 UF: TMC 30%


def test_r09_sin_tabla_o_sin_fecha_no_se_evalua():
    assert r09(deuda(fecha_pacto=date(2022, 6, 1), tasa_interes_anual_pct=90.0)) == []
    assert r09(deuda(tasa_interes_anual_pct=90.0)) == []
    # con la tabla real: pacto antes del primer período (ene 2023) no se evalúa
    assert "R09" not in reglas_de(deuda(fecha_pacto=date(2022, 12, 20), tasa_interes_anual_pct=90.0))


# --- RUT -------------------------------------------------------------------------


def test_rut_dv_invalido_o_con_basura_se_rechaza():
    d = deuda()
    assert not motor.verificar_beneficiario(d, "97.000.000-0").ok  # dígito verificador incorrecto
    assert not motor.verificar_beneficiario(d, "97.000.000-3abc").ok
    assert not motor.verificar_beneficiario(d, "").ok
    assert motor.parsear_rut("12.345.678-5") == ("12345678", "5")
    assert motor.parsear_rut("99000000-k") == ("99000000", "K")


def test_plazo_de_prescripcion_para_bandeja():
    assert motor.fecha_posible_prescripcion(deuda(tipo="pagare", fecha_vencimiento=date(2026, 1, 31))) == date(2027, 1, 31)
    assert motor.fecha_posible_prescripcion(deuda(fecha_vencimiento=date(2024, 2, 29))) == date(2027, 2, 28)
    assert motor.fecha_posible_prescripcion(deuda(tipo="pagare", fecha_vencimiento=date(2026, 1, 1), demanda_notificada=True)) is None


# --- R09 con la tabla real de la CMF (config/tmc.json) ------------------------


def test_tabla_tmc_real_valores_verificados():
    # Certificado 11/2026 (Diario Oficial 14-nov-2026) y 09/2026, verificados contra el texto publicado
    assert motor.tmc_vigente(date(2026, 11, 20), motor.Decimal(25)) == 41.12
    assert motor.tmc_vigente(date(2026, 9, 20), motor.Decimal(100)) == 34.06
    assert motor.tmc_vigente(date(2026, 9, 20), motor.Decimal(1000)) == 30.09
    assert motor.tramo_tmc(date(2026, 11, 20), motor.Decimal(25))["corriente_anual_pct"] == 31.85


def test_tabla_tmc_huecos_no_se_evaluan():
    assert motor.tmc_vigente(date(2022, 12, 20), motor.Decimal(25)) is None  # antes de la tabla (ene 2023)
    assert motor.tmc_vigente(date(2022, 6, 1), motor.Decimal(25)) is None
    sin_feb_2025 = [p for p in motor.tabla_tmc() if p["certificado"] != "N° 02/2025"]
    assert motor.tmc_vigente(date(2025, 2, 20), motor.Decimal(25), sin_feb_2025) is None  # un hueco no se evalúa


def test_tabla_tmc_cubre_2023_y_febrero_2025_desde_la_api_de_la_cmf():
    # Llenados con scripts/tasas_oficiales.py cmf --completar (API CMF Bancos, recursos TMC y TIP).
    assert motor.tmc_vigente(date(2025, 2, 20), motor.Decimal(25)) is not None
    tramo = motor.tramo_tmc(date(2023, 11, 20), motor.Decimal(25))
    assert tramo["certificado"] == "N° 11/2023" and (tramo["tmc_anual_pct"], tramo["corriente_anual_pct"]) == (41.93, 39.73)


def test_r09_con_tabla_real_usa_corriente_publicado():
    d = deuda(monto_capital_clp=1_000_000, fecha_pacto=date(2026, 11, 20),
              tasa_interes_anual_pct=63.70, intereses_cobrados_clp=637_000)
    [h] = reglas_de(d)["R09"]
    # 25,19 UF: tramo 2.a, TMC 41,12%, corriente 31,85%: 637.000 * 31,85 / 63,70 = 318.500
    assert h.monto_recalculado_clp == 318_500 and h.exceso_clp == 318_500
    assert "11/2026" in h.texto and "31,85" in h.texto
