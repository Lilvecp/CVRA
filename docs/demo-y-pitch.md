# Demo y pitch

Pitch de **2 minutos** con demo (el organizador confirmó 1 a 2 minutos; se ensaya en 1:50). En el track Fintech y Dinero de Payku, la rúbrica pondera impacto (35%), creatividad (25%), funcionalidad (25%) y complejidad técnica (15%). Las mesas del domingo son de 13:45 a 15:45. [Deck de Quita en Canva](https://www.canva.com/d/TEoI5_VeoH3jZbO) (las notas de cada lámina tienen el texto exacto) · [Revisión del formato](revision-2026-12-05-noche.md).

## Pitch de 2 minutos

| Tiempo | Lámina | Qué se dice |
| --- | --- | --- |
| 0:00 | 1 · Portada | Nada: pasar de inmediato a la historia. |
| 0:00–0:20 | 2 · Gabriel Osorio | «Gabriel Osorio es abogado. Un día se enteró por un SMS de cobranza de que el Banco de Chile le cobraba seis millones y medio de pesos por una cuenta que no usaba desde 2010: el banco le cargó la mantención a su línea de crédito hasta agotarla. Su respuesta: no voy a pagar ni un peso». |
| 0:20–0:32 | 3 · Cifras | «Y él es abogado: pudo pelear. Como él hay cuatro millones de chilenos morosos que no lo son, y uno de cada siete deudores destina más de la mitad del sueldo a pagar deudas. Y los cobradores ya tienen IA: una sola plataforma conversa con 150.000 deudores al día. El deudor sigue solo». |
| 0:32–0:40 | 4 · Quita llega antes | «Quita es tu defensa: lee tu informe de la CMF, te dice cuánto te cobran de más y negocia por ti, con la ley de tu lado». |
| 0:40–1:25 | 5 · Demo en vivo | «Los datos de esta demo son simulados». Semáforo: 57,8% del sueldo en cuotas y la cifra verde, $95.181, con el cobro de más de Tienda Rubí ($78.090); los $850.000 posiblemente prescritos van aparte y no se suman. Plan: cada opción con su artículo, reclamo del exceso y repactación antes de los 90 días. Primera cuota pagada con Payku (no saltarlo: es el track). Detector: un aviso de "te borramos de DICOM" marcado como posible estafa. |
| 1:25–1:47 | 6 · La IA redacta, la ley decide | «Por dentro, una sola idea: la IA redacta, la ley decide. Cada monto, plazo y tope sale de reglas de la ley chilena que citan su artículo, con más de 650 tests. La IA nunca escribe una cita: cada ley y cada fallo viene de la fuente oficial. Lo validamos con una jueza de cobranza laboral y con un abogado que defiende deudores, y cambiamos el producto por eso». |
| 1:47–1:51 | 7 · Modelo | «El diagnóstico es gratis. La suscripción cuesta nueve mil novecientos noventa al mes, por Payku». |
| 1:51–1:55 | 8 · Cierre | «Los cobradores ya tienen IA. Ahora los deudores también. Prueben el detector con el QR». Dejar esta lámina durante las preguntas. |

**Gabriel Osorio, confirmado** en [The Clinic, 22 jul 2026](https://www.theclinic.cl/2026/07/22/no-voy-a-pagar-ni-un-peso-gabriel-osorio-denuncia-que-banco-de-chile-le-esta-cobrando-65-millones-por-cuenta-que-no-usa-hace-15-anos/): es el abogado, no el cineasta del Oscar. Reclamó al banco por cobro abusivo de comisiones en una cuenta inactiva, creación unilateral de crédito y reporte indebido de la deuda. No mencionar su partido, no decir que la deuda estaba prescrita ni que Quita se la habría borrado. Si preguntan qué habría hecho Quita: el informe CMF mensual habría mostrado la línea de crédito creciendo, y el reclamo que él armó es el que Quita genera.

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

> Gabriel Osorio es abogado, y aun así se enteró por un SMS de que su banco le cobraba $6,5 millones por una cuenta que no usaba desde 2010. En Chile hay más de 4 millones de personas morosas que no son abogados, y los cobradores ya usan IA para conversar con miles de deudores al día.
>
> En Hack Infra Futuro 2026 (track Fintech y Dinero, con Payku) construimos Quita: la persona sube su informe "Conoce tu Deuda" de la CMF y Quita le muestra cuánto de su sueldo se va en cuotas, qué le cobran por sobre lo que permite la ley y un plan con la norma de cada opción. Propone una repactación antes de los 90 días de mora y la primera cuota se paga por Payku directo al acreedor.
>
> La IA redacta, la ley decide: cada monto y cada plazo sale de un motor de reglas con más de 650 tests, y las citas de leyes y fallos vienen de la fuente oficial, nunca del modelo. Lo validamos con un abogado que defiende deudores y con una jueza de cobranza.
>
> En la demo el caso es simulado. El detector de mensajes de cobranza y de "abogados" que prometen borrarte de DICOM es gratis y funciona hoy: https://quita-api-7ier.onrender.com/detector
>
> App: https://quitainfra.vercel.app
>
> Equipo: Valentin Castro, Renato Lenis, Camilo Bufadel y Andy Villarroel. Gracias a Payku, Mistral, Croma, ElevenLabs, Firecrawl y Velum Labs.
>
> #HackInfraFuturo #Fintech #Quita

Antes de publicar: etiquetar a los cuatro integrantes y a las cuentas oficiales del evento y de los sponsors. Adjuntos: [semáforo](entrega/demo-semaforo.png), [plan](entrega/demo-plan.png), [detector](entrega/demo-detector.png) y [QR del detector](andy/kit-valentin/qr-detector-render.png). El [video](entrega/quita-demo-respaldo.mp4) muestra el recorrido completo con locución sintética (regrabar con el front nuevo: A-13).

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
