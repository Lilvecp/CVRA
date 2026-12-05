# Defensor de Deudas

Agente que toma el informe de deudas real de una persona, encuentra lo que no debería estar cobrándose (deudas prescritas, publicaciones en DICOM vencidas, gastos de cobranza ilegales, cobranza que infringe la Ley 21.320), negocia por voz con el cobrador citando la ley y cierra el acuerdo con un pago real en Payku.

Proyecto para Hack Infra Futuro 2026, track Fintech y Dinero (Payku).

## Por qué

- 4.011.868 personas morosas en Chile (25,2% de los adultos), deuda morosa promedio de $2,51 millones (USS-Equifax, T1 2026).
- Los cobradores ya usan agentes de IA. El deudor sigue solo.
- La renegociación gratuita de la Superir exige más de 80 UF; el moroso promedio debe ~63 UF.

## Qué hace

1. Lee el informe "Conoce tu Deuda" de la CMF y capturas de cobranza (Mistral OCR).
2. Aplica reglas legales deterministas: prescripción, DICOM, Ley 21.320, tope de gastos de cobranza.
3. Redacta cartas y reclamos SERNAC con la norma y fallos citados (Croma).
4. Llama al cobrador y negocia, identificándose como asistente de IA mandatado (ElevenLabs).
5. Cierra el acuerdo con un pago en Payku que llega directo al acreedor (split).

Nunca negocia deudas posiblemente prescritas, y en ellas no cobra nada.

Antes de cada pago, una guardia anti-estafa con reglas fijas solo permite pagar a la cuenta del acreedor que aparece en el informe de la CMF, bloquea pagos a cuentas personales que pida un supuesto cobrador y marca texto inyectado en documentos de cobranza.

## Qué es real en el demo

| Paso | Real | Simulado o controlado |
| --- | --- | --- |
| Informe CMF | PDF real de un integrante | — |
| Mensajes de cobranza | Formato real | Capturas armadas si no hay una real |
| OCR, reglas, LLM, Croma | Llamadas reales | — |
| Llamada | Llamada telefónica real | El cobrador es un juez |
| Pago | API real de Payku | Sandbox / tarjeta de prueba |

## Documentación

- [Dossier: problema, crítica, mercado y negocio](docs/dossier.md)
- [Demo y pitch](docs/demo-y-pitch.md)
- [Arquitectura](docs/arquitectura.md)
- [Plan de acción por persona](docs/plan-de-accion.md) (versión visual: [docs/plan/index.html](docs/plan/index.html))

## Equipo

Valentin, Renato Lenis, Camilo Bufadel, Andy Villarroel.
