"""Notificación de demanda: foto o PDF → tribunal, rol, fecha, tipo de juicio, demandante y monto,
más el plazo para defenderse calculado sin LLM y la alerta "demanda_notificada".

Lectura con Mistral OCR, igual que mistral_ocr.py: PDF con document_annotation_format; foto con OCR
simple y después chat_json. Sin MISTRAL_API_KEY (o con DEFENSOR_MOCK=1) devuelve
backend/fixtures/notificacion_demanda_mock.json.

El plazo y la fecha los calcula este módulo, nunca el LLM:
- Juicio ejecutivo: 4 días hábiles para oponer excepciones, contados desde el requerimiento de pago
  (si no aparece aparte, desde la notificación: mismo día o antes, así que la fecha sale igual o más temprana).
- Días hábiles: se saltan domingos y feriados de backend/config/feriados.json (si existe). El sábado se
  cuenta como hábil, igual que en los plazos de días del Código de Procedimiento Civil: si hubiera duda,
  contar el sábado da una fecha más temprana, nunca una más tardía.
- Artículo: el plan dice art. 459 CPC, pero Croma no tiene el Código de Procedimiento Civil (probado el
  5 dic 2026: "Código de Procedimiento Civil artículo 459" no trae resultados), así que NO se cita artículo.
  Si te notificaron fuera de la comuna del tribunal el plazo puede ser mayor: se avisa y se deriva.
- Otros juicios (ordinario, monitorio, otro): no se calcula plazo; se deriva a abogado igual.

Alerta para el motor: main todavía no tiene la regla de Renato (04:00), así que se devuelve un dict con la
forma de app.modelos.Hallazgo de main (id, deuda_id, regla, salida, articulo, severidad, texto,
requiere_revision, montos en None) con regla "R13-demanda" y "alerta": "demanda_notificada" + "vence"
+ "dias_habiles_restantes" como extras. Para enchufarlo: validar con Hallazgo(**{k: v for k in campos})
y marcar Deuda.demanda_notificada=True y Deuda.fecha_demanda_notificada en la deuda del demandante (van en
"deuda_patch"; sin la fecha, el motor de main asume que la demanda interrumpió la prescripción).
"""
import json
import re
import unicodedata
from datetime import date, datetime, timedelta
from functools import lru_cache
from zoneinfo import ZoneInfo

from app.config import BACKEND_DIR, env, modo_demo
from app.ocr.esquema import Fuente, NotificacionDemanda

FIXTURE = BACKEND_DIR / "fixtures" / "notificacion_demanda_mock.json"
RUTA_FERIADOS = BACKEND_DIR / "config" / "feriados.json"

MAX_BYTES = 6 * 1024 * 1024
EXTENSIONES = {".pdf", ".jpg", ".jpeg", ".png", ".webp"}
DIAS_EXCEPCIONES_EJECUTIVO = 4
REGLA = "R13-demanda"
ALERTA = "demanda_notificada"

_MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre",
          "octubre", "noviembre", "diciembre"]
_DIAS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"]


class ArchivoInvalido(ValueError):
    """Archivo que no es PDF ni imagen."""


class ArchivoIlegible(ArchivoInvalido):
    """Imagen válida pero sin texto legible."""


# --- Días hábiles -------------------------------------------------------------------------------


@lru_cache(maxsize=1)
def feriados() -> frozenset[date]:
    """Feriados de backend/config/feriados.json (el mismo archivo que usa R05 en main). Vacío si no existe."""
    if not RUTA_FERIADOS.exists():
        return frozenset()
    datos = json.loads(RUTA_FERIADOS.read_text())
    return frozenset(date.fromisoformat(f) for f in datos.get("feriados", []))


def es_habil(d: date, libres: frozenset[date] | None = None) -> bool:
    return d.weekday() != 6 and d not in (feriados() if libres is None else libres)


def sumar_habiles(desde: date, n: int, libres: frozenset[date] | None = None) -> date:
    """Último día de un plazo de n días hábiles que empieza a correr el día siguiente a `desde`."""
    d = desde
    contados = 0
    while contados < n:
        d += timedelta(days=1)
        if es_habil(d, libres):
            contados += 1
    return d


