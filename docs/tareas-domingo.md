# Tareas del domingo 6 dic (revisión de la 01:00)

Salen de revisar `main` completo (515 tests en verde con `andy/agente-voz` integrado), recorrer todas las vistas del front con la API local y probar el detector en Render. **Congelamos a las 11:00 y entregamos a las 13:00.** Cada uno marca su tarea como hecha en este archivo cuando la suba a `main`.

## Lo que encontramos

- **Actualización 01:00:** se integraron `camilo/rutas-nuevas` (pantallas de alertas, abogado y crédito de la persona) y el commit 4cdaba7 de Andy. Falta que el caso derivado se vea en la vista del estudio (C-4).
- **El backend tiene más que el front.** Alertas (D83), derivar a un abogado (D84), simulador de crédito (D85), "¿Por qué?", línea de tiempo y documentos existen en la API, pero ninguna pantalla los muestra o los llama. Las "tres puertas" del pitch (prevenir, alertar, derivar) hoy no se ven en la demo.
- **La vista del estudio es la más incompleta.** El caso del abogado solo muestra el diagnóstico y "Proponer un acuerdo". Le faltan el borrador de demanda de prescripción (su entregable principal), las alertas, la línea de tiempo y la marca de que el caso llegó derivado con consentimiento.
- **Cifras que no calzan.** La bandeja dice "Plata defendida" y el caso dice "Plata protegida", y ambas suman lo posiblemente prescrito ($973.090 en cas_01). El semáforo dice "$123.090 en cobros de más", pero solo lista el de $78.090 (falta el de Retail Ejemplo, $45.000). El guion usa $78.090.
- **Nada del front está publicado.** Sin URL de Vercel, la demo depende de un computador.

## Camilo · pantallas

| # | Prioridad | Tarea | Detalle |
| --- | --- | --- | --- |
| C-2 | Hecho (`camilo/tareas-domingo`, C44) | Estudio: borrador de demanda en el caso | En `/casos/[id]`, cuando la deuda es posiblemente prescrita, cambiar "Proponer un acuerdo" por "Borrador de demanda": `POST /api/casos/{id}/documentos` (ya genera `demanda_prescripcion`, `reclamo_sernac` y `carta_prescripcion`) y abrir con `GET …/documentos/{doc_id}`. Agregar `casos/:id/documentos` a `PERMITIDAS.POST` del proxy |
| C-3 | Hecho (01:00, `camilo/rutas-nuevas`) | Persona: botón "Conectar con un abogado" | En el plan, la opción `no_pagar_derivar` hoy solo tiene texto. Llamar `POST /api/casos/{id}/derivar` (ya permitido en el proxy) y mostrar las opciones (red simulada que pasa R12 y la Corporación de Asistencia Judicial). Después, el caso tiene que aparecer marcado en `/estudio` |
| C-4 | Hecho (`camilo/tareas-domingo`, C45) | Estudio: casos derivados y línea de tiempo | En Resumen y Casos, un filtro "Derivados" con el motivo (`Caso.derivacion`). En el caso, la línea de tiempo con `eventos` de `/completo` (ya llega, no se muestra) |
| C-5 | Hecho (01:00, `camilo/rutas-nuevas`) | Alertas en el semáforo | `GET /api/casos/{id}/alertas` (ya permitido): demanda notificada, 90 días de mora, "no reconozcas esta deuda", tasa máxima. Cada una con su norma |
| C-6 | Hecho (`camilo/tareas-domingo`, C46) | Cifras coherentes | Un solo nombre ("Plata protegida") en estudio y persona. En el semáforo, listar todos los cobros de más que suman el total (falta Retail $45.000) |
| C-7 | Hecho (01:00, `camilo/rutas-nuevas`) | Simulador de crédito | Con semáforo verde, `POST /api/prevencion/simular-credito` (ya permitido) |
| C-8 | Hecho (`camilo/tareas-domingo`, C47) | "Pídele ayuda a un familiar" | Compartir por WhatsApp el link de pago Payku de la cuota para que un familiar la pague directo al acreedor del informe (la guardia R08 sigue aplicando) |
| C-9 | Alta | Prueba de punta a punta (reasignada de Andy, 01:57) | Plan → repactación → voz → Payku, con alguien del equipo de ejecutivo. Grabar el respaldo de la voz por navegador |

## Renato · reglas y backend

