# Evaluación dura de Quita · sáb 5 dic, 22:00

Revisión del repo completo en `main` (backend, front Next.js, prototipos de `diseno/`, docs y transcripciones), contra lo que el organizador dijo que se evalúa: **impacto, creatividad, funcionalidad y complejidad técnica**, en un pitch de **1 a 2 minutos** con **PPT, diagrama técnico y demo en vivo** (docs/transcripciones/organizador-2026-12-05.md).

## El veredicto en una línea

Lo que contamos no es lo que mostramos. El pitch y la demo parten por la etapa 1 del embudo (semáforo, plan de opciones, repactación temprana), y **esa etapa no existe en el código**: no hay ni una línea de carga financiera, semáforo ni plan de opciones en el backend ni en el front. Hoy, en una mesa de 90 segundos, mostraríamos la bandeja de un abogado mientras decimos que llegamos antes del abogado.

## Puntaje honesto hoy (1 a 5)

| Criterio | Hoy | Por qué | Para subir a 5 |
| --- | --- | --- | --- |
| Impacto | 3 → 3,5 | El problema es real y las cifras son oficiales (4 millones de morosos, 14,1% con más de la mitad del sueldo en deudas). **Suma (22:35):** validamos con un abogado de un estudio que defiende deudores y con una jueza de cobranza laboral (autorizó decirlo), y el producto cambió por eso. Falta un número propio: la encuesta y el contador de informes reales de docs/validacion.md. | Sondeo con n real esta noche, 10 a 20 informes CMF reales pasados por el motor, y abrir con un caso real (La Polar, Scotiabank) o una persona |
| Creatividad | 4 | El organizador dijo que nuestra idea no se repite. "Los cobradores ya tienen IA, ahora los deudores también" es un gancho fuerte, y R12 (abogados chantas) es original. | Un momento interactivo para el juez: que escanee un QR y pruebe el detector de chantas con un mensaje suyo |
| Funcionalidad | 2 | Las etapas 2 y 3 funcionan de punta a punta (OCR, reglas, documentos, voz, guardia, pago Payku probado en sandbox). La etapa 1, que es el centro del pitch, no existe. Nada está desplegado: la entrega pide link de la demo. | Etapa 1 funcionando en el front y todo desplegado con URL pública |
| Complejidad técnica | 4 | Es alta y real: 143 tests, reglas como datos con su artículo, citas de Croma y no del LLM, candado por tramos, webhook seguro, guardia anti-estafa, voz con filtro de salida. Pero **es invisible**: no hay diagrama y el pitch no lo cuenta. | Lámina de diagrama con una sola idea: "la IA redacta, la ley decide" |
| Pitch | 2 | El guion dura 3 minutos (piden 1 a 2), usa jerga (OCR, R07, motor determinista) y el deck tiene el nombre y el precio viejos. | Versión de 90 segundos sin jerga, ensayada con cronómetro |

## Problemas concretos (ordenados por daño)

1. **La etapa 1 no existe.** Faltan R10 (carga financiera), el endpoint de semáforo y plan de opciones, y las pantallas. Son los primeros 35 de los 90 segundos de la demo escrita en docs/demo-y-pitch.md.
2. **El front cuenta la historia vieja.** El Next.js de Camilo abre en la bandeja del estudio (B2B). Después del pivote, la bandeja es la etapa 3, no la portada.
3. **Nada desplegado.** La entrega pide el link de la demo. Payku tampoco puede llamar al webhook en local (C10).
4. **Sin validación propia.** El jurado de impacto pregunta "¿con cuánta gente lo probaron?" y hoy la respuesta es cero.
5. **Contradicciones en los docs.** docs/dossier.md dice "ni le cobramos nada" y el modelo es una suscripción de $9.990. El front todavía dice Defensor en 5 lugares y los prototipos en 20. Hay dos fronts (`diseno/` y `frontend/`): hay que elegir uno para la demo.
6. **El precio va a ser atacado.** $9.990 al mes a alguien que no llega a fin de mes. La respuesta existe (el diagnóstico es gratis, un solo cobro ilegal detectado vale más), pero hay que mostrarla con un número del motor, no decirla.
7. **El nombre tiene un riesgo.** "Quita" se puede leer como "te quitamos la deuda", que es justo lo que R12 marca como chanta. El copy tiene que decir "negociamos una quita" (docs/marca.md).
8. **Demasiadas piezas para 90 segundos.** OCR, reglas, documentos, voz, guardia, Payku, bandeja. Si mostramos todo, no se entiende nada. Hay que elegir un solo recorrido y dejar el resto para las preguntas.

## Lo que más puntos suma por hora de trabajo

| Idea | Criterio | Esfuerzo | Por qué |
| --- | --- | --- | --- |
| Etapa 1 mínima: 3 preguntas, semáforo, plan de 3 opciones con plata ahorrada | Funcionalidad, impacto | Alto, pero obligatorio | Sin esto, el pitch y la demo no calzan |
| Desplegar backend y front con URL pública | Funcionalidad | Medio | Lo pide la entrega y habilita el webhook de Payku |
| Encuesta con QR esta noche y 10 a 20 informes CMF reales por el motor | Impacto | Bajo | El número propio que hoy no tenemos ("X% no sabía…", "$Z en cobros ilegales detectados") |
| QR para el juez: pega un mensaje de cobranza y ve si es chanta o ilegal | Creatividad, impacto | Bajo (`/api/guardia/revisar` ya existe) | El juez lo prueba en su celular: se acuerda de nosotros |
| Lámina de diagrama "la IA redacta, la ley decide" | Complejidad técnica | Bajo | Hace visible lo que ya tenemos |
| Contador en vivo "plata que la ley te protege" en la pantalla del caso | Impacto | Bajo | Un número grande que cambia en la demo |
| Suscripción de $9.990 con Payku además de la cuota | Funcionalidad (track Payku) | Medio | Es el modelo de negocio funcionando con el sponsor del track |
| Llamada de voz al celular del juez haciendo de ejecutivo | Creatividad | Ya hecho, falta ensayar | Momento memorable, pero solo si sale perfecto; si no, voz por navegador |
| Usar Inkling (Velum) para redactar el plan en lenguaje claro | Sponsor | Bajo | Solo si Velum tiene premio o mención; la clave ya está guardada |
| Tarjeta de preguntas difíciles (Ley Fintec, datos personales, por qué pagaría, por qué no lo hace el banco) | Pitch | Bajo | Las preguntas son en el escenario |

## Recorrido único de la demo (propuesta, 75 segundos)

1. Sube su informe CMF real y responde 3 preguntas (10 s).
2. Semáforo en rojo (por ejemplo, "destinas más de la mitad de tu sueldo a deudas") y un cobro sobre la tasa máxima detectado (15 s).
3. Plan de 3 opciones con la plata que ahorra cada una y su norma (15 s).
4. Elige repactar: el agente arma la propuesta, el motor la valida y se paga la primera cuota con Payku (20 s).
5. Cierre: "y si te llega esto…", un aviso de "te borramos de DICOM por $150.000" marcado como chanta (15 s).

La bandeja del abogado y la demanda de prescripción quedan para las preguntas o la final.

## Tareas nuevas

Están en [plan-de-accion.md](plan-de-accion.md) y en [plan/index.html](plan/index.html), marcadas como "Nueva".
