# Taller de logo: Quita

Hoja de trabajo para iterar el logo. La marca vigente está en [../marca.md](../marca.md); lo que se decida aquí se pasa allá y a los SVG de esta carpeta.

## Lo que ya tenemos

- **Símbolo Respiro:** tres líneas de aire con remate en curva. Arriba y abajo en tinta, la del medio en acento.
- **Archivos:** [quita-logo.svg](quita-logo.svg) y [quita-icono.svg](quita-icono.svg).
- **Trazos (viewBox 56×56, stroke 6, puntas redondas):**
  - `M6 22 H38 a8 8 0 1 0 -8 -8` (tinta)
  - `M6 34 H48 a8 8 0 1 1 -8 8` (acento)
  - `M6 48 H26` (tinta)
- **Nombre:** Fraunces 600, `letter-spacing: -0.03em`.
- **Colores:** tinta `#0B1020`, acento `#3D5AFE`, fondo `#F4F5FB`, blanco `#FFFFFF`.

## Qué tiene que transmitir

- Alivio: respirar, sacarse un peso de encima.
- La ley de tu lado: serio y confiable, no una app de préstamos.
- Que es del deudor y no del banco: cercano, nada corporativo frío.

## Qué evitar

- Nada que sugiera "borrar" o "eliminar" la deuda: goma, tijera, tachado, papelera (R12).
- Balanzas, mazos y columnas griegas: son el cliché de los estudios de abogados.
- Signos $, monedas y alcancías: nos acercan a una fintech de créditos.
- Degradados morados y brillos.

## Pruebas que tiene que pasar

- [ ] Se lee a 16 px (favicon) y a 1 color.
- [ ] Funciona sobre `#0B1020` (las líneas de tinta pasan a blanco) y sobre `#F4F5FB`.
- [ ] El ícono de app (fondo acento) se reconoce en la pantalla de un celular.
- [ ] Junto a "Quita" en Fraunces, el símbolo no pesa más que la palabra.
- [ ] Se puede dibujar en el aire con un dedo (memorable).

## Ideas para explorar

| # | Idea | Nota |
| --- | --- | --- |
| 1 | Respiro con la línea del medio más larga, como una exhalación | Variación mínima del actual |
| 2 | La "Q" de Quita formada por una línea de aire que se cierra en curva | Monograma; sirve de ícono |
| 3 | Dos líneas que se separan: la deuda que se aliviana | Cuidado: que no se lea como "cortar" |
| 4 | Semáforo abstracto: tres puntos, el de abajo en acento | Conecta con la etapa 1 |
| 5 | Escudo suave hecho de líneas de aire | Defensa sin ser agresivo |

## Prompt base para un generador de imágenes

> Minimal flat vector logo symbol for "Quita", a Chilean app that defends people in debt using the law. Concept: [IDEA]. Three-color palette only: ink #0B1020, electric blue #3D5AFE, white. Geometric, rounded stroke ends, consistent stroke weight, no gradients, no text, no gavel, no scales, no money symbols, centered on #F4F5FB background, works at 16px.

## Notas de la sesión

- **5 dic, 22:45: elegido.** Valentin eligió el logo "quita" con figura en movimiento y flecha (ver [../marca.md](../marca.md#logo)). Archivos: quita-logo.png y quita-logo-blanco.png. Pendiente: una versión de ícono que se lea a 16 px.
- **22:55:** se saca la flecha de abajo (recordaba a Amazon) y el punto de la "i" pasa a azul (elegido por Valentin entre sin flecha y punto azul). Ya está en el repo, en el front y en las 9 láminas del deck de Canva.
