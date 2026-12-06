"""Revisar el contrato antes de firmar (A-9, docs/tareas-domingo.md).

La persona sube la foto o el PDF de la hoja resumen de un crédito de consumo (el formato estándar que entrega el
banco: monto, plazo, cuota, tasa, CAE, costo total, seguros, comisiones y gastos).

Lectura:
- Mistral OCR saca el texto (mistral_ocr.texto_de_imagen, foto o PDF). Inkling lo ordena en JSON
  (inkling.chat_json con deadline); si Inkling no responde, Mistral chat_json (el mismo modelo que la simulación).
  Cada cifra que devuelve el LLM tiene que estar en el texto del OCR; si no, se descarta (`descartados`).
- Sin MISTRAL_API_KEY (o con DEFENSOR_MOCK=1): fixtures/hoja_resumen_mock.json, la misma hoja ficticia de
  fixtures/hoja_resumen_ejemplo.png. Si la hoja subida ES ese ejemplo y fallan Inkling y Mistral, también el mock
  (son las mismas cifras). Con una hoja real que no se pudo leer: error (502), nunca cifras de otra hoja.

Revisión (determinista, sin LLM):
1. Tasa vs TMC: el motor de reglas evalúa R09 (motor.diagnosticar_deuda) con la tasa anual, la fecha de la hoja y
   el monto del crédito, con la misma tabla (config/tmc.json), el mismo tramo en UF (motor.tramo_tmc, UF de
   config/uf.json) y el mismo texto que en una deuda. Tasa anual: la impresa; si no viene, la mensual × 12 (la
   misma relación que usa simulacion.py para comparar con la CAE). Monto del tramo: el bruto (capital del crédito);
   si no viene, el líquido. Fecha: la de la hoja si está en el texto y no es futura; si no, hoy. La tabla es de
   operaciones de 90 días o más: con un plazo menor a 3 meses no se compara.
2. Seguros y comisiones: cada uno queda "para revisar" con su costo, como dato. Nunca se dice si es voluntario u
   obligatorio; solo si Croma trae el texto del art. 17 B letra d) de la Ley 19.496 se cita (simulacion.norma_seguros).
3. Simulador de Renato (D85, app/plan/prevencion.py): monto, cuotas y valor cuota (simulacion.para_simulador), con
   el ingreso y las cuotas actuales si vienen, para la carga sobre el ingreso.

Explicación en simple con Inkling (presupuesto acotado) revisada por app.llm.revisor y por el chequeo propio de la
simulación (toda cifra tiene que estar en los hechos); si no aprueba, la determinista.
"""
from __future__ import annotations

import hashlib
import json
import logging
import re
import time
from datetime import date
from decimal import Decimal
from functools import lru_cache

from pydantic import BaseModel, Field

from app.config import BACKEND_DIR, modo_demo
from app.ocr import simulacion as sc
from app.ocr.esquema import Fuente
from app.ocr.simulacion import Cargo, Seguro

log = logging.getLogger(__name__)

FIXTURE = BACKEND_DIR / "fixtures" / "hoja_resumen_mock.json"
EJEMPLO = BACKEND_DIR / "fixtures" / "hoja_resumen_ejemplo.png"
MAX_BYTES = sc.MAX_BYTES
MAX_CUOTAS = sc.MAX_CUOTAS
PLAZO_MINIMO_TMC_MESES = 3  # config/tmc.json: operaciones de 90 días o más

DEADLINE_EXTRACCION_S = 15.0  # Inkling ordena el texto del OCR (razona: más lento que escribir una frase)
TIMEOUT_MISTRAL_S = 30
DEADLINE_EXPLICACION_S = 5.0  # en vivo (6 dic 2026): 2,5 a 3,4 s
DEADLINE_REVISION_S = 2.0
TOL_TASA_ANUAL = 0.05  # puntos: tasa anual impresa vs mensual × 12

ArchivoInvalido = sc.ArchivoInvalido
ArchivoIlegible = sc.ArchivoIlegible


class Comision(BaseModel):
    nombre: str = Field("", description="Nombre de la comisión tal como aparece")
    monto_clp: int | None = Field(None, description="Monto en pesos, entero, solo si aparece")
    mensual: bool = Field(False, description="true si se cobra en cada cuota")


