"""Revisar la simulación antes de firmar (prevención, plan: Andy 08:00, parte OCR).

La persona sube la foto o el PDF de la simulación de un crédito o avance. Se saca monto líquido y bruto,
cuotas, valor cuota, tasa mensual, CAE, costo total, seguros incluidos, impuesto de timbres y gastos
notariales, se revisa que las cifras cuadren entre sí y se deja listo el payload del simulador de Renato
(POST /api/prevencion/simular-credito, D85).

Lectura igual que demanda.py: foto → Mistral OCR plano (texto_de_imagen) + chat_json de Mistral para
estructurar; PDF → document_annotation_format. Sin MISTRAL_API_KEY (o con DEFENSOR_MOCK=1) devuelve
backend/fixtures/simulacion_credito_mock.json (la misma simulación ficticia de simulacion_credito_ejemplo.png).

Reglas:
- Ningún monto ni porcentaje sale de un LLM: Mistral solo ordena lo que leyó el OCR y cada cifra que
  devuelve tiene que estar en el texto leído; si no está, se descarta (queda en `descartados`).
- Coherencia determinista (dato, no juicio): costo total ≈ cuotas × valor cuota, suma de seguros, monto
  bruto − líquido = cargos informados, CAE no menor que la tasa mensual × 12, cuota ≈ la de la tasa sobre
  el bruto. Lo que no cuadra va en `incoherencias`, con las dos cifras.
- Seguros: se muestran como dato ("incluye seguro de desgravamen por $X"). Nunca se dice si son
  voluntarios u obligatorios. Solo si Croma trae el texto del art. 17 B de la Ley 19.496 (letra d: el
  contrato debe indicar en un anexo cuáles servicios conexos son obligatorios por ley y cuáles
  voluntarios, y la persona firma cada uno por separado) se cita ese texto. Probado el 6 dic 2026: Croma
  lo trae con la consulta CONSULTA_CROMA_SEGUROS (norm_name "DFL 3", norm_id 1160403); citar_ley("Ley
  19.496", "17 B") no lo encuentra.
- Explicación en simple con Inkling (presupuesto ~2,5 s) que pasa por app.llm.revisor.revisar_texto más un
  chequeo propio: toda cifra del texto (también porcentajes y números sueltos) tiene que estar en los hechos.
  Si no aprueba, falla o se pasa del tiempo, va la explicación determinista.

Payload del simulador: contrato de origin/renato/api (app/plan/prevencion.py, SimulacionIn): monto_clp,
cuotas, valor_cuota_clp, cae_pct, ingreso_mensual_clp, cuotas_mensuales_clp, fecha. monto_clp es el monto
LÍQUIDO (lo que recibe la persona, la misma base de la CAE): la tasa implícita que calcula el simulador
incluye seguros y cargos, y D85 ya lo trata así (si supera la máxima pide el desglose, no afirma infracción).
Cuando ese módulo está en la app (después del merge), `simulador` trae su respuesta en el mismo llamado.
"""
from __future__ import annotations

import json
import logging
import re
import time
import unicodedata
from concurrent.futures import ThreadPoolExecutor
from concurrent.futures import TimeoutError as EsperaAgotada
from datetime import date

from pydantic import BaseModel, Field

from app.config import BACKEND_DIR, env, modo_demo
from app.ocr.esquema import Fuente

log = logging.getLogger(__name__)

FIXTURE = BACKEND_DIR / "fixtures" / "simulacion_credito_mock.json"
MAX_BYTES = 6 * 1024 * 1024
MAX_CUOTAS = 360
MODELO_ESTRUCTURA = env("MISTRAL_SIMULACION_MODEL", "mistral-medium-latest")

# Tolerancias de coherencia (pesos). Los ítems de una simulación son enteros: sus sumas cuadran al peso.
TOL_SUMA_CLP = 50
TOL_CUOTA_RELATIVA = 0.02  # cuota calculada con la tasa vs la informada
TOL_CAE_PUNTOS = 0.05


def tolerancia_costo_total(cuotas: int) -> int:
    """La última cuota puede venir ajustada por redondeo: hasta $10 por cuota (mínimo $100)."""
    return max(100, 10 * cuotas)


DEADLINE_EXPLICACION_S = 2.5  # Inkling escribe
DEADLINE_REVISION_S = 1.5     # Inkling revisa (si no alcanza, queda el chequeo determinista)
ESPERA_CROMA_S = 4.0

CONSULTA_CROMA_SEGUROS = "proveedor de crédito seguros asociados voluntarios obligatorios consumidor"

_croma_pool = ThreadPoolExecutor(max_workers=2, thread_name_prefix="croma-seguros")


class ArchivoInvalido(ValueError):
    """Archivo que no es PDF ni imagen."""


class ArchivoIlegible(ArchivoInvalido):
    """Imagen válida pero sin texto legible."""


# --- Modelo -------------------------------------------------------------------------------------


