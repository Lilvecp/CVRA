# Decisiones de Renato: API y motor de reglas

**Lee esto primero** si vas a usar, cambiar o preguntar por el backend (`backend/`), el motor de reglas o el contrato de datos. Explica qué se decidió y por qué. El cómo correrlo y los endpoints están en [backend/README.md](../backend/README.md); el contrato, en [especificacion-tecnica.md](especificacion-tecnica.md).

Las marcadas con ⚠ están pendientes de confirmar con el equipo o con LeyChile.

## Stack y estructura

| # | Decisión | Por qué |
| --- | --- | --- |
| D01 | FastAPI + Pydantic en Python 3.14, con venv en `backend/.venv` | Lo pedía el plan; Pydantic valida el contrato en cada request |
| D02 | Rutas bajo `/api/casos/{id}/...` (no `/caso`, `/diagnostico` sueltos) | Todo cuelga del caso; calza con `/api/casos/{id}/timeline` y `/api/voz/...` de la especificación |
| D03 | Estado en memoria (`app/eventos/store.py`) y, si se define `DB_PATH`, **guardado en SQLite** (D62) | Simple y rápido para el demo |
| D04 | IDs legibles y correlativos: `cas_01`, `deu_01`, `hal_01`, `acu_01`, `pag_01`, `evt_01` | Se leen bien en el panel y en el pitch |
| D05 | Lógica del caso en `app/casos.py`; `main.py` solo expone HTTP | La API, el seed y (después) las tools de voz usan las mismas funciones |
| D06 | CORS solo para `http://localhost:3000` por defecto; en Vercel se define `CORS_ORIGINS` con el dominio del front. Solo GET y POST | *Cambiado el 5 dic* tras la revisión de seguridad: antes era `*` |
| D07 | Con `MODO_DEMO=1` (lo pone `make api`) se carga `fixtures/ocr_mock.json` como `cas_01` ya diagnosticado, con fecha fija 2026-12-06, y se habilitan `POST /api/demo/reiniciar` y la confirmación simulada de pagos. Sin esa variable esos endpoints responden 404 | Camilo y Andy trabajan sin OCR ni claves, pero un despliegue no deja borrar casos ni marcar pagos como pagados por accidente |
| D08 | Errores: 404 no existe, 400 petición inválida, 422 rechazado por una regla (incluye `validacion` con los motivos) | El front distingue "pediste mal" de "la ley no lo permite" |
| D09 | Header opcional `X-Trace-Id`; si no viene se genera uno | Seguir una operación completa en la línea de tiempo |

## Contrato de datos (campos agregados el 5 dic)

Las reglas necesitaban datos que el contrato original no tenía. Ya están en la especificación.

| # | Campo | Para qué |
| --- | --- | --- |
| D10 | `Deuda.contactos[]` (`fecha_hora`, `medio`: llamada, visita, whatsapp, sms, email u otro; `fuente`) | R04 y R05. **Andy debe sacarlos de las capturas**, también los mensajes |
| D11 | `Deuda.dias_atraso_cobro_gastos` | R03. Si viene vacío, R03 no se evalúa |
| D12 | `Deuda.rut_cobrador` | R08: se puede pagar al acreedor o al cobrador del informe |
| D13 | `Deuda.fecha_demanda_notificada` | Saber si la demanda llegó antes o después del plazo (D18) |
| D14 | `Hallazgo.salida` (`posiblemente_prescrita`, `requiere_revision`, `gastos_excesivos`, `gastos_improcedentes`, `infraccion_cobranza`) | El front pinta la tarjeta sin tener que interpretar el id de la regla |
| D15 | `Caso.techo_clp`, `Caso.acuerdos[]`, `Caso.pagos[]` y estado `nuevo` | El techo es el mandato del usuario; `nuevo` es antes del diagnóstico |
| D16 | Eventos nuevos: `caso_creado` y `oferta_validada` | Que la línea de tiempo muestre todo el recorrido |
| D70 | *Agregado por Camilo el 5 dic*: `Caso.suscripcion` (`payku_id`, `payku_cliente`, `estado` pending/active/cancelled, `monto_clp`, `email`, `url_registro`) y eventos `suscripcion_creada`, `suscripcion_confirmada`, `suscripcion_error` | Suscripción de $9.990 al mes del pivote B2C (embudo.md). Detalle en decisiones-camilo.md (C23) |
| D38 | `Deuda.operacion` (número de operación del informe) | Las plantillas de carta, demanda y reclamo lo usan |
| D39 | `Deuda.tasa_interes_anual_pct`, `tasa_moratoria_anual_pct`, `fecha_pacto`, `intereses_cobrados_clp` y salida `intereses_excesivos` | R09. **Andy debe sacarlos del contrato o la liquidación si aparecen**; si faltan, R09 no se evalúa |