class HojaResumen(BaseModel):
    institucion: str = ""
    producto: str = ""
    fecha: str = Field("", description="Fecha ISO de la hoja resumen")
    monto_liquido_clp: int | None = None
    monto_bruto_clp: int | None = None
    plazo_meses: int | None = None
    cuotas: int | None = None
    valor_cuota_clp: int | None = None
    tasa_interes_mensual_pct: float | None = None
    tasa_interes_anual_pct: float | None = None
    cae_pct: float | None = None
    costo_total_clp: int | None = None
    seguros: list[Seguro] = Field(default_factory=list)
    comisiones: list[Comision] = Field(default_factory=list)
    impuesto_timbres_clp: int | None = None
    gastos_notariales_clp: int | None = None
    otros_gastos: list[Cargo] = Field(default_factory=list)
    fuente: Fuente | None = None


# --- Lectura -------------------------------------------------------------------------------------

_SISTEMA_EXTRAER = (
    "Extraes datos de la hoja resumen de un crédito de consumo chileno (formato estándar que entrega el banco). "
    "Responde solo JSON con las claves: institucion, producto, fecha (fecha de la hoja, AAAA-MM-DD o ''), "
    "monto_liquido_clp (lo que recibe la persona), monto_bruto_clp (monto bruto o total del crédito), plazo_meses, "
    "cuotas (número de cuotas), valor_cuota_clp, tasa_interes_mensual_pct (número, p. ej. 1.89), "
    "tasa_interes_anual_pct (solo si aparece impresa), cae_pct, costo_total_clp, seguros (lista de {nombre, "
    "costo_clp, mensual}), comisiones (lista de {nombre, monto_clp, mensual}), impuesto_timbres_clp, "
    "gastos_notariales_clp, otros_gastos (lista de {nombre, monto_clp}). Montos en pesos como enteros sin puntos. "
    "Copia las cifras tal como aparecen: nunca las calcules ni las inventes. Si un dato no aparece, null o lista vacía."
)


def _mock() -> HojaResumen:
    return HojaResumen.model_validate(json.loads(FIXTURE.read_text())["hoja"])


@lru_cache
def _huella_ejemplo() -> str:
    return hashlib.sha256(EJEMPLO.read_bytes()).hexdigest() if EJEMPLO.exists() else ""


def es_ejemplo(contenido: bytes) -> bool:
    """True si el archivo es exactamente la hoja ficticia de fixtures/hoja_resumen_ejemplo.png."""
    return bool(_huella_ejemplo()) and hashlib.sha256(contenido).hexdigest() == _huella_ejemplo()


def _si(v) -> bool:
    return str(v).strip().lower() in ("true", "1", "si", "sí")


def desde_dict(datos: dict) -> HojaResumen:
    """Respuesta del LLM (cifras como número o como texto '$54.000', '1,89%') → HojaResumen."""
    datos = datos if isinstance(datos, dict) else {}
    txt = lambda k: " ".join(str(datos.get(k) or "").split())  # noqa: E731
    seguros = [Seguro(nombre=" ".join(str(s.get("nombre") or "Seguro").split()), costo_clp=sc.a_entero(s.get("costo_clp")),
                      mensual=_si(s.get("mensual")))
               for s in datos.get("seguros") or [] if isinstance(s, dict) and (s.get("nombre") or s.get("costo_clp"))]
    comisiones = [Comision(nombre=" ".join(str(c.get("nombre") or "Comisión").split()),
                           monto_clp=sc.a_entero(c.get("monto_clp")), mensual=_si(c.get("mensual")))
                  for c in datos.get("comisiones") or [] if isinstance(c, dict) and (c.get("nombre") or c.get("monto_clp"))]
    otros = [Cargo(nombre=" ".join(str(c.get("nombre") or "Gasto").split()), monto_clp=sc.a_entero(c.get("monto_clp")))
             for c in datos.get("otros_gastos") or [] if isinstance(c, dict)]
    cuotas, plazo = sc.a_entero(datos.get("cuotas")), sc.a_entero(datos.get("plazo_meses"))
    return HojaResumen(
        institucion=txt("institucion"), producto=txt("producto"), fecha=txt("fecha"),
        monto_liquido_clp=sc.a_entero(datos.get("monto_liquido_clp")),
        monto_bruto_clp=sc.a_entero(datos.get("monto_bruto_clp")),
        plazo_meses=plazo if plazo and plazo <= MAX_CUOTAS else None,
        cuotas=cuotas if cuotas and cuotas <= MAX_CUOTAS else None,
        valor_cuota_clp=sc.a_entero(datos.get("valor_cuota_clp")),
        tasa_interes_mensual_pct=sc.a_porcentaje(datos.get("tasa_interes_mensual_pct")),
        tasa_interes_anual_pct=sc.a_porcentaje(datos.get("tasa_interes_anual_pct")),
        cae_pct=sc.a_porcentaje(datos.get("cae_pct")),
        costo_total_clp=sc.a_entero(datos.get("costo_total_clp")),
        seguros=seguros, comisiones=comisiones,
        impuesto_timbres_clp=sc.a_entero(datos.get("impuesto_timbres_clp")),
        gastos_notariales_clp=sc.a_entero(datos.get("gastos_notariales_clp")),
        otros_gastos=otros,
    )


