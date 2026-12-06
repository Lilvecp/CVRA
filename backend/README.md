# Backend: API y motor de reglas

> **Antes de nada, lee [docs/decisiones-renato.md](../docs/decisiones-renato.md):** qué se decidió en la API y las reglas, y por qué.

FastAPI + motor de reglas determinista (sin LLM). Contrato en `docs/especificacion-tecnica.md`.

```bash
make setup   # crea backend/.venv e instala dependencias
make api     # http://localhost:8000  (docs interactivas en /docs)
make test    # 12 casos de la especificación + R04 a R09 + firma Payku + flujo HTTP
make demo    # recorre el caso completo y la bandeja con 100 casos simulados, sin claves
```

Con `make api` (que pone `MODO_DEMO=1` y guarda en `data/defensor.db`) se carga el caso simulado `fixtures/ocr_mock.json` como `cas_01`, ya diagnosticado.
Si ya había datos guardados, se cargan en vez de sembrar de nuevo; `POST /api/demo/reiniciar` lo vuelve a dejar limpio. El JSON completo de ejemplo está en
`fixtures/caso_ejemplo.json`.

## Endpoints

| Método | Ruta | Para qué |
| --- | --- | --- |
| GET | `/api/salud` | Ping |
| POST | `/api/casos` | Crear caso (`usuario`, `techo_clp`, `deudas` opcionales) |
| GET | `/api/casos` · `/api/casos/{id}` | Listar · ver caso |
| GET | `/api/casos/{id}/completo` | Caso con deudas, hallazgos, acuerdos, pagos y eventos (panel) |
| POST | `/api/casos/{id}/deudas` | Cargar JSON del OCR (lista de deudas) |
| POST · GET | `/api/casos/{id}/diagnostico` | Correr reglas · ver hallazgos |
| POST | `/api/casos/{id}/ofertas/validar` | R07: `{deuda_id?, monto_clp, cuotas}` → `{ok, motivos, techo_clp}` |
| POST | `/api/casos/{id}/acuerdos` | Revalida con R07 y registra; 422 si se rechaza |
| POST | `/api/casos/{id}/pagos` | R08 sobre `beneficiario_rut`; crea el pago (Payku mock por ahora) |
| POST | `/api/casos/{id}/pagos/{pago_id}/simular-confirmacion` | MOCK del webhook de Payku (solo `MODO_DEMO=1`) |
| POST | `/api/casos/{id}/pagos/{pago_id}/verificar` | Consulta el estado real en Payku y lo aplica (polling del front) |
| POST | `/api/payku/notificacion?caso=&pago=` | Webhook `urlnotify` de Payku. Sin API key; no confía en el cuerpo, verifica por GET |
| POST | `/api/casos/{id}/suscripcion` | `{email}` → suscripción mensual de Quita en Payku (cliente + plan `PAYKU_PLAN_ID`), con `url_registro` para inscribir la tarjeta. Sin plan queda simulada (C23) |
| POST | `/api/casos/{id}/suscripcion/verificar` | Consulta el estado real de la suscripción en Payku (polling del front) |
| POST | `/api/casos/{id}/suscripcion/simular-confirmacion` | Activa una suscripción simulada (solo `MODO_DEMO=1`) |
| POST | `/api/payku/suscripcion` | Webhook `url_notify_suscription` del plan. Sin API key; del cuerpo solo usa el id `su…`, verifica por GET |
| GET | `/api/casos/{id}/timeline` | Línea de tiempo con `trace_id` |
| GET | `/api/estudio/casos?dias_alerta=90` | Bandeja del estudio: prescritas, R01b, plazos por vencer, plata en juego |
| POST | `/api/demo/sinteticos?n=100&semilla=42` | Agrega casos SIMULADOS para la bandeja (solo `MODO_DEMO=1`) |
| POST | `/api/demo/reiniciar` | Vuelve al caso simulado (solo `MODO_DEMO=1`). En Render (`RENDER=true`, o `DEMO_SEMBRAR_BANDEJA=1`) también vuelven los 99 simulados de la bandeja, igual que al arrancar (D93) |
| POST | `/api/casos/desde-ocr` | Multipart `informe` + `capturas` (+ `nombre`, `rut`, `telefono`, `techo_clp`): OCR de Andy → caso → reglas → guardia R08 sobre las capturas |
| POST · GET | `/api/casos/{id}/documentos` | Redactar (demanda, carta, reclamo SERNAC con citas de Croma) · listar |
| GET | `/api/casos/{id}/documentos/{doc_id}?formato=html\|pdf` | Ver un documento (PDF solo si WeasyPrint está instalado) |
| POST | `/api/casos/{id}/acuerdos/{acuerdo_id}/documento` | Acuerdo de pago firmado, con el último pago |
| POST | `/api/ocr` | Solo el OCR (`ResultadoOCR`), sin crear caso |
| POST | `/api/guardia/verificar` | R08 de Andy sobre un destino y textos |
| GET · POST | `/api/voz/*` | Tools del agente ElevenLabs (header `X-Defensor-Secret`); leen y escriben en este mismo store (D65) |
| POST | `/api/voz/llamadas` | Inicia una llamada (la usa el front; pide `X-Api-Key`) |
| POST | `/api/webhooks/elevenlabs` | Post-llamada de ElevenLabs (firma HMAC) |

