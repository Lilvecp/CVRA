# Más jugo a las APIs que ya tenemos

Revisado el sáb 5 dic a las 22:15. Idea guía para el pitch: **dos IAs de laboratorios distintos se vigilan, y la ley decide**. Mistral redacta, Inkling revisa y el motor de reglas fija cada monto.

## Qué usamos hoy y qué falta

| API | Hoy | Uso nuevo | Quién |
| --- | --- | --- | --- |
| **Inkling 2 Mini** (Velum) | Nada | 1. Explica el plan en palabras simples. 2. Revisa todo lo que escribe Mistral antes de mostrarlo. 3. Lee el historial completo de WhatsApp con el cobrador (contexto de 1M tokens) y saca cada contacto para las reglas de la Ley 21.320 | Andy |
| Mistral (Voxtral) | Solo para transcribir el audio del organizador | Transcribir el audio de voz o la grabación de la llamada de un cobrador: amenazas, horario y frecuencia van al motor y a la guardia | Renato |
| Croma | Citas en los documentos | Botón "¿Por qué?" en cada opción del plan con el texto vigente del artículo | Renato (endpoint), Camilo (botón, si alcanza) |
| ElevenLabs | Llamada de negociación | Sin cambios esta noche: la llamada al juez es el momento memorable | Andy |
| Payku | Pago de la cuota | Suscripción de $9.990 (ya asignada a Camilo) | Camilo |

## Inkling 2 Mini: cómo conectarlo

Probado hoy desde el computador de Valentin:

| Dato | Valor |
| --- | --- |
| Base URL | `https://inkling.velum.sh/v1` (compatible con OpenAI: `/chat/completions` y `/responses`) |
| Modelo | `inkling-2-mini` |
| Contexto y salida | 1.048.576 tokens de entrada, 16.384 de salida |
| Variables | `INKLING_API_KEY`, `INKLING_BASE_URL`, `INKLING_MODEL` en `backend/.env` (la clave la tiene Valentin; no va al repo) |
| Latencia medida | 2,9 s para explicar el plan completo de la demo con `reasoning_effort: "low"` |

Cuidados:

1. **Razona siempre.** Los tokens de razonamiento se descuentan de `max_tokens`: con 120, la respuesta llega vacía (`content: null`). Usar `max_tokens` de 2000 o más y `reasoning_effort: "low"`.
2. **La clave es solo del evento.** Siempre con respaldo: si Inkling falla o se pasa de 8 s, sigue Mistral y, si no, el texto determinista, igual que `chat_json` hoy.
3. **Datos personales.** En la demo solo van casos sintéticos. Anotar la decisión (D68 o la que siga) en `docs/decisiones-renato.md`: qué se manda a Velum y por qué.
4. **Nunca decide montos.** Ni Inkling ni Mistral cambian cifras: el revisor solo aprueba o rechaza.

## Las tres tareas de Andy con Inkling

1. **Plan en palabras simples** (`POST /api/plan` con `explicar=true`). El prompt probado: "Explicas un plan de deudas a una persona chilena sin estudios de derecho, en 4 frases simples, tuteando. No agregues cifras, normas ni promesas que no estén en el plan. Nunca digas 'prescrita' sin 'posiblemente'. Nunca prometas borrar DICOM."
2. **Segundo revisor.** Antes de mostrar una carta, un reclamo o la explicación, Inkling recibe el texto y los hechos del motor y responde en JSON si las cifras coinciden, si hay normas o hechos inventados, si dice "prescrita" sin "posiblemente" o si promete borrar DICOM. Si rechaza, queda el texto determinista. En la timeline aparece "Revisado por Inkling".
3. **Historial de WhatsApp.** La persona exporta el chat con el cobrador (.txt) y Inkling lo lee completo para sacar cada contacto (fecha, hora, canal y quién escribe) en el mismo formato de `contactos` del OCR. El motor cuenta con R04 y R05 los contactos fuera de horario o sobre la frecuencia de la Ley 21.320. Hace falta un chat sintético de 3 meses en `backend/fixtures/`.

## Frase para el pitch

"La IA de Mistral redacta, la de Inkling revisa, y la ley decide: ningún monto lo inventa una IA."

## Firecrawl: leer la web para el deudor (agregado el sáb 5 dic, 22:45)

Firecrawl lee una página y la devuelve como texto limpio (`/scrape`), busca en la web (`/search`) o saca campos con un esquema (`/extract`). La clave va en `backend/.env` como `FIRECRAWL_API_KEY` y nunca en el repo. Mismas reglas que con los LLM: Firecrawl solo trae texto; **las reglas deciden** y todo resultado lleva la URL de donde salió.

| Uso | Qué hace | Por qué suma | Quién |
| --- | --- | --- | --- |
| **Detector de links** | El juez o la persona pega el link de un aviso ("limpiamos tu DICOM", un perfil de "abogado" en redes, una web de cobranza). Firecrawl lee la página y la guardia corre R12 y R08 sobre ese texto. La respuesta muestra la frase exacta de la página que gatilla la alerta. | Es lo que la gente realmente recibe: links, no texto. En la mesa, el juez prueba con una página real y ve la frase marcada | Andy |
| **Tasa máxima de diciembre** | Script que lee la tasa máxima convencional vigente en la web de la CMF y agrega el mes a `config/tmc.json` con la URL y la fecha de consulta. Se corre una vez y el resultado se commitea: la demo no depende de la red. | R09 usa la tabla hasta noviembre. "La tasa máxima de este mes, leída hoy de la CMF" | Andy, con visto bueno de Renato (la tabla es de su motor) |
| **Canal oficial del acreedor** (opcional) | `/extract` sobre la web del acreedor: correo o formulario de atención y de reclamos. Se muestra junto a la propuesta de repactación como "dónde enviarla", con su fuente. | Cierra el paso que hoy queda en manos de la persona | Andy, si alcanza |

Cuidados:

1. Firecrawl hace la visita desde sus servidores, no desde el nuestro: no abre la puerta a que alguien use nuestra API para llegar a redes internas. Igual, aceptar solo `http` y `https`, cortar el texto a `MAX_TEXTO` y mantener el límite por IP del detector.
2. Sin clave o si Firecrawl tarda más de 10 s: responder "No pudimos leer el link; pega el texto del mensaje" (igual que la foto).
3. La ruta nueva va en `RUTAS_CON_RED` y, si es parte del detector, también en las públicas (D69). Anotar la decisión en `docs/decisiones-renato.md`.
4. No guardar el contenido de las páginas ni los links que pegan los jueces.
