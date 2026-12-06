# Decisiones de Camilo: front y Payku

**Lee esto primero** si vas a usar, cambiar o preguntar por el front (`frontend/`) o la integración con Payku. Los endpoints del backend están en [backend/README.md](../backend/README.md); las decisiones del backend, en [decisiones-renato.md](decisiones-renato.md).

Las marcadas con ⚠ están pendientes de confirmar.

## Front

| # | Decisión | Por qué |
| --- | --- | --- |
| C01 | Next.js + Tailwind en `frontend/`, desplegado en Vercel | Lo fija el plan de acción |
| C02 | El front llama a la API **desde el servidor de Next**, no desde el navegador, y manda `X-Api-Key` | D48: la clave no puede quedar en el navegador |
| C03 | Mientras no exista la API real, se trabaja contra `MODO_DEMO=1` (`cas_01`) y `POST /api/demo/reiniciar` | D07: avanzar las pantallas sin OCR ni claves |
| C16 | Cuatro pantallas sobre los prototipos de Valentin (`diseno/`): bandeja `/`, caso `/casos/[id]` (diagnóstico + acuerdo), pago `/casos/[id]/pago/[pagoId]` y cerrado `/casos/[id]/cerrado`. La llamada de voz queda para la integración con Andy | Mismo sistema visual E1 (IBM Plex, tinta y verde), pero con datos reales de la API en vez de datos fijos |
| C17 | Proxy `app/api/backend/[...ruta]` con `BACKEND_URL` y `BACKEND_API_KEY` en `frontend/.env.local` | C02: la API key nunca llega al navegador |
| C18 | El acuerdo se propone desde la pantalla del caso (validar → registrar) y muestra los motivos de R07; hay botones para demostrar los bloqueos R07 (deuda posiblemente prescrita) y R08 (pago a cuenta personal) | Muestra en vivo que la IA no decide lo legal |
| C19 | La bandeja usa `cobros_ilegales` e `intereses_sobre_tmc` (agregados a D45) para los chips y filtros | El diseño los mostraba y la API no los entregaba |
| C20 | Las páginas con `useParams()` van dentro de `<Suspense>` (layout de `/casos/[id]`) | Next 16 lo exige; sin eso tira error en desarrollo |
| C21 | Diseño basado en la app web de Revolut: barra de navegación a todo el ancho (barra inferior en móvil), tarjetas blancas sobre gris, filas con avatar y monto a la derecha, estados como punto y texto de color (sin píldoras), y toda selección como barra segmentada con pastilla deslizante (resorte de ~200 ms, `motion`). Tipografía Onest y Geist Mono. Respeta `prefers-reduced-motion` | El primer rediseño seguía pareciendo plantilla; Revolut es la referencia de calidad pedida |
| C22 | Rutas: `/` inicio (plata defendida, casos recientes, pendientes), `/casos` (lista con filtros en `?filtro=` y búsqueda) y el caso con deudas a la izquierda y la acción siguiente fija a la derecha | Cada pantalla responde qué estoy viendo y qué hago ahora |

## Payku

