# Transcripciones

Audios de mentorías y entrevistas de validación, transcritos localmente (no se sube el audio a ningún servicio).
**Los audios no se suben al repo**, solo la transcripción y el resumen.

| Fecha | Archivo | Quién | Para qué |
| --- | --- | --- | --- |
| 5 dic 18:19 | [../mentoria-fintech-2026-12-05.md](../mentoria-fintech-2026-12-05.md) | Mentor fintech | Feedback de la idea |
| 5 dic 18:51 | [abogado-2026-12-05.md](abogado-2026-12-05.md) | Abogado de un estudio (contacto del equipo, laboralista) | Validación legal y de compra |
| 5 dic 19:26 | [jueza-2026-12-05.md](jueza-2026-12-05.md) | Jueza de un juzgado de letras (respuestas escritas) | Cómo se decide la prescripción y qué haría confiable una defensa con IA |

## Cómo transcribir un audio nuevo

```bash
docs/transcripciones/transcribir.sh ~/Downloads/"WhatsApp Audio ....opus" entrevista-nombre-fecha
```

Deja `entrevista-nombre-fecha.crudo.md` con marcas de tiempo. Después:

1. Corregir errores típicos del reconocimiento (SMF → CMF, DICON → DICOM, "cloud" → Claude).
2. Crear `entrevista-nombre-fecha.md` con: contexto, resumen en puntos, qué cambia en el producto, frases textuales y la transcripción.
3. Agregar la fila a la tabla de arriba.

Modelo: Whisper large-v3-turbo (mlx-whisper en Mac). Es transcripción automática: puede haber frases mal reconocidas.
