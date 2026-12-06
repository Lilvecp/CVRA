"""Historial de WhatsApp con el cobrador -> contactos para R04 (frecuencia) y R05 (horario).

Parser determinista (regex), sin LLM. Acepta el .txt de "Exportar chat":
- Android es-CL: "dd/mm/aa, HH:MM - Nombre: texto"
- iOS:           "[dd/mm/aa, HH:MM:SS] Nombre: texto"
Tolera mensajes de varias líneas, marcas de dirección invisibles (U+200E) y "a. m./p. m.".

Cada mensaje queda con su origen: "cobrador", "persona" o "sistema" (avisos de WhatsApp).
Los mensajes seguidos del cobrador con menos de 10 minutos entre uno y otro, sin respuesta en medio,
cuentan como una sola gestión: así no se inflan las cifras por un mensaje partido en dos.

Las reglas se corren con el motor real (`app.reglas.motor`, R04 y R05) cuando está disponible.
Si no lo está (rama sin el motor), se usa un verificador local con los mismos parámetros de reglas.yaml.
Inkling (opcional, solo con INKLING_API_KEY) únicamente ayuda a decidir quién es el cobrador cuando el
nombre es ambiguo: nunca cuenta contactos ni decide montos o normas.
"""
from __future__ import annotations

import json
import re
import unicodedata
from collections import defaultdict
from dataclasses import asdict, dataclass
from datetime import date, datetime, time, timedelta
from pathlib import Path

from app.ocr.esquema import Contacto

MAX_BYTES = 2 * 1024 * 1024
VENTANA_GESTION = timedelta(minutes=10)

_INVISIBLES = dict.fromkeys(map(ord, "‎‏‪‫‬‭‮﻿"), None)
_HORA = r"(\d{1,2}):(\d{2})(?::\d{2})?(?:\s*([ap])\.?\s*m\.?)?"
_FECHA = r"(\d{1,2})/(\d{1,2})/(\d{2,4})"
_ANDROID = re.compile(rf"^{_FECHA},?\s+{_HORA}\s+-\s+(.*)$", re.IGNORECASE)
_IOS = re.compile(rf"^\[{_FECHA},?\s+{_HORA}\]\s+(.*)$", re.IGNORECASE)
# Palabras que delatan a una empresa de cobranza en el nombre del contacto.
_PISTAS_COBRADOR = ("cobranza", "cobro", "recupera", "spa", "ltda", "s.a.", "abogad", "juridic", "ejecutiv", "gestion")

# Parámetros de reglas.yaml (R04/R05) por si el motor no está en esta rama. Se leen del motor si existe.
_R04 = {"maximo_otros_por_semana": 2, "dias_minimos_entre_otros": 2}
_R05 = {"dias_habiles": [0, 1, 2, 3, 4, 5], "hora_inicio": "08:00", "hora_fin": "20:00"}
_ARTICULO = {"norma": "Ley 19496", "art": "37 (Ley 21320)"}
_DIAS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"]
_MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sept", "oct", "nov", "dic"]


def _fecha_corta(d: date) -> str:
    """Igual que motor.fecha_corta: "23 nov", con el año si no es el actual."""
    return f"{d.day} {_MESES[d.month - 1]}" + ("" if d.year == date.today().year else f" {d.year}")
_FERIADOS = Path(__file__).resolve().parents[2] / "config" / "feriados.json"


@dataclass
class Mensaje:
    fecha: str  # AAAA-MM-DD
    hora: str  # HH:MM
    autor: str
    origen: str  # cobrador | persona | sistema
    texto: str


def _normal(s: str) -> str:
    s = unicodedata.normalize("NFKD", s.casefold())
    return "".join(c for c in s if not unicodedata.combining(c)).strip()


def _cabecera(linea: str):
    """(fecha, hora, resto) si la línea abre un mensaje nuevo; None si es continuación."""
    m = _IOS.match(linea) or _ANDROID.match(linea)
    if not m:
        return None
    d, mes, a, h, mi, ampm, resto = m.groups()
    anio = int(a) + 2000 if len(a) == 2 else int(a)
    h = int(h)
    if ampm:
        h = h % 12 + (12 if ampm.lower() == "p" else 0)
    try:
        f = date(anio, int(mes), int(d))
        t = time(h, int(mi))
    except ValueError:
        return None
    return f.isoformat(), t.strftime("%H:%M"), resto


def _es_cobrador(autor: str, nombre_cobrador: str | None) -> bool:
    a = _normal(autor)
    if nombre_cobrador:
        n = _normal(nombre_cobrador)
        return bool(n) and (n in a or a in n)
    return any(p in a for p in _PISTAS_COBRADOR)


