# Decisiones de Renato: API y motor de reglas

**Lee esto primero** si vas a usar, cambiar o preguntar por el backend (`backend/`), el motor de reglas o el contrato de datos. Explica qué se decidió y por qué. El cómo correrlo y los endpoints están en [backend/README.md](../backend/README.md); el contrato, en [especificacion-tecnica.md](especificacion-tecnica.md).

Las marcadas con ⚠ están pendientes de confirmar con el equipo o con LeyChile.

## Stack y estructura

| # | Decisión | Por qué |
| --- | --- | --- |
| D01 | FastAPI + Pydantic en Python 3.14, con venv en `backend/.venv` | Lo pedía el plan; Pydantic valida el contrato en cada request |
| D02 | Rutas bajo `/api/casos/{id}/...` (no `/caso`, `/diagnostico` sueltos) | Todo cuelga del caso; calza con `/api/casos/{id}/timeline` y `/api/voz/...` de la especificación |
| D03 | Estado **en memoria** (`app/eventos/store.py`) | Suficiente para el demo; la persistencia es del bloque 23:30. Al reiniciar el servidor se pierde todo menos el caso de demo |
| D04 | IDs legibles y correlativos: `cas_01`, `deu_01`, `hal_01`, `acu_01`, `pag_01`, `evt_01` | Se leen bien en el panel y en el pitch |
| D05 | Lógica del caso en `app/casos.py`; `main.py` solo expone HTTP | La API, el seed y (después) las tools de voz usan las mismas funciones |
| D06 | CORS abierto (`*`) por defecto, configurable con `CORS_ORIGINS` | Que el front de Camilo funcione sin pelear con CORS |
| D07 | Al arrancar se carga `fixtures/ocr_mock.json` como `cas_01` ya diagnosticado, con fecha fija 2026-12-06. `POST /api/demo/reiniciar` lo deja limpio | Camilo y Andy pueden trabajar desde el minuto uno sin OCR ni claves |
| D08 | Errores: 404 no existe, 400 petición inválida, 422 rechazado por una regla (incluye `validacion` con los motivos) | El front distingue "pediste mal" de "la ley no lo permite" |
| D09 | Header opcional `X-Trace-Id`; si no viene se genera uno | Seguir una operación completa en la línea de tiempo |

## Contrato de datos (campos agregados el 5 dic)

Las reglas necesitaban datos que el contrato original no tenía. Ya están en la especificación.

| # | Campo | Para qué |
| --- | --- | --- |
| D10 | `Deuda.contactos[]` (`fecha_hora`, `medio`, `fuente`) | R04 y R05. **Andy debe sacarlos de las capturas** |
| D11 | `Deuda.dias_atraso_cobro_gastos` | R03. Si viene vacío, R03 no se evalúa |
| D12 | `Deuda.rut_cobrador` | R08: se puede pagar al acreedor o al cobrador del informe |
| D13 | `Deuda.fecha_demanda_notificada` | Saber si la demanda llegó antes o después del plazo (D18) |
| D14 | `Hallazgo.salida` (`posiblemente_prescrita`, `requiere_revision`, `gastos_excesivos`, `gastos_improcedentes`, `infraccion_cobranza`) | El front pinta la tarjeta sin tener que interpretar el id de la regla |
| D15 | `Caso.techo_clp`, `Caso.acuerdos[]`, `Caso.pagos[]` y estado `nuevo` | El techo es el mandato del usuario; `nuevo` es antes del diagnóstico |
| D16 | Eventos nuevos: `caso_creado` y `oferta_validada` | Que la línea de tiempo muestre todo el recorrido |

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
| D24 | ⚠ R04: "semana" = semana calendario de lunes a domingo; solo cuentan llamadas y visitas | Confirmar redacción de la Ley 21.320 en LeyChile (vía Croma) |
| D25 | ⚠ R05: contacto permitido de lunes a sábado, 08:00 a 20:00 (20:00 ya es infracción), hora de Chile; aplica a todos los medios | Confirmar en LeyChile. Las horas en UTC se convierten a Chile; sin zona se asume Chile |
| D26 | UF fija en $39.700 (`backend/config/uf.json`) | Supuesto de la especificación |
| D27 | Fecha de referencia configurable con `FECHA_REFERENCIA` | Tests y demo deterministas |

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
| D32 | R08 compara el RUT de destino (normalizado, sin puntos ni guion) contra `rut_acreedor` y `rut_cobrador` | El informe CMF no trae cuentas bancarias; el RUT es lo verificable |
| D33 | ⚠ Comisión de Defensor en el split = $0 (`COMISION_PLATAFORMA_CLP`) | El README dice que el deudor no le paga a Defensor (modelo B2B). Si Valentin quiere mostrar una comisión en la animación, se cambia la variable |
| D34 | Con cuotas, el pago que se crea es el de la primera cuota (redondeada hacia arriba) | Payku cobra un monto por transacción |
| D35 | Payku es un **mock** por ahora (`payku_tx = mock_pag_XX`) y `POST .../simular-confirmacion` hace de webhook | Payku real lo integra Camilo (22:00); el front puede probar el flujo completo antes |

## Plata defendida

| # | Decisión | Por qué |
| --- | --- | --- |
| D36 | Suma del exceso de gastos (R02, R03) + capital de las deudas posiblemente prescritas de severidad alta y sin revisión pendiente | No inflar la cifra del pitch: una R06 media o una R01b todavía podrían cobrarse |

## Lenguaje

| # | Decisión | Por qué |
| --- | --- | --- |
| D37 | Nunca "prescrita" a secas, siempre "posiblemente prescrita"; hay un test que lo revisa en todos los textos | Solo un tribunal la declara (art. 2493 CC) |

## Pendiente de mi parte

- Validación de acuerdos como tools de voz (`/api/voz/...`) y webhook de Payku real: bloque 23:30.
- Persistencia del estado del caso.
- 100 casos sintéticos, GitHub Actions, `make demo`, test de la firma de Payku: bloque 06:00.

Si cambias una de estas decisiones, actualiza este archivo en el mismo commit.
