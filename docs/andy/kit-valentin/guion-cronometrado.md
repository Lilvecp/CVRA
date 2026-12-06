# Guion cronometrado (para ensayar)

Fuente: el pitch de 90 s de `docs/demo-y-pitch.md` (origin/main, revisado el sáb 5 dic 22:15). Las palabras se cuentan **como se dicen**: "$150.000" son 3 palabras ("ciento cincuenta mil"), "57,8%" son 7.

## 1. Cuánto dura hoy

| Bloque | Tiempo que tiene | Palabras dichas | A 150 pal/min | A 165 pal/min | ¿Cabe? |
| --- | --- | --- | --- | --- | --- |
| 1 · Problema | 15 s | 41 | 16,4 s | 14,9 s | Justo, se pasa a ritmo normal |
| 2 · Caso y solución | 10 s | 39 | 15,6 s | 14,2 s | **Se pasa 5 s** |
| 3 · Demo (recorrido de 5 pasos narrado) | 50 s | ~123 | 49 s | 45 s | Cabe solo si no hay pausas para hacer clic |
| 4 · La IA redacta, la ley decide | 10 s | 60 | 24,0 s | 21,8 s | **Se pasa 12 a 14 s** |
| 5 · Cierre | 5 s | 24 | 9,6 s | 8,7 s | **Se pasa 4 s** |
| **Total** | 90 s | ~287 | **~115 s** | **~105 s** | **Se pasa 15 a 25 s** |

La demo no tiene texto escrito en `demo-y-pitch.md` (solo "Los datos de esta demo son simulados."); la conté narrando los 5 pasos del recorrido tal como están descritos.

## 2. Qué corregir

**Bloques que se pasan:** el 2 (La Polar más la solución en 10 s), el 4 (60 palabras en 10 s es imposible) y el 5.

**Jerga o siglas** (la regla del doc es no decir siglas salvo que pregunten):

- "reglas que citan su artículo, **con tests**": "tests" es jerga de programador. Basta "reglas que citan su artículo".
- "**informe CMF**" (en la demo): para el juez es una sigla. Decir "su informe de deudas" (la pantalla ya lo muestra).
- "**fuente oficial**", "cada ley y cada fallo": bien, pero no cabe; pasa a las preguntas ("¿Cómo sé que los fallos no son inventados?").
- "Payku": es una marca, no jerga. Se puede decir.

**Contradicciones con el producto de hoy:**

- Precio $9.990, nombre Quita y modelo B2C: el guion está bien en los tres.
- Demo paso 5: "**te borramos de DICOM** por $150.000" se dice como el aviso falso que Quita marca. Está bien porque es el ejemplo de estafa, pero dicho rápido puede sonar a promesa nuestra. Mejor: "un aviso que **promete** borrarte de DICOM". El ejemplo real del detector dice "¡Te limpiamos DICOM en 48 horas! Solo $150.000".
- Demo paso 2: "la plata que la ley le protege ($945.181)": la cifra sale del motor (`total_protegido_clp`). No leerla en voz alta; se ve en pantalla. Si la demo usa otro caso, el número cambia.
- Demo paso 4: "La propuesta sale **validada por la ley**": mejor "dentro de lo que corresponde por ley" (copy de `docs/marca.md`).
- Bloque 4: "las validamos con un abogado ... y una jueza": se mantiene, es cierto (respuesta "¿Validaron con abogados?").

## 3. Versión ajustada a 85 s

Misma voz y mismo gancho. Lo que sale: La Polar (queda para preguntas), "tests" y "fuente oficial". La primera frase de la demo cubre "datos simulados".