def parsear(texto: str, nombre_cobrador: str | None = None) -> list[Mensaje]:
    """Lee el chat exportado. Sin nombre_cobrador, decide por el nombre del contacto (SpA, Cobranzas...)."""
    mensajes: list[Mensaje] = []
    for cruda in texto.translate(_INVISIBLES).replace(" ", " ").replace("\xa0", " ").splitlines():
        linea = cruda.rstrip()
        cab = _cabecera(linea.lstrip())
        if cab is None:
            if mensajes and linea.strip():
                mensajes[-1].texto += "\n" + linea.strip()
            continue
        fecha, hora, resto = cab
        autor, sep, cuerpo = resto.partition(": ")
        if not sep:  # aviso del sistema ("Los mensajes y las llamadas están cifrados...")
            mensajes.append(Mensaje(fecha, hora, "", "sistema", resto.strip()))
            continue
        autor = autor.strip()
        origen = "cobrador" if _es_cobrador(autor, nombre_cobrador) else "persona"
        mensajes.append(Mensaje(fecha, hora, autor, origen, cuerpo.strip()))
    return mensajes


def contactos(mensajes: list[Mensaje], deuda_id: str = "") -> list[Contacto]:
    """Gestiones del cobrador como Contacto (medio whatsapp). Ráfagas de menos de 10 min = una gestión."""
    salida: list[Contacto] = []
    ultimo: datetime | None = None
    abierta = False  # la gestión anterior sigue abierta (no respondió nadie en medio)
    for m in mensajes:
        if m.origen == "sistema":
            continue
        if m.origen != "cobrador":
            abierta = False
            continue
        momento = datetime.fromisoformat(f"{m.fecha}T{m.hora}")
        if abierta and ultimo and momento - ultimo < VENTANA_GESTION and salida[-1].cobrador == m.autor:
            salida[-1].texto += "\n" + m.texto
        else:
            salida.append(Contacto(deuda_id=deuda_id, cobrador=m.autor, fecha=m.fecha, hora=m.hora,
                                   medio="whatsapp", texto=m.texto))
        ultimo, abierta = momento, True
    return salida


# --- Reglas -----------------------------------------------------------------


def _motor():
    try:
        from app.modelos import Contacto as ContactoR  # type: ignore
        from app.modelos import Deuda as DeudaR  # type: ignore
        from app.reglas import motor  # type: ignore
        motor.diagnosticar_deuda  # noqa: B018 — confirma la API esperada
        return motor, DeudaR, ContactoR
    except Exception:  # noqa: BLE001
        return None


def _parametros() -> tuple[dict, dict, frozenset[date]]:
    m = _motor()
    if m:
        reglas = m[0].cargar_reglas()
        return reglas["R04"]["parametros"], reglas["R05"]["parametros"], m[0].feriados()
    feriados: frozenset[date] = frozenset()
    if _FERIADOS.exists():
        datos = json.loads(_FERIADOS.read_text(encoding="utf-8"))
        lista = datos.get("feriados", datos) if isinstance(datos, dict) else datos
        feriados = frozenset(date.fromisoformat(f) for f in lista if isinstance(f, str))
    return _R04, _R05, feriados


def _fuera_de_horario(c: Contacto, r05: dict, feriados: frozenset[date]) -> tuple[bool, bool]:
    """(fuera, por_feriado)."""
    f = date.fromisoformat(c.fecha)
    hm = time.fromisoformat(c.hora)
    feriado = f in feriados
    dentro = (f.weekday() in r05["dias_habiles"] and time.fromisoformat(r05["hora_inicio"]) <= hm
              < time.fromisoformat(r05["hora_fin"]) and not feriado)
    return not dentro, feriado


def _semanas(cs: list[Contacto]) -> dict[tuple[int, int], list[date]]:
    por: dict[tuple[int, int], list[date]] = defaultdict(list)
    for c in cs:
        f = date.fromisoformat(c.fecha)
        por[f.isocalendar()[:2]].append(f)
    return {k: sorted(v) for k, v in sorted(por.items())}


def resumen(cs: list[Contacto]) -> dict:
    """total: gestiones del cobrador. fuera_de_horario: gestiones fuera de lunes a sábado 08:00-20:00 o en
    feriado (R05). dias_sobre_frecuencia: días con una gestión que excede R04 (semana con más de 2 gestiones
    por mensaje, o 2 gestiones con menos de 2 días entre ellas)."""
    r04, r05, feriados = _parametros()
    fuera = sum(_fuera_de_horario(c, r05, feriados)[0] for c in cs)
    dias: set[date] = set()
    for fechas in _semanas(cs).values():
        if len(fechas) > r04["maximo_otros_por_semana"]:
            dias.update(fechas)
            continue
        for a, b in zip(fechas, fechas[1:]):
            if (b - a).days < r04["dias_minimos_entre_otros"]:
                dias.update((a, b))
    return {"total": len(cs), "fuera_de_horario": fuera, "dias_sobre_frecuencia": len(dias)}


