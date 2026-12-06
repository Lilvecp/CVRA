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
- **El motor decide, la IA redacta.** Todo monto, plazo y norma sale del motor de reglas (Python, sin LLM, con tests). Mistral redacta e Inkling revisa: si un texto trae una cifra o una norma que el motor no calculó, no se muestra.
- **Nunca dice "prescrita":** dice "posiblemente prescrita", porque solo un tribunal la declara. Nunca negocia ni reconoce una deuda posiblemente prescrita.
- **Pago seguro:** la cuota se paga por Payku directo al acreedor que aparece en el informe de la CMF (R08). Quita no custodia plata.
- **Sin promesas chantas:** Quita negocia "solo lo que corresponde por ley"; nunca promete borrar deudas ni DICOM.

## Modelo de negocio

Diagnóstico y detector gratis. **Suscripción de $9.990 al mes por Payku** para el plan, las alertas, la negociación y los reclamos. Un solo cobro ilegal detectado suele valer más que la suscripción. Canal siguiente: empleadores y cajas que la pagan por sus trabajadores. Los abogados verificados no pagan por recibir casos, así no hay incentivo a derivar mal. Antes de cobrar, Quita se inscribe en el Registro de Prestadores de Servicios Financieros de la CMF (Ley 21.521, NCG 502). Detalle en [docs/embudo.md](docs/embudo.md).

## Qué es real y qué es simulado

| Parte | Estado | Detalle |
| --- | --- | --- |
| Motor de reglas | Real | R01–R13 como datos (`backend/app/reglas/reglas.yaml`), 717 tests (`make test`) y evaluación con verdad conocida (`make evaluacion`), CI en cada push |
| Evaluación del motor | Real, sin red | `make evaluacion`: 100 casos con verdad conocida, detección y precisión por regla, casos límite y ms por caso (`backend/config/evaluacion_motor.json`) |
| Voz por navegador | Real, en línea | [quita-api-7ier.onrender.com/voz](https://quita-api-7ier.onrender.com/voz), sin número de teléfono |
| Detector | Real, en línea | [quita-api-7ier.onrender.com/detector](https://quita-api-7ier.onrender.com/detector) |
| Mistral OCR, Mistral Large, Croma, Inkling | Real, con API | Requieren claves en `backend/.env`; sin claves, el motor sigue funcionando y los textos quedan fijos |
| ElevenLabs (voz) | Real, opcional | Canal secundario; en la demo, el cobrador es un integrante o un juez |
| Payku | Sandbox | Cuota y suscripción de $9.990 en `des.payku.cl` con tarjeta de prueba |
| Caso de la demo | Simulado | Informes de ejemplo; se dice al empezar |
| Bandeja del estudio | Simulado | 1 caso de la demo y 99 sintéticos generados por API |
| Red de abogados verificados | Simulada | `config/abogados.json`; no hay alianzas firmadas |
| Aceptación del acreedor | Simulada | La propuesta es real; la respuesta del acreedor no |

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
  U[Informe CMF, DICOM, 3 preguntas, mensajes] --> O[Mistral OCR y Firecrawl]
  O --> R[Motor de reglas R01-R13]
  R --> P1[Prevenir: semáforo y plan]
  R --> P2[Alertar a tiempo]
  R --> P3[Detector: chantas, mulas, prompt injection]
  R --> P4[Derivar a un abogado]
  C[Croma: ley y fallos] -.-> P1
  L[Mistral redacta, Inkling revisa] -.-> N
  P1 --> N[Repactación: correo, WhatsApp o voz]
  N -->|validar_oferta| R
  N --> G[Guardia de pago R08]
  G --> PK[Payku: cuota al acreedor y suscripción]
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
