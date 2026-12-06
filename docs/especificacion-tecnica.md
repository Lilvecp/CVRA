# Especificación técnica

Contrato de datos, motor de reglas y agente de voz. Es la fuente única para backend, front y voz: si algo cambia, se cambia aquí primero.

## 1. Contrato de datos

```jsonc
// Caso
{ "id":"cas_01", "usuario":{"rut":"12.345.678-5","telefono":"+569..."},
  "estado":"nuevo|analizado|negociando|acordado|pagado", "techo_clp": 900000,
  "deudas":["deu_01"], "hallazgos":["hal_01"], "acuerdos":["acu_01"], "pagos":["pag_01"], "eventos":["evt_01"],
  "plata_defendida_clp": 412000,  // = cobros_de_mas_clp + posiblemente_prescrito_clp (D89)
  "cobros_de_mas_clp": 62000, "posiblemente_prescrito_clp": 350000,
  "suscripcion": null | { "payku_id":"su…", "payku_cliente":"cl…", "estado":"pending|active|cancelled",
                          "monto_clp": 9990, "email":"…", "url_registro":"https://…" } }

// Deuda (salida de Mistral OCR con document_annotation_format)
{ "id":"deu_01", "operacion":"PAG-0045821", "acreedor":"Banco X", "rut_acreedor":"97.000.000-3", "cobrador":"Cobranzas Y SpA", "rut_cobrador":"76.000.000-0",
  "tipo":"pagare|tarjeta|credito_consumo|otro", "monto_capital_clp":1000000,
  "gastos_cobranza_cobrados_clp":150000, "dias_atraso_cobro_gastos":45, "fecha_vencimiento":"2025-10-20",
  "reconocimientos":[{"fecha":"2026-03-01","medio":"whatsapp"}],
  "demanda_notificada":false, "fecha_demanda_notificada":null,
  "tasa_interes_anual_pct":null, "tasa_moratoria_anual_pct":null, "fecha_pacto":null, "intereses_cobrados_clp":null,
  "contactos":[{"fecha_hora":"2026-12-01T21:30:00-03:00","medio":"llamada|visita|whatsapp|sms|email|otro","fuente":"captura_01.png"}],
  "fuente":{"archivo":"cmf.pdf","pagina":2,"confianza":0.93} }

// Hallazgo
{ "id":"hal_01", "deuda_id":"deu_01", "regla":"R02",
  "salida":"posiblemente_prescrita|requiere_revision|gastos_excesivos|gastos_improcedentes|infraccion_cobranza|intereses_excesivos",
  "articulo":{"norma":"Ley 19496","art":"37","croma_id":"..."},
  "severidad":"alta|media|baja", "monto_recalculado_clp":71910,
  "exceso_clp":78090, "texto":"...", "requiere_revision":false }

// Acuerdo (solo se registra si validar_oferta == ok)
{ "id":"acu_01", "deuda_id":"deu_01", "monto_clp":620000, "cuotas":1,
  "condiciones":["alzamiento_registro","sin_reconocimiento_de_otras"],
  "conversation_id":"...", "validacion":{"ok":true,"reglas":["R02","R07"],"motivos":[],"techo_clp":900000} }

// Pago
{ "id":"pag_01", "acuerdo_id":"acu_01", "payku_tx":"trx...", "estado":"pending|success|failed",
  "split":{"acreedor_clp":620000,"honorarios_estudio_clp":0,"total_clp":620000}, "beneficiario_verificado":true, "url_pago":null }

// Evento (línea de tiempo, solo se agregan, nunca se editan)
{ "id":"evt_01", "caso_id":"cas_01", "ts":"2026-12-06T12:31:04-03:00",
  "tipo":"caso_creado|ocr_ok|regla_disparada|cita_obtenida|carta_generada|llamada_iniciada|tool_call|oferta_validada|acuerdo_registrado|guardia_bloqueo|pago_creado|pago_confirmado|pago_error|webhook_recibido|suscripcion_creada|suscripcion_confirmada|suscripcion_error",
  "actor":"sistema|agente_llm|agente_voz|usuario", "payload":{}, "trace_id":"..." }
```

Campos agregados el 5 dic (los usan las reglas): `rut_cobrador` (R08), `dias_atraso_cobro_gastos` (R03), `contactos` (R04 y R05), `fecha_demanda_notificada` (una demanda notificada después del plazo no interrumpe), `salida` en el hallazgo, `techo_clp` y estado `nuevo` en el caso. Después: `operacion` y los campos de tasas de R09 (`tasa_interes_anual_pct`, `tasa_moratoria_anual_pct`, `fecha_pacto`, `intereses_cobrados_clp`). Decisiones y su porqué: `docs/decisiones-renato.md`. Implementación y endpoints: `backend/README.md`; ejemplo completo: `fixtures/caso_ejemplo.json`.

## 2. Motor de reglas

Python puro, sin LLM. Las reglas viven como datos en `reglas.yaml` (id, condición, salida, artículo) y cada una tiene su test.

El motor y el agente nunca dicen "prescrita": dicen **"posiblemente prescrita"**. Solo un tribunal la declara y hay que alegarla (art. 2493 CC).

