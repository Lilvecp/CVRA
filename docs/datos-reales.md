# Datos reales: el motor de Quita contra el juez

Investigación del 6 dic (03:45–05:30). Valentin pidió datos reales en vez de simulados. Croma no tiene informes CMF de personas (esos solo los puede dar la gente con su permiso: `make contador`, T-4). Lo que sí tiene son **sentencias reales del Poder Judicial**. Así que medimos lo más importante: si el motor dice lo mismo que dijo un juez de verdad.

## Para el pitch

> **Pasamos el motor por 400 sentencias reales de pagarés del Poder Judicial. En las 141 que se pueden comparar, dice lo mismo que el juez en 139.**

- Las 2 que no calzan son de 2020 y 2021: la Ley 21.226 (COVID) hizo que **presentar** la demanda interrumpiera la prescripción, y el motor mira la **notificación**. Contando desde la presentación, el motor también acierta en esas 2. No hubo ningún otro caso donde el motor dijera "posiblemente prescrita" y el juez dijera vigente.
- Sin contar los allanamientos (el acreedor no discute), son **66 de 68**.
- En 1 caso el motor no decidió y derivó a abogado porque hubo una interrupción real (bien hecho).
- Siempre decir: Quita dice "**posiblemente** prescrita"; prescrita a secas solo lo declara un juez.

## Resultados por regla

| Regla | Sentencias leídas | Comparables | Coinciden | No coinciden | Deriva a abogado | Créditos de Croma |
| --- | --- | --- | --- | --- | --- | --- |
| R01/R01b pagaré | 400 | 142 | **139 de 141** | 2 (Ley 21.226) | 1 | 331 |
| R02/R03 gastos de cobranza | 150 | 5 | 1 de 2 | 1 (supuesto de capital) | 2 | 64 |
| R06 deuda civil | muestra de 8 | 0 | — | — | — | descartado |
| R09 interés sobre la TMC | muestra de 10 | 0 | — | — | — | descartado |
| R04/R05 cobranza abusiva | muestra de 14 | 4 | 0 de 2 | — | — | descartado |

**R01, en detalle.** 105 de juzgados civiles, 19 de Cortes de Apelaciones y 18 de la Corte Suprema, de 2008 a 2026. Resultado: 115 veces los dos dicen prescrita, 24 veces los dos dicen vigente. Por qué el juez rechazó la prescripción: plazo no cumplido (18), interrupción (8), renuncia o reconocimiento (1). Descartes, que no se adivinan: varios pagarés en la misma causa (67), prescripción parcial o por cuota (46), sin fechas en el texto (42), no se pudo leer (38), no trata del tema (28), CAE o ley especial (16), sin fondo (13), deuda civil y no pagaré (5), rechazos no comparables (3).

**R02/R03.** Hay poco material: el juzgado de policía local, donde se ven estos cobros, no está en Croma. De 150 sentencias, 5 sirven. El único desacuerdo es un arriendo: el tribunal aplicó el 6% sobre cada renta y la extracción supuso un capital de 200 UF, así que el error está en la lectura, no en la regla. Además 68 lecturas fallaron por el límite de Croma (HTTP 429).

## Lo que encontramos y hay que corregir (sin tocar el motor hoy)

1. **CAE y créditos con aval del Estado (Ley 20.027).** En 16 sentencias el tribunal dice que esa deuda **no prescribe** mientras la cobre el Fisco (art. 13), y sí puede prescribir si el banco no acreditó que el Fisco se subrogó. El motor no conoce el CAE: `TipoDeuda` solo tiene pagaré, tarjeta, crédito de consumo y otro. **Riesgo:** a alguien con CAE el motor le podría decir "posiblemente prescrita". Propuesta: un tipo `cae` que nunca dispare R01/R06 y derive siempre a abogado.
2. **Ley 21.226 (estado de excepción, 2020–2021).** Durante su vigencia, la presentación de la demanda interrumpe la prescripción. Propuesta: en R01, si la presentación cae en ese período, contar desde la presentación o derivar a abogado.
3. **Prescripción parcial o por cuota y causas con varios pagarés** (113 descartes): el motor evalúa un pagaré con una fecha de exigibilidad. Es un límite conocido; hoy esos casos se derivan.

## Por qué se descartaron R06, R09 y R04/R05

- **R06 (deuda civil, art. 2515 CC) y R09 (interés sobre la tasa máxima, Ley 18.010):** en las materias que sirven (cobro de pesos, mutuo, pagaré) casi nada se puede leer, y lo que se lee es de otros temas. En R09, además, `config/tmc.json` parte en enero de 2024 y casi todos los fallos son de antes.
- **R04/R05 (cobranza abusiva):** el juez de un recurso de protección mira el caso completo, y el motor aplica topes fijos de la Ley 21.320. No se puede medir con la misma vara.

## Método (5 líneas)

1. Búsqueda en Croma por tema en los tres tribunales, con filtro de materia (por ejemplo "PAGARÉ, COBRO DE") y varias páginas.
2. Texto completo con el endpoint de un fallo de Croma (`/cl/pjud/{civil|appeals|supreme}-court-ruling/v1`), que funciona aunque la búsqueda diga "no descargable". Sin OCR.
3. Mistral extrae **solo hechos** (fechas, tipo de título, si hubo allanamiento o interrupción, qué resolvió el juez). Si un dato no está, queda vacío y la sentencia se descarta.
4. Esos hechos entran al motor real a la fecha de la notificación y se compara con lo que resolvió el juez.
5. Anonimización: en el repo solo queda rol público, tribunal, año, fechas, resultados y una razón corta filtrada. Nunca la carátula, nombres, RUT ni montos. El texto completo queda en `backend/cache/fallos/`, ignorada por git.

## Cómo reproducirlo

```
make fallos-reales TEMA=r01-pagare N=400 MAX_CREDITOS=1500
make fallos-reales TEMA=r02-r03-gastos N=150 MAX_CREDITOS=600
```

Necesita `CROMA_API_KEY` y `MISTRAL_API_KEY` en `backend/.env`. La caché permite reanudar sin volver a gastar. Croma cobra 1 crédito por búsqueda o lectura, de una cuota de 20.000 al mes compartida por el equipo: esta corrida usó 395. Resultados en `backend/config/fallos_reales/` (`resumen.json`, uno por tema).
