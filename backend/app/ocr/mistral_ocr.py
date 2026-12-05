"""Lectura del informe "Conoce tu Deuda" de la CMF y de capturas de cobranza con Mistral OCR.

Sin MISTRAL_API_KEY (o con DEFENSOR_MOCK=1) devuelve fixtures/ocr_mock_andy.json, para que el resto
del equipo pueda trabajar sin claves.
"""
import base64
import json
import mimetypes
from pathlib import Path

import httpx

from app.config import FIXTURES_DIR, env, modo_demo
from app.ocr.esquema import Contacto, Deuda, Fuente, ResultadoOCR, _AnotacionCaptura, _AnotacionInforme

OCR_URL = "https://api.mistral.ai/v1/ocr"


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


def leer_captura(contenido: bytes, nombre: str) -> list[Contacto]:
    if modo_demo("MISTRAL_API_KEY"):
        return _mock().contactos
    respuesta = _llamar_ocr(contenido, nombre, _AnotacionCaptura, "captura_cobranza")
    anotacion = json.loads(respuesta.get("document_annotation") or "{}")
    return [Contacto.model_validate(c) for c in anotacion.get("contactos", [])]


def leer_caso(informe: tuple[bytes, str] | None, capturas: list[tuple[bytes, str]]) -> ResultadoOCR:
    """Punto de entrada: informe CMF + capturas → ResultadoOCR (JSON del contrato)."""
    if modo_demo("MISTRAL_API_KEY"):
        return _mock()
    deudas = leer_informe(*informe) if informe else []
    contactos: list[Contacto] = []
    for contenido, nombre in capturas:
        contactos.extend(leer_captura(contenido, nombre))
    return ResultadoOCR(deudas=deudas, contactos=contactos, modo="real")


def leer_archivos(informe: Path | None, capturas: list[Path]) -> ResultadoOCR:
    return leer_caso(
        (informe.read_bytes(), informe.name) if informe else None,
        [(p.read_bytes(), p.name) for p in capturas],
    )


if __name__ == "__main__":
    import sys

    args = [Path(a) for a in sys.argv[1:]]
    informe = next((a for a in args if a.suffix.lower() == ".pdf"), None)
    capturas = [a for a in args if a != informe]
    print(leer_archivos(informe, capturas).model_dump_json(indent=2))
