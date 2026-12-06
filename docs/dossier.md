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

**Más contexto (verificado):**

| Dato | Cifra | Fuente |
| --- | --- | --- |
| Reclamos SERNAC 2025 | ~655.000; mercado financiero 18% (≈118.000, cálculo propio) | [Radio U. de Chile, jul 2026](https://radio.uchile.cl/2026/07/28/sernac-logro-mas-de-30-mil-millones-en-compensaciones-para-consumidores-en-2025/) |
| Cobranza con IA del lado acreedor | Toku: 150.000 conversaciones diarias, meta 1 millón (cifras de la empresa) | [descubre.vc, oct 2026](https://www.descubre.vc/noticia/toku-integra-agentes-de-ia-para-alcanzar-un-mill-n-de-interacciones-diarias-2026-10-12) |
| Cortes frenan cobranza | Corte de Santiago ordenó a CMR Falabella detener cobros y gastos de cobranza y bloquear DICOM mientras la deuda está en disputa (Rol 4.882-2026) | [PJUD, jul 2026](https://www.pjud.cl/prensa-y-comunicaciones/noticias-del-poder-judicial/147263) |
| Caso humano | Llamadas casi diarias por un curso de inglés; la Corte ordenó detener el acoso por daño a la salud psíquica | [The Clinic, ago 2025](https://www.theclinic.cl/2025/08/29/corte-ordena-a-empresa-detener-acoso-de-cobranza-clienta-recibio-hostigamiento-diario-y-sufrio-dano-a-su-salud-mental/) |
| Fraude | 41.703 causas en el 3er trimestre 2025 (+64,4%); 1 de cada 4 chilenos perdió plata por estafa digital (TransUnion) | [G5 Noticias, oct 2026](https://g5noticias.cl/2026/10/23/1-de-cada-4-chilenos-ya-sufrio-una-estafa-digital-en-la-mitad-de-los-casos-las-perdidas-superaron-los-13-millones/) |
| Falsos cobradores | Usaban el nombre de Multicob y datos reales de la deuda | [CNN Chile](https://www.cnnchile.com/pais/estafa-masiva-a-traves-de-supuesta-empresa-de-cobranza-denuncian-a-falsos-ejecutivos-que-ofrecian-acuerdos-a-personas-que-tenian-deudas-vigentes/) |
| Estrés financiero laboral | 70% de los trabajadores se estresa por plata y pierde 45 min de jornada (año del estudio no claro) | [Mercer](https://www.mercer.com/es-cl/insights/total-rewards/bienestar-financiero/) |
| Canal B2B2C | Cajas de compensación: 7.298.892 afiliados, 81.900 empresas; no ofrecen asesoría de deudas | [Memoria Cajas de Chile 2024](https://www.cajasdechile.cl/wp-content/uploads/2025/04/Memoria-Cajas-de-Chile-2024.pdf) |
| Regulación en camino | Proyecto de ley sube la multa por llamadas de cobranza a 1.000 UTM | [Min. Economía, ene 2026](https://www.economia.gob.cl/wp-content/uploads/2026/01/presentacion-sobre-proyecto-de-ley-que-prohibe-llamadas-sin-consentimiento-del-consumidor-y-exige-identificacion-de-llamadas-de-cobranza.pdf) |

No conseguimos cifras de SERNAC sobre reclamos de cobranza específicamente (el sitio no abrió): no las inventamos.

**Reglas que el deudor no conoce:**

- Pagaré, letra o cheque protestado prescriben en 1 año (art. 98 Ley 18.092); acción ejecutiva 3 años, ordinaria 5 (art. 2515 CC). La prescripción debe alegarse (art. 2493) y se interrumpe si el deudor reconoce la deuda (art. 2518).
- No se puede informar en DICOM una deuda exigible hace más de 5 años, ni una pagada o extinguida por otro modo legal (art. 18 Ley 19.628). La CMF no informa deudas prescritas.
- Ley 21.320: máximo 1 llamada o visita por semana y 2 gestiones por otros medios (con al menos 2 días entre ellas), nunca en días u horas inhábiles (la [cartilla oficial](https://pac.economia.gob.cl/wp-content/uploads/2025/09/Cartilla-Cobranza-VF.pdf) lo concreta en lunes a sábado de 8 a 20 h, sin feriados); prohibido avisar a terceros o usar documentos que parezcan judiciales. Llamadas y cartas de cobranza no interrumpen la prescripción.
- Gastos de cobranza: 9% hasta 10 UF, 6% de 10 a 50 UF, 3% sobre 50 UF, solo después de 20 días corridos de atraso ([art. 37 Ley 19.496](https://iura.cl/19496/37); la página de CMF Educa aún dice 15 días, texto anterior a la reforma).
- El reglamento de cobranza extrajudicial sigue **pendiente** (consulta pública sep 2025). Quita ya cumple lo que propone el borrador.

## Crítica dura (red-team)

Quita sobrevive con cinco ajustes obligatorios.

| Arista | Veredicto | Ajuste |
| --- | --- | --- |
| Ejercicio ilegal de la abogacía | Riesgo manejable | La [Ley 18.120](https://firmavirtual.legal/wp-content/uploads/2024/08/LEY-18120_18-MAY-1982.pdf) reserva a abogados la comparecencia en tribunales. Nunca escritos judiciales; mandato expreso y revocable; abogado aliado revisa plantillas; no decir "abogado IA" (caso [DoNotPay ante la FTC](https://www.ftc.gov/node/87474)). |
| Prescripción | Rompía el modelo | Pagar o repactar una deuda prescrita es renuncia (art. 2494). Si una deuda está posiblemente prescrita, el agente no negocia, no la reconoce y cobra $0. |
| Superir gratis | Rompía el posicionamiento | Foco en el moroso bajo 80 UF. Sobre 80 UF, Quita arma gratis la solicitud a la Superir. |
| Cobranza ilegal | OK | El detector cita la ley vigente, no el borrador del reglamento de cobranza (no publicado). |
| DICOM y datos | OK | Consentimiento expreso y borrado al cerrar. La Ley 21.719 se postergó al 15 oct 2027 ([Ley 21.855](https://www.diariooficial.interior.gob.cl/publicaciones/2026/11/23/44606/01/2907953.pdf)). |
| Voz IA a nombre de alguien | Riesgo manejable | Se identifica como asistente de IA mandatado y avisa que graba. Todo acuerdo queda por escrito. |
| Payku y custodia de fondos | OK con split | [Marketplace con split](https://docs.payku.com/en/cl/api/marketplace/): el acreedor recibe directo, no custodiamos fondos. |
| Croma | Sirve distinto | [usecroma.com](https://usecroma.com/en): LeyChile, CMF, SII y fallos del PJUD. No busca causas por RUT ni tiene DICOM. Se usa para citar ley y jurisprudencia. |
| "Ya existe" | Parcial | Gratis: REDEC de la CMF, Chile al Día, SERNAC. Del lado acreedor ya cobran con IA [Toku](https://www.df.cl/df-lab/innovacion-y-startups/toku-lanza-agente-de-inteligencia-artificial-para-automatizar-la-cobranza) y [Bulk](https://www.startupresearcher.com/news/chilean-ai-debt-collection-startup-bulk-expands-to-mexico). Quita responde solo al deudor. |

## Competidores

| Actor | País | Qué hace | Precio / plata |
| --- | --- | --- | --- |
| [Bravo (ex Resuelve tu Deuda)](https://latamlist.com/bravo-secures-27m-from-bbva-spark/) | MX, CO, ES, BR | Debt settlement | 15% del ahorro + 0,55% mensual; US$ 27 millones (2024) |
| [Kikoff AI Debt Negotiator](https://blog.kikoff.com/kikoff-launches-ai-powered-debt-negotiator-to-tackle-americas-debt-crisis) | EE.UU. | Agente de voz que negocia | Gratis |
| [Cambio (YC)](https://techcrunch.com/2024/02/13/yc-backed-cambio-puts-ai-bots-on-the-phone-to-negotiate-debt-talk-to-a-banks-customers) | EE.UU. | Bots negociadores; pivoteó a B2B | US$ 3 millones |
| [Destácame](https://www.cnnchile.com/empresas2050/destacame-aplicacion-morosos-deudas-chile/) / Chile al Día | Chile | Ofertas de acreedores | Gratis para el deudor |
| [Abogaley](https://www.emol.com/noticias/Tendencias/2026/08/28/1209855/abogaley-automatiza-derecho-familia-quiebra.html) | Chile | Liquidación con formularios y chat de IA, 12 oficinas | Competidor más cercano con IA; no negocia con el cobrador |
| [ChaoDeudas](https://chocale.cl/2025/12/chaodeudas-la-nueva-plataforma-que-ofrece-descuentos-a-deudores-morosos-y-acceso-a-ofertas-de-refinanciamiento/) (Equifax + Alprestamo) | Chile | Descuentos de acreedores y refinanciamiento | Lado acreedor |
| Abogados de deudas | Chile | Prescripción, quiebras | $250–540 mil ([deudas.cl](https://deudas.cl/la-funcion-de-los-abogados-especialistas-en-deudas/), [JuicioSimple](https://www.juiciosimple.com/prescripcion/)) |

## Qué no somos

No somos debt settlement. Nunca le pedimos al deudor que deje de pagar, no cobramos un porcentaje de lo que ahorra ni cobramos por adelantado por "borrar" deudas: el diagnóstico es gratis y la suscripción es fija ($9.990 al mes). Hacemos cumplir la ley que ya existe.

## Lo que aprendimos de un abogado (5 dic)

Detalle en [transcripciones/abogado-2026-12-05.md](transcripciones/abogado-2026-12-05.md).

- La mayoría de los estudios defiende deudores: el cliente B2B existe.
- La prescripción se alega con demanda judicial. El entregable para el estudio es el **borrador de demanda**, no una carta.
- Redactar ya lo resuelve la IA genérica. El valor está en **detectar en volumen**: qué prescribe, cuándo vence, qué interrupciones hubo.
- Un WhatsApp reconociendo la deuda la interrumpe (confirma R01b).
- El canal telefónico de cobranza pierde fuerza: la voz pasa a ser opcional.
- Los estudios gastan poco en software (referencia: ~US$150 al mes en un LLM genérico). El precio se valida con su civilista.

## Lo que aprendimos de una jueza (5 dic)

Detalle en [transcripciones/jueza-2026-12-05.md](transcripciones/jueza-2026-12-05.md). No usar su nombre ni el juzgado.

- Muchos deudores no se defienden: el plazo para oponer excepciones es corto y, si no tienen domicilio conocido, se los notifica por avisos que nadie ve.
- La prescripción corre desde que la deuda es exigible. Con cláusula de aceleración, basta una cuota impaga para que se haga exigible el total.
- Los intereses sobre la tasa máxima convencional los tiene que alegar la parte: el juez no los ve de oficio. Sube la prioridad de R09.
- Para confiar en una defensa hecha con IA: normativa actualizada y jurisprudencia real. Ya hay abogados sancionados por citar fallos inventados por IA. Por eso en Quita las citas vienen de Croma, no del LLM.
- Las municipalidades cobran patentes con buena parte de la deuda ya prescrita: posible expansión.

## Proceso real de cobranza

| Etapa | Qué pasa | Dónde entra Quita |
| --- | --- | --- |
| 1. Mora temprana | El acreedor (banco, retail, caja) cobra por canales propios. Gastos de cobranza solo desde 20 días de atraso. | R03: gastos cobrados antes de tiempo |
| 2. Cobranza extrajudicial | Una empresa de cobranza llama, escribe y visita. Hoy con IA del lado acreedor (Toku, Bulk). Límites de la Ley 21.320. | R02, R04, R05: tope de gastos, frecuencia y horario; reclamo SERNAC; negociación por voz |
| 3. Castigo y venta de cartera | La deuda impaga se castiga contablemente y a veces se cede a un tercero, que sigue cobrando. *(Plazos por verificar con el mentor y la CMF.)* | R08: verificar que quien cobra es el acreedor o su cesionario |
| 4. Cobranza judicial | Demanda (juicio ejecutivo). Aquí solo actúa un abogado. | Fuera de alcance: se deriva al estudio aliado o a la CAJ |
| 5. Prescripción y DICOM | Pagaré 1 año, ejecutiva 3, ordinaria 5. DICOM no informa tras 5 años. | R01, R06: "posiblemente prescrita", nunca negociar |

## Mapa de actores

| Lado | Quiénes | Qué hacen hoy |
| --- | --- | --- |
| Acreedor | Bancos, retail financiero, cajas | Cobran con equipos propios o externalizan |
| Cobranza | Empresas de cobranza; [Toku](https://www.df.cl/df-lab/innovacion-y-startups/toku-lanza-agente-de-inteligencia-artificial-para-automatizar-la-cobranza) y [Bulk](https://www.startupresearcher.com/news/chilean-ai-debt-collection-startup-bulk-expands-to-mexico) con IA | Automatizan llamadas y mensajes al deudor |
| Defensa del deudor | Estudios de abogados de deudas ([Defensa Deudores](https://defensadeudores.cl), [deudas.cl](https://deudas.cl/la-funcion-de-los-abogados-especialistas-en-deudas/), [JuicioSimple](https://www.juiciosimple.com/prescripcion/)), CAJ, clínicas jurídicas | Revisan a mano el informe, redactan cartas, negocian por teléfono; cobran $250–540 mil por caso |
| Plataformas para el deudor | REDEC de la CMF, Chile al Día, Destácame | Muestran deudas u ofertas del acreedor, no defienden |

**Hueco:** el lado acreedor ya tiene IA; los estudios que defienden deudores siguen trabajando a mano.

## Regulación que nos aplica

- **Mandato:** para negociar en nombre de alguien basta un mandato (art. 2116 CC). La Ley 18.120 solo reserva a abogados la comparecencia judicial.
- **Ley Fintec (21.521):** regula la **asesoría crediticia**, definida como evaluaciones o recomendaciones a terceros sobre capacidad de pago para obtener, modificar o renegociar créditos ([art. 3](https://www.diariooficial.interior.gob.cl/publicaciones/2023/01/04/43442/01/2246446.pdf), [CMF Educa](https://www.cmfchile.cl/educa/621/w3-propertyvalue-48145.html)). **No hay exención para abogados**, y prestarla sin registro es infracción grave. Por eso Quita se posiciona como software de defensa legal (prescripción, cobros ilegales, reclamos) que usa el abogado, y no evalúa capacidad de pago del deudor. Plan: opinión legal y consulta a la CMF antes de lanzar; si vamos directo al deudor, inscripción en el registro (NCG 502).
- **Datos personales:** Ley 19.628 vigente (consentimiento, finalidad). La Ley 21.719 entra en vigor en oct 2027: diseñamos desde ya con consentimiento expreso y borrado al cerrar.
- **Consumidor:** art. 37 Ley 19.496 y Ley 21.320 (cobranza).

## Quién recibe valor

| Actor | Valor que recibe | ¿Paga? |
| --- | --- | --- |
| Deudor | Paga menos, deja de ser hostigado, no reconoce deudas prescritas | No |
| Estudio de abogados de deudores | Atiende 5 a 10 veces más casos con el mismo equipo; cada caso llega con diagnóstico, cartas y llamada hecha | **Sí** |
| Acreedor | Recupera algo de una deuda que no estaba pagando, sin conflicto | No (recibe el pago por Payku) |
| Caja de compensación o empleador | Trabajador menos estresado | No por ahora; canal futuro |
| Payku | Volumen de pagos y split entre acreedor y estudio | Socio de pagos |

## Modelo de precio (reemplazado el 5 dic, 20:26)

**El modelo vigente es la suscripción de $9.990 al mes para la persona: ver [embudo.md](embudo.md).** Lo que sigue era el modelo anterior para estudios y queda como referencia.

### Modelo anterior

**SaaS por caso activo para estudios que defienden deudores: $15.000 al mes por caso** *(inferido, a validar con 2 o 3 estudios)*.

- Un estudio con 100 clientes paga $1,5 millones al mes. Hoy cobra $250–540 mil por caso, así que Quita es menos del 6% de su ingreso por caso.
- El deudor no le paga nada a Quita. Le paga al estudio como hoy, y el acuerdo se paga por Payku con split: acreedor y honorarios del estudio en una sola transacción.
- Costo por caso: Mistral < US$ 0,50, voz ~US$ 3 por llamada. Margen > 80% *(inferido)*.

**Superir:** gratuita, sin abogado; exige al menos 2 deudas vencidas hace más de 90 días que sumen más de 80 UF ([Meganoticias, jul 2026](https://www.meganoticias.cl/dato-util/528353-ley-quiebras-personales-requisitos-renegociar-deudas-superir-31-07-2026.html)). Quita prepara la carpeta, no cobra por el trámite.

**Alianzas:** ver [alianzas.md](alianzas.md). Ninguna está cerrada.

**Por qué B2B primero:** es más fácil venderle a quien ya atiende deudores que convencer a 4 millones de personas una por una. Las cajas de compensación son el canal siguiente.

**Visión *(inferido)*:** registro de conductas de cobranza ilegal por acreedor (útil para reguladores y aseguradoras) y expansión a Perú, Colombia y México con un motor de reglas por país.

**Mercado *(inferido)*:** 1% de los 4 millones de morosos atendidos por estudios, 6 meses promedio por caso, $15.000 al mes: ~$3.600 millones al año.

**Honestidad:** no tenemos alianzas firmadas con estudios ni con cajas. En el pitch se dice "estamos validando", nunca "tenemos un acuerdo".

## No verificado

Texto literal de los arts. 2493, 2494 y 2518 del Código Civil; comisiones actuales de Payku; marketplace activo en sandbox; estado del proyecto de ley de IA.