_FECHA_TEXTO = re.compile(r"\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{4}|\d{1,2}\s+de\s+\w+\s+(?:de|del)?\s*\d{4}",
                          re.IGNORECASE)


def fechas_texto(texto: str) -> set[str]:
    from app.ocr.demanda import normalizar_fecha

    return {f for m in _FECHA_TEXTO.finditer(texto or "") if (f := normalizar_fecha(m.group()))}


_CAMPOS_CLP = ("monto_liquido_clp", "monto_bruto_clp", "valor_cuota_clp", "costo_total_clp", "impuesto_timbres_clp",
               "gastos_notariales_clp")
_CAMPOS_NUM = ("plazo_meses", "cuotas", "tasa_interes_mensual_pct", "tasa_interes_anual_pct", "cae_pct")


def normalizar(h: HojaResumen, texto: str) -> tuple[HojaResumen, list[str]]:
    """Deja solo las cifras (y la fecha) que están en el texto leído por el OCR. Devuelve (hoja, descartados)."""
    from app.ocr.demanda import normalizar_fecha

    h = h.model_copy(deep=True)
    descartados: list[str] = []
    leidos = sc.numeros_texto(texto)
    for campo in (*_CAMPOS_CLP, *_CAMPOS_NUM):
        v = getattr(h, campo)
        if v is not None and round(float(v), 2) not in leidos:
            setattr(h, campo, None)
            descartados.append(campo)
    for nombre, items, attr in (("seguros", h.seguros, "costo_clp"), ("comisiones", h.comisiones, "monto_clp"),
                                ("otros_gastos", h.otros_gastos, "monto_clp")):
        for i, item in enumerate(items):
            if getattr(item, attr) is not None and float(getattr(item, attr)) not in leidos:
                setattr(item, attr, None)
                descartados.append(f"{nombre}[{i}].{attr}")
    fecha = normalizar_fecha(h.fecha)
    if fecha and fecha not in fechas_texto(texto):
        fecha = ""
        descartados.append("fecha")
    h.fecha = fecha
    return h, descartados


def _estructurar(texto: str) -> tuple[dict | None, str]:
    """(JSON de la hoja, 'inkling' | 'mistral'). Inkling con deadline; si no responde, Mistral."""
    from app.agente import mistral
    from app.llm import inkling

    usuario = texto[:12000]
    inicio = time.monotonic()
    datos = inkling.chat_json(_SISTEMA_EXTRAER, usuario, timeout=DEADLINE_EXTRACCION_S,
                              deadline=inicio + DEADLINE_EXTRACCION_S)
    if isinstance(datos, dict) and datos:
        return datos, "inkling"
    datos = mistral.chat_json(_SISTEMA_EXTRAER, usuario, temperatura=0, modelo=sc.MODELO_ESTRUCTURA,
                              timeout=TIMEOUT_MISTRAL_S)
    if isinstance(datos, dict) and datos:
        return datos, "mistral"
    return None, ""


