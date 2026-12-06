# Quita

**La ley, de tu lado.** Quita avisa antes de que el agua llegue al cuello. La persona sube su informe "Conoce tu Deuda" de la CMF y su DICOM (ambos gratis) y responde tres preguntas. Quita le muestra un semáforo de su carga financiera, detecta cobros sobre el tope legal e intereses sobre la tasa máxima, le arma un plan de opciones con la norma de cada una y propone una repactación antes de los 90 días de mora. Si el caso ya llegó a demanda o hay una deuda posiblemente prescrita, la deriva, con su consentimiento, a un abogado verificado con el borrador de demanda listo.

Proyecto para Hack Infra Futuro 2026, track Fintech y Dinero (Payku). Antes se llamaba Defensor ([marca](docs/marca.md)).

- **App (persona y estudio):** https://quitainfra.vercel.app (botón "Entrar con la cuenta demo")
- **Detector público, sin cuenta:** https://quita-api-7ier.onrender.com/detector (pega un mensaje de cobranza o un aviso de "te borramos de DICOM")
- **Voz para probar desde el celular:** https://quita-api-7ier.onrender.com/voz (tú haces de cobrador; el agente negocia con las reglas del motor)
- **API:** https://quita-api-7ier.onrender.com/api/salud

## Por qué

