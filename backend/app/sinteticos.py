"""Casos SIMULADOS para la bandeja del estudio (docs/demo-y-pitch.md: "100 casos sintéticos,
generados por API, se dice en voz alta").

Deterministas: la misma semilla y fecha dan los mismos casos. Nombres, RUT de usuario y
teléfonos son ficticios a propósito (RUT "SIM-0001") para no coincidir con personas reales.
"""

from __future__ import annotations

import random
from datetime import date, datetime, time, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from app.modelos import CasoCrear, Contacto, DeudaIn, Fuente, Reconocimiento, Usuario
from app.reglas.motor import sumar_meses, tmc_vigente, valor_uf

CL = ZoneInfo("America/Santiago")

ACREEDORES = [  # ficticios
    ("Banco Austral", "Recupera Chile SpA"),
    ("Financiera Andina", "Cobranzas Delta SpA"),
    ("Tienda Rubí", "Gestión Norte Ltda"),
    ("Caja Ejemplo Sur", None),
    ("Automotriz Sur", "Recupera Chile SpA"),
]
NOMBRES = ["Andrés", "Camila", "Jorge", "Valentina", "Luis", "Francisca", "Pedro", "Daniela", "Matías", "Javiera"]
INICIALES = "ABCDEFGHIJKLMNOPRSTV"
# Tope de la tasa pactada en los casos simulados (% anual). La TMC de consumo ronda 31% a 42%: un 70% no
# se lo cree nadie en el pitch (revisión del 6 dic, 03:00).
TASA_MAXIMA_SIMULADA = 45.0

# Perfiles de deuda y su peso: qué tipo de hallazgo se busca que aparezca.
PERFILES = [
    ("pagare_prescrito", 18),
    ("pagare_por_prescribir", 10),
    ("pagare_reconocido", 8),
    ("civil_prescrita", 8),
    ("gastos_sobre_tope", 16),
    ("gastos_antes_de_20_dias", 6),
    ("cobranza_abusiva", 12),
    ("tasa_alta", 10),
    ("limpia", 12),
]


def _rut_ficticio(rng: random.Random) -> str:
    """RUT de empresa ficticio con dígito verificador válido (76 a 79 millones)."""
    from app.reglas.motor import digito_verificador

    cuerpo = str(rng.randint(76_000_000, 79_999_999))
    return f"{int(cuerpo):,}".replace(",", ".") + "-" + digito_verificador(cuerpo)


def _contacto(dia: date, hora: int, minuto: int, medio: str) -> Contacto:
    return Contacto(fecha_hora=datetime.combine(dia, time(hora, minuto), CL), medio=medio, fuente="simulado")