class Seguro(BaseModel):
    nombre: str = Field("", description="Nombre tal como aparece, p. ej. 'Seguro de desgravamen'")
    costo_clp: int | None = Field(None, description="Costo del seguro en pesos, entero, solo si aparece")
    mensual: bool = Field(False, description="true si el costo informado es mensual (se cobra en cada cuota)")


class Cargo(BaseModel):
    nombre: str = Field("", description="Nombre del cargo o comisión tal como aparece")
    monto_clp: int | None = Field(None, description="Monto en pesos, entero, solo si aparece")


class _LecturaSimulacion(BaseModel):
    """Lo que se saca de la simulación. Es también el JSON schema de document_annotation_format (PDF)."""
    institucion: str = Field("", description="Banco o institución que simula el crédito")
    producto: str = Field("", description="Tipo de crédito, p. ej. 'Crédito de Consumo' o 'Avance en efectivo'")
    fecha_simulacion: str = Field("", description="Fecha ISO AAAA-MM-DD de la simulación, si aparece")
    monto_liquido_clp: int | None = Field(None, description="Monto líquido que recibe la persona, en pesos")
    monto_bruto_clp: int | None = Field(None, description="Monto bruto o total del crédito, en pesos")
    cuotas: int | None = Field(None, description="Número de cuotas")
    valor_cuota_clp: int | None = Field(None, description="Valor de cada cuota, en pesos")
    tasa_interes_mensual_pct: float | None = Field(None, description="Tasa de interés mensual en %, p. ej. 1.89")
    cae_pct: float | None = Field(None, description="CAE (Carga Anual Equivalente) en %, p. ej. 26.98")
    costo_total_clp: int | None = Field(None, description="Costo total del crédito, en pesos")
    seguros: list[Seguro] = Field(default_factory=list, description="Seguros incluidos, con su costo")
    total_seguros_clp: int | None = Field(None, description="Total de seguros, solo si aparece como línea propia")
    impuesto_timbres_clp: int | None = Field(None, description="Impuesto de timbres y estampillas, en pesos")
    gastos_notariales_clp: int | None = Field(None, description="Gastos notariales, en pesos")
    otros_cargos: list[Cargo] = Field(default_factory=list, description="Otras comisiones o cargos con su monto")


class SimulacionCredito(_LecturaSimulacion):
    fuente: Fuente | None = None


# --- Números (deterministas) --------------------------------------------------------------------

_NUM = re.compile(r"\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?")
_MILES = re.compile(r"\d{1,3}(?:\.\d{3})+(?:,\d+)?")


def _clp(n: int) -> str:
    return "$" + f"{n:,}".replace(",", ".")


def _pct(x: float) -> str:
    s = f"{x:.2f}".rstrip("0").rstrip(".")
    return s.replace(".", ",") + "%"


def _valor(token: str) -> float:
    if _MILES.fullmatch(token):  # 3.000.000 o 54.000,00 (punto de miles, coma decimal)
        return float(token.replace(".", "").replace(",", "."))
    return float(token.replace(",", "."))  # 36, 1,89 o 26.98


def numeros_texto(texto: str) -> set[float]:
    """Todos los números del texto: '$3.000.000' → 3000000, '1,89%' → 1.89, '26.98' → 26.98, '36' → 36."""
    return {round(_valor(t), 2) for t in _NUM.findall(texto or "")}


def a_entero(v) -> int | None:
    if v is None or isinstance(v, bool):
        return None
    if isinstance(v, (int, float)):
        return int(round(v)) if v > 0 else None
    s = str(v).strip()
    s = re.split(r",\d{1,2}\b", s)[0]  # "$54.000,00" → "$54.000"
    digitos = re.sub(r"\D", "", s)
    return int(digitos) if digitos and int(digitos) > 0 else None


def a_porcentaje(v) -> float | None:
    if v is None or isinstance(v, bool):
        return None
    if isinstance(v, (int, float)):
        return round(float(v), 2) if v > 0 else None
    s = str(v).replace("%", "").strip()
    if re.fullmatch(r"\d+,\d+", s):
        s = s.replace(",", ".")
    try:
        x = float(s)
    except ValueError:
        return None
    return round(x, 2) if x > 0 else None


