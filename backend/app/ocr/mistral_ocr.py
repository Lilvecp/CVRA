"""Lectura del informe "Conoce tu Deuda" de la CMF y de capturas de cobranza con Mistral OCR.

También lee el informe DICOM de Equifax (gratis cada 4 meses) para sumar morosidades que no
están en la CMF (retail, cajas, otros). Una morosidad DICOM de un acreedor que ya está en la CMF
no se duplica: manda el informe CMF.

Sin MISTRAL_API_KEY (o con DEFENSOR_MOCK=1) devuelve fixtures/ocr_mock_andy.json (y dicom_mock.json),
para que el resto del equipo pueda trabajar sin claves. El "informe de ejemplo" del front (un PDF con la
marca `% ejemplo Quita`) también usa ese caso simulado aunque haya clave (D72).
"""
import base64
import json
import mimetypes
import re
import unicodedata
from datetime import date, timedelta
from pathlib import Path

import httpx

from app.config import FIXTURES_DIR, env, modo_demo
from app.ocr.esquema import Contacto, Deuda, Fuente, ResultadoOCR, _AnotacionCaptura, _AnotacionDicom, _AnotacionInforme

OCR_URL = "https://api.mistral.ai/v1/ocr"
MARCA_EJEMPLO = b"% ejemplo Quita"  # la pone frontend/app/page.tsx en el PDF de ejemplo


def es_ejemplo(archivo: tuple[bytes, str] | None) -> bool:
    """True si el archivo es el PDF de ejemplo del front (no un informe real)."""
    return archivo is not None and MARCA_EJEMPLO in archivo[0][:256]


def _data_url(contenido: bytes, nombre: str) -> tuple[str, bool]:
    mime = mimetypes.guess_type(nombre)[0] or "application/octet-stream"
    es_imagen = mime.startswith("image/")
    return f"data:{mime};base64,{base64.b64encode(contenido).decode()}", es_imagen


def _formato(modelo, nombre: str) -> dict:
    return {
        "type": "json_schema",
        "json_schema": {"name": nombre, "schema": modelo.model_json_schema(), "strict": False},
    }


def _llamar_ocr(contenido: bytes, nombre: str, modelo_anotacion, nombre_esquema: str,
                prompt: str | None = None) -> dict:
    """prompt va en document_annotation_prompt (guía la anotación de todo el documento). Si Mistral
    rechaza ese campo (400/422), se reintenta una vez sin él: el esquema solo ya funcionaba antes."""
    url, es_imagen = _data_url(contenido, nombre)
    documento = (
        {"type": "image_url", "image_url": url}
        if es_imagen
        else {"type": "document_url", "document_url": url}
    )
    cuerpo = {
        "model": env("MISTRAL_OCR_MODEL", "mistral-ocr-latest"),
        "document": documento,
        "document_annotation_format": _formato(modelo_anotacion, nombre_esquema),
    }
    if prompt:
        cuerpo["document_annotation_prompt"] = prompt
    cabeceras = {"Authorization": f"Bearer {env('MISTRAL_API_KEY')}"}
    r = httpx.post(OCR_URL, json=cuerpo, headers=cabeceras, timeout=120)
    if prompt and r.status_code in (400, 422):
        cuerpo.pop("document_annotation_prompt")
        r = httpx.post(OCR_URL, json=cuerpo, headers=cabeceras, timeout=120)
    r.raise_for_status()
    return r.json()


def texto_de_imagen(contenido: bytes, nombre: str) -> str:
    """Texto plano de una foto o captura (sin esquema): para el detector de chantas."""
    url, es_imagen = _data_url(contenido, nombre)
    documento = {"type": "image_url", "image_url": url} if es_imagen else {"type": "document_url", "document_url": url}
    r = httpx.post(OCR_URL, json={"model": env("MISTRAL_OCR_MODEL", "mistral-ocr-latest"), "document": documento},
                   headers={"Authorization": f"Bearer {env('MISTRAL_API_KEY')}"}, timeout=60)
    r.raise_for_status()
    texto = "\n".join(pg.get("markdown", "") for pg in r.json().get("pages", []))
    texto = re.sub(r"!\[[^\]]*\]\([^)]*\)", "", texto)          # imágenes embebidas
    texto = re.sub(r"(?m)^\s{0,3}#{1,6}\s*|[*_`|>]", "", texto)   # marcas de markdown
    return re.sub(r"\n{3,}", "\n\n", texto).strip()