def leer_hoja(contenido: bytes, nombre: str) -> tuple[HojaResumen, list[str], str, str]:
    """(hoja normalizada, descartados, modo 'real'|'demo', extracción 'inkling'|'mistral'|'mock')."""
    from app.ocr import mistral_ocr

    try:
        sc.tipo_archivo(contenido)
    except ArchivoInvalido as e:
        raise ArchivoInvalido("Sube una foto (JPG, PNG o WEBP) o un PDF de la hoja resumen.") from e
    if modo_demo("MISTRAL_API_KEY"):
        return _mock(), [], "demo", "mock"
    ejemplo = es_ejemplo(contenido)
    try:
        texto = mistral_ocr.texto_de_imagen(contenido, nombre)
    except Exception:
        if ejemplo:
            log.warning("Mistral OCR falló con la hoja de ejemplo: se usa el mock (mismas cifras)")
            return _mock(), [], "demo", "mock"
        raise
    if not texto.strip():
        raise ArchivoIlegible("No pudimos leer texto en la hoja. Prueba con más luz y la hoja completa.")
    datos, modelo = _estructurar(texto)
    if datos is None:
        if ejemplo:
            log.warning("Inkling y Mistral fallaron con la hoja de ejemplo: se usa el mock (mismas cifras)")
            return _mock(), [], "demo", "mock"
        raise RuntimeError("No pudimos interpretar la hoja resumen en este momento.")
    hoja, descartados = normalizar(desde_dict(datos), texto)
    hoja.fuente = Fuente(archivo=nombre, pagina=1, confianza=0.9)
    return hoja, descartados, "real", modelo


# --- 1. Tasa de interés vs TMC (motor de reglas, R09) ------------------------------------------


def tasa_anual(h: HojaResumen) -> tuple[float | None, str]:
    """(tasa anual %, origen): la impresa ('anual_impresa') o la mensual × 12 ('mensual_x12')."""
    if h.tasa_interes_anual_pct:
        return h.tasa_interes_anual_pct, "anual_impresa"
    if h.tasa_interes_mensual_pct:
        return round(h.tasa_interes_mensual_pct * 12, 2), "mensual_x12"
    return None, ""


def fecha_de_pacto(h: HojaResumen, hoy: date) -> tuple[date, str]:
    """(fecha para la TMC, origen 'hoja' | 'hoy'). La de la hoja si es válida y no futura; si no, hoy."""
    try:
        f = date.fromisoformat(h.fecha) if h.fecha else None
    except ValueError:
        f = None
    return (f, "hoja") if f and f <= hoy else (hoy, "hoy")


@lru_cache
def _url_fuente_tmc() -> str:
    from app.reglas import motor

    nota = json.loads(motor.RUTA_TMC.read_text(encoding="utf-8")).get("nota", "")
    m = re.search(r"https?://[^\s)]+", nota)
    return m.group(0).rstrip(".,") if m else ""


def _periodo(fecha: date, certificado: str | None) -> dict:
    from app.reglas import motor

    for p in motor.tabla_tmc():
        if p.get("certificado") == certificado and date.fromisoformat(p["desde"]) <= fecha <= date.fromisoformat(p["hasta"]):
            return p
    return {}


