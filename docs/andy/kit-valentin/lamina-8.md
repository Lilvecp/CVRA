# Lámina 8: QR del detector

## Texto

- **Título:** ¿Te están cobrando bien?
- **Línea:** Pega cualquier mensaje de cobranza y te decimos si es un abogado chanta, un falso cobrador o un cobro ilegal, con su ley.
- **URL debajo del QR:** quita-api-7ier.onrender.com/detector
- **QR:** `qr-detector-render.png` (o `.svg` para Canva, escala sin perder nitidez).
- **Pie chico (opcional):** Gratis, sin registrarse. No guardamos el mensaje.

## QR verificado

El [PNG de 1200 × 1200](qr-detector-render.png) y el [SVG](qr-detector-render.svg) apuntan al detector público en Render. El PNG se leyó con el detector de códigos de macOS y la página devolvió HTTP 200. Falta confirmar el destino del QR que aparece en Canva.

Para volver a comprobar el enlace:

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://quita-api-7ier.onrender.com/detector
```

Si Render queda con otra URL (por ejemplo `quita-api-xxxx.onrender.com`), regenerar desde `backend/`:

```bash
.venv/bin/python ../docs/andy/kit-valentin/generar-qr.py https://<url-de-render>/detector detector-render
```

## Diseño

- Tinta `#0B1020` sobre blanco, sin logo encima del QR, con el borde blanco que trae el archivo (no recortarlo).
- En la lámina, al menos 6 cm de lado (en pantalla, un tercio del alto): el juez escanea desde la mesa.
- Probarlo con dos celulares (iPhone y Android) desde 1,5 m antes de la entrega.
