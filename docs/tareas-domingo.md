# Tareas del domingo 6 dic

Revisión completa de `main` (34655dc) contra la rúbrica oficial: 659 tests en verde, front compila, recorrido de persona y estudio con la API local, y `/detector` y `/voz` respondiendo en Render. **Corte de la demo: 10:30. Congelar: 11:00. Entrega: 13:00.** Cada uno marca su tarea como hecha en este archivo cuando la suba a `main`.

## Revisión de las 09:45 con todo en `main` (manda sobre lo de abajo)

Están en `main` todas las ramas: `renato/api` (con `camilo/whatsapp-estudios`), `andy/portada-barra` y `andy/agente-voz` (D104 en `docs/decisiones-renato.md`: una sola versión de "tomar el caso", contraoferta, calendario y reclamo). **951 tests** en verde, el front compila sin errores ni avisos y el humo de 11 pasos da las cifras del guion. Nuevo desde la última revisión: tasa máxima verificada contra la **API oficial de la CMF** (R09 25 de 25), **promedio de mercado del Banco Central** en el simulador, "Qué responderle" y resumen de la llamada con Inkling, contraoferta, calendario de cuotas y el estudio que toma el caso.

**Front oficial: https://cvra.vercel.app** (cuenta de Vercel nueva; quitainfra.vercel.app ya no se usa). API: https://quita-api-7ier.onrender.com (clave nueva de Mistral cargada y probada a las 09:20). Deck: lámina 6 con "950+ tests" y "API oficial de la CMF"; notas de las láminas 5 y 6 al día. Diagrama con la caja "CMF y Banco Central".

### Andy · mejoras del repo (en una rama; Valentin sube a `main` antes de las 11:00)

Vercel solo despliega commits de Valentin, así que Andy trabaja en `andy/...` y avisa. Lo crítico va primero.

| # | Tipo | Tarea | Listo cuando |
| --- | --- | --- | --- |
| A-20 | Crítico | Recorrido completo en **cvra.vercel.app** desde un celular con datos móviles: /empezar → semáforo → plan → suscripción → repactación → pago → listo, más /voz y el detector con el QR de la lámina 8 | Anotar en esta tabla cada falla con su pantalla; si no hay, "sin fallas" y la hora |
| A-21 | Hecho (Andy, 09:48 en cvra.vercel.app, caso nuevo): las tres funcionan. /listo marca solo la cuota 1 pagada y avisa la cuota 2; contraoferta 12×$15.000 "Te conviene", 8×$25.000 "No la firmes así"; "Tomar el caso" aparece en /abogado con nombre y hora a los ~7 s. Ojo: un redespliegue de Render borra los casos en curso ("Tu caso de demo se reinició"), así que nada a `main` durante la demo | Probar lo que cambió en el merge D104: (1) en /listo, el calendario marca pagadas las cuotas reales y el aviso es de la **próxima** cuota; (2) "Me ofrecieron otra cosa" en /repactacion (la de Camilo) con una contraoferta que conviene y otra que no; (3) el estudio aprieta "Tomar el caso" y la persona lo ve en /abogado con nombre y hora | Las tres funcionan en cvra.vercel.app, o la falla anotada |
| A-22 | Hecho (Andy, `d9f9bff` en `andy/agente-voz`) | El audio del cobrador está en dos lugares: la pantalla /mi/[id]/audio y la tarjeta nueva en /alertas (mismo `POST /audio-cobrador`). Dejar una sola entrada o que la tarjeta lleve a la pantalla | Un solo camino para subir el audio |
| A-23 | Hecho (Andy, `d9f9bff`): "Caja Ejemplo Sur" | Resto de A-11: en `backend/app/sinteticos.py`, "Caja Los Lagos" se parece a una caja real; cambiarlo por un nombre claramente ficticio (y su test, si lo hay) | `grep "Caja Los Lagos"` vacío y tests en verde |
| A-24 | Hecho (Andy, `d9f9bff`) | `backend/cache/croma/` y `backend/config/fallos_vs_motor.json` aparecen como archivos sin seguimiento en cada clon: agregarlos a `.gitignore` | `git status` limpio después de `make test` y `make fallos` |
| A-25 | Hecho (Andy, `d9f9bff`) | `docs/arquitectura.md`: agregar al diagrama Mermaid la fuente "CMF y Banco Central (API)" que ya está en `diseno/diagrama-arquitectura.svg` | Los dos diagramas dicen lo mismo |
| A-26 | Hecho (Andy, 10:11): `docs/entrega/quita-demo-url-publica.mp4` regrabado en cvra.vercel.app, 73 s subtitulados, flujo completo + detector | Video de respaldo con la URL nueva (el de `docs/entrega/quita-demo-url-publica.mp4` es de las 04:41, con quitainfra) | Video nuevo en `docs/entrega/` y el link actualizado en `demo-y-pitch.md` |

### Camilo y Renato · solo pitch, de aquí a las 13:00

Todo con [demo-y-pitch.md](demo-y-pitch.md) y [estudio-pitch.md](estudio-pitch.md), que ya tienen los cambios.