def _hallazgos_locales(cs: list[Contacto], deuda_id: str) -> list[dict]:
    """Mismo criterio y mismos textos que R04/R05 de reglas.yaml, para ramas sin el motor."""
    r04, r05, feriados = _parametros()
    base = {"deuda_id": deuda_id, "salida": "infraccion_cobranza", "severidad": "media", "articulo": _ARTICULO}
    out: list[dict] = []
    for clave, fechas in _semanas(cs).items():
        lunes = _fecha_corta(date.fromisocalendar(clave[0], clave[1], 1))
        if len(fechas) > r04["maximo_otros_por_semana"]:
            out.append({**base, "regla": "R04", "texto": (
                f"Hubo {len(fechas)} gestiones por mensajes o correo en la semana del {lunes}; la ley permite "
                f"{r04['maximo_otros_por_semana']} por semana.")})
            continue
        for a, b in zip(fechas, fechas[1:]):
            if (b - a).days < r04["dias_minimos_entre_otros"]:
                out.append({**base, "regla": "R04", "texto": (
                    f"Hubo gestiones por mensajes o correo el {_fecha_corta(a)} y el {_fecha_corta(b)}, con menos de "
                    f"{r04['dias_minimos_entre_otros']} días entre ellas.")})
    for c in cs:
        fuera, feriado = _fuera_de_horario(c, r05, feriados)
        if not fuera:
            continue
        f = date.fromisoformat(c.fecha)
        cuando = f"{_DIAS[f.weekday()]} {_fecha_corta(f)}"
        texto = (f"Contacto por {c.medio} el {cuando} a las {c.hora}, día feriado." if feriado else
                 f"Contacto por {c.medio} el {cuando} a las {c.hora}, fuera del horario permitido "
                 f"(lunes a sábado, {r05['hora_inicio']} a {r05['hora_fin']}).")
        out.append({**base, "regla": "R05", "texto": texto})
    return out


def hallazgos(cs: list[Contacto], deuda_id: str = "", acreedor: str = "") -> tuple[list[dict], str]:
    """(hallazgos R04/R05, motor usado: "reglas" | "local"). Montos y normas siempre del motor, nunca de un LLM."""
    m = _motor()
    if not m:
        return _hallazgos_locales(cs, deuda_id), "local"
    motor, DeudaR, ContactoR = m
    deuda = DeudaR(
        id=deuda_id or "whatsapp", acreedor=acreedor or "Acreedor", rut_acreedor="", tipo="otro",
        monto_capital_clp=0, fecha_vencimiento=date.today(),
        contactos=[ContactoR(fecha_hora=f"{c.fecha}T{c.hora}:00", medio="whatsapp", fuente="whatsapp")
                   for c in cs],
    )
    hs = [h for h in motor.diagnosticar_deuda(deuda, date.today()) if h.regla in ("R04", "R05")]
    return [h.model_dump(mode="json") for h in hs], "reglas"


# --- Inkling (opcional) ------------------------------------------------------

_SISTEMA_INKLING = (
    "Recibes los autores de un chat de WhatsApp entre una persona endeudada y una empresa de cobranza, con "
    "algunos mensajes de cada uno. Responde solo JSON: {\"cobrador\": [autores que cobran], "
    "\"persona\": [autores que son la persona endeudada]}. No inventes autores."
)


def clasificar_autores_inkling(mensajes: list[Mensaje]) -> dict[str, str] | None:
    """Pide a Inkling quién es el cobrador cuando el nombre no lo dice. None sin clave o si falla."""
    try:
        from app.llm import inkling  # type: ignore
    except Exception:  # noqa: BLE001
        return None
    if not inkling.disponible():
        return None
    muestras: dict[str, list[str]] = defaultdict(list)
    for m in mensajes:
        if m.autor and len(muestras[m.autor]) < 5:
            muestras[m.autor].append(m.texto[:200])
    r = inkling.chat_json(_SISTEMA_INKLING, json.dumps(muestras, ensure_ascii=False))
    if not r:
        return None
    autores = set(muestras)
    out = {a: "cobrador" for a in r.get("cobrador", []) if a in autores}
    out.update({a: "persona" for a in r.get("persona", []) if a in autores and a not in out})
    return out or None


def analizar(texto: str, nombre_cobrador: str | None = None, deuda_id: str = "", acreedor: str = "",
             usar_inkling: bool = True) -> dict:
    """Chat completo -> {contactos, mensajes, resumen, hallazgos, motor, clasificacion}."""
    mensajes = parsear(texto, nombre_cobrador)
    clasificacion = "nombre_cobrador" if nombre_cobrador else "pistas_en_nombre"
    if not nombre_cobrador and usar_inkling and not any(m.origen == "cobrador" for m in mensajes):
        roles = clasificar_autores_inkling(mensajes)
        if roles:
            for m in mensajes:
                m.origen = roles.get(m.autor, m.origen)
            clasificacion = "inkling"
    cs = contactos(mensajes, deuda_id)
    hs, motor = hallazgos(cs, deuda_id, acreedor)
    return {
        "contactos": [c.model_dump() for c in cs],
        "mensajes": [asdict(m) for m in mensajes],
        "resumen": resumen(cs),
        "hallazgos": hs,
        "motor": motor,
        "clasificacion": clasificacion,
    }
