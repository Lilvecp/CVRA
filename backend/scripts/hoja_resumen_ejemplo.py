"""Genera fixtures/hoja_resumen_ejemplo.png: hoja resumen FICTICIA de un crédito de consumo (A-9).

"Banco Ejemplo" no existe. Las cifras son las de fixtures/hoja_resumen_mock.json y cuadran entre sí:
monto bruto = líquido + seguros + comisión + gastos (2.500.000 + 37.500 + 62.500 + 15.000 + 1.500 + 20.968 =
2.637.468); cuota francesa al 3,05% mensual sobre el bruto en 24 cuotas = 156.576; costo total = 24 × 156.576 =
3.757.824. La tasa anual (3,05% × 12 = 36,60%) supera a propósito la TMC del tramo 2.b del certificado CMF
N° 11/2026 (34,12%), para que R09 salte en la demo.

Uso (desde backend/): .venv/bin/python scripts/hoja_resumen_ejemplo.py
"""
from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

SALIDA = Path(__file__).resolve().parents[1] / "fixtures" / "hoja_resumen_ejemplo.png"
FUENTES = ("/System/Library/Fonts/Supplemental/Arial.ttf", "/Library/Fonts/Arial.ttf",
           "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf")
FUENTES_NEGRITA = ("/System/Library/Fonts/Supplemental/Arial Bold.ttf", "/Library/Fonts/Arial Bold.ttf",
                   "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf")

AZUL, AMARILLO, AMARILLO_CLARO, CAFE = (24, 52, 102), (255, 198, 64), (255, 236, 179), (120, 72, 0)
GRIS, GRIS_CLARO, FONDO_SECCION, TEXTO, BLANCO = (100, 106, 118), (214, 218, 226), (234, 239, 247), (25, 25, 25), (255, 255, 255)
ANCHO = 1100

SECCIONES = [
    ("1. Producto principal", [
        ("Monto líquido del crédito", "$2.500.000", False),
        ("Monto bruto del crédito", "$2.637.468", True),
        ("Plazo del crédito", "24 meses", False),
        ("Número de cuotas", "24", False),
        ("Valor de la cuota", "$156.576", True),
        ("Tasa de interés mensual", "3,05%", False),
        ("Tasa de interés anual", "36,60%", False),
        ("CAE (Carga Anual Equivalente)", "42,65%", True),
        ("Costo total del crédito", "$3.757.824", True),
        ("Fecha primer vencimiento", "05-01-2027", False),
    ]),
    ("2. Seguros asociados al crédito", [
        ("Seguro de desgravamen (prima única)", "$37.500", False),
        ("Seguro de cesantía (prima única)", "$62.500", False),
    ]),
    ("3. Comisiones", [
        ("Comisión de apertura", "$15.000", False),
    ]),
    ("4. Gastos e impuestos", [
        ("Impuesto de timbres y estampillas", "$20.968", False),
        ("Gastos notariales", "$1.500", False),
    ]),
]


def _fuente(rutas: tuple[str, ...], tamano: int) -> ImageFont.FreeTypeFont:
    for ruta in rutas:
        if Path(ruta).exists():
            return ImageFont.truetype(ruta, tamano)
    return ImageFont.load_default(size=tamano)


def generar(salida: Path = SALIDA) -> Path:
    f = {n: _fuente(FUENTES, t) for n, t in (("chica", 19), ("normal", 23), ("sub", 21))}
    b = {n: _fuente(FUENTES_NEGRITA, t) for n, t in (("normal", 23), ("seccion", 23), ("titulo", 36),
                                                     ("banco", 40), ("logo", 30), ("aviso", 22))}
    alto_fila, alto_seccion = 46, 47
    alto = 130 + 43 + 150 + sum(alto_seccion + 14 + alto_fila * len(filas) + 30 for _, filas in SECCIONES) + 110 + 60
    img = Image.new("RGB", (ANCHO, alto), BLANCO)
    d = ImageDraw.Draw(img)

    d.rectangle((0, 0, ANCHO, 130), fill=AZUL)
    d.ellipse((50, 30, 120, 100), fill=AMARILLO)
    d.text((85, 65), "BE", font=b["logo"], fill=AZUL, anchor="mm")
    d.text((142, 42), "Banco Ejemplo", font=b["banco"], fill=BLANCO)
    d.text((142, 90), "Banco ficticio creado para la demo de Quita", font=f["sub"], fill=(205, 215, 235))
    d.rectangle((0, 130, ANCHO, 173), fill=AMARILLO_CLARO)
    d.text((ANCHO // 2, 152), "EJEMPLO FICTICIO  -  NO ES UN CONTRATO REAL", font=b["aviso"], fill=CAFE, anchor="mm")

    y = 205
    d.text((60, y), "Hoja Resumen - Crédito de Consumo", font=b["titulo"], fill=AZUL)
    y += 52
    d.text((60, y), "Fecha: 06-12-2026", font=f["normal"], fill=GRIS)
    d.text((ANCHO - 60, y), "N° operación: EJ-000456", font=f["normal"], fill=GRIS, anchor="ra")
    y += 36
    d.text((60, y), "Titular: EJEMPLO FICTICIO", font=f["normal"], fill=GRIS)
    y += 50

    for titulo, filas in SECCIONES:
        d.rectangle((60, y, ANCHO - 60, y + alto_seccion), fill=FONDO_SECCION)
        d.text((76, y + alto_seccion // 2), titulo, font=b["seccion"], fill=AZUL, anchor="lm")
        y += alto_seccion + 14
        for etiqueta, valor, negrita in filas:
            centro = y + alto_fila // 2 - 6
            d.text((76, centro), etiqueta, font=b["normal"] if negrita else f["normal"], fill=TEXTO, anchor="lm")
            d.text((ANCHO - 76, centro), valor, font=b["normal"], fill=TEXTO, anchor="rm")
            d.line((76, y + alto_fila - 6, ANCHO - 76, y + alto_fila - 6), fill=GRIS_CLARO, width=1)
            y += alto_fila
        y += 30

    d.text((60, y), "Hoja resumen referencial y ficticia, hecha solo para probar Quita.", font=f["chica"], fill=GRIS)
    d.text((60, y + 28), "Banco Ejemplo no existe. Los valores no constituyen una oferta de crédito.",
           font=f["chica"], fill=GRIS)
    d.rectangle((0, alto - 60, ANCHO, alto), fill=AZUL)
    d.text((ANCHO // 2, alto - 30), "Banco Ejemplo  ·  documento de ejemplo  ·  ficticio", font=f["sub"],
           fill=(205, 215, 235), anchor="mm")
    img.save(salida, optimize=True)
    return salida


if __name__ == "__main__":
    print(generar())