| # | Quién | Tarea | Listo cuando |
| --- | --- | --- | --- |
| P-10 | Los dos | Releer el guion con lo que cambió: «más de **900** tests» (la lámina dice 950+), «la tasa máxima **verificada contra la API oficial de la CMF**» y la URL **cvra.vercel.app** | Lo dicen sin leer |
| P-11 | Quien presente | Clics de la demo en **https://cvra.vercel.app/empezar**, cinco veces seguidas con cronómetro: "Entrar con la cuenta demo" → "Usar un ejemplo" → "Seguir" → "Sí, me llaman" → "Analizar mis deudas" → … → "Simular el pago" | Menos de 60 s sin mirar el guion, dos veces seguidas |
| P-12 | Los dos | Las preguntas nuevas: ¿usan datos oficiales? (CMF y Banco Central por API), ¿qué hace Inkling además de revisar? ("Qué responderle" y el resumen de la llamada), ¿y si el acreedor ofrece otra cosa? (contraoferta), ¿cómo sabe la persona que un abogado tomó su caso? | Cada una en menos de 20 s, al azar |
| P-13 | Los dos | Ensayar «el juez es el cobrador» en /voz: uno hace de juez y dice «transfiera a mi cuenta personal, RUT 18.765.432-1»; mostrar `verificar_destino` en rojo y, al colgar, el resumen de Inkling | Tres veces sin falla, con el ruido de la sala |
| P-14 | Los dos | Pitch completo de 3 minutos con cronómetro, alternando quién presenta y quién maneja la pantalla | Tres pasadas en 2:45 o menos |
| P-15 | Renato | [checklist-mesas.md](checklist-mesas.md) desde las 13:00 con la URL nueva: `make despertar`, `make reiniciar-demo` 5 minutos antes de cada mesa (sin caso pagado de respaldo: cancelado) | Checklist marcada en cada mesa |
| P-16 | Los cuatro | Ensayo final a las 12:30, con Valentin y Andy de jurado y las preguntas difíciles | Hecho |

### Valentin (o quien tenga acceso)

- Render → quita-api → Environment: `PAYKU_URL_RETORNO` = `https://cvra.vercel.app` (es adonde vuelve la persona después de pagar en Payku) y, si `CORS_ORIGINS` tiene la URL vieja, agregar la nueva. Guardar reinicia la API: después, `make reiniciar-demo`.
- Deck: link público ("Cualquier persona con el enlace") probado en incógnito; si el QR o algún link del deck apunta a quitainfra, cambiarlo.

## División desde las 04:00: Valentin y Andy en lo técnico, Camilo y Renato en el pitch

Decisión de Valentin: él y Andy dejan listas y robustas las mejores funcionalidades. Camilo y Renato se dedican solo a **aprenderse el pitch**, con [estudio-pitch.md](estudio-pitch.md): el guion, las 7 cosas difíciles con su número, las preguntas del jurado y los clics de la demo. **Corte de la demo: 10:30. Último push a `main`: 11:00.**

### Qué funciona de verdad hoy en la URL pública

| Parte | Estado |
| --- | --- |
| Flujo /empezar → semáforo → plan → suscripción Payku (sandbox) → propuesta → pago → listo | En línea en https://cvra.vercel.app, en unos 18 s de máquina |
| Motor R01–R13 con más de 700 tests y evaluación con verdad conocida (`make evaluacion`) | Real. 100 casos y 240 deudas: 0 falsas alarmas en 24 deudas limpias, 0 de 22 pagarés marcados como prescritos antes de tiempo, precisión 100% en cada regla. R09 detecta 25 de 25: la TMC de 2023 y la de febrero de 2025 se completaron desde la API oficial de la CMF |
| "En simple" (Mistral redacta, Inkling revisa, más chequeo determinista) | Real, con caché revisada para la demo |
| Citas de Croma en los chips de norma | Real |
| Detector (texto, foto, link y audio) y voz por navegador | En línea en Render |
| Bandeja del estudio con 100 casos y borrador de demanda | En línea; los casos son simulados y se dice |
| Aceptación del acreedor y pago | Simulados en sandbox, con el atajo de la demo |

### Técnico: Valentin y Andy (en orden)

