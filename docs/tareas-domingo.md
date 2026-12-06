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
| C-1 | Alta | Publicar el front en Vercel | `BACKEND_URL=https://quita-api-7ier.onrender.com` y `BACKEND_API_KEY`. Avisar la URL en el grupo para el README y el formulario de entrega |
| C-2 | Alta | Estudio: borrador de demanda en el caso | En `/casos/[id]`, cuando la deuda es posiblemente prescrita, cambiar "Proponer un acuerdo" por "Borrador de demanda": `POST /api/casos/{id}/documentos` (ya genera `demanda_prescripcion`, `reclamo_sernac` y `carta_prescripcion`) y abrir con `GET …/documentos/{doc_id}`. Agregar `casos/:id/documentos` a `PERMITIDAS.POST` del proxy |
| C-3 | Hecho (01:00, `camilo/rutas-nuevas`) | Persona: botón "Conectar con un abogado" | En el plan, la opción `no_pagar_derivar` hoy solo tiene texto. Llamar `POST /api/casos/{id}/derivar` (ya permitido en el proxy) y mostrar las opciones (red simulada que pasa R12 y la Corporación de Asistencia Judicial). Después, el caso tiene que aparecer marcado en `/estudio` |
| C-4 | Media | Estudio: casos derivados y línea de tiempo | En Resumen y Casos, un filtro "Derivados" con el motivo (`Caso.derivacion`). En el caso, la línea de tiempo con `eventos` de `/completo` (ya llega, no se muestra) |
| C-5 | Hecho (01:00, `camilo/rutas-nuevas`) | Alertas en el semáforo | `GET /api/casos/{id}/alertas` (ya permitido): demanda notificada, 90 días de mora, "no reconozcas esta deuda", tasa máxima. Cada una con su norma |
| C-6 | Media | Cifras coherentes | Un solo nombre ("Plata protegida") en estudio y persona. En el semáforo, listar todos los cobros de más que suman el total (falta Retail $45.000) |
| C-7 | Hecho (01:00, `camilo/rutas-nuevas`) | Simulador de crédito | Con semáforo verde, `POST /api/prevencion/simular-credito` (ya permitido) |

## Renato · reglas y backend

| # | Prioridad | Tarea | Detalle |
| --- | --- | --- | --- |
| R-1 | Alta | Render después de los merges | `main` se redesplegó con el README nuevo y `andy/agente-voz`. Correr `make humo URL=https://quita-api-7ier.onrender.com KEY=…` y revisar que las dependencias nuevas de Andy instalan en Python 3.14 |
| R-2 | Alta | Una sola definición de "plata protegida" | Hoy la bandeja y el caso suman lo posiblemente prescrito y el pitch habla de $78.090. Decidir con Valentin qué cifra va grande y exponer campos separados (`cobros_de_mas_clp`, `posiblemente_prescrito_clp`, total) para que Camilo no sume en el front |
| R-3 | Media | Apoyo a C-2 | Confirmar que `POST /documentos` sirve la demanda en HTML o PDF en Render (hoy `pdf: false` sin WeasyPrint) y que no necesita claves para el caso de la demo |
| R-4 | Media | Nombre viejo en la API | `main.py` todavía dice "API de Defensor de Deudas" (se ve en /docs). El split `honorarios_estudio_clp` (D33) queda en 0: anotar en decisiones que el modelo es B2C |
| R-5 | Baja | `make reiniciar-demo` antes de cada mesa | Dejarlo anotado con la hora en el grupo; cada push a `main` reinicia los casos en memoria |

## Andy · agente y demo

| # | Prioridad | Tarea | Detalle |
| --- | --- | --- | --- |
| A-1 | Alta | Claves de Inkling y Firecrawl en Render | Sin ellas no funcionan el revisor ni "Pegar link" en la URL pública. Nunca en el repo |
| A-2 | Alta | Prueba de punta a punta con un cobrador | Plan → repactación → voz → Payku con alguien del equipo de ejecutivo. Grabar el respaldo de la llamada |
| A-3 | Alta | Un informe real en la demo | Un informe REDEC real de un integrante, con su permiso, por el OCR nuevo como primer paso de la demo. Es lo que más sube el puntaje de impacto |
| A-4 | Media | Revisar el merge de `andy/agente-voz` | Se integró a `main` a la 01:00 sin conflictos (515 tests). Confirmar que no quedó nada a medias |
| A-5 | Media | Contador con informes reales | `make contador DIR=…` con los informes que junten (consentimiento, solo el agregado). Pasarle la cifra a Valentin antes de las 10:00 |

## Valentin · pitch y entrega

- Guion sin los temas de la lámina del track; abrir con una persona y un monto. Mostrar prevenir, alertar y derivar como hechos cuando C-3 y C-5 estén arriba.
- Cifra del sondeo con su n antes de las 11:00.
- Diagrama nuevo en el deck (`diseno/diagrama-arquitectura.png`).
- Publicación en LinkedIn (requisito de entrega) y formulario con el link del repo, del front y del detector.
