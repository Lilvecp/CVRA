# Demo y pitch

## Demo en vivo (90 segundos)

El centro es lo que un estudio no puede hacer a mano: revisar 100 casos en segundos y dejar lista la demanda que firma el abogado.

1. **Bandeja del estudio (20 s).** 100 casos (sintéticos, generados por API, se dice en voz alta) más uno real de un integrante. El motor marca en segundos: deudas posiblemente prescritas, plazos que vencen este mes, interrupciones por un WhatsApp de reconocimiento, intereses sobre la tasa máxima. Contador de "plata en juego".
2. **Caso real (15 s).** Se sube el PDF "Conoce tu Deuda" de la CMF. Mistral OCR lo lee en vivo y aparece el diagnóstico con cada regla y su artículo.
3. **Borrador de demanda de prescripción (25 s).** Para la deuda prescrita, el sistema genera el borrador con el título, el plazo, la ausencia de interrupción y fallos reales de la Corte Suprema traídos por Croma. "Esto lo revisa y firma el abogado."
4. **Deuda exigible: acuerdo y pago (30 s).** Para la deuda que sí se debe, el agente propone un monto validado por las reglas. Canal opcional: una llamada de voz corta al juez que hace de cobrador (se corta si el tiempo no alcanza). El acuerdo se paga por Payku con split entre acreedor y honorarios del estudio.

**Lo que ve el jurado:** el panel con cada regla disparada, su artículo y el fallo citado, y la línea de tiempo del caso.

**Anti-estafa (opcional, 10 s).** Si alguien pide pagar a otra cuenta, la guardia bloquea el pago (R08).

**Plan B.** Cada integración tiene respaldo grabado. Si algo falla, se dice "esto es una grabación" y se sigue.

## Pitch (3 minutos)

Deck: [Slides de Defensor](https://claude.ai/artifact/1eK8fdqhuLDm46YbjbWc2n) (privado; se comparte desde el menú Compartir). El guion de cada lámina está en sus notas.

1. **Gancho (0:00–0:20).** "Los cobradores ya tienen IA: una sola plataforma de cobranza conversa con 150.000 deudores al día. Los abogados que defienden a esos deudores siguen revisando informes a mano, uno por uno. Somos Defensor."
2. **Problema (0:20–0:45).** "Cuatro millones de chilenos están en mora. La ley los protege: un pagaré prescribe en un año. Pero si el deudor manda un WhatsApp reconociendo la deuda, puede perder la prescripción. Un estudio revisa cada informe de la CMF a mano para saber qué prescribe y cuándo. Redactar ya lo hace cualquier IA; encontrar eso en cien casos, no."
3. **Demo (0:45–2:15).** "Esto es lo que un estudio que defiende deudores no puede hacer a mano: 100 casos revisados en segundos y la demanda lista para firmar, con fallos reales y verificables. Lo simulado son 99 de los 100 casos de la bandeja y el pago en sandbox; el informe, las reglas y las citas son reales."
4. **Negocio (2:15–2:45).** "Le vendemos Defensor a los estudios que ya defienden deudores: $15.000 al mes por caso activo. El deudor no nos paga nada, y el acuerdo se paga por Payku con split entre acreedor y estudio. No somos debt settlement: nunca pedimos dejar de pagar ni tocamos la plata." Si hay sondeo propio, se muestra aquí con su n. No decir que hay alianzas firmadas.
5. **Cierre (2:45–3:00).** "Los cobradores ya tienen IA. Ahora los deudores también. El código está en el repo y cada regla cita su artículo."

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
| ¿Quién paga? | El estudio de abogados que defiende deudores: $15.000 al mes por caso activo. El deudor no paga nada a Defensor. Las cajas de compensación son el canal siguiente. |
| ¿Tienen alianzas? | No firmadas. Estamos validando con estudios; lo que se ve con 100 casos es simulado por API y lo decimos. |
| ¿No es asesoría crediticia de la Ley Fintec? | La ley no exime a abogados, así que lo tomamos en serio: Defensor es software de defensa legal que usa el abogado (prescripción, cobros ilegales, reclamos) y no evalúa la capacidad de pago del deudor. Antes de lanzar pedimos opinión legal y consultamos a la CMF; si vamos directo al deudor, nos inscribimos. |
| ¿Con quién se aliarían? | Estamos validando con Payku, la Clínica Jurídica UDD y gremios de deudores. Nada firmado. Evitamos aliados que también cobran deudas, o declaramos el conflicto. |
| ¿Cómo sé que los fallos no son inventados? | El LLM no escribe citas. Cada norma y cada fallo viene de Croma (LeyChile y PJUD) con su rol, fecha de consulta y enlace, y el borrador trae un recuadro para que el abogado los verifique antes de firmar. Ya hay abogados sancionados por citar jurisprudencia inventada por IA: eso es lo que evitamos. |
| ¿Por qué pagaría un estudio si ya paga una IA genérica? | La IA genérica redacta, pero no revisa 100 informes, no calcula plazos ni interrupciones con tests y puede inventar fallos. Defensor encuentra qué prescribe y cuándo, y cita solo jurisprudencia verificable. El precio lo estamos validando con estudios. |
| ¿Y si el juez ya lo ve de oficio? | Algunos plazos del título ejecutivo sí se declaran de oficio, pero la prescripción de la acción y los intereses sobre la tasa máxima hay que alegarlos. Además, el plazo para defenderse es corto: llegar a tiempo es la mitad del valor. |