| Tiempo | Lámina | Qué se dice | Palabras | 150 / 165 |
| --- | --- | --- | --- | --- |
| 0:00–0:14 | 2 · Problema | "Uno de cada siete chilenos con deudas destina más de la mitad del sueldo a pagarlas. Y los cobradores ya usan IA: una plataforma habla con ciento cincuenta mil deudores al día. El deudor está solo." | 36 | 14,4 / 13,1 s |
| 0:14–0:21 | 3 y 4 · Solución | "Quita llega antes: lee tu informe de deudas, aplica la ley chilena y negocia por ti." | 16 | 6,4 / 5,8 s |
| 0:21–1:06 | 5 · Demo en vivo | Ver la tabla de la demo, abajo. | 111 | 44,4 / 40,4 s |
| 1:06–1:17 | 6 · La IA redacta, la ley decide | "La IA redacta, la ley decide. Cada monto sale de reglas que citan su artículo, revisadas con un abogado de deudores y una jueza de cobranza laboral." | 27 | 10,8 / 9,8 s |
| 1:17–1:25 | 8 · Cierre (con el QR) | "Diagnóstico gratis; el plan, nueve mil novecientos noventa al mes. Los cobradores ya tienen IA. Ahora los deudores también." | 19 | 7,6 / 6,9 s |
| | | **Total** | **209** | **84 / 76 s** |

A 150 palabras por minuto queda 1 s de aire para los clics (la demo va justa: hablar mientras se hace clic, no después); a 165 quedan 9 s.

### Demo (45 s)

| Paso | Pantalla | Qué se dice | Palabras |
| --- | --- | --- | --- |
| 0 | Inicio | "Los datos son simulados." | 4 |
| 1 | Inicio, 3 preguntas | "Esta persona gana novecientos mil y paga quinientos veinte mil en cuotas. Sube su informe y responde tres preguntas." | 19 |
| 2 | Semáforo | "Rojo: cincuenta y ocho por ciento del sueldo en cuotas. Y un cobro ilegal de setenta y ocho mil pesos." | 20 |
| 3 | Plan | "Su plan, cada opción con su ley: no pagar la deuda posiblemente prescrita, reclamar el exceso y repactar antes de los noventa días." | 23 |
| 4 | Repactación → Payku | "Quita arma la propuesta dentro de lo que corresponde por ley. El acreedor acepta, simulado, y la primera cuota se paga con Payku, directo al acreedor." | 26 |
| 5 | Detector | "Y si te llega un aviso que promete borrarte de DICOM por plata, Quita lo marca como posible estafa." | 19 |

Los montos que se dicen (57,8% redondeado a 58, $78.090 como "setenta y ocho mil") son los que muestra el motor en el caso de la demo. Si el caso cambia, se leen de la pantalla, nunca de memoria.

### Variantes

- **QR en vez del paso 5.** Si el juez escanea el QR de la lámina 8 y prueba el detector con su celular, se salta el paso 5 (ahorra 8 s) y en el cierre se dice: "Prueben el detector con el QR: péguenle cualquier mensaje de cobranza." (+11 palabras, 4 s).
- **Cifra propia.** Cuando el sondeo tenga respuestas (`cifra-propia.py`), cambiar la segunda frase del bloque 1 por: "En nuestro sondeo de hoy, X de cada diez dijo lo mismo." Va con la fuente en la lámina: "Sondeo propio, Hack Infra Futuro, 6 dic 2026, n = N, muestra por conveniencia, no representativa." No se mezcla con el 14,1% de la CMF ni se extrapola a Chile.

## 4. Cómo ensayarlo con cronómetro

1. Tres pasadas seguidas con el cronómetro del celular, una persona marca las vueltas al cambiar de lámina (0:14, 0:21, 1:06, 1:17).
2. Anotar los tiempos en esta tabla. Si una vuelta se pasa 3 s o más, se corta ese bloque, no se habla más rápido.

| Pasada | Problema (14 s) | Solución (7 s) | Demo (45 s) | Ley (11 s) | Cierre (8 s) | Total (85 s) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | | | | | | |
| 2 | | | | | | |
| 3 | | | | | | |

3. Una pasada con la demo fallando a propósito: decir "esto es una grabación" y seguir con `video-respaldo.md`.