## Motor de reglas

| # | Decisión | Por qué |
| --- | --- | --- |
| D17 | Parámetros, normas y textos en `reglas.yaml`; la evaluación en `motor.py`. No es un lenguaje de condiciones genérico | Cambiar un plazo o un tope es editar el YAML; un DSL propio era riesgo sin beneficio para el demo |
| D18 | Una demanda notificada **después** de cumplido el plazo no interrumpe la prescripción. Si no hay fecha, se asume que sí interrumpe | La interrupción solo opera antes de que venza el plazo; sin fecha, ser conservador |
| D19 | R01b **reemplaza** a R01 (no salen las dos) y marca `requiere_revision` | Un reconocimiento posterior puede haber interrumpido el plazo: no se puede afirmar "posiblemente prescrita" |
| D20 | R06 se dispara pasados 3 años. Entre 3 y 5: severidad media ("ejecutiva posiblemente prescrita, ordinaria podría seguir"). Más de 5: alta | El art. 2515 distingue ambas acciones |
| D21 | R06 con reconocimiento posterior agrega `requiere_revision` | Mismo criterio que R01b |
| D22 | R03 tiene prioridad sobre R02: si los gastos se cobraron antes de 20 días, el recalculado es $0 y R02 no se evalúa | Si no corresponde cobrar gastos, no tiene sentido calcular su tope |
| D23 | Tope de R02 con `Decimal` y redondeo al peso al final | Calza exacto con los casos 9, 10 y 11 |
| D24 | R04: "semana" = semana calendario de lunes a domingo. Máximo 1 llamada o visita; por otros medios (whatsapp, sms, email, otro) máximo 2, y entre dos de ellas al menos 2 días calendario (lunes y miércoles sí; lunes y martes no). Llamadas y mensajes se cuentan por separado | Límite verificado por el equipo (Carey, Ley 21.320). Lo de "semana calendario" y "días calendario" es interpretación mía |
| D25 | R05: contacto permitido de lunes a sábado, 08:00 a 20:00 (20:00 ya es infracción), hora de Chile, **sin feriados**; aplica a todos los medios | Horario de la cartilla oficial (la ley solo dice "días u horas inhábiles"). Las horas en UTC se convierten a Chile; sin zona se asume Chile |
| D40 | ⚠ Feriados en `backend/config/feriados.json` (2025 fijos y 2026 completos) | Los armé yo: **verificar contra el calendario oficial** antes del demo. Ojo: el 8 de diciembre es feriado, cualquier contacto ese día es R05 |
| D26 | UF fija en $39.700 (`backend/config/uf.json`) | Supuesto de la especificación |
| D27 | Fecha de referencia configurable con `FECHA_REFERENCIA` | Tests y demo deterministas |
| D41 | R09 compara la tasa pactada y la moratoria contra la TMC del certificado CMF vigente a la `fecha_pacto`, en el tramo del monto en UF (`backend/config/tmc.json`). **Tabla cargada el 5 dic con 34 certificados reales (ene 2024 a nov 2026)**, operaciones no reajustables de 90 días o más, literales 2.a a 2.d. Vigencia: desde la publicación en el Diario Oficial hasta el día anterior a la siguiente | Extraídos del texto de los PDF de la CMF y verificados contra dos valores publicados (nov y sep 2026). **Falta febrero de 2025**: pactos del 14-feb al 14-mar de 2025 no se evalúan, en vez de extender otro mes. Antes de enero de 2024 tampoco hay datos. El certificado 07/2026 es la versión CMF: fecha de publicación 15-jul-2026 tomada del Diario Oficial |
| D42 | R09: el interés en exceso se reduce al **corriente publicado en el mismo certificado** (art. 8 Ley 18.010), no a TMC / 1,5. Si viene `intereses_cobrados_clp`, exceso estimado = cobrados × (1 − corriente / tasa pactada). El texto del hallazgo cita el certificado | *Cambiado el 5 dic*: en los tramos de hasta 200 UF la TMC no es corriente + 50% (nov 2026: corriente 31,85%, TMC 41,12%). Estimación proporcional (misma base y período). Con la tasa moratoria no se estima el exceso |
| D43 | El tramo de la TMC se elige con el capital en UF usando la UF fija, no la del día del pacto | Simplificación del demo; en producción, la UF de la fecha del pacto |
| D44 | El anatocismo (interés sobre interés) no es regla propia | Es legal por defecto (art. 9 Ley 18.010); lo ilegal es superar la TMC, y eso lo detecta R09 |

