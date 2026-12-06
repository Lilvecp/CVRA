# Kit para Valentin

Lo que le falta a Valentin según `docs/plan-de-accion.md`: el QR del detector en la lámina 8, la cifra propia, ensayar el guion con cronómetro y el video de respaldo.

## Qué entregarle

| # | Archivo | Para qué | Estado |
| --- | --- | --- | --- |
| 1 | [lamina-8.md](lamina-8.md) | Texto de la lámina 8 (título, línea, URL corta) y qué QR usar | Listo |
| 2 | `qr-detector-render.png` y `.svg` | QR final a `quita-api-7ier.onrender.com/detector`, para Canva | **Listo.** Render responde 200 (probado el 6 dic) |
| 3 | `qr-detector.png` y `.svg` | QR temporal al túnel de Andy, solo para ensayar hoy | Funciona ahora; caduca |
| 4 | [guion-cronometrado.md](guion-cronometrado.md) | Conteo del guion actual (se pasa 15 a 25 s), qué corregir y versión de 85 s con tabla para cronometrar | Listo para ensayar |
| 5 | [video-respaldo.md](video-respaldo.md) | Shot list de 60 s: 9 tomas, URL de cada una y texto en off | Listo para grabar |
| 6 | `cifra-propia.py` | Saca las cifras del sondeo (preguntas 2, 4 y 6 de `docs/validacion.md`) desde el CSV de Google Forms, con n y fuente | Listo; falta crear el formulario y tener respuestas |
| 7 | `generar-qr.py` | Regenera y verifica el QR si cambia la URL | Listo |

## Pendiente (no depende de este kit)

- Render ya está arriba en `quita-api-7ier.onrender.com`: el QR final apunta ahí.
- Valentin: crear el Google Form con las 6 preguntas, ponerle su QR en las mesas y correr `cifra-propia.py` con el CSV.
- Valentin: tres pasadas cronometradas del guion de 85 s y grabar el video de respaldo antes del congelamiento (dom 11:00).
- Andy: clip de 8 s de la voz para la toma 7 del video.
