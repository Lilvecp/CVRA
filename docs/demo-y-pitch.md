# Demo y pitch

## Demo en vivo (90 segundos)

El centro es llegar antes: una persona que todavía no está demandada ve su riesgo, sus opciones y sale con una repactación cerrada.

1. **Diagnóstico (15 s).** Un integrante sube su informe CMF real y responde tres preguntas (ingreso, cuotas, si lo están llamando). Mistral OCR lo lee en vivo. Aparece el semáforo: carga financiera, mora temprana, intereses sobre la tasa máxima (R09).
2. **Plan de opciones (20 s).** Opciones ordenadas por plata ahorrada: qué pagar primero, qué repactar antes de los 90 días, cuándo conviene la Superir y qué no hacer (pedir otro crédito para pagar). Cada opción cita su norma.
3. **Repactación (25 s).** El agente redacta y envía la propuesta al acreedor, y la oferta pasa por el motor antes de aceptarse. Canal opcional: una llamada corta al juez que hace de ejecutivo de cobranza.
4. **Pago con Payku (15 s).** Primera cuota del acuerdo pagada al acreedor que aparece en el informe CMF, y la suscripción de $9.990 al mes, ambas por Payku.
5. **El resto del embudo (15 s).** Un aviso de "te borramos de DICOM por $150.000" marcado como chanta (R12). Y si el caso ya está demandado o prescrito: la bandeja del abogado verificado con el borrador de demanda listo.

**Lo que ve el jurado:** el panel con cada regla disparada, su artículo y el fallo citado, y la línea de tiempo del caso.

**Anti-estafa (opcional, 10 s).** Si alguien pide pagar a otra cuenta, la guardia bloquea el pago (R08).

**Plan B.** Cada integración tiene respaldo grabado. Si algo falla, se dice "esto es una grabación" y se sigue.

## Pitch (3 minutos)

Deck: [Slides de Defensor](https://claude.ai/artifact/1eK8fdqhuLDm46YbjbWc2n) (privado; se comparte desde el menú Compartir). El guion de cada lámina está en sus notas.

1. **Gancho (0:00–0:20).** "Uno de cada siete deudores en Chile destina más de la mitad de su sueldo a pagar deudas. Cuando llega la demanda, ya es tarde. Defensor avisa antes de que el agua llegue al cuello."
2. **Problema (0:20–0:45).** "Los cobradores ya tienen IA: una plataforma conversa con 150.000 deudores al día. El deudor tiene la ley a su favor (tasa máxima, tope de gastos, prescripción), pero no la conoce, y cuando busca ayuda se topa con abogados que prometen borrarlo de DICOM por adelantado."
3. **Demo (0:45–2:15).** "Esta es una persona real del equipo, con su informe real. Lo simulado es el pago en sandbox y, si hay llamada, el ejecutivo es un juez."
4. **Negocio (2:15–2:45).** "El diagnóstico es gratis. La suscripción cuesta $9.990 al mes por Payku: más que el monitoreo de DICOM, que cobra $40.990 por seis meses, porque DICOM solo te muestra el problema y Defensor además te lo resuelve: plan, negociación, reclamos y protección contra estafas. Después vienen los empleadores y las cajas, que la pagan por sus trabajadores. No vendemos créditos ni cobramos a acreedores: estamos solo del lado del deudor." No decir que hay alianzas firmadas.
5. **Cierre (2:45–3:00).** "Los cobradores ya tienen IA. Ahora los deudores también, y antes de que sea tarde. El código está en el repo y cada regla cita su artículo."

## Respuestas preparadas

| Pregunta | Respuesta |
| --- | --- |
| ¿Qué es real y qué es mock? | Real: el informe CMF de un integrante, el motor de reglas con tests y las citas de Croma. Simulado: 99 de los 100 casos de la bandeja y el pago en sandbox. Si hay voz, el cobrador es un juez. Lo decimos antes (lámina anexo). |
| ¿Qué pasa si se equivoca con la prescripción? | Las reglas son código determinista con tests. Ante la duda dice "posiblemente prescrita", no negocia y deriva a un abogado. |
| ¿Es ejercicio ilegal de la abogacía? | No: Defensor es software que usa el abogado. La Ley 18.120 reserva a abogados la comparecencia en tribunales, y es el abogado del estudio quien revisa, firma y presenta la demanda. |
| ¿Por qué no la Superir gratis? | Exige más de 80 UF; el moroso promedio debe ~63 UF. Sobre 80 UF, armamos la solicitud gratis. |
| ¿Qué modelos usan? | Mistral OCR, Mistral Large con function calling. Menos de US$ 0,50 por caso. |
| ¿Qué fue lo más difícil? | Que nada reconozca una deuda prescrita (eso interrumpe la prescripción): reglas con tests, validación de cada acuerdo y frases prohibidas en la voz. |
| ¿Por qué no usar ChatGPT o Claude directo? | Redactan, pero no revisan 100 informes, no calculan plazos ni interrupciones con tests, no citan fallos verificados ni cierran el pago. |
| ¿Validaron con abogados? | Conversamos con un abogado de un estudio que defiende deudores; nos corrigió que la prescripción se alega con demanda. También consultamos a una jueza (solo decirlo si autoriza): muchos deudores no se defienden por falta de tiempo, y los intereses sobre la tasa máxima solo se ganan si se alegan. Seguimos validando con el civilista del estudio. |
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
| ¿Por qué pagaría un estudio si ya paga una IA genérica? | La IA genérica redacta, pero no revisa 100 informes, no calcula plazos ni interrupciones con tests y puede inventar fallos. Defensor encuentra qué prescribe y cuándo, y cita solo jurisprudencia verificable. El precio lo estamos validando con estudios. |
| ¿Y si el juez ya lo ve de oficio? | Algunos plazos del título ejecutivo sí se declaran de oficio, pero la prescripción de la acción y los intereses sobre la tasa máxima hay que alegarlos. Además, el plazo para defenderse es corto: llegar a tiempo es la mitad del valor. |