def _deuda(rng: random.Random, perfil: str, hoy: date, ruts: dict[str, str]) -> DeudaIn:
    acreedor, cobrador = rng.choice(ACREEDORES)
    capital = rng.randrange(150_000, 5_000_000, 1_000)
    base = dict(
        acreedor=acreedor,
        rut_acreedor=ruts[acreedor],
        cobrador=cobrador,
        rut_cobrador=ruts[cobrador] if cobrador else None,
        operacion=f"OP-{rng.randint(100000, 999999)}",
        monto_capital_clp=capital,
        fuente=Fuente(archivo="simulado", confianza=1.0),
    )
    meses_atras = lambda a, b: sumar_meses(hoy, -rng.randint(a, b)) - timedelta(days=rng.randint(0, 27))

    if perfil == "pagare_prescrito":
        return DeudaIn(**base, tipo="pagare", fecha_vencimiento=meses_atras(13, 40))
    if perfil == "pagare_por_prescribir":
        # vence entre 3 y 30 días: "plazos que vencen este mes"
        limite = hoy + timedelta(days=rng.randint(3, 30))
        return DeudaIn(**base, tipo="pagare", fecha_vencimiento=sumar_meses(limite, -12))
    if perfil == "pagare_reconocido":
        venc = meses_atras(13, 30)
        reco = venc + timedelta(days=rng.randint(60, (hoy - venc).days - 1))
        return DeudaIn(
            **base, tipo="pagare", fecha_vencimiento=venc,
            reconocimientos=[Reconocimiento(fecha=reco, medio=rng.choice(["whatsapp", "llamada", "abono"]))],
        )
    if perfil == "civil_prescrita":
        return DeudaIn(**base, tipo=rng.choice(["tarjeta", "credito_consumo"]), fecha_vencimiento=meses_atras(38, 84))
    if perfil == "gastos_sobre_tope":
        return DeudaIn(
            **base, tipo="tarjeta", fecha_vencimiento=meses_atras(2, 10),
            gastos_cobranza_cobrados_clp=int(round(capital * rng.uniform(0.12, 0.20), -3)),
            dias_atraso_cobro_gastos=rng.randint(25, 120),
        )
    if perfil == "gastos_antes_de_20_dias":
        return DeudaIn(
            **base, tipo="credito_consumo", fecha_vencimiento=hoy - timedelta(days=rng.randint(25, 60)),
            gastos_cobranza_cobrados_clp=int(round(capital * 0.08, -3)), dias_atraso_cobro_gastos=rng.randint(5, 19),
        )
    if perfil == "cobranza_abusiva":
        lunes = hoy - timedelta(days=hoy.weekday() + 7 * rng.randint(1, 4))
        contactos = [_contacto(lunes, 10, 15, "llamada"), _contacto(lunes + timedelta(days=2), 21, 40, "llamada")]
        if rng.random() < 0.5:
            contactos.append(_contacto(lunes + timedelta(days=6), 11, 0, "whatsapp"))  # domingo
        return DeudaIn(**base, tipo="tarjeta", fecha_vencimiento=meses_atras(2, 8), contactos=contactos)
    if perfil == "tasa_alta":
        # R09 solo se dispara si config/tmc.json tiene el período del pacto. Tasa creíble (D91): entre
        # 1 y 4 puntos sobre la TMC del tramo, nunca sobre TASA_MAXIMA_SIMULADA. Mismo número de sorteos
        # que antes, para que los demás casos de la semilla no cambien (cas_24 sigue siendo el mismo).
        # Como meses_atras(12, 36), pero guardando meses y días para que los intereses no dependan de la fecha.
        meses, dias = rng.randint(12, 36), rng.randint(0, 27)
        pacto = sumar_meses(hoy, -meses) - timedelta(days=dias)
        vencimiento = meses_atras(2, 8)
        sobre_tmc = rng.uniform(1.0, 4.0)
        tmc = tmc_vigente(pacto, Decimal(capital) / Decimal(valor_uf()))
        tasa = round(min((tmc if tmc is not None else 38.0) + sobre_tmc, TASA_MAXIMA_SIMULADA), 1)
        # Intereses ya cobrados: una parte (30% a 90%) de lo que rinde la tasa desde el pacto, interés simple.
        anos = Decimal(meses) / 12 + Decimal(dias) / 365
        cobrado = Decimal(capital) * Decimal(str(tasa)) / 100 * anos * Decimal(str(rng.uniform(0.3, 0.9)))
        return DeudaIn(
            **base, tipo="credito_consumo", fecha_vencimiento=vencimiento, fecha_pacto=pacto,
            tasa_interes_anual_pct=tasa,
            intereses_cobrados_clp=int(round(cobrado, -3)),
        )
    return DeudaIn(**base, tipo=rng.choice(["tarjeta", "credito_consumo"]), fecha_vencimiento=meses_atras(1, 6))


def generar(n: int, hoy: date, semilla: int = 42) -> list[CasoCrear]:
    return [caso for caso, _ in generar_etiquetado(n, hoy, semilla)]


def generar_etiquetado(n: int, hoy: date, semilla: int = 42) -> list[tuple[CasoCrear, list[str]]]:
    """Como generar(), con el perfil de cada deuda (la "verdad" para scripts/evaluacion_motor.py).
    Mismos sorteos en el mismo orden: los casos son idénticos a los de generar()."""
    rng = random.Random(semilla)
    ruts = {nombre: _rut_ficticio(rng) for par in ACREEDORES for nombre in par if nombre}
    perfiles, pesos = zip(*PERFILES)
    casos = []
    for i in range(1, n + 1):
        elegidos = []
        deudas = []
        for _ in range(rng.randint(1, 4)):
            perfil = rng.choices(perfiles, pesos)[0]
            elegidos.append(perfil)
            deudas.append(_deuda(rng, perfil, hoy, ruts))
        casos.append((
            CasoCrear(
                usuario=Usuario(
                    rut=f"SIM-{i:04d}",
                    telefono="+56900000000",
                    nombre=f"{rng.choice(NOMBRES)} {rng.choice(INICIALES)}. (simulado)",
                ),
                techo_clp=None,
                deudas=deudas,
            ),
            elegidos,
        ))
    return casos
