"""Genera el QR del detector para la lámina 8 (PNG ≥1000 px y SVG) y lo verifica leyéndolo de vuelta.

Uso, desde backend/:
    .venv/bin/python ../docs/andy/kit-valentin/generar-qr.py https://quita-api-7ier.onrender.com/detector [nombre]

Sale qr-<nombre>.png y qr-<nombre>.svg en esta carpeta (nombre por defecto: detector).
Tinta #0B1020 sobre blanco (docs/marca.md), corrección de errores M, borde silencioso de 4 módulos.
La verificación usa OpenCV (pip install opencv-python-headless en el venv) si está instalado.
"""
import sys
from pathlib import Path

import qrcode
import qrcode.image.svg
from qrcode.constants import ERROR_CORRECT_M

TINTA = "#0B1020"
AQUI = Path(__file__).resolve().parent


def generar(url: str, nombre: str = "detector") -> tuple[Path, Path]:
    qr = qrcode.QRCode(error_correction=ERROR_CORRECT_M, border=4, box_size=10)
    qr.add_data(url)
    qr.make(fit=True)
    modulos = qr.modules_count + 2 * qr.border
    qr.box_size = max(10, -(-1200 // modulos))  # al menos 1200 px de lado
    png = AQUI / f"qr-{nombre}.png"
    qr.make_image(fill_color=TINTA, back_color="white").convert("RGB").save(png)

    svg = AQUI / f"qr-{nombre}.svg"
    img = qr.make_image(image_factory=qrcode.image.svg.SvgPathImage)
    texto = img.to_string(encoding="unicode")
    # SvgPathImage dibuja en negro y sin fondo: tinta de marca y fondo blanco para el borde silencioso.
    texto = texto.replace('fill="#000000"', f'fill="{TINTA}"').replace("#000000", TINTA)
    if "<rect" not in texto:
        texto = texto.replace("<path", '<rect width="100%" height="100%" fill="#ffffff"/><path', 1)
    svg.write_text(texto, encoding="utf-8")
    return png, svg


def verificar(png: Path, url: str) -> str:
    try:
        import cv2
    except ImportError:
        return "sin OpenCV: no se verificó (escanéalo con el celular)"
    img = cv2.imread(str(png))
    leido, _, _ = cv2.QRCodeDetector().detectAndDecode(img)
    chico = cv2.resize(img, (240, 240), interpolation=cv2.INTER_AREA)  # como se ve en una lámina lejos
    leido_chico, _, _ = cv2.QRCodeDetector().detectAndDecode(chico)
    if leido != url or leido_chico != url:
        raise SystemExit(f"El QR no se lee bien: {leido!r} / {leido_chico!r}")
    alto, ancho = img.shape[:2]
    return f"OK: {ancho}x{alto} px, se lee '{leido}' (también reducido a 240 px)"


if __name__ == "__main__":
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    url = sys.argv[1]
    png, svg = generar(url, sys.argv[2] if len(sys.argv) > 2 else "detector")
    print(png.name, svg.name, verificar(png, url))
