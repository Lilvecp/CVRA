# Arquitectura

El LLM razona y conversa, pero no decide lo legal: cada plazo, tope y prohibición vive en el motor de reglas con tests, y ningún acuerdo llega a Payku sin pasar por él. Croma aporta el texto vigente de la ley y los fallos que el agente cita.

```mermaid
flowchart LR
    D[Deudor<br/>sube PDF CMF y capturas] --> OCR[Mistral OCR<br/>PDF e imágenes a JSON]
    OCR --> R[Motor de reglas<br/>código determinista + tests]
    R --> PL[Plan de opciones<br/>semáforo R10, repactar, Superir]
    PL --> A
    R --> A[Agente Mistral Large<br/>function calling]
    C[Croma<br/>LeyChile y fallos PJUD] --> A
    A --> DOC[Carta y reclamo SERNAC<br/>PDF con norma citada]
    A --> V[Voz ElevenLabs<br/>llamada Twilio + guardrails]
    R -. valida .-> V
    V <--> COB[Cobrador<br/>en el demo, un juez]
    V -- acuerdo validado --> G[Guardia anti-estafa<br/>reglas fijas sobre el destino]
    G --> P[Payku<br/>split + transacción + QR]
    P --> ACR[Acreedor<br/>recibe su parte directo]
    P -- webhook --> PAN[Panel en vivo<br/>deuda cerrada]
```

## Componentes

| Componente | Responsabilidad | Tecnología |
| --- | --- | --- |
| Ingesta | Leer el informe "Conoce tu Deuda" de la CMF y capturas de cobranza | Mistral OCR |
| Motor de reglas | Prescripción (pagaré 1 año, ejecutiva 3, ordinaria 5), DICOM 5 años (art. 18 Ley 19.628), Ley 21.320 (frecuencia y horario), tope de gastos de cobranza 9/6/3% (art. 37 Ley 19.496) | Código determinista con tests |
| Agente | Explicar el diagnóstico, redactar cartas y reclamos, decidir qué negociar | Mistral Large con function calling |
| Citas legales | Texto vigente de la ley y fallos de la Corte Suprema | Croma (LeyChile, PJUD) |
| Voz | Llamar al cobrador, identificarse como IA mandatada, negociar; herramienta `registrar_acuerdo` valida contra el motor de reglas | ElevenLabs Agents + Twilio |
| Guardia anti-estafa | Antes de pagar: destino debe ser la cuenta del acreedor del informe CMF; bloquea cuentas personales pedidas por un supuesto cobrador; marca texto inyectado en documentos | Reglas deterministas |
| Pagos | Crear acreedor, split y transacción; webhook de confirmación | Payku API (`/api/maclient`, `/api/maaffiliation`, `/api/transaction`) |
| Panel | Estado del caso en vivo, QR de pago, PDF del acuerdo | Web |

## Guardrails

- Una deuda *posiblemente prescrita* nunca se negocia ni se reconoce: el agente entrega informe y carta, y no cobra comisión.
- Frases prohibidas para la voz (por ejemplo, "reconozco la deuda").
- Ningún acuerdo se registra si el motor de reglas no lo aprueba.
- Juicios y escritos judiciales se derivan a un abogado o a la CAJ.
