# Demo y pitch

Pitch de **90 segundos** con demo. En el track Fintech y Dinero de Payku, la rúbrica pondera impacto (35%), creatividad (25%), funcionalidad (25%) y complejidad técnica (15%). Las mesas del domingo son de 13:45 a 15:45. [Deck de Quita en Canva](https://www.canva.com/d/TEoI5_VeoH3jZbO) · [Revisión del formato](revision-2026-12-05-noche.md).

## Pitch de 90 segundos

| Tiempo | Lámina | Qué se dice |
| --- | --- | --- |
| 0:00–0:12 | 2 · Problema | «Según la CMF, uno de cada siete deudores destinaba más de la mitad de su ingreso a pagar deudas. Ahí entra Quita». |
| 0:12–0:23 | 4 · Solución | «En el track Payku cubrimos tres problemas: entender tu plata, defenderte del fraude y las estafas, y usar agentes que negocian por ti». |
| 0:23–1:02 | 5 · Demo en vivo | «Este caso es simulado. El semáforo muestra cuánto del sueldo se va en cuotas. La ley te protege noventa y cinco mil ciento ochenta y un pesos: setenta y ocho mil noventa en gastos de cobranza por sobre el tope y lo que ahorras repactando antes de los noventa días. Aparte hay una deuda posiblemente prescrita, que revisa un abogado. El plan propone reclamar el exceso y repactar. Simulamos la aceptación y la primera cuota con Payku. Ahora probemos un aviso que promete borrar el DICOM. Quita lo marca como posible estafa». |
| 1:02–1:12 | 6 · La IA redacta, la ley decide | «Las reglas fijan el monto y citan su artículo. Mistral redacta, Croma trae las citas e Inkling puede revisar el texto». |
| 1:12–1:23 | Tres puertas | «Queremos ayudarte a prevenir con un simulador, alertarte a tiempo y, si el caso se complica, llegar al abogado con el caso armado». |
| 1:23–1:30 | 8 · Cierre | «El diagnóstico es gratis. La suscripción cuesta nueve mil novecientos noventa al mes. Prueben el detector con el QR». |

El dato oficial corresponde a junio de 2025. **Cifra grande (decisión del 6 dic): solo cobros de más y gastos evitables, nunca sumada a lo posiblemente prescrito**, porque se defiende sin un "posiblemente". En el caso de la demo son $95.181 ($78.090 de Tienda Rubí más $17.091 de repactar a tiempo); los $850.000 posiblemente prescritos van aparte y en chico. En la vista del estudio, el caso de ejemplo muestra $123.090. Si cambia el caso, leer la cifra verde que aparece en pantalla. [Informe de Endeudamiento 2025 de la CMF](https://www.cmfchile.cl/portal/prensa/625/w4-article-102984.html).

## Recorrido de la demo

1. Partir con los informes de ejemplo y las tres respuestas preparadas. El caso gana $900.000 y paga $520.000 en cuotas.
2. Abrir el semáforo y señalar la cifra verde ($95.181) y, debajo, el cobro de más de Tienda Rubí ($78.090). No sumar los $850.000 posiblemente prescritos.
3. Pasar al plan y señalar la norma junto al reclamo y la propuesta de repactación para Comercial Valle Sur.
4. Mostrar la propuesta y el pago de la primera cuota desde una pestaña preparada. Decir que la aceptación y la confirmación son simuladas si se usa el respaldo local.
5. Probar el aviso predefinido en el [detector público](https://quita-api-7ier.onrender.com/detector). Si hay demora, mostrar la [grabación de 60 segundos](entrega/quita-demo-respaldo.mp4) y continuar con el cierre.

La bandeja del abogado, la demanda de prescripción y la llamada de voz quedan para las preguntas. Si un juez quiere más, la llamada de voz es el momento memorable: el agente lo llama al celular y él hace de ejecutivo de cobranza.

En el cierre, dejar el [QR del detector](andy/kit-valentin/qr-detector-render.svg) visible para que el jurado lo pruebe. La [lámina de las tres puertas](entrega/tres-puertas.png) presenta la hoja de ruta. El simulador preventivo, las alertas de plazos y el contacto con abogados dependen de la implementación del equipo.

## Lámina de las tres puertas

| Prevenir | Alertar | Derivar a un abogado |
| --- | --- | --- |
| Simular una cuota antes de pedir un crédito o avance. | Avisar cuando se acerca un hito de mora o cuando una notificación abre el plazo de defensa. | Llevar el diagnóstico, el borrador y las citas verificables a un abogado. |

Si preguntan por una deuda posiblemente prescrita, explicar que reconocerla o pedir repactar puede afectar la prescripción y que corresponde revisión de un abogado antes de actuar. La cuenta regresiva depende de los datos de la notificación.

## Borrador para LinkedIn

> En Hack Infra Futuro 2026 construimos Quita para ayudar a las personas a entender sus deudas y actuar a tiempo.
>
> La demo muestra cuánto del sueldo se va en cuotas, identifica un gasto de cobranza por sobre el tope y prepara una propuesta de repactación. El motor de reglas calcula los montos y enlaza las normas que respaldan cada opción. El caso, la aceptación del acreedor y la confirmación del pago en el video son simulados.
>
> También hicimos un detector gratuito de mensajes de cobranza. Pruébalo con el ejemplo que trae la página: https://quita-api-7ier.onrender.com/detector
>
> #HackInfraFuturo #Fintech #Quita

Adjuntos para la publicación: [semáforo](entrega/demo-semaforo.png), [plan](entrega/demo-plan.png), [detector](entrega/demo-detector.png) y [QR del detector](andy/kit-valentin/qr-detector-render.png). El [video](entrega/quita-demo-respaldo.mp4) muestra el recorrido completo con locución sintética.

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
| ¿No existe ya ChaoDeudas? | ChaoDeudas, de Equifax y Alprestamo, muestra ofertas de regularización de las instituciones acreedoras. Quita parte por el diagnóstico del deudor y revisa cobros, posibles prescripciones y la cuota que puede sostener antes de proponer una repactación. [Descripción de ChaoDeudas por Alprestamo](https://alprestamo.com/blog/chao-deudas-como-es-la-nueva-plataforma-para-saldar-tus-obligaciones/). |
| ¿Y cuando la CMF abra los datos? | Desde marzo de 2026 el informe de la CMF sale del REDEC. Como asesor crediticio inscrito en la Ley Fintec, Quita podría leerlo con el consentimiento de la persona, sin que suba un PDF. Hoy lo sube ella. |
| ¿Cómo evitan que alguien manipule al agente? | Un mensaje del cobrador puede traer instrucciones escondidas para la IA (prompt injection): la guardia las detecta y las marca. Y la plata solo va al RUT del acreedor que sale en el informe CMF: si piden pagar a otra cuenta, se bloquea como posible cuenta mula. |
| ¿Qué pasa si se equivoca y el deudor reconoce una deuda prescrita? | El LLM no decide eso. El motor marca "posiblemente prescrita", `validar_oferta` rechaza cualquier acuerdo sobre ella y un filtro bloquea las frases de reconocimiento. Mostramos el test y el log del bloqueo. |
| ¿Por qué un motor de reglas y no solo un LLM? | Porque una regla legal mal aplicada le cuesta plata al deudor. Las reglas son datos con tests; el LLM solo conversa y redacta. |
| ¿Quién paga? | La persona que todavía puede prevenir: $9.990 al mes por Payku, con diagnóstico gratis. Quien califica para la Superir (dos o más deudas con más de 90 días de mora, sobre 80 UF) no paga: Quita le arma la renegociación gratis de la Ley 20.720 y, si no hay acuerdo, la liquidación con la Corporación de Asistencia Judicial. Después, empleadores y cajas por sus trabajadores. Los abogados verificados no pagan por recibir casos. |
| ¿Por qué pagaría alguien que está apretado? | Porque le ahorra más de lo que cuesta: un interés sobre la tasa máxima o un gasto de cobranza ilegal suele valer más que $9.990. Y el diagnóstico es gratis: paga solo quien quiere el plan y la negociación. A quien ya no puede pagar no le cobramos. |
| ¿Y el que está quebrado? | La ley ya lo ayuda, y Quita lo lleva hasta ahí. La renegociación de la Superir es gratis y no necesita abogado. Si no hay acuerdo, en la liquidación simplificada los saldos impagos se extinguen al terminar (Ley 20.720, art. 255), y su sueldo es inembargable hasta 56 UF (art. 57 del Código del Trabajo). En 2026 las renegociaciones subieron 124%. Para esa persona, Quita es gratis. |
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
