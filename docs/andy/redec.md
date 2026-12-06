# REDEC: el Informe de Deudas nuevo de la CMF y el OCR

Andy (04:45): la CMF cambió el informe de "Conoce tu Deuda" por el del **Registro de Deuda Consolidada (REDEC)**.
Todavía no tenemos un informe real. Esto deja el OCR listo para el formato nuevo sin romper el antiguo, con un PDF
ficticio para probar y los pasos para probar el informe real.

## Qué se sabe del REDEC (fuentes oficiales)

- **Qué es.** Un registro oficial de la CMF que junta en un solo lugar las deudas de cada persona, "incluyendo los
  montos, tipos de crédito, garantías y estados de pago". Lo crea la Ley 21.680 y lo regula la NCG 540
  (14 jul 2025), modificada por la NCG 576 (sep 2026). Las personas lo ven **desde el 1 de abril de 2026** (la
  nota de Andy decía marzo) en "Conoce tu Deuda", con Clave Única, y el portal pide además un código que llega
  por correo. Se actualiza cada semana y a fin de mes, y guarda deudas de hasta 5 años. [1][2][7]
- **Quién informa** (NCG 540, 3.1.1) [2]:
  bancos y cooperativas, compañías de seguros, administradores de mutuos hipotecarios endosables y **emisores
  de tarjetas de crédito no bancarias** (fiscalizados por la CMF); **cajas de compensación** (fiscalizadas por la
  SUSESO); securitizadoras; filiales de bancos y cooperativas; **otras entidades que den crédito en dinero por
  100.000 UF o más, o hagan 1.000 operaciones o más en un año**; y asesores crediticios de la Ley Fintec que lo
  pidan. La norma no nombra a las casas comerciales: sus tarjetas entran como emisores no bancarios, y su crédito
  directo entra solo si pasan el umbral. Prensa (abril 2026): pasan de unas 40 a más de 150 entidades, incluidas
  "mutuarias, automotoras y fintech". [9]
- **Qué datos trae cada operación** (MSI REDEC, archivo RDC01, lo que manda cada acreedor) [3]:
  RUT, tipo de deudor (**directo** o **indirecto**: aval, fiador o codeudor), código de la operación, tipo de
  obligación (Tabla 126), fecha de otorgamiento, carga financiera mensual, fecha de extinción, garantías, monto
  original, **monto actual**, **monto al día**, **monto en mora en 9 tramos**, **mora actual en días**, deuda
  renegociada (sí/no) y deuda acelerada (sí/no).
- **Los 9 tramos de mora** (RDC01, campos 17 a 25) [3]: menos de 30 días · 30 a 59 · 60 a 89 · 90 a 179 ·
  180 días a menos de 1 año · 1 a menos de 2 años · 2 a menos de 3 · 3 a menos de 4 · 4 años o más.
- **Tipo de obligación (Tabla 126)** [5][6]: 01 comerciales · 02 consumo en cuotas · 03 CAE · 04 educacionales con
  garantía CORFO · 05 otros de estudios superiores · 06 créditos para la salud (incluye casas comerciales) ·
  07 tarjetas de crédito · 08 líneas de crédito o sobregiros · 09 otros de consumo · 10 vivienda ·
  11 operaciones financieras · 12 instrumentos de deuda · 13 a 16 subrogados por garantías estatales ·
  31 a 33 leasing (consumo, vivienda, comercial) · 41 a 44 contingentes y cupos disponibles.
- **Montos.** Valor contractual: capital insoluto más reajustes e intereses devengados, **sin intereses penales
  ni gastos de cobranza** (NCG 540, numeral 4) [2]. Sirve para comparar con lo que cobra la empresa de cobranza.
- **Lo que ven terceros con consentimiento** (RDC10): agregado por tipo de obligación y tipo de deudor, **sin
  identificar al acreedor**, y sin las deudas que el acreedor informó como prescritas (desde la fecha de
  prescripción) [3]. La persona, en cambio, ve el detalle de su RUT ("a nivel de registro") [2].
- **Nombres de acreedor.** La CMF puso en consulta (oct 2026) que los reportantes informen sus marcas y nombres
  de fantasía [8]: es posible que hoy el informe muestre solo la razón social (p. ej. la del emisor de la
  tarjeta y no el nombre de la tienda).

