# Quita: el embudo completo

Decisión del 5 dic (20:26): Quita entra **antes** de que la persona llegue a la demanda. Es el documento de referencia del pivote. Lo ya construido (motor de reglas, prescripción, R09, anti-estafa, bandeja, borrador de demanda, Payku) se conserva y pasa a ser la última etapa del embudo.

## Cliente ideal

Persona de 25 a 55 años, con sueldo, al día o con mora temprana (1 a 89 días), que siente que las cuotas no le alcanzan: tarjeta, avance, crédito de consumo, retail. Todavía no la demandan y todavía tiene opciones. Es la que nos va a dar las gracias siempre, porque llegamos antes de que el agua le llegue al cuello.

- 14,1% de los deudores destina más de la mitad de su ingreso a pagar deudas (CMF, Informe de Endeudamiento 2025, datos a junio 2025).
- 4.011.868 personas ya están morosas (USS-Equifax, T1 2026). Detrás de ellas hay un grupo mayor que aún no cae.

## Las tres etapas

| Etapa | Situación | Qué hace Quita | Reglas |
| --- | --- | --- | --- |
| 0. Prevención | Al día, sin problemas, o a punto de pedir un crédito o avance | Semáforo verde con margen ("puedes sumar una cuota de hasta $X"), simulador antes de endeudarse (carga nueva, costo total y tasa contra la máxima del mes) y recordatorio de revisar gratis el informe CMF. Agregada el dom 6 dic, 00:15. | R10, R09 |
| 1. Alerta temprana | Al día pero apretado, o mora de 1 a 89 días | Semáforo de carga financiera, alertas y plan de opciones ordenado. Negocia una repactación antes de los 90 días, cuando aún no hay cobranza externa ni gastos de cobranza grandes. | R10, R11, R09 |
| 2. Cobranza | Cobranza extrajudicial | Detecta cobranza ilegal y genera el reclamo SERNAC. Bloquea falsos cobradores y "abogados chantas". | R02–R05, R08, R12 |
| 3. Demanda o prescripción | Demandado, o deuda posiblemente prescrita | Deriva a un abogado verificado con el caso listo: diagnóstico y borrador de demanda de prescripción (la bandeja ya construida). Alerta con la cuenta regresiva del plazo para defenderse desde la notificación, y "no reconozcas esta deuda" antes de hablar con el abogado. Si no puede pagar abogado: Corporación de Asistencia Judicial. | R01, R01b, R06 |

## Datos (solo los que trae la persona, con su consentimiento)

| Fuente | Costo | Qué da |
| --- | --- | --- |
| Informe "Conoce tu Deuda" de la CMF | Gratis con Clave Única | Deudas bancarias, montos y tramos de mora |
| Informe DICOM de Equifax | Gratis cada 4 meses ([13.cl](https://www.13.cl/programas/noticias-13/servicios/informe-dicom-gratis-en-chile-asi-puedes-revisarlo-y-conocer-tus)) | Morosidades publicadas (retail, cajas, otros) |
| Ingreso y cuotas | La persona responde 3 preguntas o sube su liquidación | Carga financiera |
| Mensajes de cobranza | Capturas | Cobranza ilegal, falsos cobradores |

Quita no consulta DICOM por su cuenta ni guarda datos más allá del caso. Más adelante: Registro de Deuda Consolidada (Ley 21.680, en implementación por la CMF) y finanzas abiertas (julio 2027, [Chócale](https://chocale.cl/2026/06/finanzas-abiertas-en-chile-que-paso-con-los-plazos-y-que-viene-para-los-clientes/)) permitirán detectar automáticamente.

## Modelo de precio (uno solo)

**Suscripción de $9.990 al mes, cobrada con Payku.** El diagnóstico y el semáforo son gratis siempre.

- Comparación: Equifax cobra $17.990 por un informe DICOM y $40.990 por 6 meses de monitoreo. Quita cobra más (≈$6.800 al mes de Equifax contra $9.990) porque no solo muestra el problema: entrega un plan, negocia, reclama y protege contra estafas. Un solo interés sobre la tasa máxima o gasto de cobranza ilegal detectado vale más que la suscripción.
- Canal siguiente: empleadores, plataformas de RRHH y cajas pagan la misma suscripción por sus trabajadores (beneficio de salud financiera).
- Los abogados verificados **no pagan por recibir casos**: así no hay incentivo a derivar mal. Publican precios fijos y no cobran por adelantado por "limpiar DICOM".

## Anti abogados chantas (R12)

Marca como señal de alerta, en mensajes, avisos o propuestas que la persona suba:
- Promesas de "borrarte de DICOM" o "eliminar tu deuda" a cambio de un pago.
- Cobro por adelantado antes de cualquier gestión.
- Pedir que deje de pagar todas sus deudas (debt settlement).
- Honorarios sin contrato escrito ni abogado identificable.

## Riesgos

- **Ley Fintec:** evaluar capacidad de pago para renegociar es "asesoría crediticia" (art. 3 Ley 21.521). Plan: inscripción en el Registro de Prestadores de Servicios Financieros de la CMF (NCG 502) antes de cobrar. Lo decimos en el pitch.
- **Que la persona no pague:** por eso el diagnóstico es gratis y el canal empleador es el siguiente paso.
- **Competidores en la etapa temprana:** Destácame, ChaoDeudas (Equifax) y Chile al Día ganan con ofertas de acreedores. Quita es el único que está solo del lado del deudor: no vende créditos ni cobra a acreedores.
- **Datos manuales:** la persona tiene que subir su informe. Lo resolvemos con un recordatorio mensual (el informe CMF se actualiza cada mes).

## Ruta de insolvencia (6 dic)

Si el plan detecta que la persona califica para la Superir (dos o más deudas con más de 90 días de mora, sobre 80 UF), le muestra la renegociación gratis y, si no hay acuerdo, la liquidación simplificada con los saldos extinguidos al final. La tarifa gratis para esa persona existe en el código, apagada (`TARIFA_SOCIAL=1`); no va en el pitch. El detalle legal y las fuentes están en [leyes-que-ayudan.md](leyes-que-ayudan.md).
