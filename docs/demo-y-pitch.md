# Demo y pitch

Versión para la mesa (revisada el sáb 5 dic, 22:15): pitch de **90 segundos** con demo en vivo, como pidió el organizador (1 a 2 minutos, máximo 3). Deck: [Pitch Quita en Canva](https://www.canva.com/d/TEoI5_VeoH3jZbO), con el guion en las notas. Pantallas: [wireframes/etapa-1.html](wireframes/etapa-1.html).

## Pitch de 90 segundos

| Tiempo | Lámina | Qué se dice |
| --- | --- | --- |
| 0:00–0:15 | 2 · Problema | "Uno de cada siete chilenos con deudas destina más de la mitad de su sueldo a pagarlas. Y del otro lado, las cobranzas ya usan IA: una sola plataforma conversa con 150.000 deudores al día. El deudor está solo." |
| 0:15–0:25 | 3 y 4 · Caso y solución | "La Polar repactó sin permiso las deudas de casi un millón de personas y nadie del lado del deudor lo vio a tiempo. Quita llega antes: lee tu informe de deudas, aplica la ley chilena y negocia por ti." |
| 0:25–1:15 | 5 · Demo en vivo | "Los datos de esta demo son simulados." Recorrido de abajo, sin narrar la tecnología: lo que ve la persona. |
| 1:15–1:25 | 6 · La IA redacta, la ley decide | "Por dentro, una sola idea: la IA redacta, la ley decide. Cada monto, plazo y tope sale de reglas que citan su artículo, con tests, y las validamos con un abogado de un estudio que defiende deudores y con una jueza de cobranza laboral. La IA nunca escribe una cita: cada ley y cada fallo viene de la fuente oficial." |
| 1:25–1:30 | 8 · Cierre | "El diagnóstico es gratis y el plan cuesta $9.990 al mes. Los cobradores ya tienen IA. Ahora los deudores también." |

Reglas: no leer las láminas, no decir siglas (OCR, R07, function calling) salvo que pregunten, y si algo falla decir "esto es una grabación" y seguir con el video.

## Demo en vivo: el recorrido único (50 s dentro del pitch)

1. **Inicio (10 s).** Sube el informe CMF y el DICOM de ejemplo y responde las tres preguntas: gana $900.000 y paga $520.000 en cuotas.
2. **Semáforo (10 s).** Rojo, 57,8% del sueldo en cuotas. Abajo, la plata que la ley le protege ($95.181) y, aparte, $850.000 de una deuda posiblemente prescrita que no debe pagar; más un cobro ilegal de $78.090. Las tres cifras salen del motor (`total_protegido_clp` y `total_posiblemente_prescrito_clp`): decir las que muestre la pantalla.
3. **Plan (10 s).** Las opciones con su ley: no pagar la deuda posiblemente prescrita, reclamar el exceso y repactar antes de los 90 días.
4. **Repactación y pago (15 s).** La propuesta sale validada por la ley; el acreedor acepta (simulado) y se paga la primera cuota con Payku.
5. **Y si te llega esto (5 s).** Un aviso de "te borramos de DICOM por $150.000" marcado como posible estafa.

La bandeja del abogado, la demanda de prescripción y la llamada de voz quedan para las preguntas. Si un juez quiere más, la llamada de voz es el momento memorable: el agente lo llama al celular y él hace de ejecutivo de cobranza.

**Plan B.** Video de 60 s del mismo recorrido (Valentin) y modo sin internet para el caso de la demo (Andy, 01:30).

## Respuestas preparadas

| Pregunta | Respuesta |
| --- | --- |
| ¿Qué es real y qué es simulado? | Real: el motor de reglas con sus tests, las citas de Croma, la redacción y el pago por Payku en sandbox. Simulado: el caso de la demo, los 100 casos de la bandeja y la aceptación del acreedor. Si hay voz, el cobrador es un juez. Lo decimos al empezar la demo. |
| ¿Qué pasa si se equivoca con la prescripción? | Las reglas son código determinista con tests. Ante la duda dice "posiblemente prescrita", no negocia y deriva a un abogado. |
| ¿Es ejercicio ilegal de la abogacía? | No. Para negociar en nombre de alguien basta un mandato (art. 2116 del Código Civil); la Ley 18.120 solo reserva a abogados la comparecencia en tribunales. Cuando hay que ir a tribunales (prescripción, demanda), Quita deriva a un abogado verificado que revisa, firma y presenta. |
| ¿Por qué no la Superir gratis? | Exige más de 80 UF; el moroso promedio debe ~63 UF. Sobre 80 UF, armamos la solicitud gratis. |
| ¿Qué modelos usan? | Mistral OCR para leer los informes, Mistral Large para redactar, Inkling 2 Mini (Velum) para explicar en simple y revisar lo que escribe Mistral, Croma para el texto de la ley y los fallos, ElevenLabs para la voz y Payku para pagar. Menos de US$ 0,50 por caso. |
| ¿Qué fue lo más difícil? | Que nada reconozca una deuda prescrita (eso interrumpe la prescripción): reglas con tests, validación de cada acuerdo y frases prohibidas en la voz. |
| ¿Por qué no usar ChatGPT o Claude directo? | Redactan, pero no revisan 100 informes, no calculan plazos ni interrupciones con tests, no citan fallos verificados ni cierran el pago. |
| ¿Validaron con abogados? | Sí, con un abogado de un estudio que defiende deudores y con una jueza de cobranza laboral, que ve juicios de cobranza todos los días (sin nombres ni juzgado: así lo pidieron). Cambiamos el producto por eso: la prescripción se alega con demanda, así que el entregable para el abogado es el borrador de demanda; el plazo se cuenta desde que la deuda es exigible (con cláusula de aceleración, el motor pide revisión); la tasa máxima subió de prioridad porque hay que alegarla; y las citas vienen de Croma con rol y enlace, nunca del LLM. Seguimos validando con el civilista del estudio. |
| ¿No existe ya ChaoDeudas? | ChaoDeudas (Equifax y Alprestamo) es un canal de los acreedores: muestra los descuentos que ellos ofrecen para recuperar su plata. No revisa si te cobran de más, no detecta deudas posiblemente prescritas y no negocia por ti. Quita está del lado del deudor y no le cobra nada a los acreedores. |
| ¿Y cuando la CMF abra los datos? | Desde marzo de 2026 el informe de la CMF sale del REDEC. Como asesor crediticio inscrito en la Ley Fintec, Quita podría leerlo con el consentimiento de la persona, sin que suba un PDF. Hoy lo sube ella. |
| ¿Cómo evitan que alguien manipule al agente? | Un mensaje del cobrador puede traer instrucciones escondidas para la IA (prompt injection): la guardia las detecta y las marca. Y la plata solo va al RUT del acreedor que sale en el informe CMF: si piden pagar a otra cuenta, se bloquea como posible cuenta mula. |
| ¿Qué pasa si se equivoca y el deudor reconoce una deuda prescrita? | El LLM no decide eso. El motor marca "posiblemente prescrita", `validar_oferta` rechaza cualquier acuerdo sobre ella y un filtro bloquea las frases de reconocimiento. Mostramos el test y el log del bloqueo. |
| ¿Por qué un motor de reglas y no solo un LLM? | Porque una regla legal mal aplicada le cuesta plata al deudor. Las reglas son datos con tests; el LLM solo conversa y redacta. |
| ¿Quién paga? | La persona: $9.990 al mes por Payku, con diagnóstico gratis. Después, empleadores y cajas por sus trabajadores. Los abogados verificados no pagan por recibir casos. |
| ¿Por qué pagaría alguien que está apretado? | Porque le ahorra más de lo que cuesta: un interés sobre la tasa máxima o un gasto de cobranza ilegal suele valer más que $9.990. Y el diagnóstico es gratis: paga solo quien quiere el plan y la negociación. |
| ¿Cómo detectan temprano sin finanzas abiertas? | Con lo que la persona trae con su consentimiento: informe CMF (gratis, mensual), DICOM (gratis cada 4 meses) y su ingreso. Recordatorio mensual. Con finanzas abiertas (julio 2027) será automático. |
| ¿En qué se diferencian de Destácame o ChaoDeudas? | Ellos ganan con ofertas de acreedores. Nosotros no vendemos créditos ni cobramos a acreedores: solo defendemos al deudor. |
| ¿Tienen alianzas? | No firmadas. Estamos validando con estudios; lo que se ve con 100 casos es simulado por API y lo decimos. |
| ¿No es asesoría crediticia de la Ley Fintec? | Sí, la etapa temprana lo es. Antes de cobrar nos inscribimos en el Registro de Prestadores de Servicios Financieros de la CMF (NCG 502). |
| ¿Con quién se aliarían? | Estamos validando con Payku, la Clínica Jurídica UDD y gremios de deudores. Nada firmado. Evitamos aliados que también cobran deudas, o declaramos el conflicto. |
| ¿Cómo sé que los fallos no son inventados? | El LLM no escribe citas. Cada norma y cada fallo viene de Croma (LeyChile y PJUD) con su rol, fecha de consulta y enlace, y el borrador trae un recuadro para que el abogado los verifique antes de firmar. Ya hay abogados sancionados por citar jurisprudencia inventada por IA: eso es lo que evitamos. |
| ¿Qué gana el abogado verificado? | Recibe casos listos (diagnóstico, borrador y citas verificables) sin pagar por ellos, y cobra sus honorarios con contrato escrito y sin cobro por adelantado: justo lo que revisa la regla anti abogados chantas. Lo estamos validando con estudios. |
| ¿Y si el juez ya lo ve de oficio? | Algunos plazos del título ejecutivo sí se declaran de oficio, pero la prescripción de la acción y los intereses sobre la tasa máxima hay que alegarlos. Además, el plazo para defenderse es corto: llegar a tiempo es la mitad del valor. |
| ¿Qué pasa con mis datos? | Solo usamos lo que la persona sube con su consentimiento, para su caso, y lo borramos al cerrarlo (Ley 19.628, y diseñado para la Ley 21.719 que entra en vigor en 2027). No vendemos datos ni los compartimos con acreedores. En la demo todo es simulado. |
| ¿Y si el acreedor no acepta la repactación? | La propuesta queda por escrito y con la ley citada: sirve como respaldo si después lo cobran mal. Seguimos con las otras opciones del plan (reclamo del exceso, Superir si debe más de 80 UF) y la suscripción se puede cancelar cuando quiera. |
| ¿Por qué no lo hace el banco? | Porque el banco es el acreedor: su incentivo es cobrar lo máximo. Las plataformas actuales (Destácame, ChaoDeudas) ganan con ofertas de acreedores. Quita cobra solo al deudor y nunca a quien le cobra. |
| ¿Por qué dos IAs distintas? | Mistral redacta e Inkling revisa con instrucciones distintas: si una agrega una cifra o una norma que el motor no calculó, la otra la rechaza y queda el texto fijo. Ninguna de las dos decide montos. |
| ¿Tocan la plata del deudor? | No. Payku le paga directo al acreedor que aparece en el informe CMF; Quita no custodia fondos. La guardia bloquea cualquier pago a una cuenta que no sea la del acreedor. |