**Formato antiguo** (guía de la CMF, 2023) [4][10]: encabezado con nombre, RUT, "Informe emitido el" e
"Información actualizada al"; 1) monto total; 2) estado de atraso en 0 a 29, 30 a 59, 60 a 89 y 90 o más días;
3) composición por deuda directa e indirecta, por institución y tipo de crédito (Vivienda, Comercial, Consumo,
Otro) con "Total del crédito" y los mismos tramos; 4) créditos disponibles; código de verificación y QR.
"Deuda vigente" es la que está al día o con mora de hasta 29 días.

**No encontré un ejemplo público del PDF del REDEC que ve la persona.** Las normas describen los datos, no el
diseño del PDF. No sabemos si muestra los 9 tramos o los agrupa, si trae el RUT del acreedor, los días de mora,
el número de operación o la fecha del impago. Por eso el PDF de prueba es un formato supuesto.

## El PDF ficticio

`backend/fixtures/redec_ejemplo.pdf` (2 páginas, A4 horizontal). Arriba dice que es un ejemplo ficticio y que no
lo emitió la CMF. Lo generé con Chrome headless desde un HTML: persona inventada (Valeria Ignacia Soto Fuentes,
RUT 12.345.678-5, el del caso demo), "Información al 27/11/2026" (un viernes, el corte semanal del REDEC), los
9 tramos del MSI y los acreedores de `fixtures/` con los mismos montos y RUT. Cada deuda cae en el tramo de sus
días reales de mora al 27/11:

| Fila | Tipo de crédito | Monto total | Al día | Mora | Mora real (fixtures) |
| --- | --- | --- | --- | --- | --- |
| Banco Austral S.A. | Consumo en cuotas | $850.000 | - | 1 a 2 años: $850.000 | 470 días |
| Banco Andino S.A. | Consumo en cuotas | $620.000 | - | 1 a 2 años: $620.000 | 556 días |
| Banco Andino S.A. | Línea de crédito | $148.500 | $148.500 | - | (al día: no debe salir) |
| Tienda Rubí S.A. | Tarjeta de crédito | $1.000.000 | - | <30, 30-59, 60-89 y 90-179 | 170 días |
| Caja Los Robles | Consumo en cuotas | $2.300.000 | $2.015.000 | 3 cuotas de $95.000 (<30, 30-59, 60-89) | 87 días |
| Comercial Valle Sur SpA | Otros de consumo | $189.900 | - | 30 a 59 días: $189.900 | 55 días |
| Banco Austral S.A. (indirecta, aval) | Consumo en cuotas | $1.200.000 | $1.200.000 | - | (no debe salir) |

Además tiene una sección de créditos disponibles (cupos) y totales, que tampoco deben salir como deudas. No
lleva la marca `% ejemplo Quita`: va a Mistral de verdad, no al caso simulado del front.

## Qué cambió en el OCR

- `backend/app/ocr/esquema.py`: `_AnotacionInforme` ahora pide `formato` (redec, cmf_antiguo u otro),
  `fecha_informacion` y filas `FilaInforme` con lo impreso: acreedor, RUT, operación, tipo de crédito textual,
  directa o indirecta, monto total, monto al día, `tramos_mora` (encabezado literal + monto), días de mora solo si
  están impresos, y la fecha del impago solo si está impresa. `Deuda` no cambió.