| # | Prioridad | Tarea | Detalle |
| --- | --- | --- | --- |
| R-1 | Alta | Render después de los merges | `main` se redesplegó con el README nuevo y `andy/agente-voz`. Correr `make humo URL=https://quita-api-7ier.onrender.com KEY=…` y revisar que las dependencias nuevas de Andy instalan en Python 3.14 |
| R-2 | Hecho (D89; cifra grande decidida el 6 dic: cobros de más, lo posiblemente prescrito aparte y nunca sumado; aplicado en el front, el guion y el README) | Una sola definición de "plata protegida" | Hoy la bandeja y el caso suman lo posiblemente prescrito y el pitch habla de $78.090. Decidir con Valentin qué cifra va grande y exponer campos separados (`cobros_de_mas_clp`, `posiblemente_prescrito_clp`, total) para que Camilo no sume en el front. **Listo en `Caso` y en `/api/estudio/casos`**: $123.090 + $850.000 = $973.090 en cas_01 |
| R-3 | Hecho (probado sin claves: 4 documentos en HTML, `pdf: false`; con `?formato=pdf` devuelve el HTML) | Apoyo a C-2 | Confirmar que `POST /documentos` sirve la demanda en HTML o PDF en Render (hoy `pdf: false` sin WeasyPrint) y que no necesita claves para el caso de la demo |
| R-4 | Hecho ("Quita API"; D33 anotado como B2C) | Nombre viejo en la API | `main.py` todavía dice "API de Defensor de Deudas" (se ve en /docs). El split `honorarios_estudio_clp` (D33) queda en 0: anotar en decisiones que el modelo es B2C |
| R-5 | Baja | `make reiniciar-demo` antes de cada mesa | Dejarlo anotado con la hora en el grupo; cada push a `main` reinicia los casos en memoria |

## Andy · agente y demo

Actualizado a la 01:15. Idea guía: **que el juez pruebe Quita en su propio celular** (detector, voz y alertas) y que la demo parta con un informe real. Eso sube impacto y creatividad, y compite por el premio "Mejor uso de ElevenLabs".

| # | Prioridad | Tarea | Detalle |
| --- | --- | --- | --- |
| A-1 | Alta | Verificar las claves en Render | Valentin cargó Inkling y Firecrawl a la 01:05. Probar "Pegar link" en el detector público y una explicación revisada por Inkling; correr `make humo` contra Render |
| A-2 | Hecho (`andy/agente-voz`, D87: página pública `/voz` con QR) | Voz que el juez prueba desde su celular | `TWILIO_PHONE_NUMBER` y `ELEVENLABS_PHONE_NUMBER_ID` están vacíos: hoy no se puede llamar a un celular. Ir por navegador: un QR al link para compartir del agente de ElevenLabs (panel del agente o `GET /v1/convai/agents/{id}/link`) o a la voz por navegador del front (`/api/voz/sesion-web`). El juez le lee un mensaje de cobranza y el agente responde con la regla y la norma, usando las mismas herramientas del motor. Si se configura un número a tiempo, mejor; si no, navegador |
| A-3 | Alta | Un informe real en la demo | Un informe REDEC real de un integrante, con su permiso, por el OCR nuevo como primer paso de la demo |
| A-5 | Hecho (D86, `POST /api/guardia/revisar-audio`) | Audios de cobradores en el detector | Los cobradores mandan notas de voz por WhatsApp. Exponer en el detector público la transcripción que ya existe (`audio.py`, Voxtral de Mistral) y pasar el texto por R12, R08 y prompt injection, con el mismo límite por IP. Sin guardar el audio |
| A-6 | Hecho (`POST /api/plan/escuchar`, botón en el plan) | "Escuchar mi plan" | Leer en voz alta, con una voz de ElevenLabs, la explicación del plan que ya aprobó el revisor (nunca texto sin revisar). Accesibilidad para quien lee poco; suma al premio de ElevenLabs |
| A-7 | Hecho (colectivas del SERNAC con Firecrawl, con URL de la fuente) | Demandas colectivas contra tu acreedor | Con Firecrawl, buscar en sernac.cl si el acreedor del informe tiene un juicio colectivo o un procedimiento voluntario, y mostrar "podrías tener derecho a una compensación" con el link de la fuente. Dejarlo en caché para la demo. Si la página del SERNAC no se puede leer bien, se descarta |
| A-8 | Media | Contador con informes reales | `make contador DIR=…` con los informes que junten (con consentimiento, solo el agregado). Pasarle la cifra a Valentin antes de las 10:00 |
| A-9 | Hecho (D88, `POST /api/ocr/contrato`) | Revisar el contrato antes de firmar | Inkling extrae de la hoja resumen del crédito la CAE, los seguros y las comisiones en JSON; el motor compara la tasa con la TMC (R09) y marca los seguros para revisar. Encaja con el simulador de crédito (prevenir) |
| A-10 | Alta | Terminar el front y publicarlo en Vercel (reasignada de Camilo, 01:57) | `BACKEND_URL=https://quita-api-7ier.onrender.com` y `BACKEND_API_KEY`. Avisar la URL en el grupo para el README y el formulario de entrega |

Corte: lo que no esté en `main` a las 10:30 no entra a la demo. A-2 y A-3 primero.

## Valentin · pitch y entrega

- Guion sin los temas de la lámina del track; abrir con una persona y un monto. Mostrar prevenir, alertar y derivar como hechos cuando C-3 y C-5 estén arriba.
- Cifra del sondeo con su n antes de las 11:00.
- Diagrama nuevo en el deck (`diseno/diagrama-arquitectura.png`).
- Publicación en LinkedIn (requisito de entrega) y formulario con el link del repo, del front y del detector.
