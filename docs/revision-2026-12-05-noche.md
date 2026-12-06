# Revisión de la noche · sáb 5 dic, 23:45

Recorrido completo del front (localhost con las claves reales), lectura de la página oficial de la hackathon e investigación de competencia y normativa. Las tareas que salen de aquí están en [plan-de-accion.md](plan-de-accion.md#tareas-nuevas-revisión-del-sáb-2345) y en [plan/index.html](plan/index.html).

## Cómo nos evalúan (página oficial, hackinfrafuturo.cl)

| Criterio | Peso | Pregunta del jurado |
| --- | --- | --- |
| Impacto | 35% | ¿Cuánto mejoraría la vida de las personas si el proyecto prospera? |
| Creatividad | 25% | ¿Es novedoso, mejor, o una copia de algo que ya existe? |
| Funcionalidad | 25% | ¿El flujo principal funciona de principio a fin, o es solo una presentación? |
| Complejidad técnica | 15% | ¿Capa superficial o un sistema real? |

- **Formato:** torneo por mesas. Pasan 1 o 2 jueces por mesa, y **cada juez nos compara directo contra el equipo siguiente**. Los mejores del ranking pasan a la final en escenario.
- **Horario del domingo:** cierre de entrega a las **13:00**, mesas de **13:45 a 15:45**, finales de **16:15 a 17:00**, deliberación y premiación hasta las 18:00. El plan decía 13:30.
- **Requisito de entrega nuevo:** "Publícalo online", es decir, evidencia pública de lo que construimos en cualquier red social. No lo teníamos anotado.
- **Premios:** USD 2.000 por track y USD 2.000 extra al mejor proyecto global. Además hay premios de sponsors: **"Mejor uso de ElevenLabs"** (3 meses de Scale por integrante), Croma (1.°, 2.° y 3.° lugar) y Firecrawl (ganadores).

## Nuestro track: 03 Fintech y Dinero (Payku)

El track pide "hacer más fácil y seguro mover y entender la plata". De sus seis temas, Quita cubre tres, y el pitch tiene que nombrarlos con esas palabras:

- **Agentes que manejan plata:** "negocian precios". Es la voz que negocia la repactación.
- **Fraude y estafas:** "suplantación, cuentas mula, WhatsApp y prompt injection". Lo cubren la guardia (R08, pago a un RUT que no es el del acreedor), el detector y `detectar_inyeccion`, pero **en la demo no se ve**.
- **Entender tu propia plata:** "deudas". Lo cubren el semáforo y el plan.

## Lo que vio un juez en el recorrido (localhost, caso de ejemplo)

| # | Qué pasa | Por qué importa | Quién |
| --- | --- | --- | --- |
| 1 | **Tres cifras distintas de "plata protegida":** $95.181 en el semáforo, $945.181 en el guion y $928.090 en la cabecera del pago | Contradice "ningún monto lo inventa una IA". El semáforo dice "entre deudas posiblemente prescritas…", pero la API ya no suma lo prescrito (`total_protegido_clp` sin los $850.000, que van en `total_posiblemente_prescrito_clp`) | Camilo, Renato |
| 2 | "Calculando tu semáforo…" tarda **unos 10 s** y `POST /api/plan` se llama dos veces | En 50 s de demo, 10 s de pantalla gris se notan | Andy, Camilo |
| 3 | Con Payku real, la suscripción y la cuota quedan en "Esperando que inscribas tu tarjeta" y **no hay atajo** | En la mesa no hay tiempo para inscribir una tarjeta del sandbox | Camilo, Renato |
| 4 | La propuesta es de **36 cuotas de $5.275** por $189.900, y el mensaje trae el texto "[correo de contacto]" sin completar | Ningún acreedor acepta eso; un juez lo nota | Renato |
| 5 | El pago salta a la vista del estudio (`/casos/…/pago`) en vez de seguir en la de la persona | Rompe el relato "lo que ve la persona" | Camilo |
| 6 | "57.8%" con punto en el texto y "57,8%" en el número grande; el campo de correo tiene una etiqueta vacía | Detalles de terminación | Renato (texto de la API), Camilo |
| 7 | En la URL pública faltan las claves de Inkling y Firecrawl | El revisor y «Pegar link» no funcionan fuera del computador de Andy | Andy, Valentin |

Lo que funciona bien: el inicio en tres preguntas, el semáforo, el plan con su norma en cada opción, "En simple", la propuesta validada, el pago real en el sandbox de Payku con QR, la guardia que bloquea el pago a un RUT que no es el del acreedor, y el detector público (marca como chanta un aviso de "te borramos de DICOM", citando la Ley 19.628).

## Lo que faltaba (agregado el dom 00:15)

Tres partes del embudo que el pitch promete y el producto no tiene. Las tareas están en [plan-de-accion.md](plan-de-accion.md#tareas-nuevas-abogados-alertas-y-prevención-dom-0015):

- **Contactar a un abogado cuando la cosa se complica:** el plan dice "te derivamos", pero no hay pantalla, red ni envío del caso.
- **Alertas:** solo existe el semáforo. Faltan la cuenta regresiva de la demanda notificada (jueza), "no reconozcas esta deuda" (interrupción natural, abogado) y los 90 días de mora.
- **Prevención:** con semáforo verde la persona ve "carga sana" y nada más. Falta el margen y el simulador antes de pedir un crédito.

## Competencia y respuestas para "¿no existe ya?"

- **ChaoDeudas (Equifax y Alprestamo, dic 2025):** es un canal de **los acreedores**. Muestra ofertas de descuento que ponen las mismas instituciones para recuperar créditos. No revisa si la cobranza es legal, no detecta deudas posiblemente prescritas ni cobros sobre el tope, y no negocia por la persona. Quita está del lado del deudor y no le cobra a los acreedores.
- **Destácame y Regalariza:** son de puntaje y de regularizar deudas. Ninguno aplica la ley chilena a cada cobro.
- **Superir (Ley 20.720):** es gratis, pero exige más de 80 UF. Ya está en las respuestas preparadas.

## Normativa nueva que conviene saber

- **REDEC (Registro de Deuda Consolidada de la CMF):** reemplazó al informe que la CMF entregaba hasta marzo de 2026. Se consulta con Clave Única en Conoce tu Deuda y se actualiza cada semana. Para las preguntas sobre el futuro: los asesores crediticios inscritos en la Ley Fintec (NCG 502) **podrían** leerlo con el consentimiento de la persona, sin que suba un PDF. Decirlo como "podría", nunca como un hecho. Andy tiene que probar el OCR con un informe REDEC real de este año.
- **Cifra de morosos:** 4.011.868 personas en el 1.er trimestre de 2026 (USS-Equifax). Sigue siendo la más reciente; el deck está bien.

## Fuentes

- [Hack Infra Futuro 2026](https://hackinfrafuturo.cl/), [programa](https://hackinfrafuturo.cl/programa) y [presentación de apertura](https://hackinfrafuturo.cl/welcome) (rúbrica, premios y tracks)
- [ChaoDeudas en Diario Estrategia](https://www.diarioestrategia.cl/texto-diario/mostrar/5745276/equifax-alprestamo-lanzan-chaodeudas-nueva-plataforma-permite-acceder-descuentos-deuda-morosa-ponerse-dia) y [en Chócale](https://chocale.cl/2025/12/chaodeudas-la-nueva-plataforma-que-ofrece-descuentos-a-deudores-morosos-y-acceso-a-ofertas-de-refinanciamiento/)
- [CMF: norma del sistema de consentimiento del REDEC](https://www.cmfchile.cl/portal/prensa/625/w4-article-113512.html) y [NCG 502 de la Ley Fintec](https://www.cmfchile.cl/portal/prensa/625/w4-article-77135.html)
- [Informe de Deuda Morosa USS-Equifax, 1.er trimestre 2026](https://assets.equifax.com/marketing/chile/assets/informe_deuda_morosa_primer_trimestre_2026.pdf)