- `backend/app/ocr/mistral_ocr.py`: manda además `document_annotation_prompt` (explica los dos formatos; si
  Mistral lo rechazara, reintenta sin él) y convierte cada fila en `Deuda` **sin LLM** (`normalizar_informe`):
  - `dias_mora`: los días impresos; si no hay, el **límite inferior del tramo más alto con monto**
    (`dias_desde_tramo`: "1 a menos de 2 años" → 365, "90 o más días" → 90, "4to tramo" → 90).
  - `fecha_vencimiento`: la impresa; si no hay, "Información al" menos `dias_mora`. Con el límite inferior la
    fecha queda igual o más reciente que la real, así que nunca adelanta una posible prescripción. Siempre sale
    una fecha ISO válida: `puente.py` de main la necesita (y no usa `dias_mora`).
  - `tipo`: tarjeta → `tarjeta`; consumo o cuotas → `credito_consumo`; línea, vivienda, comercial, leasing,
    estudios o salud → `otro`. El informe no dice si hay pagaré.
  - Se omiten las filas al día, la deuda indirecta y los cupos. `origen` = "cmf". `fuente.confianza` = 0.9 con
    fecha o días impresos y 0.7 con fecha estimada.
  - **Si el monto de la fila no aparece tal cual en el texto del OCR, la fila se omite** (ver la prueba 2).
  - Montos como texto ("$1.000.000", "-"), fechas "27/11/2026", filas sin monto o JSON con basura ya no botan el
    informe completo: se omite la fila mala.
  - `unir_dicom` cruza por RUT si ambos lo traen y si no por nombre sin "S.A.", "SpA" o "Ltda.".
  - `python -m app.ocr.mistral_ocr --crudo informe.pdf` muestra lo que leyó Mistral y cómo quedó.
- Las filas con la forma vieja de `Deuda` siguen dando lo mismo que antes.

## Prueba con Mistral OCR real (6 dic 2026, mistral-ocr-latest)

1. **REDEC ficticio:** leyó las 7 filas (6 directas y 1 indirecta) con acreedor, RUT, operación, tipo, totales y
   tramos correctos. El único detalle: la operación enmascarada de la tarjeta salió "4410-\*\*\*-2290" (en el PDF
   dice "4410-\*\*\*\*-\*\*\*\*-2290"). Detectó `formato: redec` y la fecha 2026-11-27. Quedaron **5 deudas en mora**
   y los acreedores y montos calzan 100% con `fixtures/`:
   Austral 850.000 (365 días), Andino 620.000 (365), Tienda Rubí 1.000.000 (90), Caja Los Robles 2.300.000 (60) y
   Valle Sur 189.900 (30). Quedaron fuera la línea al día, el aval y los cupos. Tardó 5,6 s directo y 7,9 s por
   `POST /api/ocr`. Mistral aceptó `document_annotation_prompt`.
2. **Formato antiguo (folleto de la CMF [4], con el informe de ejemplo como imagen):** el texto OCR no trae la tabla
   y **la anotación inventó 5 deudas** con acreedores y montos que no están en el folleto. Por eso ahora se omite
   la fila cuyo monto no aparece en el texto del OCR. Con eso, el folleto da 0 deudas en vez de deudas falsas.
3. Con las 5 deudas del REDEC, el motor (`diagnosticar`) y `orquestador.analizar` corren sin errores. No se dispara
   ninguna regla: el REDEC no dice si hay pagaré ni quién cobra.

Test sin red: `backend/tests/test_redec.py` (29 casos, con la respuesta de Mistral de la prueba 1).
`cd backend && .venv/bin/python -m pytest -q` → 301 passed, 1 skipped.

## Para Andy: probar tu informe REDEC real (3 pasos)

1. **Descárgalo.** Entra a https://conocetudeuda.cmfchile.cl/ con tu Clave Única (llega un código al correo) y baja
   el PDF del Informe de Deudas. Guárdalo **fuera del repo**, por ejemplo `~/Downloads/redec_andy.pdf`. No lo subas
   a git ni lo compartas en el chat del equipo: trae tu RUT y tus deudas.
2. **Pásalo por el OCR** (con el servidor `dev_andy` corriendo en 127.0.0.1:8000):
   ```bash
   curl -s -F "informe=@$HOME/Downloads/redec_andy.pdf;type=application/pdf" \
     http://127.0.0.1:8000/api/ocr | python3 -m json.tool
   ```
   Para ver además lo que leyó Mistral antes de normalizar:
   `cd backend && .venv/bin/python -m app.ocr.mistral_ocr --crudo ~/Downloads/redec_andy.pdf`
   (imprime tus datos solo en tu terminal; no lo pegues en ningún lado).
