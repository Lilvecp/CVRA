# Arquitectura

El LLM razona y conversa, pero no decide lo legal: cada plazo, tope y prohibición vive en el motor de reglas con tests, y ningún acuerdo llega a Payku sin pasar por él. Croma aporta el texto vigente de la ley y los fallos que el agente cita.

```mermaid
flowchart LR
    D[Persona<br/>informe CMF, DICOM y 3 preguntas] --> OCR[Mistral OCR<br/>PDF e imágenes a JSON]
    M[Mensaje, foto, link o nota de voz] --> DET[Detector<br/>OCR, Firecrawl, Voxtral]
    OCR --> R[Motor de reglas R01-R13<br/>código determinista + 956 tests]
    DET --> R
    C[Croma<br/>LeyChile y fallos PJUD] -.-> R
    BC[CMF y Banco Central API<br/>TMC y tasas promedio] -.-> R
    R --> PL[Semáforo, plan y alertas<br/>cada cifra sale del motor]
    LLM[Mistral redacta<br/>chequeo determinista e Inkling revisan] -.-> PL
    PL --> N[Propuesta de repactación<br/>la envía la persona, o voz en el navegador]
    N -- validar_oferta R07/R11 --> R
    V[Voz ElevenLabs en el navegador<br/>el cobrador es una persona] --> N
    N -- acuerdo validado --> G[Guardia R08<br/>RUT del acreedor del informe]
    G --> P[Payku sandbox<br/>cuota y suscripción, cuenta de Quita]
    P -- GET de confirmación --> T[Línea de tiempo del caso]
    R --> A[Bandeja del abogado<br/>borrador de demanda R13]
```

## Componentes

| Componente | Responsabilidad | Tecnología |
| --- | --- | --- |
| Ingesta | Leer el informe "Conoce tu Deuda" de la CMF y capturas de cobranza | Mistral OCR |
| Motor de reglas | Prescripción (pagaré 1 año, ejecutiva 3, ordinaria 5), DICOM 5 años (art. 18 Ley 19.628), Ley 21.320 (frecuencia y horario), tope de gastos de cobranza 9/6/3% (art. 37 Ley 19.496) | Código determinista con tests |
| Redacción | Explicar el diagnóstico y redactar propuestas, cartas, reclamos y demandas; nunca decide montos ni normas | Mistral Large (sin herramientas), con chequeo determinista de cifras; Inkling revisa las explicaciones en simple |
| Citas legales | Texto vigente de la ley y fallos de la Corte Suprema | Croma (LeyChile, PJUD) |
| Voz | Sesión en el navegador (WebRTC): el agente negocia con una persona que hace de cobrador; `validar_oferta` aplica R07 y R11. No hay telefonía | ElevenLabs Agents, con Mistral Medium como LLM |
| Guardia anti-estafa | Antes de pagar: destino debe ser la cuenta del acreedor del informe CMF; bloquea cuentas personales pedidas por un supuesto cobrador; marca texto inyectado en documentos | Reglas deterministas |
| Pagos | Transacción Webpay de la cuota y suscripción de $9.990, confirmadas con GET a Payku. El split al acreedor (`/api/maclient`, `/api/maaffiliation`) está diseñado, no construido | Payku sandbox (`/api/transaction`, `/api/suclient`, `/api/sususcription`) |
| Detector | Revisa mensajes, fotos, links y notas de voz de cobradores: abogados chantas, cuentas mula, prompt injection | Mistral OCR, Firecrawl, Voxtral + reglas (R08, R12) |
| Front | Persona (semáforo, plan, acuerdo, pago) y estudio (bandeja, caso, demanda) | Next.js en Vercel; API FastAPI en Render |

## Guardrails

- Una deuda *posiblemente prescrita* nunca se negocia ni se reconoce: el agente entrega informe y carta, y no cobra comisión.
- Frases prohibidas para la voz (por ejemplo, "reconozco la deuda").
- Ningún acuerdo se registra si el motor de reglas no lo aprueba.
- Juicios y escritos judiciales se derivan a un abogado o a la CAJ.
