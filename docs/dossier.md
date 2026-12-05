# Dossier: problema, crítica, mercado y negocio

*Inferido* marca estimaciones propias; lo demás tiene fuente. Consultado el 5 de diciembre de 2026.

## El problema

| Dato | Cifra | Fuente |
| --- | --- | --- |
| Personas morosas, mar 2026 | 4.011.868 (25,2% de los adultos) | [USS-Equifax T1 2026](https://assets.equifax.com/marketing/chile/assets/informe_deuda_morosa_primer_trimestre_2026.pdf) |
| Deuda morosa total | US$ 10.828 millones (2,93% del PIB) | USS-Equifax T1 2026 |
| Deuda morosa promedio | $2.514.194 por persona | USS-Equifax T1 2026 |
| Mora por sector | Banca 46,8% del monto; retail 41,9% de los documentos | USS-Equifax T1 2026 |
| Tendencia | Los morosos volvieron a subir en 2025 | [DF, ene 2026](https://www.df.cl/mercados/banca-fintech/numero-de-morosos-sube-por-primera-vez-en-dos-anos-alcanzan-casi-cuatro) |
| Renegociaciones Superir | 5.496 casos ene–ago 2026 (+124%) | [Pauta](https://www.pauta.cl/actualidad/2026/11/27/deudas-en-chile-renegociaciones-aumentan-124-y-procedimientos-de-insolvencia-suben-57.html) |

**Reglas que el deudor no conoce:**

- Pagaré, letra o cheque protestado prescriben en 1 año (art. 98 Ley 18.092); acción ejecutiva 3 años, ordinaria 5 (art. 2515 CC). La prescripción debe alegarse (art. 2493) y se interrumpe si el deudor reconoce la deuda (art. 2518).
- No se puede informar en DICOM una deuda exigible hace más de 5 años (art. 18 Ley 19.628).
- Ley 21.320: máximo 1 llamada o visita por semana y 2 gestiones por otros medios, en horario hábil; prohibido avisar a terceros o usar documentos que parezcan judiciales.
- Gastos de cobranza: 9% hasta 10 UF, 6% de 10 a 50 UF, 3% sobre 50 UF, después de 20 días de atraso ([art. 37 Ley 19.496](https://iura.cl/19496/37)).

## Crítica dura (red-team)

Defensor sobrevive con cinco ajustes obligatorios.

| Arista | Veredicto | Ajuste |
| --- | --- | --- |
| Ejercicio ilegal de la abogacía | Riesgo manejable | La [Ley 18.120](https://firmavirtual.legal/wp-content/uploads/2024/08/LEY-18120_18-MAY-1982.pdf) reserva a abogados la comparecencia en tribunales. Nunca escritos judiciales; mandato expreso y revocable; abogado aliado revisa plantillas; no decir "abogado IA" (caso [DoNotPay ante la FTC](https://www.ftc.gov/node/87474)). |
| Prescripción | Rompía el modelo | Pagar o repactar una deuda prescrita es renuncia (art. 2494). Si una deuda está posiblemente prescrita, el agente no negocia, no la reconoce y cobra $0. |
| Superir gratis | Rompía el posicionamiento | Foco en el moroso bajo 80 UF. Sobre 80 UF, Defensor arma gratis la solicitud a la Superir. |
| Cobranza ilegal | OK | El detector cita la ley vigente, no el borrador del reglamento de cobranza (no publicado). |
| DICOM y datos | OK | Consentimiento expreso y borrado al cerrar. La Ley 21.719 se postergó a oct 2027 ([Ley 21.855](https://www.diariooficial.interior.gob.cl/publicaciones/2026/11/23/44606/01/2907953.pdf)). |
| Voz IA a nombre de alguien | Riesgo manejable | Se identifica como asistente de IA mandatado y avisa que graba. Todo acuerdo queda por escrito. |
| Payku y custodia de fondos | OK con split | [Marketplace con split](https://docs.payku.com/en/cl/api/marketplace/): el acreedor recibe directo, no custodiamos fondos. |
| Croma | Sirve distinto | [usecroma.com](https://usecroma.com/en): LeyChile, CMF, SII y fallos del PJUD. No busca causas por RUT ni tiene DICOM. Se usa para citar ley y jurisprudencia. |
| "Ya existe" | Parcial | Gratis: REDEC de la CMF, Chile al Día, SERNAC. Del lado acreedor ya cobran con IA [Toku](https://www.df.cl/df-lab/innovacion-y-startups/toku-lanza-agente-de-inteligencia-artificial-para-automatizar-la-cobranza) y [Bulk](https://www.startupresearcher.com/news/chilean-ai-debt-collection-startup-bulk-expands-to-mexico). Defensor responde solo al deudor. |

## Competidores

| Actor | País | Qué hace | Precio / plata |
| --- | --- | --- | --- |
| [Bravo (ex Resuelve tu Deuda)](https://latamlist.com/bravo-secures-27m-from-bbva-spark/) | MX, CO, ES, BR | Debt settlement | 15% del ahorro + 0,55% mensual; US$ 27 millones (2024) |
| [Kikoff AI Debt Negotiator](https://blog.kikoff.com/kikoff-launches-ai-powered-debt-negotiator-to-tackle-americas-debt-crisis) | EE.UU. | Agente de voz que negocia | Gratis |
| [Cambio (YC)](https://techcrunch.com/2024/02/13/yc-backed-cambio-puts-ai-bots-on-the-phone-to-negotiate-debt-talk-to-a-banks-customers) | EE.UU. | Bots negociadores; pivoteó a B2B | US$ 3 millones |
| [Destácame](https://www.cnnchile.com/empresas2050/destacame-aplicacion-morosos-deudas-chile/) / Chile al Día | Chile | Ofertas de acreedores | Gratis para el deudor |
| Abogados de deudas | Chile | Prescripción, quiebras | $250–540 mil ([deudas.cl](https://deudas.cl/la-funcion-de-los-abogados-especialistas-en-deudas/), [JuicioSimple](https://www.juiciosimple.com/prescripcion/)) |

## Modelo de negocio

| Ingreso | Quién paga | Precio *(inferido)* |
| --- | --- | --- |
| Diagnóstico y reclamos | Nadie | Gratis |
| Fee de éxito | Deudor, dentro del pago con split | 15% del ahorro en deudas exigibles, tope $90 mil; $0 sin acuerdo; $0 en prescritas |
| Beneficio laboral | Cajas de compensación, empleadores | $2–4 mil por trabajador al mes |

**Unit economics *(inferido)*:** deuda de $2,5 millones cerrada en $1,5 millones → fee $90 mil. Costo: Mistral < US$ 0,50, voz ~US$ 3, comisión Payku a confirmar. Margen de contribución > 90%.

**Mercado *(inferido)*:** si 1% de los 4 millones de morosos lo usa al año con $60 mil de ingreso por caso, son ~$2.400 millones al año; el canal B2B2C lo multiplica.

## No verificado

Texto literal de los arts. 2493, 2494 y 2518 del Código Civil; comisiones actuales de Payku; marketplace activo en sandbox; estado del proyecto de ley de IA.