## Acuerdos (R07)

| # | Decisión | Por qué |
| --- | --- | --- |
| D28 | Bloquean el acuerdo los hallazgos R01, **R01b** y R06 (también R06 media) | La política es nunca negociar ni reconocer una deuda posiblemente prescrita o en revisión. R06 media sigue la especificación al pie de la letra ⚠ revisar si se quiere permitir negociar cuando la ordinaria sigue vigente |
| D29 | Techo de la oferta = el menor entre el techo del caso y el máximo legal (capital + gastos recalculados) | No pagar nunca más de lo que se puede cobrar legalmente, ni más de lo que el usuario autorizó |
| D30 | `registrar_acuerdo` **siempre revalida**; si falla, escribe `guardia_bloqueo` y responde 422 | Ningún acuerdo se registra sin pasar por el motor, aunque el agente se salte `validar_oferta` |
| D31 | `deuda_id` es opcional solo si el caso tiene una única deuda negociable; si hay varias, 400 pidiéndolo | La tool de voz de la especificación no trae `deuda_id`; así funciona en el caso simple sin adivinar en el complejo |

## Pagos (R08)

| # | Decisión | Por qué |
| --- | --- | --- |
| D32 | R08 valida formato y dígito verificador (módulo 11) del RUT de destino y lo compara como (cuerpo, dígito) contra `rut_acreedor` y `rut_cobrador`. Un RUT con dígito inválido o caracteres extraños se rechaza | El informe CMF no trae cuentas bancarias; el RUT es lo verificable. *Endurecido el 5 dic*: antes se borraban los caracteres no numéricos y `97.000.000-3abc` pasaba |
| D33 | El split es **acreedor + honorarios del estudio** (`split.acreedor_clp`, `split.honorarios_estudio_clp`, `split.total_clp`). El acreedor recibe la cuota acordada completa; los honorarios van **encima** (`total = cuota + honorarios`). ⚠ El porcentaje (`HONORARIOS_ESTUDIO_PCT`, por defecto 0) lo define el equipo | *Cambiado el 5 dic*: el guion del demo dice "split entre acreedor y honorarios del estudio"; Defensor no cobra en el pago. Si los honorarios salieran de la cuota, el acreedor recibiría menos de lo acordado |
| D34 | Con cuotas, el pago que se crea es el de la primera cuota (redondeada hacia arriba) | Payku cobra un monto por transacción |
| D35 | Si `PAYKU_TOKEN_PUBLICO` está definido, `crear_pago` crea la transacción real en Payku (`app/payku/cliente.py`) y devuelve `url_pago`; si no, sigue el **mock** (`payku_tx = mock_pag_XX`) con `simular-confirmacion` | *Cambiado el 5 dic por Camilo*: Payku real probado de punta a punta en sandbox. Ver docs/decisiones-camilo.md |
| D59 | Firma Payku en `app/payku/firma.py`: HMAC-SHA256 hex sobre `urlencode(path)&k=v...` con claves en orden alfabético; los valores **van codificados para URL** como `urlencode` de PHP (espacio → `+`, `@` → `%40`, `~` → `%7E`); los valores objeto o arreglo se excluyen; `true`/`false` para booleanos ⚠ (PHP daría `1`/vacío: evitar booleanos en lo firmado). Test con el **vector oficial** (`c9c86202…dd12bb`) | *Cambiado el 5 dic por Camilo*: la versión sin codificar no daba el vector oficial. La doc está en `https://docs.payku.com/ai/payku-docs-es.md`, sección "Firma". Renato verificó el vector armando la cadena a mano y firmando con `openssl` |