def comparar_tmc(h: HojaResumen, hoy: date) -> tuple[dict, list[dict]]:
    """(tasa_vs_tmc, hallazgos R09 del motor). La comparación y el texto son los del motor (R09)."""
    from app.modelos import Deuda
    from app.reglas import motor

    tasa, origen_tasa = tasa_anual(h)
    fecha, origen_fecha = fecha_de_pacto(h, hoy)
    monto = h.monto_bruto_clp or h.monto_liquido_clp
    plazo = h.plazo_meses or h.cuotas
    uf = motor.valor_uf()
    salida: dict = {
        "estado": "", "supera_tmc": None, "tasa_anual_pct": tasa, "origen_tasa": origen_tasa,
        "fecha": fecha.isoformat(), "origen_fecha": origen_fecha, "monto_clp": monto,
        "monto_uf": round(monto / uf, 2) if monto else None, "uf_clp": uf, "tmc_anual_pct": None,
        "corriente_anual_pct": None, "certificado": None, "literal": None, "vigencia": None, "fuente": None,
        "texto": "",
    }
    if tasa is None:
        salida.update(estado="sin_tasa", texto="La hoja no trae una tasa de interés legible: no pudimos compararla "
                                               "con la tasa máxima convencional.")
        return salida, []
    if not monto:
        salida.update(estado="sin_monto", texto="La hoja no trae el monto del crédito legible: sin él no sabemos qué "
                                                "tasa máxima convencional corresponde.")
        return salida, []
    if plazo and plazo < PLAZO_MINIMO_TMC_MESES:
        salida.update(estado="plazo_menor_a_90_dias",
                      texto="La tabla de tasa máxima convencional que usamos es para créditos de 90 días o más: "
                            "no la comparamos con este plazo.")
        return salida, []
    tramo = motor.tramo_tmc(fecha, Decimal(monto) / Decimal(uf))
    if tramo is None:
        salida.update(estado="sin_tabla_para_la_fecha",
                      texto="No tenemos la tasa máxima convencional para esa fecha: revísala en la CMF.")
        return salida, []
    periodo = _periodo(fecha, tramo.get("certificado"))
    salida.update(
        tmc_anual_pct=float(tramo["tmc_anual_pct"]),
        corriente_anual_pct=float(tramo["corriente_anual_pct"]) if tramo.get("corriente_anual_pct") is not None else None,
        certificado=tramo.get("certificado"), literal=tramo.get("literal"),
        vigencia={"desde": periodo["desde"], "hasta": periodo["hasta"]} if periodo else None,
        fuente={"nombre": f"CMF, certificado {tramo.get('certificado')}" if tramo.get("certificado") else "CMF",
                "url": periodo.get("fuente") or _url_fuente_tmc()},
    )
    deuda = Deuda(id="contrato", acreedor=h.institucion or "Institución del crédito", rut_acreedor="",
                  tipo="credito_consumo", monto_capital_clp=monto,
                  fecha_vencimiento=motor.sumar_meses(fecha, plazo or 0), tasa_interes_anual_pct=tasa,
                  fecha_pacto=fecha)
    hallazgos = [x.model_dump(mode="json") for x in motor.diagnosticar_deuda(deuda, hoy, uf) if x.regla == "R09"]
    if hallazgos:
        salida.update(estado="supera", supera_tmc=True, texto=hallazgos[0]["texto"])
    else:
        salida.update(estado="no_supera", supera_tmc=False,
                      texto=(f"La tasa de interés de {sc._pct(tasa)} anual no supera la tasa máxima convencional de "
                             f"{sc._pct(salida['tmc_anual_pct'])} vigente al {fecha.isoformat()} "
                             f"(CMF, certificado {tramo.get('certificado')})."))
    return salida, hallazgos


# --- 2. Seguros y comisiones para revisar -------------------------------------------------------


def para_revisar(h: HojaResumen) -> list[dict]:
    """Cada seguro y comisión, con su costo, como dato para revisar. Sin juicio sobre si es voluntario u obligatorio."""
    salida = []
    for s in h.seguros:
        costo = f" por {sc._clp(s.costo_clp)}" + (" al mes" if s.mensual else "") if s.costo_clp else ""
        salida.append({"tipo": "seguro", "nombre": s.nombre, "costo_clp": s.costo_clp, "mensual": s.mensual,
                       "estado": "para_revisar",
                       "texto": f"{s.nombre}{costo}: pide por escrito qué cubre antes de firmar."})
    for c in h.comisiones:
        costo = f" por {sc._clp(c.monto_clp)}" + (" al mes" if c.mensual else "") if c.monto_clp else ""
        salida.append({"tipo": "comision", "nombre": c.nombre, "costo_clp": c.monto_clp, "mensual": c.mensual,
                       "estado": "para_revisar",
                       "texto": f"{c.nombre}{costo}: pregunta a qué corresponde y cuándo se cobra."})
    return salida


# --- 3. Coherencia y simulador (reutiliza la simulación) ---------------------------------------


def a_simulacion(h: HojaResumen) -> sc.SimulacionCredito:
    """La hoja con la forma de la simulación, para reusar su coherencia y el payload del simulador de Renato.
    Las comisiones mensuales van en la cuota, no en el monto bruto: no se suman a los cargos."""
    cargos = [Cargo(nombre=c.nombre, monto_clp=c.monto_clp) for c in h.comisiones if not c.mensual] + list(h.otros_gastos)
    return sc.SimulacionCredito(
        institucion=h.institucion, producto=h.producto, fecha_simulacion=h.fecha,
        monto_liquido_clp=h.monto_liquido_clp, monto_bruto_clp=h.monto_bruto_clp, cuotas=h.cuotas,
        valor_cuota_clp=h.valor_cuota_clp, tasa_interes_mensual_pct=h.tasa_interes_mensual_pct, cae_pct=h.cae_pct,
        costo_total_clp=h.costo_total_clp, seguros=h.seguros, impuesto_timbres_clp=h.impuesto_timbres_clp,
        gastos_notariales_clp=h.gastos_notariales_clp, otros_cargos=cargos, fuente=h.fuente,
    )