def _mock() -> ResultadoOCR:
    datos = json.loads((FIXTURES_DIR / "ocr_mock_andy.json").read_text())
    return ResultadoOCR.model_validate(datos)


def leer_informe(contenido: bytes, nombre: str = "conoce_tu_deuda.pdf") -> list[Deuda]:
    if modo_demo("MISTRAL_API_KEY"):
        return _mock().deudas
    respuesta = _llamar_ocr(contenido, nombre, _AnotacionInforme, "informe_cmf", prompt=PROMPT_INFORME)
    paginas = [p.get("markdown", "") for p in respuesta.get("pages", [])]
    return normalizar_informe(_anotacion(respuesta), paginas, nombre)


# --- Informe de Deudas de la CMF: formato antiguo y REDEC (docs/andy/redec.md) -------------------------
# Desde el 1 de abril de 2026 "Conoce tu Deuda" muestra el Registro de Deuda Consolidada (REDEC, Ley 21.680,
# NCG 540). Mistral solo copia lo impreso (esquema FilaInforme); todo lo demás se decide aquí sin LLM:
# - dias_mora: los días si vienen impresos; si no, el límite inferior del tramo de mora más alto con monto.
# - fecha_vencimiento: la impresa; si no, fecha de la información menos dias_mora. Con el límite inferior
#   la fecha sale igual o más reciente que la real: nunca adelanta una posible prescripción.
# - Se omiten las filas al día (sin mora), la deuda indirecta (aval, codeudor) y los cupos disponibles.
# - Si hay texto OCR y el monto de la fila no aparece tal cual en él, la fila se omite: probado el 6 dic 2026,
#   con la tabla dentro de una imagen la anotación de Mistral inventó acreedores y montos.
# - origen "cmf"; fuente.confianza 0.9 con fecha impresa (o días impresos) y 0.7 con fecha estimada.
import logging  # noqa: E402

from app.ocr.esquema import Reconocimiento  # noqa: E402

_log = logging.getLogger(__name__)

PROMPT_INFORME = (
    "Es el Informe de Deudas de la CMF de Chile de una persona. Puede venir en el formato antiguo (columnas "
    "'Total del crédito', '0 a 29 días', '30 a 59 días', '60 a 89 días' y '90 o más días de atraso') o en el "
    "del Registro de Deuda Consolidada (REDEC, Ley 21.680), que separa el monto al día del monto en mora por "
    "tramos (menos de 30 días, 30 a 59, 60 a 89, 90 a 179, 180 días a 1 año, 1 a 2 años, 2 a 3, 3 a 4 y 4 años "
    "o más). Copia lo impreso sin calcular ni completar: una entrada en deudas por cada fila de institución y "
    "tipo de crédito, de la deuda directa y de la indirecta. Montos en pesos como enteros sin puntos ni signo $; "
    "un guion es cero. En tramos_mora pon cada columna de mora con monto mayor que cero, con su encabezado "
    "literal. No incluyas filas de totales ni créditos, líneas o cupos disponibles. Si un dato no aparece, "
    "déjalo vacío."
)

# Tramos del REDEC: MSI REDEC, archivo RDC01, campos 17 a 25 ("MONTO MORA 1er TRAMO" ... "9no TRAMO").
# Límite inferior en días: <30, 30-59, 60-89, 90-179, 180 días-1 año, 1-2, 2-3, 3-4 y 4 o más años.
TRAMOS_REDEC = {1: 1, 2: 30, 3: 60, 4: 90, 5: 180, 6: 365, 7: 730, 8: 1095, 9: 1460}
_TIPOS = ("pagare", "tarjeta", "credito_consumo", "otro")