def cuota_frances(monto: int, tasa_mensual: float, n: int) -> int:
    """Cuota fija (sistema francés). Misma fórmula que app/plan/prevencion.py de Renato."""
    if tasa_mensual <= 0:
        return -(-monto // n)
    return round(monto * tasa_mensual / (1 - (1 + tasa_mensual) ** -n))


# --- Lectura (Mistral OCR o mock) ---------------------------------------------------------------

_SISTEMA = (
    "Extraes datos de la simulación de un crédito chileno (consumo, avance, etc.). Responde solo JSON con las "
    "claves: institucion, producto, fecha_simulacion (AAAA-MM-DD o ''), monto_liquido_clp (lo que recibe la "
    "persona), monto_bruto_clp (monto total del crédito), cuotas, valor_cuota_clp, tasa_interes_mensual_pct "
    "(número, p. ej. 1.89), cae_pct (número), costo_total_clp, seguros (lista de {nombre, costo_clp, mensual}), "
    "total_seguros_clp (solo si aparece como línea propia), impuesto_timbres_clp, gastos_notariales_clp, "
    "otros_cargos (lista de {nombre, monto_clp}). Montos en pesos como enteros sin puntos. Copia las cifras "
    "tal como aparecen: nunca las calcules ni las inventes. Si un dato no aparece, null o lista vacía."
)


def tipo_archivo(contenido: bytes) -> str:
    """'pdf' o 'imagen' según los primeros bytes (no la extensión). ArchivoInvalido si no es ninguno."""
    if contenido[:5] == b"%PDF-":
        return "pdf"
    if (contenido[:3] == b"\xff\xd8\xff" or contenido[:8] == b"\x89PNG\r\n\x1a\n"
            or (contenido[:4] == b"RIFF" and contenido[8:12] == b"WEBP")):
        return "imagen"
    raise ArchivoInvalido("Sube una foto (JPG, PNG o WEBP) o un PDF de la simulación.")


def _mock() -> SimulacionCredito:
    return SimulacionCredito.model_validate(json.loads(FIXTURE.read_text())["simulacion"])


def desde_dict(datos: dict) -> SimulacionCredito:
    """Respuesta del LLM (cifras como número o como texto '$54.000', '1,89%') → SimulacionCredito."""
    datos = datos if isinstance(datos, dict) else {}
    txt = lambda k: " ".join(str(datos.get(k) or "").split())  # noqa: E731
    seguros = []
    for s in datos.get("seguros") or []:
        if isinstance(s, dict) and (s.get("nombre") or s.get("costo_clp")):
            seguros.append(Seguro(nombre=" ".join(str(s.get("nombre") or "Seguro").split()),
                                  costo_clp=a_entero(s.get("costo_clp")),
                                  mensual=str(s.get("mensual")).strip().lower() in ("true", "1", "si", "sí")))
    otros = [Cargo(nombre=" ".join(str(c.get("nombre") or "Cargo").split()), monto_clp=a_entero(c.get("monto_clp")))
             for c in datos.get("otros_cargos") or [] if isinstance(c, dict)]
    cuotas = a_entero(datos.get("cuotas"))
    return SimulacionCredito(
        institucion=txt("institucion"), producto=txt("producto"), fecha_simulacion=txt("fecha_simulacion"),
        monto_liquido_clp=a_entero(datos.get("monto_liquido_clp")),
        monto_bruto_clp=a_entero(datos.get("monto_bruto_clp")),
        cuotas=cuotas if cuotas and cuotas <= MAX_CUOTAS else None,
        valor_cuota_clp=a_entero(datos.get("valor_cuota_clp")),
        tasa_interes_mensual_pct=a_porcentaje(datos.get("tasa_interes_mensual_pct")),
        cae_pct=a_porcentaje(datos.get("cae_pct")),
        costo_total_clp=a_entero(datos.get("costo_total_clp")),
        seguros=seguros, total_seguros_clp=a_entero(datos.get("total_seguros_clp")),
        impuesto_timbres_clp=a_entero(datos.get("impuesto_timbres_clp")),
        gastos_notariales_clp=a_entero(datos.get("gastos_notariales_clp")),
        otros_cargos=otros,
    )


def _leer_pdf(contenido: bytes, nombre: str) -> tuple[SimulacionCredito, str]:
    from app.ocr.mistral_ocr import _llamar_ocr

    respuesta = _llamar_ocr(contenido, nombre, _LecturaSimulacion, "simulacion_credito")
    texto = "\n".join(p.get("markdown", "") for p in respuesta.get("pages", []))
    anotacion = json.loads(respuesta.get("document_annotation") or "{}")
    return desde_dict(anotacion), texto


def _leer_imagen(contenido: bytes, nombre: str) -> tuple[SimulacionCredito, str]:
    from app.agente.mistral import chat_json
    from app.ocr.mistral_ocr import texto_de_imagen

    texto = texto_de_imagen(contenido, nombre)
    if not texto.strip():
        raise ArchivoIlegible("No pudimos leer texto en la foto. Prueba con más luz y la hoja completa.")
    # mistral-medium: ~2 s contra ~13 s de mistral-large con la misma lectura (probado el 6 dic 2026 sobre
    # simulacion_credito_ejemplo.png). Igual cada cifra se contrasta con el texto del OCR en normalizar().
    datos = chat_json(_SISTEMA, texto[:12000], temperatura=0, modelo=MODELO_ESTRUCTURA, timeout=30)
    if not datos:
        raise RuntimeError("No pudimos interpretar la simulación en este momento.")
    return desde_dict(datos), texto


_CAMPOS_CLP = ("monto_liquido_clp", "monto_bruto_clp", "valor_cuota_clp", "costo_total_clp", "total_seguros_clp",
               "impuesto_timbres_clp", "gastos_notariales_clp")
_CAMPOS_PCT = ("tasa_interes_mensual_pct", "cae_pct")


def normalizar(sim: SimulacionCredito, texto: str) -> tuple[SimulacionCredito, list[str]]:
    """Deja solo las cifras que están en el texto leído por el OCR. Devuelve (simulación, campos descartados)."""
    from app.ocr.demanda import normalizar_fecha

    sim = sim.model_copy(deep=True)
    descartados: list[str] = []
    leidos = numeros_texto(texto)
    for campo in (*_CAMPOS_CLP, "cuotas", *_CAMPOS_PCT):
        v = getattr(sim, campo)
        if v is not None and round(float(v), 2) not in leidos:
            setattr(sim, campo, None)
            descartados.append(campo)
    for i, s in enumerate(sim.seguros):
        if s.costo_clp is not None and float(s.costo_clp) not in leidos:
            s.costo_clp = None
            descartados.append(f"seguros[{i}].costo_clp")
    for i, c in enumerate(sim.otros_cargos):
        if c.monto_clp is not None and float(c.monto_clp) not in leidos:
            c.monto_clp = None
            descartados.append(f"otros_cargos[{i}].monto_clp")
    sim.fecha_simulacion = normalizar_fecha(sim.fecha_simulacion)
    return sim, descartados


def leer_simulacion(contenido: bytes, nombre: str) -> tuple[SimulacionCredito, list[str], str]:
    """(simulación normalizada, campos descartados, modo 'real'|'demo')."""
    tipo = tipo_archivo(contenido)
    if modo_demo("MISTRAL_API_KEY"):
        return _mock(), [], "demo"
    sim, texto = (_leer_pdf if tipo == "pdf" else _leer_imagen)(contenido, nombre)
    sim, descartados = normalizar(sim, texto)
    sim.fuente = Fuente(archivo=nombre, pagina=1, confianza=0.9)
    return sim, descartados, "real"


# --- Coherencia (determinista: dato, no juicio) -------------------------------------------------


def _suma_seguros(sim: SimulacionCredito, mensuales: bool = False) -> int | None:
    """Suma de los seguros de prima única (o de los mensuales). None si alguno no trae costo."""
    elegidos = [s for s in sim.seguros if s.mensual == mensuales]
    if not elegidos or any(s.costo_clp is None for s in elegidos):
        return None
    return sum(s.costo_clp for s in elegidos)


def _cargos_sin_seguros(sim: SimulacionCredito) -> int:
    return ((sim.impuesto_timbres_clp or 0) + (sim.gastos_notariales_clp or 0)
            + sum(c.monto_clp or 0 for c in sim.otros_cargos))


def seguros_van_en_el_credito(sim: SimulacionCredito) -> bool | None:
    """True si bruto − líquido = seguros + cargos (los seguros se suman al monto del crédito); False si
    bruto − líquido = solo los cargos; None si no se puede saber."""
    seguros = _suma_seguros(sim)
    if not (sim.monto_bruto_clp and sim.monto_liquido_clp and seguros):
        return None
    dif = sim.monto_bruto_clp - sim.monto_liquido_clp
    cargos = _cargos_sin_seguros(sim)
    if abs(dif - (cargos + seguros)) <= TOL_SUMA_CLP:
        return True
    if abs(dif - cargos) <= TOL_SUMA_CLP:
        return False
    return None


def revisar_coherencia(sim: SimulacionCredito) -> list[dict]:
    """Lo que no cuadra entre las cifras de la simulación, con las dos cifras. Lista vacía si todo cuadra
    (o si faltan datos para comparar: no se marca lo que no se puede revisar)."""
    salida: list[dict] = []
    n, cuota, total = sim.cuotas, sim.valor_cuota_clp, sim.costo_total_clp

    if n and cuota and total:
        esperado = n * cuota
        if abs(total - esperado) > tolerancia_costo_total(n):
            salida.append({
                "tipo": "costo_total", "leido_clp": total, "calculado_clp": esperado,
                "diferencia_clp": total - esperado,
                "texto": (f"El costo total informado ({_clp(total)}) no coincide con {n} cuotas de {_clp(cuota)} "
                          f"({_clp(esperado)}): hay {_clp(abs(total - esperado))} de diferencia. "
                          "Pregunta a qué corresponde."),
            })

    suma = _suma_seguros(sim)
    if sim.total_seguros_clp and suma is not None and abs(suma - sim.total_seguros_clp) > TOL_SUMA_CLP:
        salida.append({
            "tipo": "total_seguros", "leido_clp": sim.total_seguros_clp, "calculado_clp": suma,
            "diferencia_clp": sim.total_seguros_clp - suma,
            "texto": (f"El total de seguros informado ({_clp(sim.total_seguros_clp)}) no es la suma de cada "
                      f"seguro ({_clp(suma)})."),
        })

    bruto, liquido = sim.monto_bruto_clp, sim.monto_liquido_clp
    if bruto and liquido:
        if liquido > bruto:
            salida.append({
                "tipo": "monto_bruto", "leido_clp": bruto, "calculado_clp": liquido, "diferencia_clp": bruto - liquido,
                "texto": (f"El monto líquido ({_clp(liquido)}) es mayor que el monto bruto del crédito "
                          f"({_clp(bruto)}): revisa la foto o pide la simulación de nuevo."),
            })
        elif all(s.costo_clp is not None for s in sim.seguros if not s.mensual):
            dif = bruto - liquido
            cargos = _cargos_sin_seguros(sim)
            seguros = _suma_seguros(sim) or 0
            if abs(dif - cargos - seguros) > TOL_SUMA_CLP and abs(dif - cargos) > TOL_SUMA_CLP:
                informado = cargos + seguros
                detalle = (f"pero los seguros y cargos informados suman {_clp(informado)}" if informado
                           else "y la simulación no detalla a qué corresponde")
                salida.append({
                    "tipo": "monto_bruto", "leido_clp": dif, "calculado_clp": informado,
                    "diferencia_clp": dif - informado,
                    "texto": (f"Entre el monto bruto ({_clp(bruto)}) y lo que recibes ({_clp(liquido)}) hay "
                              f"{_clp(dif)}, {detalle}. Pide el detalle de esa diferencia."),
                })

    tasa, cae = sim.tasa_interes_mensual_pct, sim.cae_pct
    if tasa and cae and cae + TOL_CAE_PUNTOS < tasa * 12:
        salida.append({
            "tipo": "cae", "leido_pct": cae, "calculado_pct": round(tasa * 12, 2),
            "texto": (f"La CAE informada ({_pct(cae)}) es menor que la tasa mensual por 12 ({_pct(tasa * 12)}). "
                      "La CAE resume en un año el costo del crédito, así que no debería ser menor: pide que lo revisen."),
        })

    if bruto and tasa and n and cuota and not any(s.mensual for s in sim.seguros):
        calculada = cuota_frances(bruto, tasa / 100, n)
        if calculada and abs(cuota - calculada) / calculada > TOL_CUOTA_RELATIVA:
            salida.append({
                "tipo": "cuota", "leido_clp": cuota, "calculado_clp": calculada, "diferencia_clp": cuota - calculada,
                "texto": (f"Con la tasa mensual de {_pct(tasa)} sobre {_clp(bruto)} en {n} cuotas, la cuota sería "
                          f"de unos {_clp(calculada)}; la simulación dice {_clp(cuota)}. Pregunta qué más incluye "
                          "la cuota (por ejemplo, meses de gracia o cobros mensuales)."),
            })
    return salida


# --- Norma de los seguros (Croma, solo si trae texto) -------------------------------------------


def _articulo(nombre: str) -> str:
    return re.sub(r"[^0-9a-z]", "", (nombre or "").lower())


def _letra_d(texto: str) -> str:
    m = re.search(r"(?:^|\s)d\)\s*(.+?)(?=\s[e]\)\s)", texto or "", flags=re.S)
    return " ".join(m.group(1).split()) if m else ""


def norma_seguros() -> tuple[dict | None, str]:
    """(cita, estado). Estado: 'ok' | 'sin_texto' | 'demo'. Solo devuelve cita si Croma trae el art. 17 B
    de la Ley 19.496 con la letra d) que habla de servicios conexos obligatorios por ley y voluntarios."""
    if modo_demo("CROMA_API_KEY"):
        return None, "demo"
    from app.croma import cliente

    resultados = cliente._post(cliente.RUTA_LEYES, CONSULTA_CROMA_SEGUROS, 5)
    for r in resultados:
        if r.get("repealed") or _articulo(r.get("name", "")) != "17b":
            continue
        texto = cliente.limpiar_texto_ley(r.get("text", ""))
        if "SERNAC" not in texto or "servicios crediticios" not in texto:  # que sea la ley del consumidor
            continue
        letra_d = _letra_d(texto)
        bajo = letra_d.lower()
        if "voluntari" not in bajo or "obligatori" not in bajo:
            continue
        nombre_norma = r.get("norm_name") or ""
        return {
            "norma": "Ley 19.496" + (f" ({nombre_norma})" if nombre_norma and nombre_norma != "Ley 19.496" else ""),
            "articulo": "17 B, letra d)",
            "texto": "d) " + letra_d,
            "fuente": f"LeyChile vía Croma, versión {r.get('version_date', '')}".strip(", "),
            "url": f"https://www.bcn.cl/leychile/navegar?idNorma={r['norm_id']}" if r.get("norm_id") else "",
            "croma_id": str(r.get("part_id", "")),
            "fecha_consulta": cliente._hoy(),
        }, "ok"
    return None, "sin_texto"


def _norma_con_espera() -> tuple[dict | None, str]:
    """Croma con espera acotada: si tarda, se sigue sin norma (y la consulta termina en segundo plano y queda
    en la caché de disco para la próxima)."""
    futuro = _croma_pool.submit(norma_seguros)
    try:
        return futuro.result(timeout=ESPERA_CROMA_S)
    except EsperaAgotada:
        return None, "no_respondio"
    except Exception as e:  # noqa: BLE001 — Croma caído: sin norma, se dice
        log.warning("Croma falló al buscar la norma de seguros: %s", type(e).__name__)
        return None, "no_respondio"


# --- Payload del simulador (Renato, D85) --------------------------------------------------------


def para_simulador(sim: SimulacionCredito, ingreso_mensual_clp: int | None = None,
                   cuotas_mensuales_clp: int | None = None, hoy: date | None = None) -> dict | None:
    """Cuerpo de POST /api/prevencion/simular-credito (SimulacionIn). None si falta monto, cuotas, o cuota y CAE."""
    monto = sim.monto_liquido_clp or sim.monto_bruto_clp
    if not monto or not sim.cuotas or not (sim.valor_cuota_clp or sim.cae_pct):
        return None
    if sim.cuotas > 120:  # el simulador acepta hasta 120 cuotas (SimulacionIn)
        return None
    payload: dict = {"monto_clp": monto, "cuotas": sim.cuotas}
    if sim.valor_cuota_clp:
        payload["valor_cuota_clp"] = sim.valor_cuota_clp
    if sim.cae_pct:
        payload["cae_pct"] = sim.cae_pct
    if ingreso_mensual_clp and ingreso_mensual_clp > 0:
        payload["ingreso_mensual_clp"] = ingreso_mensual_clp
    if cuotas_mensuales_clp is not None and cuotas_mensuales_clp >= 0 and payload.get("ingreso_mensual_clp"):
        payload["cuotas_mensuales_clp"] = cuotas_mensuales_clp
    if sim.fecha_simulacion:
        try:
            f = date.fromisoformat(sim.fecha_simulacion)
        except ValueError:
            f = None
        if f and f <= (hoy or date.today()):
            payload["fecha"] = f.isoformat()
    return payload


def simular_en_proceso(payload: dict | None, hoy: date) -> dict | None:
    """Respuesta del simulador de Renato si su módulo está en la app (main después del merge). None si no."""
    if not payload:
        return None
    try:
        from app.plan.prevencion import SimulacionIn, simular
    except ImportError:
        return None
    try:
        return simular(SimulacionIn(**payload), hoy).model_dump(mode="json")
    except Exception as e:  # noqa: BLE001 — el simulador es un extra: si falla, el front puede llamarlo aparte
        log.warning("Simulador de crédito falló: %s", type(e).__name__)
        return None


# --- Explicación ---------------------------------------------------------------------------------


def hechos(sim: SimulacionCredito, incoherencias: list[dict], norma: dict | None) -> dict:
    """Las únicas cifras que puede usar la explicación (formateadas como se muestran)."""
    h: dict = {"institucion": sim.institucion, "producto": sim.producto}
    if sim.monto_liquido_clp:
        h["monto_que_recibes"] = _clp(sim.monto_liquido_clp)
    if sim.monto_bruto_clp:
        h["monto_bruto_del_credito"] = _clp(sim.monto_bruto_clp)
    if sim.cuotas:
        h["cuotas"] = sim.cuotas
    if sim.valor_cuota_clp:
        h["valor_cuota"] = _clp(sim.valor_cuota_clp)
    if sim.costo_total_clp:
        h["costo_total"] = _clp(sim.costo_total_clp)
        if sim.monto_liquido_clp and sim.costo_total_clp > sim.monto_liquido_clp:
            h["pagas_de_mas_sobre_lo_que_recibes"] = _clp(sim.costo_total_clp - sim.monto_liquido_clp)
    if sim.tasa_interes_mensual_pct:
        h["tasa_interes_mensual"] = _pct(sim.tasa_interes_mensual_pct)
    if sim.cae_pct:
        h["cae"] = _pct(sim.cae_pct)
    h["seguros"] = [{"nombre": s.nombre, "costo": _clp(s.costo_clp) if s.costo_clp else None,
                     "mensual": s.mensual} for s in sim.seguros]
    if sim.impuesto_timbres_clp:
        h["impuesto_timbres"] = _clp(sim.impuesto_timbres_clp)
    if sim.gastos_notariales_clp:
        h["gastos_notariales"] = _clp(sim.gastos_notariales_clp)
    if sim.otros_cargos:
        h["otros_cargos"] = [{"nombre": c.nombre, "monto": _clp(c.monto_clp) if c.monto_clp else None}
                             for c in sim.otros_cargos]
    h["seguros_sumados_al_monto_del_credito"] = seguros_van_en_el_credito(sim)
    h["incoherencias"] = [i["texto"] for i in incoherencias]
    h["norma_seguros"] = {k: norma[k] for k in ("norma", "articulo", "texto")} if norma else None
    return h


def _nombre_seguro(s: Seguro) -> str:
    nombre = s.nombre.strip() or "seguro"
    return nombre[0].lower() + nombre[1:] if nombre.lower().startswith("seguro") else nombre


def _lista(partes: list[str]) -> str:
    return partes[0] if len(partes) == 1 else ", ".join(partes[:-1]) + " y " + partes[-1]


def explicacion_determinista(sim: SimulacionCredito, incoherencias: list[dict], norma: dict | None) -> str:
    partes: list[str] = []
    if sim.monto_liquido_clp:
        partes.append(f"Recibirías {_clp(sim.monto_liquido_clp)}.")
    total_no_cuadra = any(i["tipo"] == "costo_total" for i in incoherencias)
    if sim.cuotas and sim.valor_cuota_clp:
        frase = f"Pagarías {sim.cuotas} cuota{'s' if sim.cuotas > 1 else ''} de {_clp(sim.valor_cuota_clp)}"
        if sim.costo_total_clp and not total_no_cuadra:  # si no cuadra, lo explica el "Ojo" de abajo
            frase += f": {_clp(sim.costo_total_clp)} en total"
            if sim.monto_liquido_clp and sim.costo_total_clp > sim.monto_liquido_clp:
                frase += f", {_clp(sim.costo_total_clp - sim.monto_liquido_clp)} más de lo que recibes"
        partes.append(frase + ".")
    elif sim.costo_total_clp:
        partes.append(f"El costo total del crédito es {_clp(sim.costo_total_clp)}.")
    if sim.cae_pct:
        partes.append(f"La CAE es {_pct(sim.cae_pct)}: es la cifra para comparar este crédito con otros.")
    seguros = [f"{_nombre_seguro(s)} por {_clp(s.costo_clp)}" + (" al mes" if s.mensual else "")
               if s.costo_clp else _nombre_seguro(s) for s in sim.seguros]
    if seguros:
        frase = "Incluye " + _lista(seguros)
        if seguros_van_en_el_credito(sim):
            frase += ", que van sumados al monto del crédito"
        partes.append(frase + ".")
    cargos = [f"{n} por {_clp(v)}" for n, v in (("impuesto de timbres", sim.impuesto_timbres_clp),
                                                 ("gastos notariales", sim.gastos_notariales_clp)) if v]
    cargos += [f"{c.nombre.lower()} por {_clp(c.monto_clp)}" for c in sim.otros_cargos if c.monto_clp]
    if cargos:
        partes.append("También se cobran " + _lista(cargos) + ".")
    if incoherencias:
        extra = len(incoherencias) - 1
        primera = incoherencias[0]["texto"]
        partes.append("Ojo: " + primera[0].lower() + primera[1:]
                      + (f" Hay {extra} dato{'s' if extra > 1 else ''} más que no cuadra{'n' if extra > 1 else ''}."
                         if extra else ""))
    if norma and sim.seguros:
        partes.append("Sobre los seguros, la Ley 19.496 (art. 17 B, letra d) pide que el contrato indique en un "
                      "anexo cuáles servicios son obligatorios por ley y cuáles voluntarios, y que firmes cada uno "
                      "por separado: revisa ese anexo antes de firmar.")
    elif sim.seguros:
        partes.append("Antes de firmar, pide por escrito qué cubre cada seguro.")
    return " ".join(partes) or "No pudimos leer las cifras de la simulación: prueba con una foto más nítida."


_SISTEMA_EXPLICAR = (
    "Eres Quita, un servicio chileno que ayuda a revisar créditos antes de firmarlos. Explica en español de Chile, "
    "tuteando, en 2 o 3 frases cortas y simples, qué significa esta simulación de crédito para quien la va a firmar. "
    "Usa SOLO cifras que estén en HECHOS y escríbelas igual que ahí; no calcules ni redondees cifras nuevas. "
    "Escribe CAE en mayúsculas. Los seguros son un dato (nombre y costo): nunca digas ni insinúes si son "
    "voluntarios u obligatorios. No cites leyes; solo si norma_seguros en HECHOS no es null puedes agregar que la "
    "ley pide que el contrato indique en un anexo cuáles servicios son obligatorios por ley y cuáles voluntarios, "
    "y que firmes cada uno por separado. Si hay incoherencias, menciónalas como algo que conviene preguntar al "
    "banco. No prometas resultados ni des asesoría legal. "
    'Responde solo JSON: {"explicacion": "..."}'
)
# Afirmar que un seguro es voluntario u obligatorio no se permite nunca (ni con norma: el art. 17 B pide que el
# contrato lo diga, no dice cuáles lo son). Mencionarlo solo si hay norma de Croma.
_AFIRMA_SEGUROS = re.compile(r"(?<!si )\b(?:son|es|seria|serian|sea|sean|esta|estan)\s+(?:voluntari|obligatori|opcional|"
                             r"optativ)|puedes\s+(?:rechazar|renunciar|quitar|no contratar)|no estas obligad")
_MENCIONA_SEGUROS = re.compile(r"voluntari|obligatori|optativ|opcional|renunci")
# Lo que sí dice el art. 17 B letra d): "cuáles [servicios] son obligatorios por ley y cuáles voluntarios".
_FRASE_NORMA = re.compile(r"cuales\s+(?:\w+\s+){0,3}(?:son\s+)?obligatori\w*(?:\s+por\s+ley)?\s*,?\s+y\s+cuales\s+"
                          r"(?:\w+\s+){0,2}voluntari\w*")


def _numeros_hechos(h) -> set[float]:
    salida: set[float] = set()
    if isinstance(h, bool) or h is None:
        return salida
    if isinstance(h, (int, float)):
        salida.add(round(float(h), 2))
    elif isinstance(h, str):
        salida |= numeros_texto(h)
    elif isinstance(h, dict):
        for v in h.values():
            salida |= _numeros_hechos(v)
    elif isinstance(h, (list, tuple)):
        for v in h:
            salida |= _numeros_hechos(v)
    return salida


def chequeo_propio(texto: str, h: dict) -> list[str]:
    """Más estricto que el revisor: toda cifra (también %, cuotas o números sueltos) tiene que estar en los
    hechos; nunca se afirma que un seguro es voluntario u obligatorio, y sin norma ni se menciona."""
    motivos = []
    fuera = sorted(numeros_texto(texto) - _numeros_hechos(h))
    if fuera:
        motivos.append("Cifras que no están en los hechos: " + ", ".join(f"{x:g}" for x in fuera))
    plano = "".join(c for c in unicodedata.normalize("NFD", texto.lower()) if unicodedata.category(c) != "Mn")
    if h.get("norma_seguros"):
        plano = _FRASE_NORMA.sub(" ", plano)
    if m := _AFIRMA_SEGUROS.search(plano):
        motivos.append(f"Afirma algo de los seguros que no dice la fuente: {m.group()}")
    elif (m := _MENCIONA_SEGUROS.search(plano)) and not h.get("norma_seguros"):
        motivos.append(f"Habla de seguros voluntarios u obligatorios sin norma: {m.group()}")
    return motivos


def explicar(sim: SimulacionCredito, incoherencias: list[dict], norma: dict | None,
             determinista: str) -> tuple[str, str, dict | None]:
    """(explicación, 'inkling' | 'determinista', revisión). Inkling con presupuesto acotado; si no aprueba, la
    determinista."""
    from app.llm import inkling, revisor

    if not inkling.disponible():
        return determinista, "determinista", None
    h = hechos(sim, incoherencias, norma)
    inicio = time.monotonic()
    r = inkling.chat_json(_SISTEMA_EXPLICAR, json.dumps({"hechos": h}, ensure_ascii=False),
                          timeout=DEADLINE_EXPLICACION_S, deadline=inicio + DEADLINE_EXPLICACION_S)
    texto = " ".join(str((r or {}).get("explicacion") or "").split())
    if not texto or len(texto) > 900:
        return determinista, "determinista", {"aprobado": False, "revisor": "reglas",
                                              "motivos": ["Inkling no respondió a tiempo."] if not texto else
                                              ["Explicación demasiado larga."]}
    propios = chequeo_propio(texto, h)
    if propios:
        return determinista, "determinista", {"aprobado": False, "revisor": "reglas", "motivos": propios}
    revision = revisor.revisar_texto(texto, h, deadline=time.monotonic() + DEADLINE_REVISION_S)
    if not revision.get("aprobado"):
        return determinista, "determinista", revision
    return texto, "inkling", revision


# --- Punto de entrada ----------------------------------------------------------------------------


def analizar(contenido: bytes, nombre: str, ingreso_mensual_clp: int | None = None,
             cuotas_mensuales_clp: int | None = None, hoy: date | None = None) -> dict:
    """Punto de entrada del endpoint POST /api/ocr/simulacion-credito."""
    from app.ocr.demanda import hoy_chile

    if len(contenido) > MAX_BYTES:
        raise ArchivoInvalido("El archivo supera 6 MB.")
    hoy = hoy or hoy_chile()
    sim, descartados, modo = leer_simulacion(contenido, nombre)
    incoherencias = revisar_coherencia(sim)
    norma, estado_croma = (_norma_con_espera() if sim.seguros else (None, "sin_seguros"))
    payload = para_simulador(sim, ingreso_mensual_clp, cuotas_mensuales_clp, hoy)
    determinista = explicacion_determinista(sim, incoherencias, norma)
    explicacion, modelo, revision = explicar(sim, incoherencias, norma, determinista)
    return {
        "simulacion": sim.model_dump(),
        "incoherencias": incoherencias,
        "descartados": descartados,
        "seguros_sumados_al_credito": seguros_van_en_el_credito(sim),
        "norma_seguros": norma,
        "croma": estado_croma,
        "para_simulador": payload,
        "simulador": simular_en_proceso(payload, hoy),
        "explicacion": explicacion,
        "explicacion_modelo": modelo,
        "explicacion_determinista": determinista,
        "revision": revision,
        "modo": modo,
    }