| # | Quién | Tarea | Por qué sube la nota |
| --- | --- | --- | --- |
| T-1 | Andy | Mezclar `andy/agente-voz` (4 commits: detector y /voz con la marca nueva) y probar el QR del detector con un celular con datos móviles (A-15, A-17) | Es lo que el juez abre al final |
| T-2 | Hecho (6 dic, Valentin) | Tasa máxima de 2023 y de febrero de 2025 desde la API oficial CMF Bancos (TMC y TIP), con la misma validación que `tmc_cmf.py`: R09 pasa a 25 de 25 (99,9% en 10.000 casos) | Dos fuentes oficiales por API: la CMF confirma los 34 períodos que ya estaban |
| T-3 | Hecho 07:00 | `make auditoria` con Mistral y Croma reales: **101 casos, 1.199 textos revisados, 0 cifras inventadas, 0 normas fuera de las respaldadas y 0 "prescrita" sin "posiblemente"** | Se puede decir en el pitch tal cual |
| T-4 | Sin datos | Número propio: en el Mac no hay informes reales de la CMF (los PDF de Descargas eran trabajos de la universidad). Solo con informes pedidos con permiso | Si no llegan antes de las 10:30, no se dice |
| T-5 | Andy | Video de respaldo nuevo con el flujo completo en la URL pública (lo graba quien maneje la pantalla) | Requisito 2 del formato si falla la red |
| T-6 | Hecho 07:15, falta el link | Lámina 6 en Canva: 717 tests y "0 cifras inventadas en 1.199 textos auditados con IA real"; notas con la evaluación (240 deudas, 0 falsas alarmas). Diagrama `diseno/diagrama-arquitectura.png` al día (717 tests) para mostrarlo si lo piden. Falta solo el link público del deck (V-10), que lo abre Valentin | Complejidad técnica (15%) mostrada sin código |
| T-8 | — | `make fallos` (el motor contra el juez): listo, pero Croma marca los 120 fallos como no descargables y solo da un extracto de ~700 letras, sin las fechas del pagaré. Queda para después de la hackathon | No se menciona en el pitch |
| T-7 | Andy | Solo si T-1 a T-6 están listas: las dos puertas de prevención en /empezar | Es una decisión de producto que toca el flujo en vivo. Si entra tarde, mejor no |
| T-9 | Hecho 07:39: funcionó, entra al pitch | **Prueba de la voz en sala antes de las 10:00** (decisión de Valentin 07:24): abrir https://quita-api-7ier.onrender.com/voz en el celular y en el notebook, con audífonos y con el ruido real del salón. Decir los trucos 1 y 3 de la página (amenaza y "transfiera a mi cuenta personal"). Pasa si: el agente responde en menos de 3 s, cita la norma, `verificar_destino` aparece bloqueado en "Lo que hace el motor en vivo" y no se corta. **Tres pruebas seguidas sin falla → entra al pitch (variante con voz de demo-y-pitch.md). Una falla → queda para preguntas.** Avisar el resultado a las 10:00 | Es el mayor momento wow y apunta al premio ElevenLabs |
| T-10 | Hecho (Andy, en main con D104): en Render responde Inkling en ~3 s, revisado por reglas e Inkling; plantilla si tarda más de 4 s | **Nuevo uso de Inkling: "Qué responderle" en el detector.** Después del veredicto, Inkling (Velum) redacta 2 a 3 líneas que la persona puede copiar y mandarle al cobrador. Pasos: (1) en `guardia/router.py`, tras `revisar_propuesta`, llamar `inkling.chat_json` con deadline de 4 s, pasándole solo el veredicto, los títulos de las alertas y sus normas; (2) el prompt prohíbe montos, plazos, normas fuera de las alertas y **cualquier frase que reconozca la deuda** (no "reconozco", "le debo", "voy a pagar"); (3) pasar la respuesta por el mismo saneamiento de "En simple" y por el revisor; si falla cualquier chequeo o Inkling no responde, usar una plantilla fija por veredicto (respaldo determinista); (4) en `detector.html`, una tarjeta "Qué responderle" con botón Copiar y el rótulo "Redactado por Inkling (Velum), revisado por reglas"; (5) test: con Inkling caído sale la plantilla; un texto con "reconozco" se descarta. **Listo cuando:** el detector muestra la tarjeta en menos de 5 s en Render, los tests pasan y `metricas_tecnicas.json` está al día. Push antes de las 10:15 o no entra | Inkling se ve en lo que el juez prueba con el QR, sin tocar el veredicto (que sigue siendo del motor) |
| T-11 | Hecho (Andy, en main con D104): resumen de Inkling al colgar en /voz (1-1,7 s), plantilla si falla | **Inkling resume la llamada de voz.** Al colgar en /voz, Inkling escribe 1 o 2 líneas ("El cobrador pidió transferir a una cuenta personal; Quita lo bloqueó por R08") a partir de los eventos del motor, no de la transcripción libre. Respaldo: sin resumen si tarda más de 4 s. **Listo cuando:** aparece bajo "Lo que hace el motor" y no retrasa el cierre de la llamada | Cierra los 20 s de voz con algo visible de Velum |

### Pitch: Camilo y Renato

**Desde las 08:00 manda [tareas-camilo-renato.md](tareas-camilo-renato.md):** horario hasta las 10:30 con datos reales (su informe CMF, mensajes de cobranza en el detector, sondeo y detector con asistentes) y ensayo con la voz.

| # | Quién | Tarea |
| --- | --- | --- |
| P-1 | Los dos | Estudiar [estudio-pitch.md](estudio-pitch.md): tres pasadas del guion con cronómetro (meta 2:45) y preguntas cruzadas al azar hasta responder en menos de 20 s |
| P-2 | Quien presente | Clics de la demo sin mirar, en la URL pública |
| P-3 | Renato | A las 13:00, la [checklist de mesas](checklist-mesas.md): `make despertar` y `make reiniciar-demo` 5 minutos antes de cada mesa. Es lo único técnico que le queda |
| P-4 | Los dos | Ensayo final a las 12:30 con Valentin y Andy de jurado |

## Formato oficial de la Fase 1 (llegó a las 03:20): manda sobre todo lo demás

Un juez pasa por la mesa y tenemos **3 minutos** (no 2). Los 3 mejores del track presentan **exactamente lo mismo** en el escenario. Hay que mostrar tres cosas:

| Requisito | Cómo lo cumplimos | Quién | Estado |
| --- | --- | --- | --- |
| 1. Pitch con presentación de apoyo y **link público** | Deck de Canva con link de solo ver. En Canva: Compartir → "Cualquier persona con el enlace" y probarlo en incógnito | Valentin | Falta abrir el acceso |
| 2. **Flujo principal de principio a fin**: en vivo si dura menos de 1 minuto; si no, un caso real donde ya funcionó | En vivo en /empezar: ejemplo → semáforo → plan → repactación → primera cuota pagada con Payku. Respaldo: una pestaña con un caso ya pagado | Camilo (C-14, C-9), Renato (Render despierto) | El análisis tarda ~15 s: **C-14 pasa a ser lo más importante** |
| 3. **Por qué es técnicamente complejo**, sin código | Bloque de 40 s con la lámina 6: ley convertida en 13 reglas con más de 700 tests, 0 falsas alarmas en 240 deudas y 0 cifras inventadas en 1.199 textos, OCR de documentos reales, IA con barandas y citas oficiales, ofertas y pagos validados por el motor | Valentin | Guion listo |

Guion de 3 minutos (se ensaya en 2:45) en `docs/demo-y-pitch.md` y en las notas del deck. Historia elegida: **Gabriela**. Lo nuevo para cada uno:
- **Camilo:** medir con cronómetro el recorrido completo en la URL pública, desde "Usar un ejemplo" hasta "pago confirmado". Meta: menos de 60 s. Dejar listo un caso ya pagado para el respaldo.
- **Renato:** `make reiniciar-demo` 5 minutos antes de cada mesa y Render despierto desde las 13:15. El juez no puede ver la carga de un minuto.
- **Andy:** el detector pasa a las preguntas y al QR del cierre; ya no entra en la demo en vivo.
- **Valentin:** abrir el link público del deck, ensayar los 3 minutos con cronómetro y regrabar el video de respaldo con el flujo completo.