## Bandeja del estudio

| # | Decisión | Por qué |
| --- | --- | --- |
| D45 | `GET /api/estudio/casos?dias_alerta=90`: por caso, deudas, posiblemente prescritas, interrupciones R01b, `cobros_ilegales` (R02, R03, R04, R05), `intereses_sobre_tmc` (R09), plazos por vencer, plata en juego y plata defendida. *Conteos de cobros agregados el 5 dic por Camilo para los chips y filtros de la bandeja* | Es el diferencial que salió de la entrevista al abogado |
| D46 | "Plazo por vencer" = fecha desde la que la deuda podría estar posiblemente prescrita (pagaré 1 año, civil 3 años por la ejecutiva) dentro de los próximos `dias_alerta` días; sin plazo si hubo demanda notificada | Le dice al estudio qué casos conviene esperar o preparar |
| D47 | "Plata en juego" = capital + gastos cobrados de todas las deudas del caso | Lo que el cobrador pide hoy; la plata defendida es lo que se puede bajar |

## Casos sintéticos, demo y CI

| # | Decisión | Por qué |
| --- | --- | --- |
| D54 | `POST /api/demo/sinteticos?n=100&semilla=42` (solo `MODO_DEMO`) agrega casos **simulados** ya diagnosticados (`simulado: true` en el caso y en la bandeja) | El demo abre con la bandeja de 100 casos y se dice en voz alta que son sintéticos |
| D55 | Deterministas: misma semilla y fecha, mismos casos. Perfiles con peso: pagaré prescrito, pagaré por prescribir (vence en 3 a 30 días, "plazos que vencen este mes"), pagaré con reconocimiento (R01b), civil prescrita, gastos sobre el tope, gastos antes de 20 días, cobranza abusiva, tasa alta (R09) y deuda limpia | Que la bandeja muestre cada tipo de hallazgo del guion |
| D56 | Usuarios con RUT `SIM-0001`, nombres "Andrés B. (simulado)", teléfono `+56900000000`; acreedores y cobradores ficticios con RUT de empresa inventado (dígito verificador válido) | No usar por accidente el RUT de una persona real |
| D57 | `make demo` (`backend/scripts/demo.py`) recorre el caso completo en proceso, sin claves: diagnóstico, bloqueos R07 y R08, acuerdo, pago simulado, línea de tiempo y bandeja | Plan B y prueba rápida antes de presentar |
| D58 | GitHub Actions (`.github/workflows/tests.yml`) corre los tests y `make demo` en cada push y PR, con Python 3.14 | Lo pedía la especificación |

## Plata defendida

| # | Decisión | Por qué |
| --- | --- | --- |
| D36 | Suma del exceso de gastos (R02, R03) + capital de las deudas posiblemente prescritas de severidad alta y sin revisión pendiente | No inflar la cifra del pitch: una R06 media o una R01b todavía podrían cobrarse |

## Seguridad (revisión automática del 5 dic)