Errores: 401 falta `X-Api-Key` (si hay `API_KEY`), 404 no existe, 400 petición inválida, 422 rechazado por una regla (trae `validacion`).
Header opcional `X-Trace-Id` para seguir una operación en la línea de tiempo.

## Variables

| Variable | Default | Uso |
| --- | --- | --- |
| `FECHA_REFERENCIA` | hoy (Chile) | Fecha fija para el motor (`2026-12-06`) |
| `MODO_DEMO` | `0` (`make api` pone `1`) | Caso simulado al arrancar, reinicio y pago simulado |
| `API_KEY` | sin definir | Exige el header `X-Api-Key`. **Fuera de `MODO_DEMO` es obligatoria: sin ella no arranca** |
| `HONORARIOS_ESTUDIO_PCT` | `0` | Honorarios del estudio en el split, % sobre la cuota, encima de lo que recibe el acreedor |
| `DB_PATH` | sin definir (`make api` usa `data/defensor.db`) | Archivo SQLite donde se guarda el estado; sin él, solo memoria |
| `CORS_ORIGINS` | `http://localhost:3000` | Orígenes permitidos para el front, separados por coma (`make api` agrega `:3001`, el front de `diseno/`) |
| `DEFENSOR_MOCK` | sin definir | `1`: OCR, Croma, Mistral y voz de Andy en modo demo aunque haya claves. Sin claves ya corren en demo. Ver `.env.example` |

Las reglas (plazos, topes, normas, textos) se editan en `app/reglas/reglas.yaml`; la UF en `config/uf.json`, los feriados en `config/feriados.json` y la TMC de R09 en `config/tmc.json` (vacía hasta cargar los datos de la CMF).

## Cifras para la demo

- `GET /api/guardia/estadisticas` entrega dos contadores anónimos. Cada revisión completada de texto, imagen, link o audio suma una vez. Una revisión suma una vez a `chanta_o_ilegal` si se marcó como chanta o produjo alguna alerta de cobranza ilegal. Ambos sobreviven a `make reiniciar-demo` y vuelven a cero cuando arranca un proceso nuevo.
- `GET /api/metricas/tecnicas` entrega las cifras de la versión del backend. Cada identificador de la tabla del motor en la especificación cuenta una vez, incluido R01b. Las normas son los cuerpos legales distintos citados en esa tabla. Las pruebas parametrizadas cuentan por caso de pytest. `make test` regenera la ficha desde el informe de la suite completa.
