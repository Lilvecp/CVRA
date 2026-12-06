# Lámina 8: QR del detector

## Texto

- **Título:** ¿Te están cobrando bien?
- **Línea:** Pega cualquier mensaje de cobranza y te decimos si es un abogado chanta, un falso cobrador o un cobro ilegal, con su ley.
- **URL corta (debajo del QR):** quita-api-7ier.onrender.com/detector
- **QR:** `qr-detector-render.png` (o `.svg` para Canva, escala sin perder nitidez).
- **Pie chico (opcional):** Gratis, sin registrarse. No guardamos el mensaje.

## Qué QR usar

| Archivo | Apunta a | Estado (sáb 5 dic, 22:50) |
| --- | --- | --- |
| `qr-detector-render.png` / `.svg` | `https://quita-api-7ier.onrender.com/detector` | **Final.** Probado el 6 dic: `/detector` responde 200 en Render y el QR se lee de vuelta. |
| `qr-detector.png` / `.svg` | `BACKEND_PUBLIC_URL/detector` (la URL del túnel está en `backend/.env`) | **Temporal, funciona hoy.** Es el túnel de Cloudflare del computador de Andy: cambia de URL si se reinicia y se cae si el computador se apaga. Solo para ensayar, no para la lámina final. |

Antes de pegar el QR final en Canva, correr:

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://quita-api-7ier.onrender.com/detector   # tiene que dar 200
```

Si Render queda con otra URL (por ejemplo `quita-api-xxxx.onrender.com`), regenerar desde `backend/`:

```bash
.venv/bin/python ../docs/andy/kit-valentin/generar-qr.py https://<url-de-render>/detector detector-render   # el script antepone "qr-" al nombre
```

## Diseño

- Tinta `#0B1020` sobre blanco, sin logo encima del QR, con el borde blanco que trae el archivo (no recortarlo).
- En la lámina, al menos 6 cm de lado (en pantalla, un tercio del alto): el juez escanea desde la mesa.
- Probarlo con dos celulares (iPhone y Android) desde 1,5 m antes de la entrega.