| # | Decisión | Por qué |
| --- | --- | --- |
| C04 | API del sandbox: `https://des.payku.cl/api`. El panel para sacar tokens está en `https://sandbox.payku.com` (Integraciones → Tokens). Tokens en `backend/.env`, nunca en el repo | Probado el 5 dic: con estos tokens `des.payku.cl/api` responde y `sandbox.payku.com/api` da 404 |
| C04b | Mandar siempre un header `User-Agent` propio | Sin él, Cloudflare responde 403 a clientes como `urllib` de Python |
| C04c | Crear una transacción responde `status: register` con `id` (`trx…`) y `url` de pago. Al consultarla queda `pending` hasta que se paga | Probado el 5 dic. Ojo: el `GET` devolvió `order: null` aunque se mandó; no usar `order` para cruzar el pago con el caso, usar el `id` de Payku |
| C05 | `Sign` = HMAC-SHA256 hex con el token privado sobre `urlencode(path)&k1=v1&...`, con las claves en orden alfabético, **valores codificados para URL** y excluyendo los que sean objeto o arreglo. Corregido en `app/payku/firma.py` y probado con el vector oficial (`/api/suclient` → `c9c86202…dd12bb`). Ver D59 | La versión sin codificar los valores daba otra firma: toda llamada firmada (suscripciones, anulaciones, mall, payouts) habría fallado |
| C06 | La integración vive en `backend/app/payku/` (`firma.py`, `cliente.py`), sin dependencias nuevas. Se activa con `PAYKU_TOKEN_PUBLICO`; sin él queda el mock (D35) | El estado del caso está en el backend (D03) y el webhook tiene que actualizarlo |
| C07 | Flujo: `POST /api/maclient` (acreedor) → `POST /api/maaffiliation` (split) → `POST /api/transaction` → URL de pago y QR. Plan B: transacción normal + `POST /api/wallet/payout` | ⚠ No está verificado que el marketplace funcione en sandbox |
| C08 | Un pago está confirmado **solo** si `GET /api/transaction/{id}` responde `success`. El webhook `urlnotify` solo dispara esa consulta | El webhook no trae una firma que se pueda verificar. Calza con D52 |
| C09 | Estados: `register` y `pending` → `pending`; `success` → `success`; `rejected` y `failed` → `failed` | El webhook usa `success\|failed` y la API `register\|pending\|success\|rejected` |
| C10 | ⚠ `urlnotify` = `PAYKU_URL_PUBLICA/api/payku/notificacion?caso=…&pago=…`. En local Payku no llega, así que el front hace polling a `POST …/pagos/{id}/verificar` | Payku no puede llamar a `localhost`. Para el demo: backend desplegado o túnel |
| C12 | El webhook es público (sin `X-Api-Key`), ignora el cuerpo y solo llama a `verificar_pago`, que consulta `GET /api/transaction/{id}` | Un webhook falso no puede marcar nada como pagado |
| C13 | Si Payku falla al crear el cobro, la API responde **502** y deja un evento `pago_error` | El front distingue "Payku caído" de un error nuestro (400/422) |
| C14 | Monto enviado a Payku = `split.total_clp` (cuota + honorarios); medio de pago Webpay (`payment: 1`) | Probado el 5 dic: $620.000 con la VISA de prueba → `success` y caso `pagado` |
| C15 | Variables: `PAYKU_BASE_URL`, `PAYKU_TOKEN_PUBLICO`, `PAYKU_TOKEN_PRIVADO`, `PAYKU_URL_PUBLICA`, `PAYKU_URL_RETORNO`, `PAYKU_EMAIL_PAGADOR`. `make api` carga `backend/.env` si existe | Los tokens nunca van al repo |
| C23 | Suscripción de Quita: **$9.990 al mes** (embudo.md). El plan de monto fijo se crea **a mano en el panel de Payku** (la API solo crea planes de consumo) y su id va en `PAYKU_PLAN_ID`. Por API: `POST /api/suclient` (idempotente por email, probado el 5 dic) → `POST /api/sususcription` → la persona inscribe su tarjeta en `url` → activa solo si `GET /api/sususcription/{id}` dice `active`. Guardado en `Caso.suscripcion`. Sin `PAYKU_PLAN_ID` queda simulada y se confirma solo con `MODO_DEMO=1`. Pantalla `/casos/[id]/suscripcion` | Mismo criterio que el pago (C08, D52, D64): nunca se confía en el webhook. `SUSCRIPCION_MONTO_CLP` (9990) solo se muestra: tiene que coincidir con el plan |
| C24 | El front abre en la **etapa 1 para la persona** (pivote B2C): `/` inicio (informes + 3 preguntas → `POST /api/casos/desde-ocr`), `/mi/[id]/semaforo`, `/mi/[id]/plan`, `/mi/[id]/repactacion?deuda=&cuota=` y `/revisar` (guardia). La bandeja del abogado pasa a `/estudio`; `/casos/…` sigue igual y el pago reutiliza `/casos/[id]/pago/[pagoId]`. Sigue los wireframes de `docs/wireframes/etapa-1.html` | El inicio era la bandeja del estudio y el producto ahora se vende a la persona |
| C25 | Las 3 respuestas (ingreso, cuotas, si lo llaman) y el plan calculado viven en `sessionStorage` (`quita:{caso}:…`), no en el caso | El wireframe dice que no se guardan; así no se llama al modelo (explicar) en cada pantalla |
| C26 | Sin informe elegido, el inicio sube "informes de ejemplo" (PDF mínimos): sin clave de Mistral el OCR devuelve el caso simulado de la demo. Con clave hay que subir los PDF reales | La demo no depende de tener el informe a mano |
| C27 | El proxy `app/api/backend` reenvía el cuerpo tal cual con su `Content-Type` (antes forzaba JSON) | La subida multipart a `desde-ocr` no pasaba |
| C28 | Marca Quita en el front: logo Respiro, botón principal azul `#3D5AFE`, aviso "Datos simulados" fijo en la barra, sin "Defensor" | docs/marca.md y wireframes |
| C29 | *Agregada por Renato el 5 dic*: el proxy `app/api/backend` solo reenvía una **lista explícita** de rutas por método (`PERMITIDAS` en `route.ts`): las que usa el front, con `:id` = un segmento `[A-Za-z0-9_-]`. Todo lo demás responde 404 sin llegar a la API. **Si una pantalla nueva llama otra ruta, hay que sumarla a la lista** | El proxy le pone la `API_KEY` a lo que pase: antes, con el front desplegado, cualquiera podía llamar `/api/backend/demo/reiniciar` y borrar la demo en plena evaluación, o usar cualquier ruta (voz, timeline, crear casos) con la clave. Quedan fuera `demo/reiniciar`, `demo/caso`, `voz/*` y todo lo que el front no usa |
| C30 | La suscripción se ofrece en el plan: sin suscripción activa, la opción "Repactar" muestra "El diagnóstico es gratis. Para que Quita negocie por ti: $9.990 al mes" y lleva a `/mi/{id}/suscripcion`, que vuelve a la repactación solo cuando Payku dice `active`. La confirmación simulada no sirve con una suscripción real: el sondeo le pregunta a Payku y manda Payku | C23, C08 |
| C31 | Pantalla de la llamada `/mi/{id}/llamada`: pide `GET /api/voz/sesion-web` con la cuota del plan como techo (R11) y abre la voz por WebRTC con `@elevenlabs/react`. Sin claves de ElevenLabs (`demo: true`) muestra una negociación simulada y marcada como tal, incluido el bloqueo R08, y registra el acuerdo con `POST /acuerdos` (R07). Con voz real, consulta el caso cada 2 s hasta ver el acuerdo nuevo. Luego, "Pagar 1ª cuota con Payku" | app/voz/README.md de Andy |
| C32 | Pago y cierre con cara de persona: "Plata protegida" en vez de "Plata defendida", sin la barra de reparto con el estudio, la repactación en cuotas en el cierre, y la flecha vuelve al plan si el caso viene del recorrido de la persona. La pestaña activa es "Mis deudas". El contador muestra "+$X" cuando sube | C24 |
| C33 | "Revisar mensaje" acepta foto (`POST /api/guardia/revisar-imagen`, multipart por el proxy, C27). Sin clave de Mistral el backend responde 503 y la pantalla pide pegar el texto | D69 |
| C34 | *Agregada por Valentin el 5 dic, 22:50*: la barra usa el logo oficial (`LogoQuita`, `public/quita-logo.png`, copia de docs/marca/quita-logo.png) en vez del ícono Respiro más la palabra "Quita". El componente `Logo` (Respiro) queda solo como ícono provisorio | Logo elegido por Valentin (docs/marca.md) |
| C35 | *Agregada por Renato el 5 dic*: el proxy `app/api/backend` manda `X-Cliente-IP` con la IP de quien abrió el front (`x-real-ip` o el primer `x-forwarded-for`, que pone Vercel) | Los topes por IP del backend (D73): sin esto, todos los visitantes del front se verían como la IP de Vercel y se bloquearían juntos. El backend solo cree ese header si viene con la `API_KEY` |
| C36 | *Agregada por Renato el 5 dic*: `GET plan/por-que` entra a la lista del proxy (C29), lista para el botón "¿Por qué?" de cada norma del plan: `GET /api/backend/plan/por-que?norma=<o.normas[i].norma>&art=<o.normas[i].art>` devuelve `texto`, `fuente`, `url` y `disponible` (D76) | Camilo solo tiene que poner el botón. Si `disponible` es `false`, mostrar `texto` igual: es la referencia sin texto, nunca inventado |
| C37 | *Agregado por Renato el 6 dic*: el proxy deja pasar `GET casos/:id/alertas` (D83). Las alertas leen el caso y traen citas de Croma con el tope de "¿Por qué?" | Para mostrar las alertas en la vista de la persona |
| C38 | *Agregado por Renato el 6 dic*: el proxy deja pasar `POST casos/:id/derivar` (D84). Cuerpo opcional: `{"acepta": true}` cuando la persona acepta la derivación que se le mostró, o `{"pide": true, "comentario": "…"}` cuando pide un abogado (sin uno de los dos solo muestra motivos y opciones, `registrado: false`); responde `derivado`, `motivos`, `ficha` y `opciones` (red simulada y Corporaciones de Asistencia Judicial) | Botón "Hablar con un abogado" en la vista de la persona; el caso aparece en /estudio con `derivado` |
| C39 | *Agregado por Renato el 6 dic*: el proxy deja pasar `POST prevencion/simular-credito` (D85). Cuerpo: `monto_clp`, `cuotas` y `valor_cuota_clp` o `cae_pct` (opcional `ingreso_mensual_clp`, `cuotas_mensuales_clp`). Además, `POST plan` trae `prevencion` cuando el semáforo es verde | Para quien está al día: "¿me conviene este crédito?" y cuánto margen le queda |
| C40 | Vistas separadas por rol: rutas en grupos `(persona)` y `(estudio)`, cada uno con su riel lateral (barra inferior en celular). El proxy deja `/mi` y `/empezar` solo a la persona y `/estudio` y `/casos` solo al estudio; la barra pública queda solo en la portada | Pedido de Camilo: no mezclar vistas |
| C41 | Las rutas nuevas en la vista de la persona: **Alertas** (`/mi/{id}/alertas`, C37) con nivel, fecha límite, norma y "Qué dice la ley"; **Hablar con un abogado** (`/mi/{id}/abogado`, C38): sin cuerpo muestra motivos y opciones, "Acepto que me deriven" manda `acepta` y, si el motor no ve motivos, "Quiero hablar con un abogado" manda `pide` con comentario; la red sale marcada "Red simulada"; **Simular un crédito** (`/mi/{id}/credito`, C39) con cuota o CAE y el semáforo antes y después; el plan muestra `prevencion` en verde y enlaza las tres | C37, C38, C39 |
| C42 | Botón "Simular el pago" / "Simular la inscripción" (D81) también con Payku real del sandbox, en un recuadro "Solo en la demo"; si el backend no está en demo (404) desaparece. Un pago o suscripción con `confirmado_en_demo` dice "Pago simulado en la demo: no se movió plata", nunca "confirmado consultando a Payku" | D81 |
| C43 | Navegación de la persona en una sola barra lateral con nombres (256 px): "Tu camino" con los 5 pasos en orden (hecho / sigue aquí / pendiente; cada paso alcanzado lleva a donde quedó, guardado en el navegador) y "Herramientas" (alertas con contador, abogado, crédito, revisar). Los pasos ya no se repiten en cada pantalla. El perfil abre un menú: suscripción, nuevo diagnóstico, portada y cerrar sesión. Pantallas a dos columnas (tarea | contexto: fechas que importan y ayuda; en crédito y revisar, formulario | resultado). `/revisar` sale de la portada y queda solo con sesión de persona | Pedido de Camilo: usar el espacio, orden claro |
| C11 | ⚠ El split es entre el acreedor y los honorarios del estudio, con comisión de Defensor en $0 | D33 y demo-y-pitch.md. Alinear con Valentin la animación de la pantalla 5 |