| id | Condición | Salida | Norma |
| --- | --- | --- | --- |
| R01 | Pagaré vencido hace más de 1 año, sin demanda notificada | `posiblemente_prescrita`, severidad alta | Ley 18.092 arts. 98 y 100 |
| R01b | R01 + reconocimiento posterior al vencimiento | `requiere_revision` (puede haber interrupción) | CC art. 2518 |
| R02 | Gastos de cobranza sobre el tope por tramos: 9% hasta 10 UF, 6% de la parte entre 10 y 50 UF, 3% de la parte sobre 50 UF | `exceso_clp`, `monto_recalculado` | Ley 19.496 art. 37 |
| R03 | Gastos cobrados con menos de 20 días de atraso | gastos = 0 | Ley 19.496 art. 37 |
| R04 | Más de 1 llamada o visita en la semana, o más de 2 gestiones por otros medios (con menos de 2 días entre ellas) | infracción, severidad media | Ley 19.496 art. 37 (Ley 21.320) |
| R05 | Contacto en día u hora inhábil (cartilla oficial: lunes a sábado 08:00–20:00, sin feriados) | infracción, severidad media | idem |
| R06 | Deuda civil: más de 3 años (ejecutiva) o 5 (ordinaria) | `posiblemente_prescrita` | CC art. 2515 |
| R07 | Oferta sobre el techo, o que reconoce una deuda marcada por R01 o R06 | bloquear acuerdo | Política interna |
| R09 | Tasa de interés (pactada o moratoria) sobre la tasa máxima convencional vigente al pactar | intereses en exceso, severidad alta | Ley 18.010 arts. 6 y 8 ⚠ |
| R10 | Carga financiera: cuotas mensuales / ingreso. Verde < 30%, amarillo 30–50%, rojo > 50% | semáforo | Política interna (umbral de 50% según CMF, Informe de Endeudamiento) |
| R11 | Mora de 1 a 89 días en el informe CMF | alerta: repactar antes de 90 días | Política interna |
| R12 | Propuesta o aviso que promete borrar DICOM, cobra por adelantado o pide dejar de pagar todo | alerta "posible abogado chanta" | Ley 19.628 art. 18; Ley 19.496 |
| R08 | RUT o cuenta de destino distinto del acreedor o cobrador del informe CMF | bloquear pago (anti-estafa) | Política interna |
| R13 | Notificación de demanda | Derivar al abogado y revisar el plazo desde el requerimiento de pago | Código de Procedimiento Civil arts. 459 a 462 |