3. **Compáralo con el PDF**, fila por fila:
   - `modo` debe ser `"real"`. Salen solo las deudas **directas con mora**: las filas al día, las de aval o
     codeudor y los cupos quedan fuera a propósito.
   - `acreedor` y `monto_capital_clp` deben ser la institución y el monto total de la fila. `rut_acreedor`
     viene vacío si el informe no trae el RUT.
   - `dias_mora` debe ser el inicio del tramo más alto con monto (o los días exactos, si el informe los muestra).
     `fecha_vencimiento` debe ser "Información al" menos esos días.
   - `tipo`: tarjeta → `tarjeta`; consumo → `credito_consumo`; el resto → `otro`.
   - Si falta una deuda o salen 0, mira la salida de `--crudo`. Si la fila está en la anotación, el problema es
     el filtro: el monto no está tal cual en el texto o el encabezado del tramo no se entendió. Si no está, Mistral
     no la leyó.
   - Anota y pásame **solo los textos de los encabezados** (sin montos ni nombres): cómo dice cada tramo, si trae
     el RUT del acreedor, los días de mora, la fecha del impago, el número de operación y cuántas páginas tiene.
     Con eso ajusto `dias_desde_tramo` y agrego el caso a `tests/test_redec.py`.

## Pendientes y riesgos

- El diseño del PDF del REDEC es supuesto: hay que confirmarlo con el informe real de Andy.
- El REDEC no dice si hay pagaré: la deuda de consumo queda `credito_consumo` y la regla de prescripción del pagaré
  (R01, 1 año) no se evalúa. Habría que preguntarle a la persona qué firmó.
- `fecha_vencimiento` es estimada cuando el informe no la trae (confianza 0.7). Antes de ponerla en un escrito
  (demanda de prescripción o reclamo), hay que confirmarla con la persona o con la cobranza.
- La deuda indirecta (aval o codeudor) se omite. Falta mostrarla aparte: puede servir para prevención.
- Una deuda de más de 5 años, o que el acreedor informó como prescrita, puede no aparecer en el REDEC. Que no
  aparezca no significa que se pagó ni que se extinguió: es posible que la sigan cobrando.
- Si el acreedor sale con la razón social del emisor de la tarjeta y sin RUT, el cruce con DICOM por nombre puede
  no reconocerlo (quedaría repetida).
- Comparar el monto del REDEC (sin intereses penales ni gastos de cobranza) con lo que pide la cobranza sería una
  buena señal para R02. No está hecho.

## Fuentes

1. CMF, preguntas frecuentes del REDEC: https://www.cmfchile.cl/portal/principal/623/w4-propertyvalue-49614.html
2. NCG 540, texto con la NCG 576 incorporada: https://www.cmfchile.cl/portal/normativa/624/articles-113514_recurso_1.pdf
3. Manual del Sistema de Información del REDEC (MSI REDEC; RDC01, RDC02, RDC10): https://www.cmfchile.cl/portal/normativa/624/articles-96584_doc_pdf.pdf
   — NCG 576: https://www.cmfchile.cl/normativa/ncg_576_2026.pdf — OFC 1.403: https://www.cmfchile.cl/normativa/ofc_1403_2026.pdf — OFC 1.425: https://www.cmfchile.cl/normativa/ofc_1425_2026.pdf
4. CMF, "Cómo leer el nuevo Informe de Deudas" (formato antiguo, 2023): https://www.cmfchile.cl/educa/621/articles-74626_recurso_1.pdf
5. Tabla 126 del MSI (catálogo de tablas): https://www.cmfchile.cl/portal/normativa/624/articles-29212_doc_pdf.pdf
6. OFC 1.387 (renombra la Tabla 126 a "Tipo de obligación reportable"): https://www.cmfchile.cl/normativa/ofc_1387_2025.pdf
7. ChileAtiende, "Informe de deudas del sistema financiero" (ficha 2614, actualizada el 26 ago 2026): https://www.chileatiende.gob.cl/fichas/2614/1/pdf
8. CMF, consulta pública de ajustes al REDEC (21 oct 2026): https://www.cmfchile.cl/portal/prensa/625/w4-article-114375.html
9. Chócale, "Registro de Deuda Consolidada: qué cambiará al pedir un crédito" (3 abr 2026): https://chocale.cl/2026/04/registro-de-deuda-consolidada-que-cambiara-al-pedir-un-credito/
10. CMF Educa, "¿Qué es el Informe de Deudas?": https://www.cmfchile.cl/educa/621/w3-article-27484.html
11. Mistral, API de OCR (`document_annotation_format` y `document_annotation_prompt`): https://docs.mistral.ai/api/endpoint/ocr
