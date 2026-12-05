# Plantillas de documentos

Los 4 documentos que genera el agente, como plantillas Jinja2 que el backend llena y convierte a PDF.

| Plantilla | Cuándo se genera | Datos propios |
| --- | --- | --- |
| `demanda_prescripcion.html` | Deuda con R01 o R06: **entregable principal**, borrador que revisa y firma el abogado (la prescripción se alega con demanda) | `demanda`, `hallazgo`, `deuda`, `citas`, `fallos`, `adjuntos` |
| `carta_prescripcion.html` | Opcional, misma deuda: pide al cobrador que deje de cobrar mientras se tramita | `deuda`, `citas` |
| `reclamo_sernac.html` | R02, R03, R04 o R05 (cobro o cobranza ilegal) | `deuda`, `hallazgos`, `contactos`, `gastos`, `citas`, `fallos`, `adjuntos` |
| `acuerdo_pago.html` | Después de `registrar_acuerdo` y del pago Payku | `deuda`, `acuerdo`, `montos`, `citas`, `pago` |

Todas reciben además `marca`, `estudio`, `cliente`, `documento` y `caso`. La forma exacta de cada campo está en `ejemplo.json`.

- Las citas (`citas`, `fallos`) vienen de Croma: `norma`, `articulo` o `rol`, `texto`, `fuente`, `fecha_consulta`, `url`. En `ejemplo.json` el texto es de relleno: nunca inventar texto legal, siempre usar el que trae Croma.
- `fallos` de la demanda: cada uno con `rol` y `url` reales de Croma (PJUD). Una jueza consultada pidió exactamente eso para confiar en una defensa hecha con IA: normativa actualizada y jurisprudencia verificable. `hallazgo.revisar_exigibilidad` (opcional) avisa al abogado si el plazo puede contarse desde otra fecha, por ejemplo con cláusula de aceleración.
- Los montos llegan ya formateados en pesos chilenos (`$1.071.910`).
- La carta nunca dice "prescrita", solo "posiblemente prescrita", y declara que no hay reconocimiento de la deuda.
- `StrictUndefined`: si falta un campo obligatorio, falla en vez de imprimir un hueco.

## Probar

```bash
pip install jinja2 weasyprint
python plantillas/render_ejemplo.py
```

Deja los HTML (y PDF si WeasyPrint tiene pango instalado: `brew install pango`) en `plantillas/salida/`.
Desde el backend: `from render_ejemplo import render, pdf`.