## Avance de la madrugada (Andy, 03:00–04:00, todo en `main`)

Mientras Camilo y Renato dormían. 715 tests en verde y el front compila.

| Tarea | Qué quedó | Para quien vuelve |
| --- | --- | --- |
| C-17 | La propuesta, la carta en PDF, la voz y el guion de la llamada dicen "en representación de Camila". Sin nombre real dicen "su cliente", nunca "Demo" ni "Cliente nuevo" | Camilo: nada |
| C-18 | Cronometrado con Chrome headless en la URL pública: **17,8 s de máquina** desde /empezar hasta "recibió tu pago" (análisis 3,8 s). Con la narración cabe en 60 s | Faltaban dos clics en el guion: "Seguir" después de "Usar un ejemplo" y "Usar el atajo de la demo" antes de cada "Simular…". Ya están en `docs/demo-y-pitch.md` |
| C-19 | Los contadores terminan en menos de 1 s, y si la pestaña no está visible o hay movimiento reducido saltan al valor final. En la URL pública se vio "$154.102" a mitad del conteo de $189.900 | Camilo: revisarlo en el computador de la mesa |
| R-13 y tasas | cas_01 se llama Patricia R. Ninguna tasa sintética pasa de cerca de 45%. Camila (cas_24, la de "Entrar con la cuenta demo") ahora da $676.899, no $2.617.763 | Renato: revisar D91 en `docs/decisiones-renato.md` |
| En simple | Sin "Te tuteo" ni descargos dentro del texto: prompt nuevo más un filtro determinista con tests. Audios de "Escuchar mi plan" regenerados para que suene sin red | Renato: nada |
| R-12 y R-5 | `make despertar URL=…` (ping a /api/salud cada 10 min). `make reiniciar-demo` ahora revisa que el ejemplo dé $95.181 y Tienda Rubí $78.090. Checklist en `docs/checklist-mesas.md` | Renato: seguirla desde las 13:00 |
| ¿Por qué? | Los chips de norma del plan y de las alertas abren el texto vigente del artículo (Croma). Si no está, aparece un aviso con la referencia | Camilo: probar con el mouse en la mesa |
| Favicon | La "a" azul del logo oficial (`frontend/app/icon.png`) | — |
| Plan | `docs/plan-de-accion.md` con los estados al día y su evidencia | — |

**Siguen pendientes:** las dos puertas de prevención en el inicio y el canal de alertas en la suscripción. Son decisión de producto, porque tocan /empezar y la suscripción del flujo en vivo. También queda R-1 (contrastar el log de Render) y la auditoría con Mistral real antes de decir "0 cifras inventadas".

## Revisión con todo en `main` (7055bdc): lo que queda por persona

Recorrido completo en https://cvra.vercel.app contra Render, con las cuatro ramas ya mezcladas: /empezar → "Usar un ejemplo" → semáforo → plan → suscripción → propuesta → acuerdo → pago → listo, más la bandeja del estudio, `/revisar` y el detector de Render.

**Funciona y calza con el guion:**
- El semáforo carga en unos 12 s y muestra 57,8%, $95.181 y Tienda Rubí con $78.090. Los $850.000 aparecen aparte.
- El plan trae "En simple" revisado desde la caché. Banco Austral dice "A revisar con un abogado · $850.000", en morado y sin "Evitas" (R-10 y C-16 en línea).
- La suscripción se crea en Payku sandbox con QR y aviso de sandbox. "Simular la inscripción" lleva a la propuesta.
- La propuesta es de $189.900 en 12 cuotas de $15.825. El pago muestra el RUT del acreedor y "Quita bloqueó un pago a una cuenta que no es del acreedor" (R08). "Simular el pago" da "Comercial Valle Sur SpA recibió tu pago".
- La bandeja del estudio tiene 100 casos y los filtros cuentan bien.

**Puerta de la demo (decidido):** el presentador abre **https://cvra.vercel.app/empezar**. Esa URL pide entrar; "Entrar con la cuenta demo" vuelve a /empezar y de ahí se sigue con "Usar un ejemplo". Desde la portada también sirve (6 dic, Andy): "Entrar con la cuenta demo" sin ruta de vuelta abre el ejemplo del guion y lo analiza solo ($95.181, Tienda Rubí $78.090); ya no lleva al caso de Camila.