def revisar_coherencia(h: HojaResumen) -> list[dict]:
    salida = sc.revisar_coherencia(a_simulacion(h))
    if any(c.mensual for c in h.comisiones):  # la cuota incluye la comisión: no se compara con la tasa sola
        salida = [i for i in salida if i["tipo"] != "cuota"]
    mensual, anual = h.tasa_interes_mensual_pct, h.tasa_interes_anual_pct
    if mensual and anual and abs(anual - mensual * 12) > TOL_TASA_ANUAL:
        salida.append({
            "tipo": "tasa_anual", "leido_pct": anual, "calculado_pct": round(mensual * 12, 2),
            "texto": (f"La tasa anual informada ({sc._pct(anual)}) no es la mensual por 12 "
                      f"({sc._pct(mensual * 12)}): pide que te expliquen la diferencia."),
        })
    return salida


# --- Explicación ---------------------------------------------------------------------------------


def hechos(h: HojaResumen, tmc: dict, hallazgos: list[dict], revisar: list[dict], incoherencias: list[dict],
           simulador: dict | None, norma: dict | None) -> dict:
    """Las únicas cifras que puede usar la explicación (formateadas como se muestran)."""
    sim = a_simulacion(h)
    base = sc.hechos(sim, incoherencias, norma)
    base.pop("seguros", None)
    base.pop("otros_cargos", None)
    if h.tasa_interes_anual_pct:
        base["tasa_interes_anual"] = sc._pct(h.tasa_interes_anual_pct)
    if h.plazo_meses:
        base["plazo_meses"] = h.plazo_meses
    base["tasa_vs_tasa_maxima"] = {
        "estado": tmc["estado"],
        "tasa_anual_comparada": sc._pct(tmc["tasa_anual_pct"]) if tmc.get("tasa_anual_pct") else None,
        "tasa_maxima_convencional": sc._pct(tmc["tmc_anual_pct"]) if tmc.get("tmc_anual_pct") else None,
        "fecha": tmc["fecha"], "certificado": tmc.get("certificado"), "vigencia": tmc.get("vigencia"),
        "texto_del_motor": tmc.get("texto"),
    }
    if hallazgos:
        a = hallazgos[0]["articulo"]
        base["tasa_vs_tasa_maxima"]["norma"] = f"{_norma_legible(a['norma'])}, art. {a['art']}"
    base["para_revisar"] = [{"tipo": r["tipo"], "nombre": r["nombre"],
                             "costo": sc._clp(r["costo_clp"]) if r["costo_clp"] else None, "mensual": r["mensual"]}
                            for r in revisar]
    if h.impuesto_timbres_clp:
        base["impuesto_timbres"] = sc._clp(h.impuesto_timbres_clp)
    if simulador and simulador.get("semaforo_despues") and simulador.get("semaforo_antes"):
        antes, despues = simulador["semaforo_antes"], simulador["semaforo_despues"]
        base["carga_sobre_tu_ingreso"] = {
            "antes": sc._pct(antes["carga_pct"]) if antes.get("carga_pct") is not None else None,
            "despues": sc._pct(despues["carga_pct"]) if despues.get("carga_pct") is not None else None,
            "semaforo_despues": despues.get("nivel"),
        }
    return base


def _norma_legible(norma: str) -> str:
    """'Ley 18010' (como en reglas.yaml) → 'Ley 18.010'."""
    return re.sub(r"\b(\d{1,3})(\d{3})\b", r"\1.\2", norma)


