# Validación propia durante la hackathon

Objetivo: tener un número propio en el pitch, además de los datos oficiales. Dos horas, sábado en la noche o domingo temprano.

## Encuesta (Google Forms, anónima, QR en mesas y escenario, meta n ≥ 50 esta noche)

El [formulario anónimo](https://forms.gle/N61zix5voakkyT15A) está abierto para cualquier persona con el enlace. Participar es voluntario. Google Forms tiene desactivada la recopilación de correo y permite responder sin iniciar sesión. [QR para las mesas](entrega/qr-sondeo.svg).

1. ¿Tienes deudas que pagas en cuotas (crédito de consumo, tarjeta, casas comerciales)? (Sí / No)
2. Más o menos, ¿cuánto de tu sueldo se va en cuotas cada mes? Si no pagas cuotas, puedes saltar esta pregunta. (Menos de un tercio / Entre un tercio y la mitad / Más de la mitad / No sé)
3. ¿Has recibido cobranza fuera de horario, más de una llamada por semana o llamadas a tus familiares o a tu trabajo? (Sí / No / No sé)
4. ¿Sabías que una deuda puede prescribir y que los gastos de cobranza tienen un tope legal? (Sabía las dos / Solo una / Ninguna)
5. ¿Te ha llegado un mensaje o aviso que prometía borrarte de DICOM o que sospechaste que era un cobro falso? (Sí / No)
6. Si una app revisara gratis tus deudas, te dijera qué cobros son ilegales y negociara por ti, ¿pagarías $9.990 al mes por el plan y la negociación? (Sí / Solo si me ahorra más de lo que cuesta / Solo si lo paga mi empleador o caja / No)
7. Antes de pedir un crédito o avance, ¿revisas qué parte de tu sueldo se iría en cuotas? (Siempre / A veces / Nunca / No he pedido un crédito o avance)

Para el pitch se puede usar la pregunta 2 entre quienes pagan cuotas y pudieron estimar la carga, la 4 sobre conocimiento de derechos o la 6 sobre disposición declarada a pagar. La 7 mide hábitos de prevención. Reportar el denominador de cada respuesta. La CMF usa otra población y metodología. [Informe de Endeudamiento 2025 de la CMF](https://www.cmfchile.cl/portal/prensa/625/w4-article-102984.html).

Con respuestas reales, descargar el CSV y ejecutar `python3 docs/andy/kit-valentin/cifra-propia.py ruta/al/archivo.csv`. La cifra propia queda pendiente hasta contar con respuestas o con el agregado de informes CMF consentidos.

## Entrevistas (5 personas, 5 minutos cada una)

1. Cuéntame la última vez que te cobraron una deuda. ¿Qué pasó y qué sentiste?
2. ¿Qué hiciste? ¿Pediste ayuda? ¿Qué te frenó?
3. Si un agente te dijera "esta cobranza es ilegal, te negocio un 30% menos", ¿qué necesitarías para confiar y pagarle?

Sacar una cita textual anónima para el pitch.

## Contador medido

Con permiso, pasar por el motor 15 a 20 informes CMF reales (integrantes, familiares, voluntarios), sin guardar datos personales. Mostrar: "X deudas analizadas, Y% con posible prescripción o cobro ilegal, $Z en exceso detectado".

## Cómo presentarlo

"Sondeo propio, Hack Infra Futuro, 6 dic 2026, n = X, muestra por conveniencia, no representativa." Mostrar el n real, no extrapolar a Chile y separar la cifra propia de los datos oficiales.