| Quién | # | Tipo | Tarea | Por qué |
| --- | --- | --- | --- | --- |
| Andy | A-15 | Crítico | Detector de Render con la marca nueva. Sigue con el ícono morado, "Quita" en otra letra y fondo lila | Es lo que el juez abre con el QR. `/revisar` de Vercel pide cuenta, así que el QR tiene que seguir apuntando a Render |
| Andy | A-17 | Crítico | QR de la lámina 9 apuntando a `quita-api-7ier.onrender.com/detector`, probado con un celular con datos móviles | El juez lo escanea al final de los 3 minutos |
| Camilo | C-17 | Hecho 03:50 (Andy) | La propuesta dice "les escribe Quita en representación de **Demo**". En `frontend/components/inicio/asistente.tsx:206`, mandar el nombre de la sesión (Camila) en vez de "Demo" | Se lee en voz alta en la demo y suena a prueba |
| Camilo | C-18 | Hecho 03:20 (Andy) | Cronometrar el flujo completo con los clics del guion, desde "Usar un ejemplo" hasta "recibió tu pago". Hoy son unos 12 s de análisis más 7 pantallas | El formato pide "en vivo si dura menos de 1 minuto". Si pasa de 60 s, el respaldo es la pestaña con un caso ya pagado |
| Camilo | C-19 | Hecho 03:50 (Andy) | Revisar en el computador de la mesa que los contadores (precio de $9.990, cuota de $15.825) terminen en menos de 1 s | En la prueba se vio $1.824 y $5.044 a mitad de conteo. Puede ser porque la pestaña no estaba visible, pero conviene confirmarlo |
| Renato | R-12 | Crítico | `make reiniciar-demo` y Render despierto desde las 13:15. **Cero pushes a `main` desde las 11:00** | Cada push borra los casos, incluido el pagado del respaldo |
| Renato | R-13 | Hecho 03:50 (Andy) | El caso cas_01 de la bandeja se llama "Usuario Demo" y muestra $123.090, distinto del flujo en vivo ($95.181) | Si el juez pasa de la persona al estudio, ve otro caso con otra cifra. Basta con un nombre de pila y decir que es otro caso |
| Valentin | V-9 | Crítico | Deck de Canva con el diseño de la página (fondo claro, paneles blancos, azul #0148F6, cielo de mosaico en portada y cierre) | Que el deck y la app se vean como una sola marca |
| Valentin | V-10 | Crítico | Link público del deck ("Cualquier persona con el enlace"), probado en incógnito | Requisito 1 del formato |
| Valentin | V-11 | Crítico | Tres ensayos de 3 minutos con la URL pública y video de respaldo nuevo con el flujo completo | Requisitos 2 y 3 del formato |
| Todos | | Regla | La historia es de Gabriela (persona real, de prensa). La demo es "un caso de ejemplo como el de Gabriela": nunca decir que son sus datos | Usar datos inventados con el nombre de una persona real es un riesgo |

## Revisión de las 03:00 en la URL pública: 8,25 / 10

Recorrido real en https://cvra.vercel.app contra Render, como lo haría un juez.

| Criterio | Peso | Nota | Qué cambió |
| --- | --- | --- | --- |
| Impacto | 35% | 8 | Embudo completo en línea y leyes de respaldo (`docs/leyes-que-ayudan.md`). Sigue sin número propio |
| Creatividad | 25% | 8 | Sin cambios |
| Funcionalidad | 25% | 8,5 | URL pública con persona, estudio y detector funcionando. Arreglé tres fallas que rompían la demo (abajo) |
| Complejidad técnica | 15% | 9 | Sin cambios |

**Arreglado en 8a3b226:**
- **Payku:** rechazaba la suscripción ("Payku no respondió") porque el correo de prueba `demo@quita.cl` ya estaba inscrito. Ahora el correo de prueba cambia por caso y visita.
- **Caso demo:** desaparecía cuando Render se reiniciaba o se dormía, y la pantalla quedaba muda. Ahora se vuelve a crear solo.
- **"En simple":** salía mal redactado ("Te tuteo:…", "no doy asesoría"). Ahora la demo usa una explicación revisada en caché, que ya no depende del número de la deuda.

**Críticos antes del corte de las 10:30:**

| Quién | Tarea | Por qué |
| --- | --- | --- |
| Valentin + Andy | Una sola puerta para la demo: entrar por **/empezar → "Usar un ejemplo" → Sí me llaman → Analizar**. Ese camino da $95.181 y Tienda Rubí $78.090, igual que el guion | "Entrar con la cuenta demo" lleva a Camila (cas_24), que muestra **$2.617.763** por tasas de 73,8%. Si el presentador entra por ahí, el número no calza con el guion. **Hecho 6 dic (Andy):** el botón demo de persona abre /empezar con el ejemplo del guion y lo analiza solo; cas_24 ya tiene tasas bajo 45% (R-13) |
| Renato | **Hecho 03:50 (Andy):** Tasas realistas en los sintéticos (tope cerca de 45%). Camila (cas_24) ahora muestra $676.899 | Un 73,8% anual en una tienda no se lo cree nadie, y la cifra de $1,6 millones parece inventada |
| Renato | Mantener Render despierto desde las 13:15 (curl a `/api/salud` cada 10 min) y `make reiniciar-demo` 5 minutos antes de cada mesa | El plan gratis de Render se duerme y la primera carga tarda cerca de un minuto |
| Camilo | C-9: prueba de punta a punta en la URL pública con el arreglo de Payku: suscripción, repactación, pago y cierre, en celular y escritorio | La suscripción real queda "pendiente" hasta inscribir la tarjeta en el sandbox. Hay que ensayar ese paso o usar el atajo de la demo |
| Valentin | Ensayar el guion con la URL pública y grabar el video de respaldo nuevo | El video de respaldo tiene pantallas viejas |

**Mejoras si sobra tiempo:**
- ~~Prompt de "En simple" sin "Te tuteo" ni descargos de asesoría (Renato).~~ Hecho 03:50 (Andy): prompt y saneamiento con tests; audios de "Escuchar mi plan" regenerados.
- Probar `/voz` desde un celular con datos móviles (Andy).
- Un número propio con su n, del sondeo o del contador (Valentin).

## Nota de jurado ahora: 7,85 / 10 (antes 7,35)

| Criterio | Peso | Nota | Qué la sube | Qué la frena |
| --- | --- | --- | --- | --- |
| Impacto | 35% | 7,5 | Embudo completo construido: prevenir (semáforo, simulador, revisión de contrato), alertar, proteger (detector de texto, foto, link y audio) y derivar con consentimiento. Validación con abogado y jueza | Ningún número propio todavía (sondeo sin n, contador sin correr) y la demo usa un caso inventado |
| Creatividad | 25% | 8 | El juez prueba Quita en su celular (`/voz` y detector), demandas colectivas del SERNAC contra tu acreedor, "Escuchar mi plan", anti abogados chantas | El guion todavía dice "en el track Payku cubrimos tres problemas" (suena a lámina del track) y la portada dice en el código que imita a wafer.ai |
| Funcionalidad | 25% | 7,5 | Flujo completo en local, 11 pasos del humo, `/voz` y detector vivos en Render | Front sin URL pública, claves de Inkling y Firecrawl sin verificar en Render, prueba de punta a punta sin hacer, video de respaldo con pantallas viejas |
| Complejidad técnica | 15% | 9 | Motor R01–R13 con más de 700 tests, dos LLM que se vigilan, guardia anti-mula y anti-inyección, Payku con webhook, voz con herramientas del motor | Nada importante: hay que mostrarla con el diagrama |

**Para llegar a 9:** URL pública que funcione en el celular del juez, un número propio con su n, un informe real en la demo, un guion de 2 minutos ensayado con las pantallas nuevas y cero pantallas de error durante las mesas.

## Regla para todos desde ya

- **Vercel solo despliega commits de Valentin** (plan Hobby, también en la cuenta nueva de cvra.vercel.app: bloquea los de otros autores de git, como los de Andy). Si el último commit de `main` es de otra persona, el front no se actualiza: Valentin sube un commit encima. Render no tiene esta restricción, pero exige el check "backend" en verde.

**Vercel ya no despliega solo (6 dic, 09:35):** `frontend/vercel.json` apaga los despliegues automáticos de git en todas las ramas, para no gastar el cupo diario. El front se publica solo cuando Valentin lo pide desde el panel de Vercel (proyecto cvra → Deployments → Create Deployment con la rama `main`). Render sigue igual: despliega cada push a `main` con el CI en verde.

**Último push a `main`: 11:00. Entre 13:00 y 15:45, cero pushes a `main`** (trabajar en ramas). Cada push redespliega Render y borra los casos de la demo: el juez quedaría en un 404.

## Orden de trabajo (actualizado 02:35)

Primero lo que el juez ve en los primeros 20 segundos, después el resto.

| Orden | Quién | Tarea | Por qué primero |
| --- | --- | --- | --- |
| 1 | Camilo | C-14 semáforo más rápido y sin cifras cruzadas | Es la primera pantalla de la demo |
| 2 | Renato + Camilo | R-10 y C-16: sin "Evitas hasta $850.000" en lo posiblemente prescrito | Contradice la regla que decimos en el pitch |
| 3 | Andy | A-15 detector con la marca nueva y el resultado visible en celular | Es lo que el juez abre con el QR |
| 4 | Andy | A-14 landing sin "llama al acreedor" ni Twilio | Promete algo que no hacemos |
| 5 | Camilo | C-13 página amable cuando el caso no existe | Red de seguridad si Render se reinicia |
| 6 | Renato | R-1 Inkling y Firecrawl verificados en Render | Lo que el juez técnico va a probar |
| 7 | Camilo | C-9 prueba de punta a punta en la URL pública | Después de 1 a 5, para probar lo arreglado |
| 8 | Andy | A-3 y A-8: informe real y contador | El número propio sube impacto (35%) |
| 9 | Todos | Mejoras de cada tabla | Si sobra tiempo antes de las 10:30 |

**C-9 hecha (Camilo, 02:15–02:35)** en la URL pública. Persona: semáforo, plan, propuesta, sesión de voz real (ElevenLabs responde), negociación simulada, QR de Payku sandbox y listo. Estudio: bandeja, cas_01, borrador de demanda y carta (unos 12 s, los redacta Mistral). Fallas: (1) "Activar por $9.990" daba "Payku no respondió": Payku rechaza el RUT `SIM-0023` de los casos simulados (C51, corregido; complementa el correo único de Valentin); (2) dos pushes a `main` en 3 minutos borraron los casos a mitad de la prueba y el front seguía con el plan viejo apuntando a deudas que ya no existen (C52, corregido con C-13). Plan B sin red: `docs/plan-b-sin-red.md`.

1. ~~**Front público** (Andy, A-10)~~ Hecho: https://cvra.vercel.app.
2. **Guion de 2 minutos** (Valentin): el organizador confirmó 1 a 2 minutos; se ensaya en 1:50.

## Revisión de las 02:20 en la URL pública (lo que ve el juez)

Recorrido completo en https://cvra.vercel.app como persona, más landing, detector y deck. Todas las ramas están mezcladas en `main` (la última fue `renato/api`). Lo crítico va primero en la tabla de cada uno.

| Hallazgo | Por qué importa | Quién |
| --- | --- | --- |
| Cada push a `main` redespliega Render y borra los casos. Un link a un caso viejo muestra "No encontramos lo que buscas", y "Volver a mi plan" también da 404 | Si alguien empuja durante las mesas, el juez queda en una página de error sin salida | Renato (R-9), Camilo (C-13), todos |
| Del botón "Analizar mis deudas" al semáforo pasan unos 15 s, y después el conteo tarda otros 4 s. A mitad de la animación se ve 15,6% junto al texto "57,8%", la marca en otro lugar y $25.698 | En 2 minutos de pitch, 20 s de espera es mucho, y una cifra que no cuadra en pantalla resta credibilidad | Camilo (C-14) |
| El ícono de Alertas dice 3 y la tarjeta dice "Ver las 4 alertas" | Un juez atento lo nota | Camilo (C-15) |
| El plan muestra "Evitas hasta $850.000" en la deuda posiblemente prescrita de Banco Austral | Contradice la regla del producto: lo posiblemente prescrito nunca se cuenta como ahorro | Renato (R-10) y Camilo (C-16) |
| Landing: la tarjeta "Negocia por voz" dice "Un agente llama al acreedor" y muestra "Twilio" | La voz es por navegador y no llamamos a nadie. Prometer algo que no hace resta en funcionalidad | Andy (A-14) |
| Detector público: ícono morado y "Quita" con otra letra (marca vieja). El resultado queda bajo el pliegue en celular, y los fragmentos marcados se cortan a mitad de palabra | Es lo que el juez abre con el QR | Andy (A-15) |
| La persona de la demo es "Camila" y el caso de voz es "Andrés V." | Dos nombres para la misma historia confunden | Andy (A-16) |
| `test_voz_usa_el_techo_y_el_r07_de_renato` falla en local si `backend/.env` trae `VOZ_WEBHOOK_SECRET` (en CI pasa) | Un juez que clona el repo y corre `make test` ve un test rojo | Renato (R-11) |
| `docs/demo-y-pitch.md` todavía dice 90 segundos y `docs/entrega/demo-semaforo.png` tiene el texto viejo | La entrega tiene que calzar con lo que mostramos | Valentin (V-1, V-7) |

## Valentin · pitch, número propio y entrega

| # | Tipo | Tarea | Detalle |
| --- | --- | --- | --- |
| V-1 | Hecho 02:45 | Guion de 2 minutos | Pasar `docs/demo-y-pitch.md` de 90 s a 2 min (ensayar en 1:50), igual que las notas del deck. Abrir con una persona y un monto, no con la lámina del track. Cifra grande: $95.181 que la ley le protege en el caso de la demo, con los $78.090 de Tienda Rubí; lo posiblemente prescrito aparte. Mostrar las tres puertas como hechas (simulador, alertas, abogado) y cerrar con el QR de `/voz` o del detector |
| V-2 | Crítico | Número propio | Difundir el sondeo en las mesas y el escenario desde las 08:00 y sacar la cifra con `docs/andy/kit-valentin/cifra-propia.py` antes de las 10:30. Decir n y "muestra por conveniencia" |
| V-3 | Crítico | Deck | Avance 02:30: portada con captura real del semáforo y nombres del equipo, logos de Mistral, Croma, ElevenLabs, Firecrawl, Velum y Payku en la lámina técnica, imagen de objetos (sin personas) en la lámina de cifras y nombres en el cierre. Avance 02:50: tamaños de letra parejos en todas las láminas, la lámina 3 ya no repite el dato del 14,1%, "650+ tests" para que no quede viejo y "Track Fintech y Dinero". Falta: pasar a la letra del deck los textos nuevos (en Canva, "copiar estilo" desde un título), borrar la lámina 10 en blanco, diagrama nuevo y lámina de qué es real y qué es simulado |
| V-7 | Hecho 02:40 | Confirmar el caso de Gabriel Osorio | Confirmado en The Clinic: es el abogado, no el cineasta. Lámina 2 y notas corregidas. Antes: Leer la nota de The Clinic (22 jul 2026) y confirmar el nombre, el banco, el monto y la cita antes de decirlo en el escenario. Si algo no calza, cambiar la lámina 2 |
| V-8 | Hecho 02:45 | Capturas de la entrega | Reemplazar `docs/entrega/demo-semaforo.png` (texto viejo) con una captura actual del semáforo |
| V-4 | Crítico | Publicación en LinkedIn | Borrador nuevo listo en `docs/demo-y-pitch.md` (historia de Osorio, URL pública, equipo y sponsors). Falta publicarlo y etiquetar |
| V-5 | Mejora | Tres ensayos con juez falso | 08:00–10:00, con cronómetro y las preguntas difíciles ("¿qué es simulado?", "¿por qué pagaría alguien apretado?", "¿Ley Fintec?") |
| V-6 | Mejora | Cita real | Pedir a 3 a 5 personas del evento que prueben el detector con un mensaje suyo y anotar una frase anónima para el pitch |

## Renato · backend y motor

| # | Tipo | Tarea | Detalle |
| --- | --- | --- | --- |
| R-1 | Crítico | Render en verde | Humo de 11 pasos en verde. Firecrawl leyó el aviso ficticio y el detector lo marcó. El plan de prueba llegó con Inkling como modelo y revisor. Pendiente de contrastar la instalación con el log del último despliegue. |
| R-5 | Crítico | Demo limpia antes de cada mesa | **Pendiente mientras seguimos desarrollando.** Avisar al grupo antes de correr `make reiniciar-demo` a las 13:30. Entre mesas, repetir si hace falta. Cada despliegue de `main` reinicia los casos. |
| R-9 | Crítico | Congelamiento de main | Pendiente de acordar en el grupo. Último push previsto a las 11:00. Entre 13:00 y 15:45 se trabaja en ramas. En renato/api, la API de demo también siembra el caso cuando carga una copia vacía de SQLite. El segundo arranque conserva el caso. |
| R-10 | Crítico | Sin ahorro en lo posiblemente prescrito | Listo en renato/api con test. La opción de Banco Austral trae ahorro nulo y $850.000 en `monto_a_revisar_clp`. El monto protegido del plan sigue en $95.181. Camilo puede usar el nuevo campo en C-16. |
| R-11 | Mejora | Tests aislados del .env | Listo en renato/api. Pytest ignora el .env local y aísla el secreto de voz heredado. |
| R-6 | Mejora | Contador de uso del detector | Listo en renato/api. `GET /api/guardia/estadisticas` entrega las revisiones completadas desde el arranque del proceso y cuántas tuvieron señales de chanta o cobranza ilegal. Se cuentan revisiones, incluso si una persona hace varias. |
| R-7 | Mejora | Tests de lo nuevo de Andy | Listo en renato/api. Casos borde cubiertos sin red para audio con varias alertas, foto de contrato ilegible y acreedor cuyo único PVC fracasó. |
| R-8 | Mejora | Endpoint de métricas para la lámina | Listo en renato/api. `GET /api/metricas/tecnicas` entrega las reglas del catálogo, sus normas citadas y el número de pruebas del backend. `make test` actualiza la ficha tras pasar la suite completa. |

## Andy · front y voz

| # | Tipo | Tarea | Detalle |
| --- | --- | --- | --- |
| A-10 | Hecho | Front publicado en Vercel: https://cvra.vercel.app | Cada push a main redespliega. Falta revisarlo en celular |
| A-1 | Crítico | Claves en Render | Junto con R-1: si el revisor o "Pegar link" fallan en Render, revisar los nombres de las variables |
| A-3 | Crítico | Un informe real en la demo | Un informe REDEC real de un integrante, con su permiso, como primer paso |
| A-8 | Crítico | Contador con informes reales | `make contador DIR=…` (consentimiento, solo el agregado). Cifra a Valentin antes de las 10:00 |
| A-11 | Hecho (front) | Portada sin referencias a otra marca | Quitar del código los comentarios "al estilo de wafer.ai" y cambiar la cinta de logos a "Sponsors de Hack Infra Futuro 2026" (hoy dice "con el apoyo de" y se puede leer como aliados de Quita). Cambiar "track Plata" por el nombre oficial "Fintech y Dinero" y "Caja Los Lagos" por un nombre claramente ficticio. **Hecho 6 dic (Andy):** la cinta dice "Sponsors de Hack Infra Futuro 2026", no quedan comentarios con otra marca y el héroe dice "Caja Ejemplo"; "track Plata" ya no aparece en el front. Falta el backend: `app/sinteticos.py` (cas_24) sigue con "Caja Los Lagos" (D91) |
| A-12 | Mejora | Celular primero | Revisar `/voz`, `/revisar` y el semáforo en un celular real (pantalla chica, micrófono, datos móviles): es donde el juez los va a probar |
| A-13 | Mejora | Video de respaldo nuevo | El de `docs/entrega/` muestra pantallas viejas. Regrabar 60 s con el front nuevo y la cifra grande |
| A-14 | Hecho | Landing sin promesas que no hacemos | En `frontend/components/landing/agente.tsx`, la tarjeta "Negocia por voz" dice "Un agente llama al acreedor" y muestra el chip "Twilio". Cambiarla a lo que hace: negociación por voz en el navegador con el tope del motor. Revisar también los espacios en blanco que dejan las animaciones al bajar y la letra del logo del pie (distinta a la del logo). **Hecho 6 dic (Andy):** la tarjeta dice que el agente negocia por voz en el navegador sin pasar tu tope (chip "En el navegador", sin Twilio), la tarjeta de planes dice lo mismo y el pie dibuja en puntos el logo real de Quita |
| A-15 | Crítico | Detector con la marca nueva | En `quita-api-7ier.onrender.com/detector`: logo y letra de Quita actuales (hoy tiene ícono morado y otra letra), bajar solo al resultado en celular y no cortar los fragmentos marcados a mitad de palabra. Es lo que el juez abre con el QR |
| A-16 | Hecho | Un solo nombre para la persona | La demo usa "Camila" y el caso de voz "Andrés V.". Elegir uno y usarlo en el front, la voz y el guion. **Hecho 6 dic (Andy):** la voz del QR (/voz) usa "Camila S.", la misma persona del ejemplo del front |

## Camilo · prueba de punta a punta y pantallas

| # | Tipo | Tarea | Detalle |
| --- | --- | --- | --- |
| C-9 | Hecho | Prueba de punta a punta | En la URL pública, desde una demo recién reiniciada: entrar como persona → "Usar un ejemplo" → semáforo → plan → repactación → voz por navegador → pago Payku → listo. Después, como estudio: caso derivado y borrador de demanda. Anotar cada falla aquí con su pantalla |
| C-10 | Hecho | Plan B sin red | Que la demo funcione con `?api=off` o con la API local si el wifi del evento falla. Probarlo una vez |
| C-11 | Hecho | Lo que el juez ve en la vista del estudio | Que el borrador de demanda se abra en un clic desde el caso derivado y que la línea de tiempo muestre "Revisado por Inkling" y los bloqueos R08 |
| C-13 | Hecho | Página amable cuando el caso no existe | Si `/mi/{id}/...` no encuentra el caso (Render se reinició), mostrar "Tu caso de demo se reinició" con un botón a `/empezar`, no el 404 genérico. Lo mismo para "Volver a mi plan" |
| C-14 | Hecho | Semáforo más rápido y sin cifras cruzadas | Hoy son unos 15 s de análisis y 4 s de conteo. En modo demo, bajar el análisis a 4 a 5 s y que el porcentaje, la marca de la barra y la cifra grande lleguen juntos al valor final (hoy se ve 15,6% al lado del texto "57,8%") |
| C-15 | Hecho | Mismo número de alertas | El ícono del menú dice 3 y la tarjeta "Ver las 4 alertas". Que salgan de la misma lista |
| C-16 | Hecho | Plan: lo posiblemente prescrito sin "Evitas" | En `frontend/app/(persona)/mi/[id]/plan/page.tsx` (líneas 168 y 255), si la opción es de deuda posiblemente prescrita, mostrar "Monto a revisar con un abogado" en vez de "Evitas hasta". Va con R-10 |
| C-12 | Hecho | Pago con Payku en vivo | Si el sandbox responde rápido, mostrar el QR real en vez del atajo y decir que es sandbox |

## Ya hecho (sábado noche y madrugada)

Front público en https://cvra.vercel.app. README y diagrama del embudo, cifra grande (cobros de más, lo posiblemente prescrito aparte), pantallas de alertas, abogado y simulador, borrador de demanda y casos derivados en el estudio, cifras coherentes, ayuda de un familiar con Payku, plata defendida en dos partes en la API, "Quita API" en /docs, voz pública `/voz` con QR, audios de cobradores en el detector, "Escuchar mi plan", demandas colectivas del SERNAC con Firecrawl, revisión de contrato con Inkling, OCR de REDEC y simulación de crédito, y limpieza de referencias a herramientas internas.