def explicacion_determinista(h: HojaResumen, tmc: dict, hallazgos: list[dict], revisar: list[dict],
                             incoherencias: list[dict], simulador: dict | None, norma: dict | None) -> str:
    partes: list[str] = []
    if h.monto_liquido_clp:
        partes.append(f"Recibirías {sc._clp(h.monto_liquido_clp)}.")
    total_no_cuadra = any(i["tipo"] == "costo_total" for i in incoherencias)
    if h.cuotas and h.valor_cuota_clp:
        frase = f"Pagarías {h.cuotas} cuota{'s' if h.cuotas > 1 else ''} de {sc._clp(h.valor_cuota_clp)}"
        if h.costo_total_clp and not total_no_cuadra:
            frase += f": {sc._clp(h.costo_total_clp)} en total"
            if h.monto_liquido_clp and h.costo_total_clp > h.monto_liquido_clp:
                frase += f", {sc._clp(h.costo_total_clp - h.monto_liquido_clp)} más de lo que recibes"
        partes.append(frase + ".")
    elif h.costo_total_clp:
        partes.append(f"El costo total del crédito es {sc._clp(h.costo_total_clp)}.")
    if h.cae_pct:
        partes.append(f"La CAE es {sc._pct(h.cae_pct)}: es la cifra para comparar este crédito con otros.")
    if tmc["estado"] == "supera":
        a = hallazgos[0]["articulo"]
        fecha = date.fromisoformat(tmc["fecha"]).strftime("%d-%m-%Y")
        partes.append(f"Ojo: la tasa de interés de {sc._pct(tmc['tasa_anual_pct'])} anual supera la tasa máxima "
                      f"convencional de {sc._pct(tmc['tmc_anual_pct'])} vigente al {fecha} (CMF, certificado "
                      f"{tmc['certificado']}; {_norma_legible(a['norma'])}, art. {a['art']}). Pide que la revisen "
                      "antes de firmar.")
    elif tmc["estado"]:
        partes.append(tmc["texto"])
    if revisar:
        items = [f"{r['nombre'][0].lower() + r['nombre'][1:]}"
                 + (f" ({sc._clp(r['costo_clp'])}{' al mes' if r['mensual'] else ''})" if r["costo_clp"] else "")
                 for r in revisar]
        partes.append("Para revisar: " + sc._lista(items) + ". Pide por escrito qué cubre cada seguro y a qué "
                      "corresponde cada comisión.")
    if norma and h.seguros:
        partes.append("Sobre los seguros, la Ley 19.496 (art. 17 B, letra d) pide que el contrato indique en un "
                      "anexo cuáles servicios son obligatorios por ley y cuáles voluntarios, y que firmes cada uno "
                      "por separado: revisa ese anexo.")
    carga = hechos(h, tmc, hallazgos, revisar, incoherencias, simulador, norma).get("carga_sobre_tu_ingreso")
    if carga and carga["antes"] and carga["despues"]:
        partes.append(f"Con tu ingreso, tus cuotas pasarían de {carga['antes']} a {carga['despues']} de lo que "
                      f"ganas (semáforo {carga['semaforo_despues']}).")
    if incoherencias:
        primera = incoherencias[0]["texto"]
        partes.append("Además, " + primera[0].lower() + primera[1:])
    return " ".join(partes) or "No pudimos leer las cifras de la hoja resumen: prueba con una foto más nítida."


_SISTEMA_EXPLICAR = (
    "Eres Quita, un servicio chileno que ayuda a revisar créditos antes de firmarlos. Explica en español de Chile, "
    "tuteando, en 3 o 4 frases cortas y simples, qué significa esta hoja resumen de un crédito para quien la va a "
    "firmar. Usa SOLO cifras que estén en HECHOS y escríbelas igual que ahí; no calcules ni redondees cifras nuevas. "
    "Escribe CAE en mayúsculas. Si tasa_vs_tasa_maxima.estado es 'supera', dilo con la tasa comparada, la tasa máxima "
    "convencional y el certificado de la CMF tal como vienen, y sugiere pedir que la revisen antes de firmar. Los "
    "seguros y comisiones de para_revisar son un dato (nombre y costo) para preguntar antes de firmar: nunca digas "
    "ni insinúes si son voluntarios u obligatorios. No cites leyes salvo las que vienen en HECHOS; solo si "
    "norma_seguros no es null puedes agregar, con estas palabras exactas, que la ley pide que el contrato indique en "
    "un anexo cuáles servicios son obligatorios por ley y cuáles voluntarios, y que firmes cada uno por separado. "
    "Si viene carga_sobre_tu_ingreso, "
    "menciónala. No prometas resultados ni des asesoría legal. "
    'Responde solo JSON: {"explicacion": "..."}'
)