## Pendiente de mi parte

Revisado el 5 dic a las 22:45, al integrar main.

Hecho: suscripción de $9.990/mes (C23, probada hasta `active` con la cuenta sandbox nueva), pago de la cuota con la cuenta nueva (`success`), las 5 pantallas de la etapa 1 (C24), portada B2C y marca Quita sin "Defensor" (C28), subir documentos al OCR desde el inicio (C26).

Hecho también (5 dic, ~23:30): suscripción en el plan (C30, probada hasta `active` con la tarjeta de prueba), pantalla de la llamada (C31), pago y cierre para la persona (C32), foto en "Revisar mensaje" (C33), contador de plata protegida.

1. **Desplegar en Vercel** con `BACKEND_URL` público (espera la URL de Renato). Con esa URL, cambiar las URLs de relleno del plan de Payku (`https://quita.example.com/...`).
2. **Probar la llamada con voz real** cuando el backend desplegado tenga `ELEVENLABS_API_KEY` y `ELEVENLABS_AGENT_ID` (en local corre la simulación).
3. **Foto con Mistral real** en el backend desplegado.
4. **"¿Por qué?"** cuando exista el endpoint de Croma de Renato.
5. **Modo sin conexión**, si sobra tiempo.
6. Marketplace (split real) o plan B con payout: ya no es crítico en el modelo B2C.

Cuenta sandbox de Payku: la nueva (plan `QUITA-MENSUAL`, id en `PAYKU_PLAN_ID`). Los pagos de prueba anteriores al 5 dic, 22:00, quedaron en la cuenta anterior.

Si cambias una de estas decisiones, actualiza este archivo en el mismo commit.