def _sin_tildes(texto: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", texto or "") if unicodedata.category(c) != "Mn")


def dias_desde_tramo(encabezado: str) -> int | None:
    """Límite inferior en días del encabezado de un tramo de mora. None si no se entiende.
    '30 a 59 días' -> 30, '90 o más días de atraso' -> 90, '180 días a menos de 1 año' -> 180,
    '1 a menos de 2 años' -> 365, 'Menos de 30 días' -> 1, '0 a 29 días' (vigente) -> 0, '4to tramo' -> 90."""
    t = _sin_tildes(encabezado).lower().strip()
    if not t:
        return None
    if re.search(r"\bal dia\b|\bvigente", t):
        return 0
    if m := re.search(r"\btramo\s*(\d)\b|\b(\d)\s*(?:er|do|ro|to|mo|vo|no|°|º)?\s*tramo\b", t):
        return TRAMOS_REDEC.get(int(m.group(1) or m.group(2)))
    numeros = list(re.finditer(r"(\d+)\s*(anos?|mes(?:es)?|dias?)?\b", t))
    if not numeros:
        return None
    if re.search(r"(menos de|menor a|menor que|<|hasta)\s*$", t[:numeros[0].start()]):
        return 1  # "menos de 30 días": hay mora, pero menos que el primer corte
    n = int(numeros[0].group(1))
    unidad = next((x.group(2) for x in numeros if x.group(2)), "dias")
    return n * 365 if unidad.startswith("ano") else n * 30 if unidad.startswith("mes") else n


def dias_hasta_tramo(encabezado: str) -> int | None:
    """Límite superior (exclusivo) en días del tramo, o None si no tiene ('90 o más días', '4 años o más') o no
    se entiende. '30 a 59 días' -> 60, '180 días a menos de 1 año' -> 365, '1 a menos de 2 años' -> 730,
    'Menos de 30 días' -> 30, '4to tramo' -> 180 (REDEC)."""
    t = _sin_tildes(encabezado).lower().strip()
    if not t or re.search(r"\bo mas\b|\bmas de\b|\by mas\b", t):
        return None
    if m := re.search(r"\btramo\s*(\d)\b|\b(\d)\s*(?:er|do|ro|to|mo|vo|no|°|º)?\s*tramo\b", t):
        return TRAMOS_REDEC.get(int(m.group(1) or m.group(2)) + 1)
    numeros = list(re.finditer(r"(\d+)\s*(anos?|mes(?:es)?|dias?)?\b", t))
    if not numeros:
        return None
    if len(numeros) == 1:
        if not re.search(r"(menos de|menor a|menor que|<|hasta)\s*$", t[:numeros[0].start()]):
            return None
        ultimo, menos = numeros[0], True
    else:
        ultimo = numeros[-1]
        menos = bool(re.search(r"menos de\s*$", t[:ultimo.start()]))
    n = int(ultimo.group(1))
    unidad = ultimo.group(2) or "dias"
    dias = n * 365 if unidad.startswith("ano") else n * 30 if unidad.startswith("mes") else n
    return dias if menos else dias + 1  # '30 a 59 días': hasta 59 inclusive


def _tipo_desde_texto(texto: str) -> str:
    """Tipo de crédito impreso -> tipo del contrato. El informe no dice si hay pagaré: consumo queda credito_consumo."""
    t = _sin_tildes(texto).lower()
    if "tarjeta" in t:
        return "tarjeta"
    if "pagare" in t:
        return "pagare"
    if re.search(r"linea|sobregiro|vivienda|hipotecari|leasing|comercial|estudio|salud|contingente", t):
        return "otro"
    if "consumo" in t or "cuota" in t:
        return "credito_consumo"
    return "otro"


def _entero(valor) -> int | None:
    """850000, '850.000', '$ 850.000' -> 850000; '-' -> 0; None o texto sin dígitos -> None."""
    if valor is None or isinstance(valor, bool):
        return None
    if isinstance(valor, (int, float)):
        return int(round(valor))
    s = str(valor).strip()
    if s in ("-", "–", "—"):
        return 0
    digitos = re.sub(r"\D", "", s.split(",")[0])
    return int(digitos) if digitos else None


def _rut_impreso(valor) -> str:
    m = re.search(r"\d{1,2}\.?\d{3}\.?\d{3}\s*-\s*[\dkK]", str(valor or ""))
    return re.sub(r"\s", "", m.group(0)).upper() if m else ""


def _fecha(valor) -> str:
    from app.ocr.demanda import normalizar_fecha  # import tardío: demanda importa este módulo

    return normalizar_fecha(str(valor or ""))


def _pagina_del_monto(monto: int, paginas: list[str]) -> int | None:
    """Página (desde 1) donde el monto aparece tal cual ('850.000', '850,000' o '850000'), o None."""
    formas = {f"{monto:,}".replace(",", "."), f"{monto:,}", str(monto)}
    patron = "|".join(rf"(?<![\d.,]){re.escape(f)}(?![.,]?\d)" for f in formas)
    return next((i for i, texto in enumerate(paginas, start=1) if re.search(patron, texto)), None)


def _anotacion(respuesta: dict) -> dict:
    """document_annotation de Mistral como dict, aunque venga como dict, lista o con texto alrededor."""
    crudo = respuesta.get("document_annotation")
    if isinstance(crudo, dict):
        return crudo
    if isinstance(crudo, list):
        return {"deudas": crudo}
    try:
        datos = json.loads(crudo or "{}")
    except (TypeError, ValueError):
        m = re.search(r"\{.*\}", str(crudo), re.S)
        try:
            datos = json.loads(m.group(0)) if m else {}
        except ValueError:
            datos = {}
    return datos if isinstance(datos, dict) else {"deudas": datos} if isinstance(datos, list) else {}


def _deuda_desde_fila(fila: dict, fecha_info: str, paginas: list[str], nombre: str) -> Deuda | None:
    acreedor = " ".join(str(fila.get("acreedor") or "").split())
    tipo_texto = str(fila.get("tipo_credito") or "")
    if not acreedor or re.search(r"\bcupos?\b|disponible", _sin_tildes(tipo_texto).lower()):
        return None
    if str(fila.get("tipo_deudor") or "directa").strip().lower().startswith("indirect"):
        return None  # aval o codeudor: no es una deuda propia en cobranza (pendiente: mostrarla aparte)

    tramos = [(dias_desde_tramo(str(t.get("tramo") or "")), _entero(t.get("monto_clp")))
              for t in (fila.get("tramos_mora") or []) if isinstance(t, dict)]
    en_mora = [dias for dias, monto in tramos if monto and dias != 0]  # dias None: mora de antigüedad desconocida
    al_dia = _entero(fila.get("monto_al_dia_clp"))
    mora_actual = _entero(fila.get("mora_actual_dias"))
    dias_previos = _entero(fila.get("dias_mora"))  # filas con la forma de Deuda (esquema anterior)
    total = (_entero(fila.get("monto_total_clp")) or _entero(fila.get("monto_capital_clp"))
             or (al_dia or 0) + sum(monto or 0 for _, monto in tramos) or None)
    if not total:
        return None
    hay_datos_mora = bool(tramos) or mora_actual is not None or al_dia is not None
    debe_algo = bool(en_mora) or bool(mora_actual) or bool(dias_previos) or (al_dia is not None and total > al_dia)
    if hay_datos_mora and not debe_algo:
        return None  # al día: no hay deuda en cobranza que defender

    dias_tramo = max((d for d in en_mora if d), default=None)
    # Tope del tramo más alto con monto: si es "o más" (sin tope) o no se entiende, no se acota por arriba.
    topes = [dias_hasta_tramo(str(t.get("tramo") or "")) for t in (fila.get("tramos_mora") or [])
             if isinstance(t, dict) and _entero(t.get("monto_clp")) and dias_desde_tramo(str(t.get("tramo") or "")) == dias_tramo]
    tope = max(topes) if dias_tramo and topes and None not in topes else None

    def _calza(d: int) -> bool:
        """Días de mora compatibles con el tramo impreso (31 días de holgura por el corte mensual del informe)."""
        return not dias_tramo or (d >= dias_tramo and (tope is None or d < tope + 31))

    if mora_actual and not _calza(mora_actual):
        mora_actual = None  # contradice el tramo: no es la mora de esta fila (o se leyó mal); manda el tramo
    dias = mora_actual or dias_tramo or dias_previos
    impresa = _fecha(fila.get("fecha_vencimiento"))
    exacta = True
    if fecha_info and mora_actual:
        fecha = (date.fromisoformat(fecha_info) - timedelta(days=mora_actual)).isoformat()
    elif impresa and not (fecha_info and not _calza((date.fromisoformat(fecha_info) - date.fromisoformat(impresa)).days)):
        # Si la fecha impresa no calza con el tramo no es la del impago (p. ej. la de otorgamiento, más nueva o más
        # vieja): se estima desde el tramo. Una más vieja que el tope adelantaría una posible prescripción.
        fecha = impresa
    elif fecha_info and dias:
        fecha, exacta = (date.fromisoformat(fecha_info) - timedelta(days=dias)).isoformat(), False
    else:
        fecha, exacta = fecha_info or date.today().isoformat(), False

    pagina = None
    if any(p.strip() for p in paginas):
        montos_tramo = [monto for _, monto in tramos if monto]
        pagina = _pagina_del_monto(total, paginas) or (
            min(_pagina_del_monto(x, paginas) or 0 for x in montos_tramo) or None if montos_tramo else None)
        if pagina is None:
            return None  # el monto no está en el texto del OCR: la anotación lo inventó o lo leyó mal
    confianza = 0.9 if exacta else 0.7
    reconocimientos = []
    for r in fila.get("reconocimientos") or []:
        try:
            reconocimientos.append(Reconocimiento.model_validate(r))
        except ValueError:
            pass
    tipo = _tipo_desde_texto(tipo_texto) if tipo_texto.strip() else (
        fila.get("tipo") if fila.get("tipo") in _TIPOS else "otro")
    return Deuda(
        id=str(fila.get("id") or ""), acreedor=acreedor, rut_acreedor=_rut_impreso(fila.get("rut_acreedor")),
        numero_operacion=str(fila.get("numero_operacion") or "").strip(), cobrador=str(fila.get("cobrador") or ""),
        tipo=tipo, monto_capital_clp=total, gastos_cobranza_cobrados_clp=_entero(fila.get("gastos_cobranza_cobrados_clp")) or 0,
        fecha_vencimiento=fecha, reconocimientos=reconocimientos, demanda_notificada=fila.get("demanda_notificada") is True,
        dias_mora=dias, origen="cmf", fuente=Fuente(archivo=nombre, pagina=pagina or 1, confianza=confianza),
    )


def normalizar_informe(anotacion: dict, paginas: list[str], nombre: str) -> list[Deuda]:
    """Anotación de Mistral del Informe de Deudas (formato antiguo, REDEC o filas con la forma de Deuda)
    -> deudas del contrato. Una fila ilegible se omite en vez de botar todo el informe."""
    fecha_info = _fecha(anotacion.get("fecha_informacion"))
    filas = anotacion.get("deudas") if isinstance(anotacion.get("deudas"), list) else []
    deudas = []
    for fila in filas:
        if not isinstance(fila, dict):
            continue
        try:
            d = _deuda_desde_fila(fila, fecha_info, paginas, nombre)
        except (TypeError, ValueError):
            d = None
        if d:
            deudas.append(d)
    if len(deudas) < len(filas):  # solo conteos: sin acreedores ni montos en el log
        _log.info("Informe CMF (%s): %d filas leídas, %d deudas en mora; el resto al día, indirectas, cupos "
                  "o con montos que no están en el texto del OCR", anotacion.get("formato") or "?", len(filas), len(deudas))
    for i, d in enumerate(deudas, start=1):
        d.id = d.id or f"deu_{i:02d}"
    return deudas


def _mock_dicom() -> list[Deuda]:
    datos = json.loads((FIXTURES_DIR / "dicom_mock.json").read_text())
    return [Deuda.model_validate(d) for d in datos["deudas"]]


def leer_dicom(contenido: bytes, nombre: str = "informe_dicom.pdf") -> list[Deuda]:
    if modo_demo("MISTRAL_API_KEY"):
        return _mock_dicom()
    respuesta = _llamar_ocr(contenido, nombre, _AnotacionDicom, "informe_dicom")
    anotacion = json.loads(respuesta.get("document_annotation") or "{}")
    deudas = [Deuda.model_validate(d) for d in anotacion.get("deudas", [])]
    for i, d in enumerate(deudas, start=1):
        d.id = f"dic_{i:02d}"
        d.origen = "dicom"
        d.fuente = d.fuente or Fuente(archivo=nombre, pagina=1, confianza=0.9)
    return deudas


def _rut(r: str) -> str:
    return "".join(c for c in (r or "").upper() if c.isdigit() or c == "K")


def _nombre(acreedor: str) -> str:
    """'Tienda Rubí S.A.' -> 'tienda rubi': el REDEC muestra la razón social; DICOM a veces el nombre corto."""
    t = re.sub(r"[.,]", "", _sin_tildes(acreedor).lower())
    return " ".join(re.sub(r"\b(sa|spa|ltda|limitada|eirl)\b", " ", t).split())


def _mismo_acreedor(a: Deuda, b: Deuda) -> bool:
    ra, rb = _rut(a.rut_acreedor), _rut(b.rut_acreedor)
    return ra == rb if ra and rb else _nombre(a.acreedor) == _nombre(b.acreedor)


def unir_dicom(cmf: list[Deuda], dicom: list[Deuda]) -> list[Deuda]:
    """Agrega las morosidades DICOM cuyo acreedor no aparece en la CMF: por RUT si ambos lo traen y, si no,
    por nombre sin sufijos (S.A., SpA, Ltda.), porque el informe CMF puede venir sin RUT."""
    nuevas = [d for d in dicom if not any(_mismo_acreedor(d, c) for c in cmf)]
    return cmf + nuevas


def leer_captura(contenido: bytes, nombre: str) -> list[Contacto]:
    if modo_demo("MISTRAL_API_KEY"):
        return _mock().contactos
    respuesta = _llamar_ocr(contenido, nombre, _AnotacionCaptura, "captura_cobranza")
    anotacion = json.loads(respuesta.get("document_annotation") or "{}")
    return [Contacto.model_validate(c) for c in anotacion.get("contactos", [])]


def leer_caso(informe: tuple[bytes, str] | None, capturas: list[tuple[bytes, str]],
              dicom: tuple[bytes, str] | None = None) -> ResultadoOCR:
    """Punto de entrada: informe CMF + DICOM opcional + capturas → ResultadoOCR (JSON del contrato)."""
    if modo_demo("MISTRAL_API_KEY") or es_ejemplo(informe):
        caso = _mock()
        if dicom:
            caso.deudas = unir_dicom(caso.deudas, _mock_dicom())
        return caso
    deudas = leer_informe(*informe) if informe else []
    if dicom:
        deudas = unir_dicom(deudas, leer_dicom(*dicom))
    contactos: list[Contacto] = []
    for contenido, nombre in capturas:
        contactos.extend(leer_captura(contenido, nombre))
    return ResultadoOCR(deudas=deudas, contactos=contactos, modo="real")


def leer_archivos(informe: Path | None, capturas: list[Path], dicom: Path | None = None) -> ResultadoOCR:
    return leer_caso(
        (informe.read_bytes(), informe.name) if informe else None,
        [(p.read_bytes(), p.name) for p in capturas],
        (dicom.read_bytes(), dicom.name) if dicom else None,
    )


if __name__ == "__main__":
    import sys

    crudo = "--crudo" in sys.argv  # también imprime lo que leyó Mistral antes de normalizar (para probar el REDEC)
    args = [Path(a) for a in sys.argv[1:] if a != "--crudo"]
    informe = next((a for a in args if a.suffix.lower() == ".pdf"), None)
    capturas = [a for a in args if a != informe]
    if crudo and informe and not modo_demo("MISTRAL_API_KEY"):
        r = _llamar_ocr(informe.read_bytes(), informe.name, _AnotacionInforme, "informe_cmf", prompt=PROMPT_INFORME)
        print(json.dumps(_anotacion(r), ensure_ascii=False, indent=2))
        print(json.dumps([d.model_dump() for d in normalizar_informe(
            _anotacion(r), [p.get("markdown", "") for p in r.get("pages", [])], informe.name)], ensure_ascii=False, indent=2))
    else:
        print(leer_archivos(informe, capturas).model_dump_json(indent=2))
