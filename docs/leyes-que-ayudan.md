# Leyes chilenas que ayudan a una persona endeudada

Qué usa Quita en cada etapa y qué falta verificar. Revisado el 6 de diciembre de 2026. Las normas del motor están en `backend/app/reglas/reglas.yaml`; las citas se confirman con Croma (LeyChile y fallos).

## La ruta de insolvencia: Ley 20.720, reformada por la Ley 21.563 (2023)

**Renegociación ante la Superir.** Es gratis, administrativa, se pide en línea con ClaveÚnica y no requiere abogado.

Para pedirla hay que cumplir con esto:
- Ser persona natural.
- No haber tenido actividad de primera categoría en los últimos 24 meses (sí pueden quienes emiten boletas de honorarios).
- Tener dos o más deudas vencidas por más de 90 días, que juntas sumen más de 80 UF (art. 260).

La Superir tiene 10 días hábiles para declarar la solicitud admisible. Después cita a todos los acreedores a audiencias de determinación del pasivo y de acuerdo. Si no hay acuerdo, el caso pasa al tribunal para una liquidación simplificada. Fuentes: [ChileAtiende](https://www.chileatiende.gob.cl/fichas/37401/1/pdf) y [Meganoticias, julio de 2026](https://www.meganoticias.cl/dato-util/527589-ley-quiebras-personales-requisitos-renegociar-deudas-superir-22-07-2026.html).

**Liquidación simplificada.** Es judicial y requiere el patrocinio de un abogado. La Corporación de Asistencia Judicial patrocina gratis a quien califica. En ella se venden los bienes embargables y se reparte lo obtenido entre los acreedores. Dura hasta 12 meses y no se puede repetir antes de 5 años. Al terminar, los saldos que quedaron sin pagar se extinguen por el solo ministerio de la ley (art. 255). Fuente: [ChileAtiende, liquidación voluntaria simplificada](https://www.chileatiende.gob.cl/fichas/37407/1/pdf).

**Uso creciente.** Entre enero y agosto de 2026 hubo 5.491 renegociaciones de personas (124% más que en 2025) y 5.246 liquidaciones (19,9% más). Fuente: informe Sheriff con datos de la Superir, en [Pauta, 27 de noviembre de 2026](https://www.pauta.cl/actualidad/2026/11/27/deudas-en-chile-renegociaciones-aumentan-124-y-procedimientos-de-insolvencia-suben-57).

**Por verificar:**
- Qué protección rige desde la admisibilidad (suspensión de juicios y de cobranzas). Hay que leer los artículos 261 y siguientes en LeyChile antes de afirmarlo en el pitch.
- Si un tribunal puede rechazar una liquidación por "insuficiencia de patrimonio". Hay un requerimiento ante el Tribunal Constitucional de agosto de 2026 ([Diario Constitucional](https://www.diarioconstitucional.cl/2026/08/17/impugnan-ante-el-tc-que-insuficiencia-de-patrimonio-impida-acceder-a-una-liquidacion-concursal/recurso_inaplicabilidad_pena-anonimizada/)). Si es así, la persona sin bienes queda en el peor lugar: es justo a quien hay que acompañar.

**Riesgo propio.** En la solicitud hay que declarar todas las deudas. Si se declara una deuda posiblemente prescrita, eso podría contar como reconocimiento e interrumpir la prescripción (art. 2518 del Código Civil). Por eso Quita avisa que un abogado lo revise antes.

## Lo que la ley protege siempre

| Ley | Qué dice | En Quita |
|---|---|---|
| Código del Trabajo, art. 57 | Las remuneraciones son inembargables hasta 56 UF. Se puede embargar hasta el 50% solo por pensión de alimentos y pocos casos más. Las deudas del CAE con la TGR están en discusión (2026) | Ruta Superir, y argumento contra cobradores que amenazan con "quitarte el sueldo" |
| Ley 19.496, art. 37 (modificado por la Ley 21.320) | Gastos de cobranza solo desde los 20 días de atraso y con tope por tramos de 9%, 6% y 3%. La cobranza extrajudicial tiene horario: lunes a sábado de 8 a 20, sin feriados | R02, R03 y detector |
| Ley 18.010 | Tasa máxima convencional. Lo cobrado sobre el máximo se rebaja al interés corriente | R09 |
| Ley 18.092, arts. 98 y 100, y Código Civil, arts. 2493, 2515 y 2518 | El pagaré prescribe en 1 año. La prescripción hay que alegarla, y reconocer la deuda la interrumpe | R01 y R01b |
| Ley 19.628, art. 18 | No se publican deudas con más de 5 años de vencidas, ni deudas pagadas o extinguidas | Detector anti-estafa (R12): nadie "borra DICOM" por un pago |
| Ley 21.236 (portabilidad financiera) | Permite trasladar créditos a otra institución con mejores condiciones | Pendiente: opción del plan en semáforo amarillo |
| Ley 20.555 (SERNAC Financiero) y juicios colectivos | Reclamos y demandas colectivas contra bancos y casas comerciales | Colectivas del plan (Firecrawl) |

## Cómo cobra Quita a quien no puede pagar

Decisión del 6 de diciembre: esto no va en el pitch ni en la demo. Queda en el código apagado (`TARIFA_SOCIAL=1` lo prende) y como respaldo si el jurado pregunta. Con la tarifa prendida, si el plan detecta que la persona califica para la Superir, la suscripción es gratis (`plan.tarifa.gratis`). Esa persona ya no puede pagar sus deudas, y cobrarle iría contra lo que defendemos.

Quita le arma la ruta: la renegociación gratis, la liquidación con la Corporación de Asistencia Judicial o con un abogado verificado de precio fijo, y la protección de su sueldo. El ingreso viene de quienes todavía pueden prevenir (semáforo amarillo, mora de 1 a 89 días), que es la etapa donde Quita ahorra más de lo que cuesta.

Ley Fintec: la ruta gratis no cambia el riesgo. El semáforo igual evalúa la capacidad de pago, así que sigue el plan de inscripción en la CMF descrito en docs/embudo.md.