- 4.011.868 personas morosas en Chile (25,2% de los adultos), con deuda morosa promedio de $2,51 millones ([USS-Equifax, T1 2026](https://assets.equifax.com/marketing/chile/assets/informe_deuda_morosa_primer_trimestre_2026.pdf)).
- 1 de cada 7 deudores destina más de la mitad de su ingreso a pagar deudas ([CMF, Informe de Endeudamiento 2025](https://www.cmfchile.cl/portal/prensa/625/w4-article-102984.html), datos a junio 2025).
- Los cobradores ya usan agentes de IA: solo Toku conversa con 150.000 deudores al día ([descubre.vc, oct 2026](https://www.descubre.vc/noticia/toku-integra-agentes-de-ia-para-alcanzar-un-mill-n-de-interacciones-diarias-2026-10-12)). El deudor sigue solo, y cuando busca ayuda se topa con quienes prometen "borrarlo de DICOM" por adelantado.
- La renegociación gratuita de la Superir exige más de 80 UF; el moroso promedio debe unas 63 UF. Detalle legal en [leyes que ayudan](docs/leyes-que-ayudan.md).

## Qué hace

| Etapa | Situación | Qué hace Quita | Reglas |
| --- | --- | --- | --- |
| 1. Prevenir | Al día pero apretado, o mora de 1 a 89 días | Semáforo de carga financiera, plan de opciones con su norma y botón "¿Por qué?" con el artículo vigente, "Escuchar mi plan", simulador y revisión del contrato antes de pedir un crédito, propuesta de repactación validada por el motor | R10, R11, R09, R07 |
| 2. Alertar y proteger | Cobranza extrajudicial | Alertas con fecha y norma (90 días de mora, cobranza fuera de horario, "no reconozcas esta deuda"), reclamo SERNAC, demandas colectivas del SERNAC contra tu acreedor, detector de abogados chantas, cuentas mula y prompt injection en texto, foto, link o nota de voz | R02–R05, R08, R12 |
| 3. Derivar | Demandado, o deuda posiblemente prescrita | Con el consentimiento de la persona, el caso pasa a un abogado verificado con diagnóstico, borrador de demanda de prescripción y citas de Croma. El abogado lo ve en la bandeja del estudio, lo revisa, lo firma y lo presenta | R01, R01b, R06, R13 |

- **La cifra grande son los cobros de más.** Lo posiblemente prescrito se muestra aparte y nunca se suma, porque solo un tribunal lo declara.
- **El motor decide, la IA redacta.** Todo monto, plazo y norma sale del motor de reglas (Python, sin LLM, con tests). Mistral redacta y un chequeo determinista descarta cualquier texto con una cifra que el motor no calculó, "prescrita" sin "posiblemente" o una promesa de borrar DICOM. Inkling revisa además las explicaciones en simple (plan, contrato y simulador).
- **Nunca dice "prescrita":** dice "posiblemente prescrita", porque solo un tribunal la declara. Nunca negocia ni reconoce una deuda posiblemente prescrita.
- **Pago con guardia:** Quita solo crea el cobro de la cuota si el RUT de destino es el del acreedor que aparece en el informe de la CMF (R08); cualquier otro se bloquea. Hoy el cobro se crea en la cuenta de Quita en el sandbox de Payku: el pago directo al acreedor (split de Payku) está diseñado, no construido.
- **Sin promesas chantas:** Quita negocia "solo lo que corresponde por ley"; nunca promete borrar deudas ni DICOM.

## Modelo de negocio

Diagnóstico y detector gratis. **Suscripción de $9.990 al mes por Payku** para el plan, las alertas, la negociación y los reclamos. Un solo cobro ilegal detectado suele valer más que la suscripción. Canal siguiente: empleadores y cajas que la pagan por sus trabajadores. Los abogados verificados no pagan por recibir casos, así no hay incentivo a derivar mal. Antes de cobrar, Quita se inscribe en el Registro de Prestadores de Servicios Financieros de la CMF (Ley 21.521, NCG 502). Detalle en [docs/embudo.md](docs/embudo.md).

## Qué es real y qué es simulado

| Parte | Estado | Detalle |
| --- | --- | --- |
| Motor de reglas | Real | R01–R09 como datos (`backend/app/reglas/reglas.yaml`) y R10–R13 en código (`app/plan`, `app/guardia`, `app/ocr/demanda.py`), 951 tests (`make test`) y evaluación con verdad conocida (`make evaluacion`), CI en cada push |
| Evaluación del motor | Real, sin red | `make evaluacion`: 100 casos con verdad conocida, detección y precisión por regla, casos límite y ms por caso (`backend/config/evaluacion_motor.json`) |
| Voz por navegador | Real, en línea | [quita-api-7ier.onrender.com/voz](https://quita-api-7ier.onrender.com/voz), sin número de teléfono |
| Detector | Real, en línea | [quita-api-7ier.onrender.com/detector](https://quita-api-7ier.onrender.com/detector): texto y foto (Mistral OCR), links (Firecrawl) y notas de voz (Voxtral) |
| Mistral OCR, Mistral Large, Croma, Inkling | Real, con API | Requieren claves en `backend/.env`; sin claves, el motor sigue funcionando y los textos quedan fijos |
| Tasas oficiales por API | Real, con API | `make tasas` verifica `config/tmc.json` contra la API de la CMF (los 34 períodos coinciden) y la muestra mes a mes junto a las tasas promedio del Banco Central (BDE): consumo total, en cuotas y tarjeta en cuotas y rotativa, en `config/tasas_promedio.json`. El simulador de crédito muestra el promedio de consumo en cuotas junto al máximo legal, como referencia. Son promedios del sistema, no la tasa de cada banco. Claves `CMF_API_KEY` y `BCCH_TOKEN`; la demo no depende de esto |
| ElevenLabs (voz) | Real, opcional | Canal secundario; en la demo, el cobrador es un integrante o un juez |
| Payku | Sandbox | Cuota y suscripción de $9.990 en `des.payku.cl` con tarjeta de prueba. El cobro se crea en la cuenta de Quita |
| Confirmación del pago y de la suscripción en la demo | Simulada | "Simular el pago" y "Simular la inscripción" los marcan pagados sin mover plata; sin el atajo, se confirman consultando a Payku |
| Pago directo al acreedor (split) | No construido | La guardia R08 sí verifica el RUT antes de crear el cobro |
| Envío de la propuesta y llamadas al acreedor | No | La persona envía la propuesta; Quita no llama ni escribe al acreedor. En la voz, el cobrador lo hace una persona |
| Caso de la demo | Simulado | Informes de ejemplo; se dice al empezar |
| Bandeja del estudio | Simulado | 1 caso de la demo y 99 sintéticos generados por API |
| Red de abogados verificados | Simulada | `config/abogados.json`; no hay alianzas firmadas |
| Aceptación del acreedor | Simulada | La propuesta es real; la respuesta del acreedor no |

## Cómo sabemos que funciona

| Qué | Resultado | Cómo reproducirlo |
| --- | --- | --- |
| Tests del backend | 951 tests (`backend/config/metricas_tecnicas.json`), en CI en cada push | `make test` |
| Motor contra verdad conocida | 100 casos sintéticos, 240 deudas: 0 falsas alarmas en 24 deudas limpias y 0 de 22 pagarés a días de prescribir marcados como prescritos. R01, R01b y R02–R06 con 100% de detección y precisión; R09 detecta 25 de 25 con 100% de precisión, con la tasa máxima de cada mes desde enero de 2023 (certificados de la CMF y, para 2023 y febrero de 2025, su API oficial) | `make evaluacion` → `backend/config/evaluacion_motor.json` |
| Escala | 10.000 casos y 24.984 deudas en menos de 1 s, sin red ni LLM: 0 falsas alarmas en 2.982 deudas limpias y precisión de 100% en todas las reglas (R09 detecta 99,9%: las 3 que faltan se pactaron antes de enero de 2023 y el motor se abstiene) | `make escala` → `backend/config/evaluacion_escala.json` |
| Casos límite | Pagaré a 12 meses ±1 día, con demanda notificada, gastos justo en el tope y $1.000 sobre él: 5 de 5 | `make evaluacion` |
| La IA no inventa cifras | 101 casos y 1.199 textos (planes, reclamos, cartas, demandas y alertas): 0 cifras fuera del motor, 0 normas sin respaldo y 0 "prescrita" sin "posiblemente", en la corrida del 6 de diciembre con Mistral y Croma reales | `make auditoria` (usa las claves de `backend/.env`) |

Son datos simulados: miden que el motor aplique bien la ley, no resultados con personas reales. La evaluación no cubre R07, R08 ni R10–R13, que tienen sus propios tests.

## Cómo correrlo

```bash
make setup        # una vez
make api          # API en http://localhost:8000 (modo demo)
make front-next   # en otra terminal: front en http://localhost:3000
make test         # tests del backend
```

`frontend/.env.local` necesita `BACKEND_URL=http://localhost:8000`. Contra el backend desplegado: `make humo URL=https://quita-api-7ier.onrender.com KEY=<API_KEY>` prueba el recorrido completo, y `make reiniciar-demo` deja la demo limpia antes de cada mesa.

La carpeta `diseno/` tiene los prototipos de la primera versión (cuando el producto se llamaba Defensor); el front actual es `frontend/`.

## Arquitectura

![Arquitectura de Quita](diseno/diagrama-arquitectura.png)

```mermaid
flowchart LR
  U[Informe CMF, DICOM, 3 preguntas, mensajes] --> O[Mistral OCR, Voxtral y Firecrawl]
  O --> R[Motor de reglas R01-R13]
  R --> P1[Prevenir: semáforo y plan]
  R --> P2[Alertar a tiempo]
  R --> P3[Detector: chantas, mulas, prompt injection]
  R --> P4[Derivar a un abogado]
  C[Croma: ley y fallos] -.-> P1
  L[Mistral redacta; chequeo e Inkling revisan] -.-> N
  P1 --> N[Repactación: la envía la persona, o voz en el navegador]
  N -->|validar_oferta| R
  N --> G[Guardia de pago R08]
  G --> PK[Payku sandbox: cuota y suscripción]
  P4 --> A[Abogado verificado: bandeja y borrador de demanda]
  R & N & G & PK --> E[Línea de tiempo del caso]
```

## Documentación

- [El embudo: cliente ideal, etapas, datos y precio](docs/embudo.md)
- [Demo y pitch](docs/demo-y-pitch.md), con las respuestas preparadas
- [Arquitectura](docs/arquitectura.md) y [especificación técnica](docs/especificacion-tecnica.md)
- [Decisiones de Renato: API y motor de reglas](docs/decisiones-renato.md) y [decisiones de Camilo: front](docs/decisiones-camilo.md)
- [Validación](docs/validacion.md): entrevistas a un [abogado](docs/transcripciones/abogado-2026-12-05.md) y a una [jueza](docs/transcripciones/jueza-2026-12-05.md)
- [Plantillas de documentos](plantillas/README.md)
- [Tareas del domingo](docs/tareas-domingo.md) y [plan de acción por persona](docs/plan-de-accion.md)
- Contexto anterior al giro al embudo temprano (modelo B2B para estudios, $15.000 por caso): [dossier](docs/dossier.md) y [alianzas](docs/alianzas.md)

## Equipo

Valentin Castro, Renato Lenis, Camilo Bufadel, Andy Villarroel.
