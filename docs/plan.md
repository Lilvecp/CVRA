# Plan de construcción

El demo completo debe correr de punta a punta a las 04:00 del domingo; todo lo demás es pulido. Entrega domingo 13:00.

| Persona | Dueño de | Entregable |
| --- | --- | --- |
| Renato | Backend y motor de reglas | API, modelo de caso y deuda, reglas deterministas con tests: prescripción (1/3/5 años), DICOM 5 años, Ley 21.320 (frecuencia y horario), tope de gastos de cobranza 9/6/3% |
| Camilo | Agente Mistral + Croma | OCR de PDF y capturas, extracción a JSON, agente con function calling, Croma (LeyChile + fallos PJUD) para citar, carta y reclamo SERNAC en PDF |
| Andy | Voz | Agente ElevenLabs con prompt de negociación, frases prohibidas, herramienta `registrar_acuerdo` que valida contra el motor de reglas, llamada saliente por Twilio, plan B por navegador |
| Valentin | Payku, panel y pitch | Payku (cliente, split, transacción, webhook), panel en vivo con QR y estado, README y diagrama, guion y ensayos |

## Cronograma (hora de Chile)

| Bloque | Meta |
| --- | --- |
| Sáb 18:00 a 19:00 | Repo, tokens (Payku sandbox, Mistral, Croma, ElevenLabs, Twilio), esquema de datos. Mesas de Payku y Croma |
| Sáb 19:00 a 23:00 | Cada pieza funciona sola: reglas con tests, OCR a JSON, llamada de prueba, transacción Payku con QR |
| Sáb 23:00 a Dom 04:00 | Integración: PDF → diagnóstico → llamada → acuerdo → pago → webhook. **Hito: demo de punta a punta** |
| Dom 04:00 a 08:00 | Turnos de sueño de a dos. Guardrails de voz, casos borde, PDFs |
| Dom 08:00 a 11:00 | Ensayo con cronómetro (3 min + 2 min de preguntas) y ajustes |
| Dom 11:00 a 12:30 | Congelar código, video de respaldo, README |
| Dom 12:30 a 13:00 | Entrega |

**Se corta si no alcanza (en orden):** reclamo SERNAC en PDF → split (queda payout) → llamada telefónica (queda voz en navegador). **Nunca se corta:** reglas de prescripción con tests y el pago real por la API de Payku.

## Pendientes fuera del código

- [ ] Mesa de Payku: ¿marketplace activo en sandbox? ¿pago en producción de $1.000?
- [ ] Mesa de Croma: confirmar endpoints de LeyChile y fallos del PJUD
- [ ] Un integrante descarga su "Conoce tu Deuda" de la CMF con Clave Única
- [ ] Conseguir mensajes de cobranza reales (con permiso) o declarar que son armados
- [ ] Confirmar duración del pitch con la organización

## Plan B del demo

- Llamada falla → voz por navegador (WebRTC de ElevenLabs).
- Marketplace de Payku inactivo → `/api/transaction` + `/api/wallet/payout` (montos 1000/2000/3000 se aprueban solos en sandbox).
- Twilio de prueba solo llama a números verificados → verificar antes el celular del juez.
- Video de respaldo grabado el domingo a las 11:00.
