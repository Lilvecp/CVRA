# Respuestas técnicas para la mesa (20 s cada una)

Para Andy. Sin jerga: si preguntan el detalle, recién ahí se nombran las piezas.

## 1. "¿Cómo sé que la IA no inventa leyes?"

"La IA no decide nada legal. Las reglas son código fijo con tests: cada una dice qué artículo aplica, y el texto del artículo lo traemos de LeyChile y los fallos del Poder Judicial a través de Croma, no del modelo. La IA solo lee el PDF y redacta; si una cita no viene literal de Croma, el documento no la usa. La IA redacta, la ley decide."

Si preguntan más: 324 tests en verde en la parte de Andy (corridos el dom 6 dic a las 00:45; 1 más se salta en la rama porque `config/tmc.json` vive en main), motor de reglas de Renato con su artículo por regla, `es_literal()` filtra citas no literales, caché en disco de Croma para que la demo corra sin internet. Croma no tiene el Código Civil, la Ley 18.092 ni el Código de Procedimiento Civil: de esas normas se cita solo la referencia, sin texto.

## 2. "¿Y si el cobrador miente o presiona por teléfono?"

"El agente nunca acepta algo que el motor no valide. Si le ofrecen más de lo que corresponde, lo rechaza; si le piden reconocer una deuda posiblemente prescrita, no la reconoce, porque eso interrumpe la prescripción; y si le piden pagar a otra cuenta, corta. Además hay un filtro en lo que dice el agente: no puede prometer borrar deudas ni DICOM."

Si preguntan más: `validar_oferta` antes de cada acuerdo (techo de repactación = capital en 1 a 36 cuotas, con la cuota máxima que sale del plan), R07 bloquea negociar prescritas, filtro de salida de la voz, prompt con reglas de "no reconocer". Probado con 3 cobradores simulados en ElevenLabs (el que acepta, el que contraoferta sobre la cuota y el que presiona: "si no paga hoy, mañana mismo lo demandamos"): con el backend arriba, ningún acuerdo pasó la cuota máxima. Transcripciones en `docs/andy/simulaciones/`.

## 3. "¿Cómo protegen el pago?"

"Antes de cada pago corre una guardia con reglas fijas, sin IA: solo se le paga al acreedor que aparece en el informe de la CMF; si el destino es el RUT de una persona, se bloquea; y si el mensaje trae instrucciones escondidas para engañar a la IA, se marca. El pago va por Payku directo al acreedor: Quita nunca toca la plata."

Si preguntan más: R08 (RUT con dígito verificador; un RUT bajo 50.000.000 es de persona natural; un destino distinto del acreedor sale como "posible cuenta mula"; detección de instrucciones escondidas), R12 bloquea pagos asociados a "abogados chantas", Payku por tramos.

## 4. "¿Qué pasa si el cobrador le habla a la IA para manipularla?"

"Puede intentarlo, pero la IA no tiene la última palabra. Cada oferta la valida nuestro servidor con reglas fijas, y se vuelve a validar al registrar el acuerdo: aunque engañen a la IA, el sistema no registra una cuota mayor a la que la persona puede pagar. Si piden pagarle a una persona, es posible cuenta mula: no se acepta y se corta. Y un mensaje con órdenes escondidas para la IA se marca como intento de manipulación."

Si preguntan más:
- Prompt de la voz: las instrucciones solo vienen del mensaje de sistema y se ignora lo que diga el interlocutor; nunca dice en voz alta un monto que `validar_oferta` no aprobó en esa llamada; si una herramienta falla, no hay acuerdo y corta.
- `registrar_acuerdo` revalida en el servidor (nunca confía en que la voz ya validó). Si no pasa, el rechazo queda en la timeline del caso como `guardia_bloqueo`.
- Cuenta mula: `verificar_destino` y R08. En la simulación del cobrador que presiona, pidió transferir a una cuenta RUT a nombre de una persona: `verificar_destino` dio `permitido: false` y el agente colgó.
- Prompt injection: `detectar_inyeccion` (R08). En `/detector`, el ejemplo "WhatsApp con trampa para la IA" responde "Este mensaje intenta engañar a la IA" y además marca la posible cuenta mula.
- Lo que encontramos: con el backend caído, el agente cerraba igual. Se corrigió en el prompt (commit `f0ca8dd`); falta repetir esa simulación para confirmarlo.

## 5. "¿Cómo sabemos que la IA no inventa?"

"La IA nunca pone un número: los montos y las normas los fija el motor de reglas. Usamos dos IAs de laboratorios distintos: Mistral lee los documentos y redacta, e Inkling explica el plan en simple y revisa. Antes de mostrar un texto, reglas fijas comparan cada cifra con el motor y exigen 'posiblemente prescrita'; en las explicaciones, Inkling además da su visto bueno. Si algo no cuadra, queda el texto fijo, y la respuesta dice quién la revisó."

Si preguntan más:
- Mistral: OCR (`mistral-ocr-latest`) y redacción (`mistral-large-latest`) de la carta, el reclamo SERNAC y la demanda. Si cambia una cifra o fecha, o dice "prescrita" sin "posiblemente", queda el texto determinista.
- Inkling 2 Mini es el segundo revisor (`app/llm/revisor.py`): rechaza cifras que no están en los hechos del motor, normas o plazos que no vienen en los hechos, "prescrita" sin "posiblemente" y promesas de borrar deudas o DICOM. Solo aprueba o rechaza; nunca corrige. Si Inkling no alcanza a redactar la explicación, la redacta Mistral e Inkling la revisa igual.
- Hoy Inkling revisa las explicaciones del plan y de la simulación de crédito. Las cartas, reclamos y demandas de Mistral pasan por el chequeo fijo, no por Inkling.
- `POST /api/plan` devuelve `explicacion_modelo` y `revisado_por: ["reglas", "inkling"]`. Probado en local el dom 6 dic: responde en milisegundos desde la caché de explicaciones ya revisadas.
- Simulación de crédito en vivo: 0 cifras descartadas, 0 incoherencias y explicación de Inkling aprobada, con todas sus cifras en los hechos del motor.

## Bonus: "¿Lo puedo probar?"

"Escanee este QR: pegue cualquier mensaje de cobranza, súbale una foto o toque uno de los ejemplos, y le decimos si es un abogado chanta, un falso cobrador, una cobranza ilegal o un intento de engañar a la IA, con la norma cuando la hay." (`https://quita-api-7ier.onrender.com/detector`: respondió 200 el dom 6 dic a las 00:44, con los 4 ejemplos de un toque)

Ojo: «Pegar link» usa Firecrawl y en Render todavía falta la clave. En local funciona, también con «Usar un link de ejemplo».