def habiles_entre(hoy: date, hasta: date, libres: frozenset[date] | None = None) -> int:
    """Días hábiles que le quedan a la persona, contando hoy si es hábil y el último día."""
    n, d = 0, hoy
    while d <= hasta:
        n += es_habil(d, libres)
        d += timedelta(days=1)
    return n


def fecha_larga(d: date) -> str:
    return f"{_DIAS[d.weekday()]} {d.day} de {_MESES[d.month - 1]} de {d.year}"


def hoy_chile() -> date:
    return datetime.now(ZoneInfo("America/Santiago")).date()


# --- Normalización (determinista) --------------------------------------------------------------


def _sin_tildes(s: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn")


def normalizar_fecha(valor: str) -> str:
    """'2026-12-03', '03-12-2026', '3/12/2026' o '3 de diciembre de 2026' → '2026-12-03'. '' si no se entiende."""
    v = _sin_tildes((valor or "").strip().lower())
    if not v:
        return ""
    if m := re.search(r"(\d{4})-(\d{1,2})-(\d{1,2})", v):
        a, mes, d = m.groups()
    elif m := re.search(r"(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})", v):
        d, mes, a = m.groups()
    elif m := re.search(r"(\d{1,2})\s+de\s+([a-z]+)\s+(?:de|del)?\s*(\d{4})", v):
        d, nombre, a = m.groups()
        if nombre not in _MESES:
            return ""
        mes = _MESES.index(nombre) + 1
    else:
        return ""
    try:
        return date(int(a), int(mes), int(d)).isoformat()
    except ValueError:
        return ""


def normalizar_rol(valor: str) -> str:
    """'Rol: c - 1234 - 2026' → 'C-1234-2026'. Si no calza con letra-número-año, se devuelve limpio tal cual."""
    v = (valor or "").strip().upper()
    if m := re.search(r"\b([A-Z])\s*[-–]\s*(\d{1,7})\s*[-–]\s*(\d{4})\b", v):
        letra, num, anio = m.groups()
        return f"{letra}-{int(num)}-{anio}"
    return re.sub(r"^(ROL|RIT)\s*(N[°º.]?)?\s*:?\s*", "", v).strip()


def rol_valido(rol: str) -> bool:
    return bool(re.fullmatch(r"[A-Z]-\d{1,7}-\d{4}", rol or ""))


def _numeros(texto: str) -> set[int]:
    return {int(n.replace(".", "")) for n in re.findall(r"\d{1,3}(?:\.\d{3})+|\d{4,}", texto or "")}


def normalizar(n: NotificacionDemanda, texto: str = "") -> NotificacionDemanda:
    """Limpia lo que devolvió el OCR. El monto solo se conserva si ese número está en el texto leído
    (así no se muestra un monto que el modelo no leyó del papel)."""
    n = n.model_copy()
    n.rol = normalizar_rol(n.rol)
    n.fecha_notificacion = normalizar_fecha(n.fecha_notificacion)
    n.fecha_requerimiento = normalizar_fecha(n.fecha_requerimiento)
    n.tribunal = " ".join(n.tribunal.split())
    n.demandante = " ".join(n.demandante.split())
    if n.monto_demandado_clp is not None and (n.monto_demandado_clp <= 0
                                              or (texto and n.monto_demandado_clp not in _numeros(texto))):
        n.monto_demandado_clp = None
    return n


# --- Lectura (Mistral OCR o mock) ---------------------------------------------------------------


def _mock() -> NotificacionDemanda:
    return NotificacionDemanda.model_validate(json.loads(FIXTURE.read_text())["notificacion"])


_SISTEMA = (
    "Extraes datos de la notificación de una demanda civil chilena. Responde solo JSON con las claves: "
    "tribunal, rol (formato C-1234-2026), fecha_notificacion (AAAA-MM-DD), fecha_requerimiento "
    "(AAAA-MM-DD o ''), tipo_juicio (ejecutivo|ordinario|monitorio|otro), demandante, monto_demandado_clp "
    "(entero o null). Si un dato no aparece en el texto, déjalo vacío o null: nunca lo inventes. "
    "Es ejecutivo si habla de mandamiento de ejecución, embargo o requerimiento de pago."
)


def tipo_archivo(contenido: bytes, nombre: str) -> str:
    """'pdf' o 'imagen' según los primeros bytes (no solo la extensión). ArchivoInvalido si no es ninguno."""
    if contenido[:5] == b"%PDF-":
        return "pdf"
    if (contenido[:3] == b"\xff\xd8\xff" or contenido[:8] == b"\x89PNG\r\n\x1a\n"
            or (contenido[:4] == b"RIFF" and contenido[8:12] == b"WEBP")):
        return "imagen"
    raise ArchivoInvalido("Sube una foto (JPG, PNG o WEBP) o un PDF de la notificación.")


def _leer_pdf(contenido: bytes, nombre: str) -> tuple[NotificacionDemanda, str]:
    from app.ocr.mistral_ocr import _llamar_ocr

    respuesta = _llamar_ocr(contenido, nombre, NotificacionDemanda, "notificacion_demanda")
    texto = "\n".join(p.get("markdown", "") for p in respuesta.get("pages", []))
    anotacion = json.loads(respuesta.get("document_annotation") or "{}")
    return NotificacionDemanda.model_validate(anotacion), texto


def _leer_imagen(contenido: bytes, nombre: str) -> tuple[NotificacionDemanda, str]:
    from app.agente.mistral import chat_json
    from app.ocr.mistral_ocr import texto_de_imagen

    texto = texto_de_imagen(contenido, nombre)
    if not texto.strip():
        raise ArchivoIlegible("No pudimos leer texto en la foto. Prueba con más luz y la hoja completa.")
    datos = chat_json(_SISTEMA, texto[:12000], temperatura=0)
    if not datos:
        raise RuntimeError("No pudimos interpretar la notificación en este momento.")
    campos = set(NotificacionDemanda.model_fields) - {"fuente"}
    datos = {k: v for k, v in datos.items() if k in campos and v is not None}
    datos["tipo_juicio"] = str(datos.get("tipo_juicio") or "").strip().lower()
    if datos["tipo_juicio"] not in ("ejecutivo", "ordinario", "monitorio", "otro"):
        datos["tipo_juicio"] = "otro"
    monto = datos.get("monto_demandado_clp")
    if not isinstance(monto, (int, float)):
        monto = re.sub(r"\D", "", str(monto or "")) or None
    datos["monto_demandado_clp"] = int(monto) if monto else None
    return NotificacionDemanda.model_validate(datos), texto


def leer_notificacion(contenido: bytes, nombre: str) -> tuple[NotificacionDemanda, str]:
    """(notificación normalizada, modo 'real'|'demo')."""
    tipo = tipo_archivo(contenido, nombre)
    if modo_demo("MISTRAL_API_KEY"):
        return _mock(), "demo"
    n, texto = (_leer_pdf if tipo == "pdf" else _leer_imagen)(contenido, nombre)
    n = normalizar(n, texto)
    n.fuente = Fuente(archivo=nombre, pagina=1, confianza=0.9)
    return n, "real"


# --- Plazo, alerta y mensaje (deterministas) -----------------------------------------------------


def calcular_plazos(n: NotificacionDemanda, hoy: date, libres: frozenset[date] | None = None) -> list[dict]:
    libres = feriados() if libres is None else libres
    inicio = n.fecha_requerimiento or n.fecha_notificacion
    futura = bool(inicio) and date.fromisoformat(inicio) > hoy  # OCR mal leído: no se notifica en el futuro
    if n.tipo_juicio != "ejecutivo" or not inicio or futura:
        motivo = ("No aparece la fecha de notificación." if not inicio
                  else "La fecha de notificación leída es posterior a hoy: revisa la foto." if futura
                  else "En este tipo de juicio no calculamos el plazo: lo confirma el abogado.")
        return [{"tipo": "defensa", "calculado": False, "hasta": None, "motivo": motivo,
                 "advertencia": "El plazo para defenderse en una demanda es corto: no esperes."}]
    desde = date.fromisoformat(inicio)
    hasta = sumar_habiles(desde, DIAS_EXCEPCIONES_EJECUTIVO, libres)
    return [{
        "tipo": "oponer_excepciones",
        "calculado": True,
        "dias_habiles": DIAS_EXCEPCIONES_EJECUTIVO,
        "desde": desde.isoformat(),
        "cuenta_desde": "requerimiento de pago" if n.fecha_requerimiento else "notificación (requerimiento de pago)",
        "hasta": hasta.isoformat(),
        "hasta_texto": fecha_larga(hasta),
        "dias_habiles_restantes": habiles_entre(hoy, hasta, libres) if hoy <= hasta else 0,
        "vencido": hoy > hasta,
        "feriados_considerados": bool(libres),
        "base": "Juicio ejecutivo: 4 días hábiles para oponer excepciones desde el requerimiento de pago "
                "(Código de Procedimiento Civil). Sin domingos ni feriados.",
        "norma": None,  # Croma no trae el CPC: no se cita artículo (ver docstring)
        "advertencia": "Si te notificaron fuera de la comuna del tribunal, el plazo puede ser algo mayor. "
                       "Un abogado debe confirmarlo; mientras tanto, toma esta fecha como límite.",
    }]


def mensaje(plazos: list[dict]) -> str:
    p = plazos[0]
    if p.get("calculado") and not p["vencido"]:
        return (f"Te notificaron una demanda: tienes hasta el {p['hasta_texto']} para defenderte. "
                "Te derivamos a un abogado verificado.")
    if p.get("calculado"):
        return (f"Te notificaron una demanda y el plazo para oponer excepciones habría vencido el {p['hasta_texto']}. "
                "Aún puede haber defensas: te derivamos a un abogado verificado hoy mismo.")
    return ("Te notificaron una demanda: el plazo para defenderte es corto. "
            "Te derivamos a un abogado verificado.")


def hallazgo(n: NotificacionDemanda, plazos: list[dict], deuda_id: str = "") -> dict:
    """Alerta con la forma de app.modelos.Hallazgo (main) + extras de la alerta. Ver docstring del módulo."""
    p = plazos[0]
    return {
        "id": f"hal_{REGLA}_{n.rol or 'sin-rol'}",
        "deuda_id": deuda_id,
        "regla": REGLA,
        "salida": "requiere_revision",
        "articulo": {"norma": "Código de Procedimiento Civil", "art": "", "croma_id": None},
        "severidad": "alta",
        "monto_recalculado_clp": None,
        "exceso_clp": None,
        "texto": mensaje(plazos),
        "requiere_revision": True,
        # extras para alertas (Renato 04:00) y derivación (Renato 04:45)
        "alerta": ALERTA,
        "vence": p.get("hasta"),
        "dias_habiles_restantes": p.get("dias_habiles_restantes"),
        "derivar_abogado": True,
    }


def deuda_patch(n: NotificacionDemanda) -> dict:
    """Campos de app.modelos.Deuda (main). La fecha va siempre: sin ella el motor (_demanda_interrumpe)
    asume que la demanda interrumpió la prescripción aunque se haya notificado después de cumplido el plazo."""
    return {"demanda_notificada": True, "fecha_demanda_notificada": n.fecha_notificacion or None}


def analizar(contenido: bytes, nombre: str, deuda_id: str = "", hoy: date | None = None) -> dict:
    """Punto de entrada del endpoint POST /api/ocr/notificacion."""
    if len(contenido) > MAX_BYTES:
        raise ArchivoInvalido("El archivo supera 6 MB.")
    n, modo = leer_notificacion(contenido, nombre)
    plazos = calcular_plazos(n, hoy or hoy_chile())
    return {
        "notificacion": n.model_dump(),
        "rol_valido": rol_valido(n.rol),
        "plazos": plazos,
        "hallazgo": hallazgo(n, plazos, deuda_id),
        "deuda_patch": deuda_patch(n),
        "mensaje": mensaje(plazos),
        "modo": modo,
    }