| # | Decisión | Por qué |
| --- | --- | --- |
| D48 | **Sin autenticación de usuarios** en el demo: una sola `API_KEY` compartida (header `X-Api-Key`) para todo salvo las rutas autenticadas por ElevenLabs (D66), `/api/salud`, `/api/payku/notificacion` y `/api/payku/suscripcion` (Payku no manda la key; los webhooks solo disparan un GET a Payku, C08 y C23). **Fuera de `MODO_DEMO` es obligatoria: sin ella la API no arranca** (falla cerrado). En modo demo local puede faltar | *Endurecido el 5 dic*. La key se usa desde el servidor de Next.js, no desde el navegador. Login, dueño por caso y un rol aparte para la bandeja (`/api/estudio/*` ve todos los casos) quedan fuera del demo ⚠ |
| D49 | Los IDs siguen siendo correlativos (`cas_01`) | Se leen bien en el demo; con `API_KEY` puesta no se pueden recorrer desde afuera. Cambiar a IDs aleatorios si hay usuarios reales |
| D50 | R07 **falla cerrado**: una deuda que no pasó por el diagnóstico no se puede validar ni acordar (400) | Si se cargaban deudas después del diagnóstico, no tenían hallazgos y R07 las aprobaba a ciegas, aunque estuvieran posiblemente prescritas |
| D51 | En los eventos y mensajes de R08 el RUT de destino se muestra enmascarado: solo el dígito verificador (`***-6`) | La línea de tiempo se muestra en el panel y se exporta |
| D53 | `/docs` y `/openapi.json` solo existen en `MODO_DEMO` | Las docs de FastAPI no pasan por la API key |
| D60 | `simulado` no se acepta del cliente: solo lo pone el servidor en `POST /api/demo/sinteticos` | Que nadie haga pasar un caso real por simulado ni al revés |
| D62 | Persistencia: al terminar cada petición que cambió el estado (incluidos los rechazos, que dejan eventos) se guarda una foto completa del estado en SQLite (`DB_PATH`, `make api` usa `backend/data/defensor.db`). Solo se escribe si la petición cambió el estado (`store.version`): un 404/400 o un webhook sin efecto no escribe. Al arrancar se carga; si había datos, el demo no vuelve a sembrar `cas_01`. Para empezar de cero: `POST /api/demo/reiniciar` o borrar el archivo | Lo mínimo que sobrevive a un reinicio sin cambiar la lógica. ⚠ En Vercel el disco es efímero: si la API se despliega ahí, hace falta una base de datos del Marketplace (Postgres) |
| D63 | **Una petición a la vez** sobre el estado: dependencia global `serializar` con un `asyncio.Lock`, que también guarda en SQLite al terminar, con el candado tomado. El archivo SQLite se crea con permisos `600` (carpeta `700`) | La revisión de seguridad marcó una carrera: los handlers corren en hilos paralelos y la foto podía quedar a medio escribir. Un candado de hilos colgaba el servidor real con más de 40 peticiones simultáneas (todos los hilos esperando); el de asyncio espera sin ocupar hilos. Probado con 300 peticiones concurrentes |
| D71 | **Despliegue en Render** (`render.yaml` en la raíz, servicio `quita-api`, rama `main`): runtime Python, **plan free sin disco** (Render no permite disco en free): el estado vive en memoria, sin `DB_PATH`; un reinicio o un deploy borra los casos y vuelve a sembrar `cas_01`. Para que no se duerma (Render lo duerme a los 15 min sin tráfico), `.github/workflows/despierto.yml` le hace ping a `/api/salud` cada 10 min (URL en la variable del repo `QUITA_API_URL`). `MODO_DEMO=1` **con** `API_KEY` generada por Render (la clave sigue siendo obligatoria; el front la usa desde el servidor de Next.js). Un solo proceso de uvicorn, sin `--workers`. Deploy a mano (`autoDeployTrigger: off`). Las claves van con `sync: false` y se escriben en el dashboard. `PAYKU_URL_PUBLICA`, si falta, toma `RENDER_EXTERNAL_URL`. **Endurecido para internet:** en Render (`RENDER=true`) el webhook de ElevenLabs nunca acepta eventos sin firma, aunque falten las claves (excepción a D66, que en local sí lo permite en modo demo); el webhook de Payku solo recuerda pagos pendientes que existen (un `pago` inventado responde 404/400 sin dejar estado en memoria). `MODO_DEMO=1` se deja: con `API_KEY` puesta no abre la autenticación, siembra `cas_01` sin base y el front usa `simular-confirmacion` como respaldo (Payku en sandbox) | Decisión de Renato: gratis en vez de pagar el plan starter con disco (US$7,25 al mes). Vercel no sirve (disco efímero, D62). Un solo proceso porque el estado y el candado viven en memoria (D63). Deploy a mano porque cada deploy borra los casos de la demo. ⚠ El cron de GitHub Actions puede atrasarse en horas de alta carga: si el servicio se duerme igual, sumar un monitor externo (UptimeRobot cada 5 min) Renumerada a D71 al integrar en main: Camilo ya había tomado D70 para la suscripción. |
| D72 | *Agregado por Valentin el 5 dic*: el "informe de ejemplo" del front (PDF con la marca `% ejemplo Quita`, `frontend/app/page.tsx`) usa el caso simulado de `fixtures/ocr_mock_andy.json` aunque haya `MISTRAL_API_KEY` (`mistral_ocr.es_ejemplo`). Si Mistral falla con un informe real, `desde-ocr` responde 502 con un mensaje para la persona, **sin datos de reemplazo** | Con la clave real, el PDF de ejemplo llegaba a Mistral, que lo rechaza (400), y el inicio daba 500: la demo se caía apenas se cargaba el `.env`. Nunca se muestran deudas simuladas en lugar de las de un informe real |
| D73 | **Límites para internet** (`app/limites.py`), porque el proxy del front deja abiertas varias rutas: tope por IP (ventana de 60 s) y **tope global por hora**, que es el que acota el gasto aunque la IP se pueda disfrazar. `desde-ocr` 6/min por IP y 60/h global; foto del detector 10/min y 120/h; texto del detector 30/min y 3.000/h; `/api/plan` 30/min y 600/h; `voz/sesion-web` 5/min y 30/h. **IP:** `X-Cliente-IP` solo si viene con la `API_KEY` (la pone el proxy de Next, C35); si no, el **último** valor de `X-Forwarded-For` (el que agrega Render; los de la izquierda los escribe quien llama); si no, la conexión. Memoria acotada: máximo 5.000 IPs y se olvida la más antigua, nunca todas (reemplaza el límite de D69, que se saltaba con un `X-Forwarded-For` inventado y se reiniciaba entero al pasar 5.000 IPs). **Subidas a `desde-ocr`:** solo PDF (informe y DICOM, por contenido, no por extensión) e imágenes (capturas), 10 MB por archivo, 8 capturas; un `Content-Length` sobre el máximo da 413 antes de leer el cuerpo. **Casos creados por `desde-ocr` se borran solos a las 24 h** y nunca hay más de 200 (se borran los más antiguos, con todo lo suyo: `store.borrar_caso`). `demo/sinteticos`: máximo 500 casos simulados en total (409). **Privacidad de los casos de internet:** los de `desde-ocr` tienen id que no se puede adivinar (`cas_` + 16 hex, `crear_caso(publico=True)`) y **no salen en la bandeja** (`/api/estudio/casos`), así que solo los ve quien tiene el id. Subidas sin `Content-Length` dan 411, y un PDF tiene que empezar con `%PDF-`. Con SQLite, al arrancar se reconstruye la lista de casos de internet por el formato del id y la hora del primer evento (`puente.reconstruir_casos_publicos`) | En el evento todos comparten el wifi: los topes por IP son holgados y el global es el que protege los créditos de Mistral y ElevenLabs. Sin la IP del proxy, todos los visitantes del front se verían como la IP de Vercel y se bloquearían juntos. Antes, con ids correlativos y la bandeja abierta por el proxy, cualquiera podía leer el nombre, RUT y deudas de quien subiera su informe CMF real. Si la cola de 200 se llena, se borran los más antiguos: con el tope global de 60 por hora, eso toma más de 3 horas de abuso sostenido. ⚠ Falta confirmar en Render que el último `X-Forwarded-For` sea la IP del cliente |
| D74 | **Prueba de humo** `make humo URL=… KEY=…` (`backend/scripts/humo.py`): recorre contra la URL desplegada salud → clave exigida → informe de ejemplo + DICOM → plan con semáforo y opción repactar → propuesta (R07) → acuerdo → pago al acreedor (R08) → pago confirmado (simulado) → `/detector` y detector sin clave. Crea un caso nuevo (no toca `cas_01`; se borra solo a las 24 h, D73) y si falla dice el paso, el código y el detalle. **`make reiniciar-demo URL=… KEY=…`** deja solo `cas_01` antes de cada mesa. La clave va por entorno (`QUITA_API_KEY`), no se imprime, y solo viaja por `https` (o `http://localhost`), sin seguir redirecciones | Desde el front ya no se puede reiniciar (C29). Correr las dos antes de cada mesa: la primera también despierta el servicio si Render lo durmió |
| D75 | **Audio del cobrador con Voxtral**: `POST /api/casos/{id}/audio-cobrador` (multipart: `audio`, `deuda_id`, `fecha_hora` opcional, `medio` = `llamada` por defecto). Voxtral (`voxtral-mini-latest`, `MISTRAL_AUDIO_MODEL`) transcribe; la guardia revisa el texto (`revisar_propuesta`: amenazas de cárcel, cobro a terceros, cuenta personal, R12); el contacto entra a la deuda con su fecha y hora y el motor vuelve a correr, así R04 (frecuencia) y R05 (horario) cuentan la llamada. Responde la transcripción, las alertas y los **hallazgos nuevos** (comparados por regla, deuda y texto). Evento nuevo `audio_transcrito` con solo las reglas que saltaron: **ni el audio ni el texto se guardan**. Solo audio por contenido (MP3, M4A, WAV, OGG, WebM, FLAC), 20 MB. Sin `MISTRAL_API_KEY`, transcripción simulada de `fixtures/audio_cobrador_demo.json`. Va en `RUTAS_CON_RED` (Voxtral sin candado) y con tope `limites.AUDIO`. Pide la `API_KEY`: no está en el proxy del front | La grabación de una llamada es la prueba que tiene la persona cuando el cobrador presiona. Las reglas deciden, no el modelo: Voxtral solo convierte voz en texto. Si el front lo quiere usar, hay que sumar la ruta a `PERMITIDAS` (C29) |
| D76 | **Botón "¿Por qué?" con Croma**: `GET /api/plan/por-que?norma=…&art=…` devuelve el texto vigente del artículo desde LeyChile vía Croma (`citar_ley`, con la caché en disco de Andy y una en memoria por artículo). **Solo acepta los artículos que cita Quita** (los de `reglas.yaml` y `NORMAS_DEL_PLAN`, normalizados: "Ley 18.092 / 98 y 100" = "ley 18092 / 98"); otro da 404. Si Croma no tiene el texto (Código Civil, Ley 18.092), responde la referencia con `disponible: false`, sin inventar. El texto de demo (sin `CROMA_API_KEY`) no se guarda en memoria. GET sin candado global (`GETS_CON_RED`) y con el tope `limites.TEXTO`. Ya está en el proxy del front (C36) | Abierta por el front: con lista cerrada no sirve para consultas arbitrarias a Croma y la caché queda acotada. Un test genera planes para varios casos y revisa que toda norma citada tenga su "¿Por qué?" |
| D64 | **Nunca el candado durante una llamada de red.** Crear pago, verificar y el webhook de Payku toman el candado por tramos: validar/reservar → Payku sin candado → aplicar. Espera del candado acotada a 15 s (503). SQLite se escribe fuera del candado (foto con candado, escritura en orden de versión). Webhook: no escribe si el pago no existe o ya cerró, no guarda el cuerpo crudo (trae claves de Payku), máximo 1 consulta a Payku cada 5 s por pago y no devuelve el estado. Carpeta de la base siempre `700` | Revisión de seguridad: con D63 el candado quedaba tomado hasta 20 s mientras Payku respondía, y como el webhook es público cualquiera podía congelar la API llamándolo en bucle. Test: la API responde en menos de 1 s mientras Payku tarda. **Regla para rutas nuevas que llamen servicios externos (OCR, Croma, Mistral, ElevenLabs): agregarlas a `RUTAS_CON_RED` y tocar el store con `en_candado`** |
| D61 | `verificar` de la firma Payku exige 64 caracteres hex. Los parámetros anidados se **excluyen** de la firma, como dice la documentación oficial (D59, versión de Camilo) | La versión de Camilo reemplazó mi rechazo de anidados; verifiqué su vector oficial por fuera del código con `openssl` |
| D52 | La confirmación de pago simulada solo existe con `MODO_DEMO=1` (D07). La real debe verificar con `GET /api/transaction/{id}` de Payku y la firma del webhook, nunca un flag del cliente | Que nadie marque un pago como pagado desde afuera |