Límite semanal verificado ([Carey](https://www.carey.cl/ml/newsalert/405_nueva-ley-no21.320.pdf)). El horario concreto viene de la [cartilla oficial](https://pac.economia.gob.cl/wp-content/uploads/2025/09/Cartilla-Cobranza-VF.pdf): la ley solo dice "días u horas inhábiles". No citar el reglamento de cobranza: estuvo en consulta pública (sep 2025) y no está publicado.

**Sobre "interés sobre interés":** el anatocismo es legal por defecto (art. 9 Ley 18.010); la prohibición aprobada en la megarreforma 2026 fue eliminada por veto ([El Desconcierto, ago 2026](https://eldesconcierto.cl/opinion/anatocismo-una-oportunidad-perdida-n5461210)). Lo ilegal es superar la tasa máxima convencional: eso detecta R09. ⚠ Cargar la tabla histórica de TMC de la CMF.

**Supuesto:** UF = $39.700, fija en `config/uf.json`. En producción se toma del día.

### Casos de prueba

| # | Caso | Esperado |
| --- | --- | --- |
| 1 | Pagaré vencido hace 11 meses | R01 no se dispara |
| 2 | Pagaré vencido hace 13 meses, sin demanda | R01 `posiblemente_prescrita` |
| 3 | Pagaré de 13 meses con reconocimiento por WhatsApp hace 2 meses | R01b `requiere_revision` |
| 4 | Pagaré de 13 meses con demanda notificada al mes 10 | R01 no se dispara |
| 5 | 1 llamada en la semana | R04 ok |
| 6 | 2 llamadas en la misma semana | R04 infracción |
| 7 | Llamada un martes a las 21:30 | R05 infracción |
| 8 | Llamada un martes a las 19:59 | R05 ok |
| 8b | Llamada un domingo a las 11:00 | R05 infracción |
| 9 | Capital $300.000 (menos de 10 UF), cobran $45.000 | tope $27.000, exceso $18.000 |
| 10 | Capital $1.000.000 (25,19 UF), cobran $150.000 | tope $35.730 + $36.180 = $71.910, exceso $78.090 |
| 11 | Capital $3.970.000 (100 UF) | tope $35.730 + $95.280 + $59.550 = $190.560 |
| 12 | Gastos cobrados al día 15 de atraso | R03, gastos $0 |

## 2b. Entregables por caso

1. **Borrador de demanda de prescripción** (para deudas con R01/R06): partes, título, fecha de exigibilidad, plazo aplicable, ausencia de interrupción, fallos de la Corte Suprema citados vía Croma. Lo revisa y firma el abogado. La prescripción se alega en tribunales, no con una carta.
2. Reclamo SERNAC (R02–R05, R09).
3. Propuesta de acuerdo para deudas exigibles (opcional: negociación por voz).

## 2c. Bandeja del estudio

`GET /api/estudio/casos` lista todos los casos con: deudas posiblemente prescritas, plazos que vencen pronto, interrupciones detectadas (R01b) y plata en juego. Implementado: forma de cada fila en `ResumenCaso` (`backend/app/modelos.py`). Es el diferencial: un estudio no revisa 100 informes a mano.

## 3. Integraciones

| Servicio | Uso | Detalle |
| --- | --- | --- |
| Mistral OCR | Leer informe CMF y capturas | `document_annotation_format` con el esquema de Deuda |
| Mistral Large | Orquestar, redactar cartas y reclamos | Function calling; nunca decide una regla |
| Croma | Citar ley y fallos | Base `https://api.croma.run`, POST con `Authorization: Bearer`. `/cl/leychile/articles-search/v1` y `/cl/pjud/supreme-court-rulings-search/v1`. No filtra por número de artículo: buscar y confirmar. |
| ElevenLabs + Twilio | Llamada saliente (diseño original: no se usa en la demo, la voz corre en el navegador) | `POST https://api.elevenlabs.io/v1/convai/twilio/outbound-call` con `agent_id`, `agent_phone_number_id`, `to_number` y `dynamic_variables` (`caso_id`, `techo_clp`, `deudas_resumen`). Devuelve `conversation_id` y `callSid`. |
| Payku | Cobro (el split al acreedor quedó diseñado, no construido) | Header `Sign` = HMAC-SHA256 hex con el token privado sobre `urlencode(path)&k1=v1&...` (claves en orden alfabético). El pago se confirma con `GET /api/transaction/{id}`, no solo con el webhook. Sandbox `des.payku.cl`. |

## 4. Agente de voz

Herramientas webhook: ElevenLabs llama a nuestra API durante la llamada, con un secreto en un header.

| Tool | Parámetros | Endpoint |
| --- | --- | --- |
| `consultar_caso` | caso_id | `GET /api/voz/casos/{caso_id}`: hallazgos y techo |
| `citar_ley` | norma, articulo | `POST /api/voz/citas` → Croma LeyChile |
| `citar_fallo` | tema | `POST /api/voz/fallos` → Croma PJUD |
| `validar_oferta` | caso_id, monto_clp, cuotas | `POST /api/voz/ofertas/validar` (R07) |
| `registrar_acuerdo` | caso_id, monto_clp, cuotas, condiciones[] | `POST /api/voz/acuerdos` (revalida y escribe el evento) |
| `terminar_llamada` | motivo | herramienta de sistema `end_call` |

Webhook post-llamada: `POST /api/webhooks/elevenlabs` guarda la transcripción en la línea de tiempo.

### Prompt de sistema

> Eres "Defensor", un asistente de inteligencia artificial que llama en nombre de {{nombre_usuario}}, quien te dio un mandato para negociar. Al iniciar di: "Hola, le habla un asistente de IA en representación de {{nombre_usuario}}. Esta llamada está siendo grabada." Habla en español de Chile, cordial, firme y breve. Usa "usted".
> Objetivo: lograr un acuerdo igual o menor a {{techo_clp}} que incluya la eliminación del registro de morosidad.
> Antes de afirmar algo legal, usa `citar_ley` o `citar_fallo` y menciona el artículo. Para una deuda con hallazgo R01 o R06 di solo "posiblemente prescrita".
> Nunca digas "reconozco la deuda", "le debo", "acepto la deuda" ni "me comprometo a pagar todo". No des datos bancarios ni el RUT completo, y no prometas fechas de pago.
> Nunca aceptes ni ofrezcas pagar una deuda posiblemente prescrita.
> Toda oferta pasa primero por `validar_oferta`. Si la rechaza, no la aceptes. Nunca superes {{techo_clp}}.
> Si hay acuerdo, llama a `registrar_acuerdo` y lee las condiciones en voz alta.
> Si te amenazan, te piden pagar a otra cuenta o la conversación se vuelve hostil, cierra cortésmente con `terminar_llamada`.

Además del prompt, un filtro de salida bloquea las frases prohibidas y deja un evento `guardia_bloqueo`. El prompt no es la única defensa.

## 5. Estructura del repo

```
backend/app/{ocr,reglas,agente,voz,croma,payku,guardia,eventos}/
backend/tests/{test_reglas.py, test_payku_sign.py, test_guardia.py}
frontend/
docs/{arquitectura.md, especificacion-tecnica.md, decisiones.md, prompts/}
fixtures/{informe_cmf_ejemplo.pdf, ocr_mock.json}
```

- `test_reglas.py`: los 12 casos, parametrizados.
- `test_payku_sign.py`: el vector de ejemplo de la documentación de Payku.
- `GET /api/casos/{id}/timeline`: exporta la línea de tiempo con `trace_id`.
- `make demo`: reproduce el caso completo sin claves, con los fixtures.
- CI en GitHub Actions corre los tests en cada push.
