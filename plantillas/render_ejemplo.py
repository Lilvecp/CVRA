"""Renderiza las 3 plantillas con ejemplo.json para revisarlas.

Uso:  pip install jinja2 weasyprint   (weasyprint es opcional)
      python plantillas/render_ejemplo.py
Deja HTML (y PDF si hay weasyprint) en plantillas/salida/.

Para el backend: render(nombre_plantilla, datos) devuelve el HTML; pdf(html) lo convierte.
"""
import json
import shutil
from pathlib import Path

from jinja2 import Environment, FileSystemLoader, StrictUndefined

AQUI = Path(__file__).parent
env = Environment(loader=FileSystemLoader(AQUI), undefined=StrictUndefined, autoescape=True)
PLANTILLAS = ["demanda_prescripcion", "carta_prescripcion", "reclamo_sernac", "acuerdo_pago"]


def render(nombre: str, datos: dict) -> str:
    return env.get_template(f"{nombre}.html").render(**datos)


def pdf(html: str, destino: Path) -> bool:
    try:
        from weasyprint import HTML
    except (ImportError, OSError):  # weasyprint necesita pango instalado
        return False
    HTML(string=html, base_url=str(AQUI)).write_pdf(destino)
    return True


if __name__ == "__main__":
    ejemplo = json.loads((AQUI / "ejemplo.json").read_text(encoding="utf-8"))
    comun = {k: ejemplo[k] for k in ("marca", "estudio", "cliente", "documento", "caso")}
    salida = AQUI / "salida"
    salida.mkdir(exist_ok=True)
    shutil.copy(AQUI / "base.css", salida / "base.css")
    for nombre in PLANTILLAS:
        html = render(nombre, {**comun, **ejemplo[nombre]})
        (salida / f"{nombre}.html").write_text(html, encoding="utf-8")
        hecho = pdf(html, salida / f"{nombre}.pdf")
        print(f"{nombre}: html{' + pdf' if hecho else ''}")
