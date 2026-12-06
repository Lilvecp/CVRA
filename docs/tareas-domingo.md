# Tareas del domingo 6 dic (revisión de las 02:00)

Revisión completa de `main` (34655dc) contra la rúbrica oficial: 656 tests en verde, front compila, recorrido de persona y estudio con la API local, y `/detector` y `/voz` respondiendo en Render. **Corte de la demo: 10:30. Congelar: 11:00. Entrega: 13:00.** Cada uno marca su tarea como hecha en este archivo cuando la suba a `main`.

## Nota de jurado ahora: 7,85 / 10 (antes 7,35)

| Criterio | Peso | Nota | Qué la sube | Qué la frena |
| --- | --- | --- | --- | --- |
| Impacto | 35% | 7,5 | Embudo completo construido: prevenir (semáforo, simulador, revisión de contrato), alertar, proteger (detector de texto, foto, link y audio) y derivar con consentimiento. Validación con abogado y jueza | Ningún número propio todavía (sondeo sin n, contador sin correr) y la demo usa un caso inventado |
| Creatividad | 25% | 8 | El juez prueba Quita en su celular (`/voz` y detector), demandas colectivas del SERNAC contra tu acreedor, "Escuchar mi plan", anti abogados chantas | El guion todavía dice "en el track Payku cubrimos tres problemas" (suena a lámina del track) y la portada dice en el código que imita a wafer.ai |
| Funcionalidad | 25% | 7,5 | Flujo completo en local, 11 pasos del humo, `/voz` y detector vivos en Render | Front sin URL pública, claves de Inkling y Firecrawl sin verificar en Render, prueba de punta a punta sin hacer, video de respaldo con pantallas viejas |
| Complejidad técnica | 15% | 9 | Motor R01–R13 con 656 tests, dos LLM que se vigilan, guardia anti-mula y anti-inyección, Payku con webhook, voz con herramientas del motor | Nada importante: hay que mostrarla con el diagrama |

**Para llegar a 9:** URL pública que funcione en el celular del juez, un número propio con su n, un informe real en la demo y un guion de 90 s ensayado con las pantallas nuevas.

## Crítico ahora (antes de las 06:00)

1. ~~**Front público** (Andy, A-10)~~ Hecho: https://quita-orpin.vercel.app (persona, estudio y detector probados contra Render). Andy: revisar el front en celular y pulir lo que falte.
2. **Render verificado** (Renato, R-1): claves de Inkling y Firecrawl activas, `make humo` en verde, `/voz` y detector desde un celular con datos móviles.
3. **Prueba de punta a punta en la URL pública** (Camilo, C-9), partiendo de una demo recién reiniciada.
4. **Número propio** (Valentin y Andy): sondeo con n y contador con informes reales.
5. **Guion nuevo de 90 s** (Valentin) con la cifra grande y las pantallas nuevas.

## Valentin · pitch, número propio y entrega

| # | Tipo | Tarea | Detalle |
| --- | --- | --- | --- |
| V-1 | Crítico | Guion de 90 s nuevo | Abrir con una persona y un monto, no con la lámina del track. Cifra grande: $95.181 que la ley le protege en el caso de la demo, con los $78.090 de Tienda Rubí; lo posiblemente prescrito aparte. Mostrar las tres puertas como hechas (simulador, alertas, abogado) y cerrar con el QR de `/voz` o del detector |
| V-2 | Crítico | Número propio | Difundir el sondeo en las mesas y el escenario desde las 08:00 y sacar la cifra con `docs/andy/kit-valentin/cifra-propia.py` antes de las 10:30. Decir n y "muestra por conveniencia" |
| V-3 | Crítico | Deck | Diagrama nuevo (`diseno/diagrama-arquitectura.png`), cifra grande, lámina de qué es real y qué es simulado |
| V-4 | Crítico | Publicación en LinkedIn | Requisito de entrega. Borrador en `docs/demo-y-pitch.md`; actualizar la cifra y agregar la URL pública |
| V-5 | Mejora | Tres ensayos con juez falso | 08:00–10:00, con cronómetro y las preguntas difíciles ("¿qué es simulado?", "¿por qué pagaría alguien apretado?", "¿Ley Fintec?") |
| V-6 | Mejora | Cita real | Pedir a 3 a 5 personas del evento que prueben el detector con un mensaje suyo y anotar una frase anónima para el pitch |

## Renato · backend y motor

