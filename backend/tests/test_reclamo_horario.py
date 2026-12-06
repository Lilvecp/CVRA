"""El reclamo marca "Fuera de horario" con el mismo criterio que R05 en el motor (D25, D77)."""
from datetime import datetime
from zoneinfo import ZoneInfo

from app.agente.redactor import _fuera_horario
from app.modelos import Contacto, Deuda
from app.reglas import motor


def _r05_dispara(fecha: str, hora: str) -> bool:
    d = Deuda(id="deu_x", acreedor="A", rut_acreedor="97.000.000-3", tipo="tarjeta", monto_capital_clp=1,
              fecha_vencimiento="2026-01-01",
              contactos=[Contacto(fecha_hora=datetime.fromisoformat(f"{fecha}T{hora}").replace(
                  tzinfo=ZoneInfo("America/Santiago")), medio="llamada")])
    return bool(motor._r05(d, lambda regla, **c: c))


def test_reclamo_y_motor_coinciden():
    # 2026-12-01 martes, 2026-12-05 sábado, 2026-12-06 domingo (sin feriados en esas fechas)
    for fecha in ("2026-12-01", "2026-12-05", "2026-12-06"):
        for hora in ("07:59", "08:00", "12:00", "15:00", "19:59", "20:00", "22:30"):
            assert _fuera_horario(fecha, hora) == _r05_dispara(fecha, hora), (fecha, hora)
