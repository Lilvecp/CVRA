# Defensor de Deudas

Agente que toma el informe de deudas real de una persona, encuentra lo que no debería estar cobrándose (deudas prescritas, publicaciones en DICOM vencidas, gastos de cobranza ilegales, cobranza que infringe la Ley 21.320), negocia por voz con el cobrador citando la ley y cierra el acuerdo con un pago real en Payku.

Proyecto para Hack Infra Futuro 2026, track Fintech y Dinero (Payku).

## Por qué

- 4.011.868 personas morosas en Chile (25,2% de los adultos), deuda morosa promedio de $2,51 millones (USS-Equifax, T1 2026).
- Los cobradores ya usan agentes de IA: solo Toku conversa con 150.000 deudores al día ([descubre.vc, oct 2026](https://www.descubre.vc/noticia/toku-integra-agentes-de-ia-para-alcanzar-un-mill-n-de-interacciones-diarias-2026-10-12)). El deudor sigue solo.
- Las cortes ya están frenando cobranzas abusivas caso a caso (Corte de Santiago contra CMR Falabella, [Rol 4.882-2026](https://www.pjud.cl/prensa-y-comunicaciones/noticias-del-poder-judicial/147263)). Defensor hace lo mismo antes de llegar a juicio.
- La renegociación gratuita de la Superir exige más de 80 UF; el moroso promedio debe ~63 UF.

## Qué hace

1. Lee el informe "Conoce tu Deuda" de la CMF y capturas de cobranza (Mistral OCR).
2. Aplica reglas legales deterministas: prescripción, DICOM, Ley 21.320, tope de gastos de cobranza.
3. Redacta cartas y reclamos SERNAC con la norma y fallos citados (Croma).
4. Llama al cobrador y negocia, identificándose como asistente de IA mandatado (ElevenLabs).
5. Cierra el acuerdo con un pago en Payku que llega directo al acreedor (split).

Nunca negocia deudas posiblemente prescritas.

**Para quién:** estudios de abogados que defienden deudores. Defensor es su herramienta: diagnóstico, cartas, llamada y cierre por caso, con una bandeja para todos sus clientes. El deudor no paga nada a Defensor; el estudio paga $15.000 al mes por caso activo.

Antes de cada pago, una guardia anti-estafa con reglas fijas solo permite pagar a la cuenta del acreedor que aparece en el informe de la CMF, bloquea pagos a cuentas personales que pida un supuesto cobrador y marca texto inyectado en documentos de cobranza.

## Qué es real en el demo

| Integración | Estado | Detalle |
| --- | --- | --- |
| Informe CMF | Real | PDF de un integrante |
| Mensajes de cobranza | Real o armado | Capturas armadas si no hay una real; se dice en voz alta |
| Mistral OCR y Mistral Large | Real | API en vivo |
| Motor de reglas | Real | Python determinista, 12 casos de prueba |
| Croma (ley y fallos) | Real | API en vivo |
| Llamada (ElevenLabs + Twilio) | Real | El cobrador es un juez |
| Payku | Sandbox | `des.payku.cl`, tarjeta de prueba |
| UF | Supuesto | Fija en $39.700 |
| Bandeja del estudio | Simulado | 100 casos sintéticos generados por API, declarados como tales |
| Respaldo | Grabado | Video y audio por integración, se declaran como grabados si se usan |

## Arquitectura

```mermaid
flowchart LR
  U[Informe CMF y capturas] --> O[Mistral OCR]
  O --> R[Motor de reglas R01-R08]
  R --> C[Croma: ley y fallos]
  R --> L[Mistral Large: cartas y reclamo SERNAC]
  R --> V[Agente de voz ElevenLabs + Twilio]
  V -->|validar_oferta / registrar_acuerdo| R
  V --> G[Guardia anti-estafa R08]
  G --> P[Payku: pago directo al acreedor]
  R & V & G & P --> E[Línea de tiempo de eventos]
```

## Documentación

- [Decisiones de Renato: API y motor de reglas](docs/decisiones-renato.md) (leer primero antes de tocar `backend/`)
- [Dossier: problema, crítica, mercado y negocio](docs/dossier.md)
- [Demo y pitch](docs/demo-y-pitch.md)
- [Arquitectura](docs/arquitectura.md)
- [Especificación técnica: contrato, reglas, voz](docs/especificacion-tecnica.md)
- [Validación propia durante la hackathon](docs/validacion.md)
- [Alianzas posibles](docs/alianzas.md)
- [Plan de acción por persona](docs/plan-de-accion.md) (versión visual: [docs/plan/index.html](docs/plan/index.html))

## Equipo

Valentin, Renato Lenis, Camilo Bufadel, Andy Villarroel.