## Integración con la parte de Andy (5 dic, rama `integracion/andy`, hecha por Valentin)

| # | Decisión | Por qué |
| --- | --- | --- |
| D65 | La parte de Andy (OCR, Croma, redacción, guardia, voz) se monta en `main.py` a través de `app/puente.py`. **Una sola fuente de verdad: este store.** `POST /api/casos/desde-ocr` crea el caso aquí; los documentos y la voz trabajan sobre una copia del caso en el formato de Andy armada desde aquí; `validar_oferta` y `registrar_acuerdo` de la voz usan `casos.validar_oferta`/`registrar_acuerdo` (R07, D29, D30). Las rutas de casos de `app/agente/router.py` **no se montan** (repetían `/api/casos`, `/api/casos/{id}` y `/timeline`). El fixture de Andy pasó a `fixtures/ocr_mock_andy.json`; `fixtures/ocr_mock.json` sigue siendo el `cas_01` de D07 Candado (D64): `desde-ocr`, `documentos` y el documento del acuerdo van en `RUTAS_CON_RED`; leen el caso con `en_candado`, llaman a Mistral y Croma sin candado y escriben eventos con `en_candado`. `/api/ocr`, `/api/voz/citas`, `fallos`, `llamadas` y `sesion-web` también van sin candado global (las dos últimas leen el caso sin candado, solo lectura) | Las dos ramas tenían almacén y esquema propios. Con el puente no se reescribió el código de ninguno: Andy sigue usando sus módulos y sus tests; el puente traduce `monto_recalculado_clp` (aquí, gastos recalculados; en Andy, capital + gastos), los medios de contacto (`email` ↔ `correo`) y enmascara RUT en los eventos de la guardia (D51). Los documentos generados viven en memoria (no en SQLite): se regeneran con un POST |
| D67 | `POST /api/plan` (etapa 1 de Andy: semáforo R10, plan de opciones, Superir, qué no hacer) se monta en `main.py` y va en `RUTAS_CON_RED`: con `explicar=true` llama a Mistral. Con `caso_id` lee el caso del store vía `puente.conectar()` (solo lectura) | Es lo primero que muestra la demo (docs/evaluacion-2026-12-05.md). Integrado por Valentin el 5 dic |
| D68 | `POST /api/casos/{id}/propuesta-repactacion` (Andy redacta y valida con R07; el documento queda en los del caso) y `desde-ocr` acepta `dicom`. Van por `puente.py` con el candado por tramos. Después el front usa los `acuerdos` y `pagos` de Renato sin cambios | Cierra el recorrido de la etapa 1 en la API principal: informe + DICOM → plan → propuesta → acuerdo → pago. Integrado por Valentin el 5 dic |
| D69 | `/detector`, `/api/guardia/revisar` y `/api/guardia/revisar-imagen` son públicas (sin `X-Api-Key`): no guardan el texto, lo cortan y limitan 20 por minuto por IP. La foto se lee con Mistral OCR fuera del event loop y sin candado. El techo de cuota del plan (R11) de casos del store vive en `puente._CUOTA_MAX` y la voz lo respeta | El QR del juez tiene que funcionar sin clave. La copia de Andy se rearma en cada llamada, así que el techo no puede vivir en ella. Integrado por Valentin el 5 dic |

