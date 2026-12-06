# Quita

Marca: [docs/marca.md](docs/marca.md). Antes se llamaba Defensor.

**La ley, de tu lado.** Quita avisa antes de que el agua llegue al cuello. La persona sube su informe "Conoce tu Deuda" de la CMF y su DICOM (ambos gratis) y responde tres preguntas: Quita le muestra un semáforo de su carga financiera, detecta intereses sobre la tasa máxima y cobros ilegales, le arma un plan de opciones y negocia una repactación antes de los 90 días de mora. Si el caso ya llegó a demanda o hay una deuda posiblemente prescrita, lo deriva a un abogado verificado con el borrador de demanda listo. Detalle en [docs/embudo.md](docs/embudo.md).

Proyecto para Hack Infra Futuro 2026, track Fintech y Dinero (Payku).

## Por qué

- 4.011.868 personas morosas en Chile (25,2% de los adultos), deuda morosa promedio de $2,51 millones (USS-Equifax, T1 2026).
- Los cobradores ya usan agentes de IA: solo Toku conversa con 150.000 deudores al día ([descubre.vc, oct 2026](https://www.descubre.vc/noticia/toku-integra-agentes-de-ia-para-alcanzar-un-mill-n-de-interacciones-diarias-2026-10-12)). El deudor sigue solo.
- Las cortes ya están frenando cobranzas abusivas caso a caso (Corte de Santiago contra CMR Falabella, [Rol 4.882-2026](https://www.pjud.cl/prensa-y-comunicaciones/noticias-del-poder-judicial/147263)). Quita le entrega al abogado lo necesario para alegarlo a tiempo.
- La renegociación gratuita de la Superir exige más de 80 UF; el moroso promedio debe ~63 UF.

## Qué hace

1. **Bandeja del estudio:** todos los casos con sus deudas posiblemente prescritas, interrupciones por reconocimiento (un WhatsApp basta), plazos por vencer, cobros ilegales y plata en juego.
2. **Lee el informe CMF** y las capturas de cobranza (Mistral OCR).
3. **Aplica reglas deterministas R01–R09** (Python, sin LLM, con tests): prescripción del pagaré y de la acción civil, interrupción, tope y plazo de los gastos de cobranza, frecuencia y horario de la Ley 21.320, interés sobre la tasa máxima convencional, guardia anti-estafa del pago.
4. **Borrador de demanda de prescripción** con la ley vigente y fallos de la Corte Suprema traídos por Croma, cada uno con su rol, fecha de consulta y enlace. El LLM no escribe citas. Lo revisa y firma el abogado. También reclamo SERNAC y carta opcional.
5. **Acuerdo y pago** para las deudas exigibles: la oferta pasa por el motor (nunca sobre una deuda posiblemente prescrita) y se paga por Payku con split entre el acreedor y los honorarios del estudio. La negociación puede ir por correo, WhatsApp o voz (ElevenLabs, opcional).

Nunca dice "prescrita": dice "posiblemente prescrita", porque solo un tribunal la declara. Nunca negocia ni reconoce una deuda posiblemente prescrita.

**Para quién:** personas con deudas que empiezan a complicarse y todavía no llegan a la demanda. Diagnóstico gratis; suscripción de $9.990 al mes por Payku. Los abogados verificados no pagan por recibir casos. Además, Quita marca las promesas típicas de "abogados chantas" (borrar DICOM, cobro por adelantado).

Antes de cada pago, una guardia anti-estafa con reglas fijas solo permite pagar al acreedor o cobrador que aparece en el informe de la CMF.

## Qué es real en el demo

| Parte | Estado | Detalle |
| --- | --- | --- |
| Informe CMF | Real | PDF de un integrante |
| Motor de reglas | Real | R01–R09 en Python, más de 50 tests (`make test`, CI en cada push) |
| Mistral OCR y Mistral Large | Por confirmar a las 04:00 | API en vivo |
| Croma (ley y fallos) | Por confirmar a las 04:00 | API en vivo |
| Bandeja del estudio | Simulado | 1 caso real y 99 sintéticos generados por API, declarados como tales |
| Payku | Sandbox | `des.payku.cl`, tarjeta de prueba |
| Voz (ElevenLabs + Twilio) | Opcional | Canal secundario; si se muestra, el cobrador es un juez |
| UF | Supuesto | Fija en $39.700 |
| Respaldo | Grabado | Video por integración; se declara como grabado si se usa |

## Cómo correrlo

```bash
make setup   # una vez
make api     # API en http://localhost:8000 (modo demo)
make front   # en otra terminal: abrir http://localhost:3001/diseno/
```

La bandeja se llena sola con el caso de la demo y 99 casos sintéticos. Cada pantalla muestra arriba si usa la **API en vivo** o **datos de ejemplo**; con `?api=off` funciona sin backend (plan B).

## Arquitectura

![Arquitectura de Quita](diseno/diagrama-arquitectura.png)

```mermaid
flowchart LR
  U[Informe CMF y capturas] --> O[Mistral OCR]
  O --> R[Motor de reglas R01-R09]
  R --> B[Bandeja del estudio]
  C[Croma: ley y fallos] --> L
  R --> L[Mistral Large: borrador de demanda y reclamo SERNAC]
  R --> N[Negociación: correo, WhatsApp o voz]
  N -->|validar_oferta / registrar_acuerdo| R
  N --> G[Guardia anti-estafa R08]
  G --> P[Payku: split acreedor + estudio]
  R & N & G & P --> E[Línea de tiempo de eventos]
```

## Documentación

- [Decisiones de Renato: API y motor de reglas](docs/decisiones-renato.md) (leer primero antes de tocar `backend/`)
- [El embudo completo: cliente ideal, etapas, datos y precio](docs/embudo.md)
- [Dossier: problema, crítica, mercado y negocio](docs/dossier.md)
- [Demo y pitch](docs/demo-y-pitch.md)
- [Arquitectura](docs/arquitectura.md)
- [Especificación técnica: contrato, reglas, voz](docs/especificacion-tecnica.md)
- [Validación propia durante la hackathon](docs/validacion.md)
- [Alianzas posibles](docs/alianzas.md)
- [Entrevista a un abogado](docs/transcripciones/abogado-2026-12-05.md) y [consulta a una jueza](docs/transcripciones/jueza-2026-12-05.md)
- [Plantillas de documentos](plantillas/README.md)
- [Prototipo navegable](diseno/index.html)
- [Plan de acción por persona](docs/plan-de-accion.md) (versión visual: [docs/plan/index.html](docs/plan/index.html))

## Equipo

Valentin Castro, Renato Lenis, Camilo Bufadel, Andy Villarroel.
