# Respuestas técnicas para la mesa (20 s cada una)

Para Andy. Sin jerga: si preguntan el detalle, recién ahí se nombran las piezas.

## 1. "¿Cómo sé que la IA no inventa leyes?"

"La IA no decide nada legal. Las reglas son código fijo con tests: cada una dice qué artículo aplica, y el texto del artículo lo traemos de LeyChile y los fallos del Poder Judicial a través de Croma, no del modelo. La IA solo lee el PDF y redacta; si una cita no viene literal de Croma, el documento no la usa. La IA redacta, la ley decide."

Si preguntan más: 69 tests en la parte de Andy, motor de reglas de Renato con su artículo por regla, `es_literal()` filtra citas no literales, caché en disco de Croma para que la demo corra sin internet.

## 2. "¿Y si el cobrador miente o presiona por teléfono?"

"El agente nunca acepta algo que el motor no valide. Si le ofrecen más de lo que corresponde, lo rechaza; si le piden reconocer una deuda posiblemente prescrita, no la reconoce, porque eso interrumpe la prescripción; y si le piden pagar a otra cuenta, corta. Además hay un filtro en lo que dice el agente: no puede prometer borrar deudas ni DICOM."

Si preguntan más: `validar_oferta` antes de cada acuerdo (techo de repactación = capital en 1 a 36 cuotas), R07 bloquea negociar prescritas, filtro de salida de la voz, prompt con reglas de "no reconocer".

## 3. "¿Cómo protegen el pago?"

"Antes de cada pago corre una guardia con reglas fijas, sin IA: solo se le paga al acreedor que aparece en el informe de la CMF; si el destino es el RUT de una persona, se bloquea; y si el mensaje trae instrucciones escondidas para engañar a la IA, se marca. El pago va por Payku directo al acreedor: Quita nunca toca la plata."

Si preguntan más: R08 (RUT con dígito verificador, persona natural < 50.000.000, inyección de instrucciones), R12 bloquea pagos asociados a "abogados chantas", Payku por tramos.

## Bonus: "¿Lo puedo probar?"

"Escanee este QR: pegue cualquier mensaje de cobranza o súbale una foto, y le decimos si es un abogado chanta, un falso cobrador o una cobranza ilegal, con la norma." (`/detector`)