# Paráfrasis fiel del art. 17 B letra d) que el regex de la simulación no reconoce: "qué servicios son obligatorios
# por ley y cuáles voluntarios" (probado en vivo el 6 dic 2026: Inkling la escribe así). Solo se quita para el
# chequeo y solo si hay norma de Croma; el texto que se muestra no cambia.
_PARAFRASIS_NORMA = re.compile(r"qu[eé]\s+(?:\w+\s+){0,2}son\s+obligatori\w*(?:\s+por\s+ley)?\s*,?\s+y\s+cu[aá]les\s+"
                               r"(?:\w+\s+){0,2}voluntari\w*", re.IGNORECASE)


def chequeo_propio(texto: str, h_hechos: dict) -> list[str]:
    """El chequeo de la simulación (cifras en los hechos, sin juicio sobre los seguros) aceptando la paráfrasis de
    la norma cuando Croma la trajo."""
    if h_hechos.get("norma_seguros"):
        texto = _PARAFRASIS_NORMA.sub(" ", texto)
    return sc.chequeo_propio(texto, h_hechos)


def explicar(h_hechos: dict, determinista: str) -> tuple[str, str, dict | None]:
    """(explicación, 'inkling' | 'determinista', revisión). Inkling con presupuesto acotado; si no aprueba, la
    determinista."""
    from app.llm import inkling, revisor

    if not inkling.disponible():
        return determinista, "determinista", None
    inicio = time.monotonic()
    r = inkling.chat_json(_SISTEMA_EXPLICAR, json.dumps({"hechos": h_hechos}, ensure_ascii=False, default=str),
                          timeout=DEADLINE_EXPLICACION_S, deadline=inicio + DEADLINE_EXPLICACION_S)
    texto = " ".join(str((r or {}).get("explicacion") or "").split())
    if not texto or len(texto) > 1100:
        return determinista, "determinista", {"aprobado": False, "revisor": "reglas",
                                              "motivos": ["Inkling no respondió a tiempo."] if not texto else
                                              ["Explicación demasiado larga."]}
    propios = chequeo_propio(texto, h_hechos)
    if propios:
        return determinista, "determinista", {"aprobado": False, "revisor": "reglas", "motivos": propios}
    revision = revisor.revisar_texto(texto, h_hechos, deadline=time.monotonic() + DEADLINE_REVISION_S)
    if not revision.get("aprobado"):
        return determinista, "determinista", revision
    return texto, "inkling", revision


# --- Punto de entrada ----------------------------------------------------------------------------


def analizar(contenido: bytes, nombre: str, ingreso_mensual_clp: int | None = None,
             cuotas_mensuales_clp: int | None = None, hoy: date | None = None) -> dict:
    """Punto de entrada del endpoint POST /api/ocr/contrato."""
    from app.ocr.demanda import hoy_chile

    if len(contenido) > MAX_BYTES:
        raise ArchivoInvalido("El archivo supera 6 MB.")
    hoy = hoy or hoy_chile()
    hoja, descartados, modo, extraccion = leer_hoja(contenido, nombre)
    tmc, hallazgos = comparar_tmc(hoja, hoy)
    revisar = para_revisar(hoja)
    incoherencias = revisar_coherencia(hoja)
    norma, estado_croma = sc._norma_con_espera() if hoja.seguros else (None, "sin_seguros")
    payload = sc.para_simulador(a_simulacion(hoja), ingreso_mensual_clp, cuotas_mensuales_clp, hoy)
    simulador = sc.simular_en_proceso(payload, hoy)
    determinista = explicacion_determinista(hoja, tmc, hallazgos, revisar, incoherencias, simulador, norma)
    h_hechos = hechos(hoja, tmc, hallazgos, revisar, incoherencias, simulador, norma)
    explicacion, modelo, revision = explicar(h_hechos, determinista)
    return {
        "hoja": hoja.model_dump(),
        "tasa_vs_tmc": tmc,
        "hallazgos": hallazgos,
        "para_revisar": revisar,
        "incoherencias": incoherencias,
        "descartados": descartados,
        "norma_seguros": norma,
        "croma": estado_croma,
        "para_simulador": payload,
        "simulador": simulador,
        "explicacion": explicacion,
        "explicacion_modelo": modelo,
        "explicacion_determinista": determinista,
        "revision": revision,
        "extraccion_modelo": extraccion,
        "modo": modo,
    }