| # | Tipo | Tarea | Detalle |
| --- | --- | --- | --- |
| R-1 | Crítico | Render en verde | La prueba de humo en Render pasó los 11 pasos, incluido el pago simulado. Queda comprobar las dependencias del último despliegue de `main` y la respuesta de Inkling (revisor) y Firecrawl («Pegar link»). |
| R-5 | Crítico | Demo limpia antes de cada mesa | **Pendiente mientras seguimos desarrollando.** Avisar al grupo antes de correr `make reiniciar-demo` a las 13:30. Entre mesas, repetir si hace falta. Cada despliegue de `main` reinicia los casos. |
| R-6 | Mejora | Contador de uso del detector | Un contador agregado y anónimo (solo cuántas revisiones y cuántas marcadas como chanta o ilegal, nada del contenido) para decir en el pitch "hoy X personas del evento revisaron un mensaje". Impacto medido en vivo |
| R-7 | Mejora | Tests de lo nuevo de Andy | Casos borde de `revisar-audio`, `ocr/contrato` y colectivas (sin red, con mocks), para que el juez que lea el repo vea todo cubierto |
| R-8 | Mejora | Endpoint de métricas para la lámina | Total de reglas, tests y normas citadas, servido por la API, para que la lámina técnica no tenga números escritos a mano |

## Andy · front y voz

| # | Tipo | Tarea | Detalle |
| --- | --- | --- | --- |
| A-10 | Hecho | Front publicado en Vercel: https://quita-orpin.vercel.app | Cada push a main redespliega. Falta revisarlo en celular |
| A-1 | Crítico | Claves en Render | Junto con R-1: si el revisor o "Pegar link" fallan en Render, revisar los nombres de las variables |
| A-3 | Crítico | Un informe real en la demo | Un informe REDEC real de un integrante, con su permiso, como primer paso |
| A-8 | Crítico | Contador con informes reales | `make contador DIR=…` (consentimiento, solo el agregado). Cifra a Valentin antes de las 10:00 |
| A-11 | Mejora | Portada sin referencias a otra marca | Quitar del código los comentarios "al estilo de wafer.ai" y cambiar la cinta de logos a "Sponsors de Hack Infra Futuro 2026" (hoy dice "con el apoyo de" y se puede leer como aliados de Quita). Cambiar "track Plata" por el nombre oficial "Fintech y Dinero" y "Caja Los Lagos" por un nombre claramente ficticio |
| A-12 | Mejora | Celular primero | Revisar `/voz`, `/revisar` y el semáforo en un celular real (pantalla chica, micrófono, datos móviles): es donde el juez los va a probar |
| A-13 | Mejora | Video de respaldo nuevo | El de `docs/entrega/` muestra pantallas viejas. Regrabar 60 s con el front nuevo y la cifra grande |

## Camilo · prueba de punta a punta y pantallas

| # | Tipo | Tarea | Detalle |
| --- | --- | --- | --- |
| C-9 | Crítico | Prueba de punta a punta | En la URL pública, desde una demo recién reiniciada: entrar como persona → "Usar un ejemplo" → semáforo → plan → repactación → voz por navegador → pago Payku → listo. Después, como estudio: caso derivado y borrador de demanda. Anotar cada falla aquí con su pantalla |
| C-10 | Crítico | Plan B sin red | Que la demo funcione con `?api=off` o con la API local si el wifi del evento falla. Probarlo una vez |
| C-11 | Mejora | Lo que el juez ve en la vista del estudio | Que el borrador de demanda se abra en un clic desde el caso derivado y que la línea de tiempo muestre "Revisado por Inkling" y los bloqueos R08 |
| C-12 | Mejora | Pago con Payku en vivo | Si el sandbox responde rápido, mostrar el QR real en vez del atajo y decir que es sandbox |

## Ya hecho (sábado noche y madrugada)

Front público en https://quita-orpin.vercel.app. README y diagrama del embudo, cifra grande (cobros de más, lo posiblemente prescrito aparte), pantallas de alertas, abogado y simulador, borrador de demanda y casos derivados en el estudio, cifras coherentes, ayuda de un familiar con Payku, plata defendida en dos partes en la API, "Quita API" en /docs, voz pública `/voz` con QR, audios de cobradores en el detector, "Escuchar mi plan", demandas colectivas del SERNAC con Firecrawl, revisión de contrato con Inkling, OCR de REDEC y simulación de crédito, y limpieza de referencias a herramientas internas.