### D66 · Autenticación de ElevenLabs (aprobada por Renato el 5 de diciembre de 2026)

- La excepción a `X-Api-Key` se concede por método y plantilla exacta. Comprende `GET /api/voz/casos/{caso_id}` y los POST de `/api/voz/citas`, `/api/voz/fallos`, `/api/voz/ofertas/validar`, `/api/voz/acuerdos`, `/api/voz/destino/verificar` y `/api/webhooks/elevenlabs`. Iniciar llamadas, abrir sesiones web y agregar rutas nuevas requiere la clave general.
- Las herramientas verifican `X-Defensor-Secret` contra `VOZ_WEBHOOK_SECRET`. Solo se permite simularlas sin secreto cuando coinciden `MODO_DEMO=1` y `DEFENSOR_MOCK=1`.
- El webhook verifica la firma HMAC con `ELEVENLABS_WEBHOOK_SECRET` antes de procesar el evento. Fuera del modo demo explícito rechaza la petición si falta el secreto o la firma es inválida. La ausencia de `ELEVENLABS_API_KEY` no habilita el modo demo.

## Lenguaje

| # | Decisión | Por qué |
| --- | --- | --- |
| D37 | Nunca "prescrita" a secas, siempre "posiblemente prescrita"; hay un test que lo revisa en todos los textos | Solo un tribunal la declara (art. 2493 CC) |

## Pendiente de mi parte

- Agregar el certificado de febrero de 2025 a la TMC (D41) y el de diciembre de 2026 cuando se publique (~14-dic).
- Verificar los feriados (D40).
- Contar la prescripción desde la **exigibilidad** (consulta a la jueza): campos `clausula_aceleracion` y `fecha_primera_cuota_impaga`, con "requiere revisión" cuando hay cláusula.
- ~~Integrar la rama de Andy con `app.casos` y el motor~~: hecho vía `app/puente.py` (D65). Ver D66.

Si cambias una de estas decisiones, actualiza este archivo en el mismo commit.
