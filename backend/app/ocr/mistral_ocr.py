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


def _llamar_ocr(contenido: bytes, nombre: str, modelo_anotacion, nombre_esquema: str) -> dict:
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
    r = httpx.post(
        OCR_URL,
        json=cuerpo,
        headers={"Authorization": f"Bearer {env('MISTRAL_API_KEY')}"},
        timeout=120,
    )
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
    respuesta = _llamar_ocr(contenido, nombre, _AnotacionInforme, "informe_cmf")
    anotacion = json.loads(respuesta.get("document_annotation") or "{}")
    deudas = [Deuda.model_validate(d) for d in anotacion.get("deudas", [])]
    for i, d in enumerate(deudas, start=1):
        d.id = d.id or f"deu_{i:02d}"
        d.fuente = d.fuente or Fuente(archivo=nombre, pagina=1, confianza=0.9)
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


def unir_dicom(cmf: list[Deuda], dicom: list[Deuda]) -> list[Deuda]:
    """Agrega las morosidades DICOM cuyo acreedor no aparece en la CMF (por RUT, o por nombre si no hay RUT)."""
    ruts = {_rut(d.rut_acreedor) for d in cmf} - {""}
    nombres = {d.acreedor.strip().lower() for d in cmf}
    nuevas = [d for d in dicom
              if (_rut(d.rut_acreedor) not in ruts if _rut(d.rut_acreedor) else d.acreedor.strip().lower() not in nombres)]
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

    args = [Path(a) for a in sys.argv[1:]]
    informe = next((a for a in args if a.suffix.lower() == ".pdf"), None)
    capturas = [a for a in args if a != informe]
    print(leer_archivos(informe, capturas).model_dump_json(indent=2))
