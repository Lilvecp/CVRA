# Quita: spec del rediseño del front

Repo: `/Users/andyvillarroel/infrafuturo/CVRA-main/frontend` (rama local `andy/front-quita`). Esta spec manda sobre el look, el flujo y el copy. El contrato con la API (sección 11) no se toca.

Cómo leerla: la sección 0 tiene decisiones que cambian todo lo demás. Las secciones 4 a 7 son la base (foundation). La sección 8 es pantalla por pantalla. Cada paquete lee 0, 3, 4, 5, 6, 7, 9, 11, 12 y su parte de 8.

---

## 0. Decisiones tomadas (leer primero)

| # | Tema | Decisión | Por qué |
|---|---|---|---|
| D1 | Precio | **$9.990 al mes.** La UI muestra `suscripcion.monto_clp` cuando existe; si no, `PRECIO_SUSCRIPCION` (9990). No se escribe "$4.990" en ninguna parte. | Todo el repo (docs, backend `SUSCRIPCION_MONTO_CLP`, plan Payku `QUITA-MENSUAL`, deck) dice 9.990. "$4.990" no aparece en ningún documento. Si el equipo cambia el precio, se cambia el backend y la constante; el front ya lo refleja. **Avisar al usuario.** |
| D2 | Azul | Un solo azul: **`#0148F6`** (el del logo) para botones, paneles de señal y foco. `#3D5AFE` se retira. | Logo y UI pasan a ser un mismo color. Contraste de `#0148F6` sobre blanco: 6,4:1 (mejor que el 5,1:1 de `#3D5AFE`). Cierra la decisión pendiente de docs/marca.md. |
| D3 | Tema | **Solo claro**, con tokens en variables CSS (el oscuro queda posible después). | Escena física: la demo es en proyector de sala iluminada y la persona lo usa en el celular. Un día antes de la entrega, dos temas duplican la QA. Desviación consciente de la regla "dual mode" de design-taste. |
| D4 | Dependencias | **No se instala nada.** Íconos: se amplía `components/iconos.tsx` (mismo trazo 1.8, 24x24, `currentColor`). | La guía técnica lo prohíbe y 6 agentes en paralelo instalando paquetes chocan. Desviación consciente de "no hand-rolled icons". |
| D5 | Fuentes | Display y cifras: **Overpass** (variable; nace de Highway Gothic, la letra de la señalética vial). Cuerpo e interfaz: **Onest** (se queda). Mono: **Geist Mono** solo para RUT e ids en el estudio. **No se carga Fraunces**: el logo es PNG y no necesita la fuente. | Ver sección 2. Fraunces está vetada como default por design-taste y no aporta si el logo ya es imagen. |
| D6 | 3D | Nada de Three.js. La portada se luce con motion (springs, scroll, contadores) y un semáforo que reacciona en vivo a los números de la persona. | Reglas globales del usuario: 3D solo si encaja. Aquí el wow es un dato real que cambia mientras escribes. Peso y riesgo cero. |
| D7 | Imágenes | Sin fotografía generada ni stock. El visual del hero es un componente real que funciona con los números de la persona. | Monzo descartó dibujos genéricos porque "no eran tus datos". La foto de "persona estresada con celular" es el cliché del rubro, y gastar créditos de generación no está autorizado. |
| D8 | "Plata que la ley te protege" | Se muestra **`total_protegido_clp + total_posiblemente_prescrito_clp`** con "Hasta" delante, y debajo el desglose. | Probado contra la API: `total_protegido_clp` = 95.181 y `total_posiblemente_prescrito_clp` = 850.000; el `resumen` del backend dice "hasta $945.181" y el pitch usa $945.181. Ver `totalProtegido()` en 7. |
| D9 | Flujo de la persona | Pago y cierre de la persona pasan a **`/mi/[id]/pago/[pagoId]`** y **`/mi/[id]/listo`**. Las versiones `/casos/...` quedan para el estudio. `/casos/[id]/suscripcion` redirige a `/mi/[id]/suscripcion`. | La persona nunca debe caer en pantallas del estudio (problema 10 del mapa). Mismos endpoints, cero cambios de allowlist. |
| D10 | Riesgo de demo detectado | `POST /casos/desde-ocr` con el "informe de ejemplo" (PDF falso) **responde 500** hoy, porque la API en :8010 tiene `MISTRAL_API_KEY` en su `.env` e intenta un OCR real del PDF falso (`puente.py: crear_desde_ocr` → `leer_caso`). El backend no se toca. | Comprobado con curl por el proxy. **Avisar al usuario**: para la demo, correr la API sin la clave de Mistral, o subir un informe CMF real. El front debe manejar ese error con copy humano y "Reintentar" (8.2). |

Sustituciones de proceso (para el reporte): las skills piden preguntar al usuario; este agente no tiene canal de preguntas, así que todo se infirió del brief y los docs. `PRODUCT.md` quedó en `/private/tmp/claude-501/s/724575393444/scratchpad/PRODUCT.md` (marcado como inferido). Se corrió `impeccable concept-seed --scope direction --mode persuade` (`seed:f722579a0c269087`); no se sirvió la página de decisión porque nadie puede responderla: se construye la dirección asignada.

---

## 1. Lectura del brief y diales

**Design read (design-taste 0.B):** "Leo esto como: una landing B2C y un recorrido de app fintech-legal para personas endeudadas y ansiosas (y jueces mirando en proyector), con un lenguaje de **señalética vial chilena calmada**, sobre Tailwind 4 + motion 15 + Overpass/Onest, en un solo tema claro."

| Superficie | Modo (impeccable) | VARIANCE | MOTION | DENSITY |
|---|---|---|---|---|
| Portada `/` | Persuade | 7 | 7 | 3 |
| Recorrido de la persona (`/empezar`, `/mi/*`, `/revisar`) | Operate | 4 | 5 | 4 |
| Estudio (`/estudio`, `/casos/*`) | Operate | 3 | 3 | 6 |

Motion 5 en el recorrido porque la demo vive de transiciones continuas y cifras que cuentan; siempre con significado (estado, feedback, revelado en orden) y entre 150 y 360 ms.

---

## 2. Dirección visual: "La ley como señalética"

### 2.1 Derivación (impeccable new-work)

Mecanismo en una frase: Quita lee tus informes, te dice en un color qué tan apretado está tu sueldo y te guía, paso a paso y con la ley citada, hasta un acuerdo y un pago seguro.

Escena real: una persona de noche en la micro o en la cama, mirando el celular con miedo; un juez en una sala con proyector que tiene 50 segundos.

El rut del rubro (lo que no hacemos): hero azul degradado con mockup de celular y tres tarjetas de beneficios; y su opuesto predecible, el manifiesto editorial oscuro con serif.

Siete candidatos del mundo de la audiencia, por resonancia:

1. El informe "Conoce tu Deuda" de la CMF anotado con lápiz pasta azul.
2. El diagrama de línea del Metro de Santiago.
3. El cuaderno cuadriculado de cuentas de la casa.
4. La conversación de WhatsApp (por donde llega la cobranza y sale la propuesta).
5. El timbre y el papel de notaría.
6. **La señalética vial chilena: el semáforo y los letreros de ruta** (paneles de color con filete blanco interior, letra de carretera, flechas). Es la lectura literal del brief (el producto ya dice "semáforo"); se gasta un solo candidato en ella.
7. El Diario Oficial y el texto de la ley.

**Asignado por el seed: candidato 6.** Se construye ese. El candidato 1 queda anotado como alternativa si el usuario pide otra mano.

### 2.2 Retadores del seed y veredictos

| Retador | Fusionado con Quita | Veredicto | Disciplina que se lleva la dirección (raise) |
|---|---|---|---|
| Tablero split-flap de estación | Deudas como filas de un tablero de salidas | Declinado (identificación y calma) | **Raise "celda fija":** los valores cambian dentro de su celda de ancho fijo (cifras tabulares; nada empuja el layout al contar). El análisis actualiza filas fijas, no apila líneas. |
| Cracktro scroller | Cola de trabajo sobre vacío negro | Declinado | **Raise "profundidad, no cajas":** una sola escala de prominencia ordena el plan; el próximo paso va adelante y grande, el resto da un paso atrás en tamaño y contraste. Menos tarjetas, más jerarquía. |
| Piel de cefalópodo | Señales que viajan por la piel | Declinado | **Raise "un solo destello":** el azul a saturación completa aparece en una sola cosa activa por pantalla (el CTA o la estación actual). |
| Sotobosque luminoso | Camino que se ilumina dos pasos adelante | Declinado | **Raise "el camino se ve adelante":** la ruta de pasos muestra el nombre de la siguiente estación, no solo la actual. |
| Lluvia de código | Datos que se ordenan donde miras | Declinado (asusta, se ve hacker) | **Raise "lo crudo se ordena":** en el análisis, cada línea pasa de pendiente a resuelta con su dato real ("Encontramos 5 deudas"). |
| Dechado de bordado | Bandas en orden de dificultad, firmado al pie | Declinado | **Raise "firmado al pie":** el cierre lleva una línea de registro fechada ("Registrado el 06-12-2026 a las 11:42, revisado con la ley"). |

### 2.3 Contrato de dirección (solo para el equipo; no copiar a código, comentarios ni DOM)

- **THESIS.** Quita habla como una buena señal de tránsito: un color, una frase, una flecha. Rechaza el hero degradado con mockup y las tres tarjetas de beneficios.
- **OWN-WORLD.** Fondo gris azulado de marca `#F4F5FB`; paneles de señal en azul `#0148F6` con filete blanco interior; tinta `#0B1020` para texto y para la carcasa del semáforo; lámparas verde, ámbar y roja solo para el nivel de carga; letra de carretera (Overpass 800, apretada) en titulares y cifras; Onest para leer; flechas como única ornamentación.
- **STORY.** La persona entiende en un vistazo cuánto de su sueldo se va en cuotas, cree que la ley está de su lado porque ve la norma citada y el sello, y sigue la flecha: plan, propuesta, pago, listo.
- **FIRST VIEWPORT.** Un gran panel de señal azul ocupa el primer viewport bajo una barra de 64 px. A la izquierda, el titular blanco en dos líneas, la bajada y el formulario real (dos montos y "Ver mi semáforo"). A la derecha, un semáforo de carcasa tinta que se enciende mientras escribes, con el porcentaje que cuenta. La acción está dentro del panel, visible sin scroll.
- **FORM.** Señalética vial chilena (candidato 6 de 7). `seed:f722579a0c269087`.
- **FINISH.** unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

Riesgo honesto: puede leerse como "app de tránsito" si se abusa de lo literal. Por eso no hay asfalto, autos, conos ni texturas viales: solo la gramática gráfica (panel con filete, flecha, lámpara, letra de ruta).

---

## 3. Arquitectura de información y flujo

### 3.1 Rutas finales

| Ruta | Estado | Quién | Paquete | Qué es |
|---|---|---|---|---|
| `/` | se reescribe | Persona | P1 | Portada con el formulario real en el hero |
| `/empezar` | **nueva** | Persona | P1 | Asistente corto: cobradores, informe, análisis narrado |
| `/mi/[id]` | **nueva** | Persona | P2 | Redirige a `/mi/[id]/semaforo` |
| `/mi/[id]/semaforo` | se reescribe | Persona | P2 | Veredicto, carga, plata que la ley protege, próximo paso |
| `/mi/[id]/plan` | se reescribe | Persona | P2 | Próximo paso destacado y el resto ordenado |
| `/mi/[id]/suscripcion` | se reescribe | Persona | P3 | Activar Quita ($9.990/mes), autoconfirmación en demo |
| `/mi/[id]/repactacion` | se reescribe | Persona | P3 | Propuesta revisada con la ley y cómo enviarla |
| `/mi/[id]/llamada` | se reescribe | Persona | P4 | Agente de voz: orbe, transcripción y tablero en vivo |
| `/mi/[id]/pago/[pagoId]` | **nueva** | Persona | P5 | Pago de la 1ª cuota con Payku |
| `/mi/[id]/listo` | **nueva** | Persona | P5 | Cierre: acuerdo, plata protegida, lo que sigue |
| `/revisar` | se reescribe | Persona | P5 | Guardia anti-estafa, con salida al plan |
| `/estudio` | se reestiliza | Estudio | P6 | Panel del estudio |
| `/casos` | se reestiliza | Estudio | P6 | Bandeja |
| `/casos/[id]` | se reestiliza | Estudio | P6 | Detalle del caso (sin tarjeta de suscripción) |
| `/casos/[id]/pago/[pagoId]` | se reestiliza | Estudio | P6 | Pago visto por el estudio |
| `/casos/[id]/cerrado` | se reestiliza | Estudio | P6 | Cierre visto por el estudio |
| `/casos/[id]/suscripcion` | **redirige** | | P3 | `redirect(/mi/[id]/suscripcion)` |
| `/api/backend/[...ruta]` | **intacto** | | nadie | Proxy con allowlist |

Ninguna pantalla nueva llama a un endpoint nuevo. La allowlist no cambia. `app/mi/[id]/layout.tsx` y `app/casos/[id]/layout.tsx` (Suspense) no se tocan.

### 3.2 Camino principal (el único obvio)

```
/  (hero: ingreso + cuotas, semáforo en vivo)
 └─ "Ver mi semáforo" ─► /empezar
       "¿Te llaman cobradores?" ─► "Tu informe" ─► análisis narrado (POST desde-ocr + POST plan)
 └─────────────────────────────────────────────► /mi/X/semaforo
        └─ "Ver mi plan" ─► /mi/X/plan
              └─ Próximo paso "Repactar" ─┬─ suscrita ───────────────► /mi/X/repactacion?deuda&cuota
                                          └─ no suscrita ─► /mi/X/suscripcion?siguiente=… ─(activa)─┘
        /mi/X/repactacion ─┬─ "Que Quita llame por mí" ─► /mi/X/llamada ─(acuerdo)─ "Pagar la 1ª cuota" ─┐
                           └─ "¿Ya aceptó?" ─► confirmar ─► (acuerdo + pago) ──────────────────────────────┤
                                                                                                          ▼
                                                     /mi/X/pago/P ─(pagado)─ "Ver cómo quedaste" ─► /mi/X/listo
                                                                                    └─ "Revisar un mensaje" ─► /revisar
```

Secundario, visible pero callado: "Revisar un mensaje" en la barra y en el cierre; "Para estudios" en la barra (escritorio) y en el pie de la portada.

### 3.3 Barras (dos carcasas)

- **Persona** (todo lo que no empieza por `/estudio` ni `/casos`): barra de 64 px sobre `fondo`, con borde inferior `linea` cuando hay scroll (`useScroll` + `useMotionValueEvent`, no listener de scroll). Izquierda: `LogoQuita` de 28 px de alto, enlaza a `/`. Derecha: "Revisar un mensaje" (en móvil, botón de ícono `IconoMensaje` con `aria-label`), "Para estudios" (solo desde `md:`, color `tenue`) y el chip "Datos simulados". **Sin barra inferior en móvil** (se elimina el `pb-20` del layout).
- **Estudio** (`/estudio`, `/casos*`): barra de 64 px en `panel`. Logo + "para estudios" en `suave`; pestañas "Resumen" (`/estudio`) y "Casos" (`/casos`) con indicador `layoutId="nav-estudio"`; chip "Datos simulados"; enlace "Quita para personas" (`/`).
- La barra lleva `style={{ viewTransitionName: "site-header" }}` para quedar quieta en las transiciones.

### 3.4 Estado en el navegador (sessionStorage, prefijo `quita:`)

| Clave | Quién escribe | Contenido |
|---|---|---|
| `quita:borrador` | portada y `/empezar` (`guardarBorrador`) | `{ ingreso_mensual_clp, cuotas_mensuales_clp, lo_llaman?: boolean, ejemplo?: boolean }`. Nunca en la URL: es su sueldo. |
| `quita:{id}:respuestas` | `/empezar` al crear el caso (`guardarRespuestas`) | igual que hoy |
| `quita:{id}:plan` | `usePlan` y `precargarPlan` | igual que hoy |
| `quita:{id}:propuesta:{deuda}` | repactación | igual que hoy (la lee la llamada) |
| `quita:ultimo` | `marcarCasoReciente(id)` al crear el caso | id del último caso, para "Volver a mi plan" desde `/revisar` |

---

## 4. Sistema visual

### 4.1 Tokens (reemplazan `:root` y `@theme inline` de `app/globals.css`)

```css
:root {
  /* Marca, paleta "Eléctrico" (docs/marca.md). Un solo azul: el del logo (D2). */
  --c-fondo: #f4f5fb;
  --c-panel: #ffffff;
  --c-hundido: #eaecf5;
  --c-hover: #f8f9fd;
  --c-texto: #0b1020;        /* tinta */
  --c-suave: #4e5568;        /* 6,8:1 sobre fondo */
  --c-tenue: #646b7e;        /* 4,85:1 sobre fondo; 5,3:1 sobre blanco */
  --c-linea: #e2e5ef;
  --c-acento: #0148f6;       /* azul Quita: botones, paneles de señal, foco */
  --c-acentohondo: #0035c2;  /* hover y presionado */
  --c-acentosuave: #e6edff;  /* selección, burbuja propia */
  --c-acentotexto: #ffffff;
  --c-tinta: #0b1020;        /* carcasa del semáforo, caja "En simple" */
  --c-lampara: #232b3f;      /* lámpara apagada */
  /* Estados: fijos por marca; en texto, punto o lámpara. Fondos solo en avisos y sellos. */
  --c-defendida: #0a7d55;  --c-defendidabg: #e3f4ec;
  --c-ilegal: #c42b2b;     --c-ilegalbg: #fcebea;
  --c-prescrita: #6a35d4;  --c-prescritabg: #efeafc;
  --c-alerta: #b25a00;     --c-alertabg: #fdf0e1;
  --c-neutro: #3d4a6b;     --c-neutrobg: #e9ecf2;
  /* Lámparas encendidas: solo dentro del semáforo y el medidor */
  --c-luz-verde: #19b26b;
  --c-luz-ambar: #f5a524;
  --c-luz-roja: #e5383b;
}

@theme inline {
  /* todos los --color-* actuales, más: */
  --color-acentohondo: var(--c-acentohondo);
  --color-acentosuave: var(--c-acentosuave);
  --color-tinta: var(--c-tinta);
  --color-lampara: var(--c-lampara);
  --color-luzverde: var(--c-luz-verde);
  --color-luzambar: var(--c-luz-ambar);
  --color-luzroja: var(--c-luz-roja);
  --font-sans: var(--f-cuerpo), system-ui, sans-serif;
  --font-display: var(--f-display), var(--f-cuerpo), system-ui, sans-serif;
  --font-mono: var(--f-mono), ui-monospace, monospace;
  --ease-salida: cubic-bezier(0.16, 1, 0.3, 1);
  --ease-suave: cubic-bezier(0.2, 0.8, 0.2, 1);
  --shadow-panel: 0 1px 2px rgb(11 16 32 / 0.05), 0 1px 1px rgb(11 16 32 / 0.03);
  --shadow-flotante: 0 24px 48px -24px rgb(11 16 32 / 0.28);
  --shadow-senal: 0 20px 40px -20px rgb(1 72 246 / 0.45);
}
```

Hardcodes a eliminar (todos pasan a tokens): `#2f49e0`, `#e0e2e6`, `#0b1020`, `#9fb0ff`, `#dcf8c6`, `#121826`/`#f2f3f5` del QR (usar `#0B1020` sobre `#FFFFFF`), `#2f6bff` del foco.

Fondo del `body`: `background: radial-gradient(1100px 520px at 88% -8%, rgb(1 72 246 / 0.07), transparent 62%) fixed, var(--c-fondo);`. Sin grano, sin glass.

Foco: `:focus-visible { outline: 2px solid var(--c-acento); outline-offset: 2px; }`. Sobre paneles azules, clase `.foco-claro` (`outline-color: #fff`). Selección: `::selection { background: var(--c-acentosuave); }`.

### 4.2 Tipografía

Carga en `app/layout.tsx` con `next/font/google`:

```ts
const display = Overpass({ variable: "--f-display", subsets: ["latin"] });   // variable: sin weight
const cuerpo  = Onest({ variable: "--f-cuerpo", subsets: ["latin"] });       // variable
const mono    = Geist_Mono({ variable: "--f-mono", subsets: ["latin"], weight: ["400", "500"] });
```

Verificar al montar que Overpass tenga cifras tabulares: dos `span.cifra` con "111111" y "888888" deben medir igual. Si no, `.cifra` y `.cifra-hero` usan Onest y Overpass queda solo para titulares.

Escala (rem fijo en el recorrido; fluido solo en el hero):

| Clase | Uso | Valor |
|---|---|---|
| `.titular-hero` | H1 de la portada | Overpass 800, `clamp(2.5rem, 4.6vw, 4.25rem)`, `line-height: 1.02`, `letter-spacing: -0.035em`, máx. 2 líneas en escritorio |
| `.titular` | H1 del recorrido | Overpass 800, 2rem (móvil 1.75rem), `line-height: 1.08`, `-0.03em` |
| `.subtitulo` | H2 | Overpass 700, 1.25rem, `line-height: 1.2`, `-0.02em` |
| cuerpo | texto | Onest 400, 1rem, `line-height: 1.55`, máx. 65ch |
| pequeño | ayudas, notas | Onest 0.875rem, `suave` |
| micro | chips, normas | Onest 500, 0.75rem |
| `.cifra-hero` | montos y % protagonistas | Overpass 800, 4.5rem escritorio / 3.25rem móvil, `-0.045em`, `line-height: 1`, tabular |
| `.cifra` | montos en línea | tabular, `-0.025em` (se mantiene) |

Énfasis dentro de un titular: peso o color del mismo Overpass (p. ej. una palabra en `text-acento`), nunca otra familia ni itálica decorativa. Etiquetas mayúsculas con tracking ancho: como máximo una en toda la portada (recomendado: ninguna).

### 4.3 Espaciado, radios, capas

- Base 4 px. Márgenes de pantalla: 16 px móvil, 24 px tablet, 40 px escritorio. Entre bloques del recorrido: 16 (relacionados) y 32 (secciones). Portada: `py-20 md:py-28` por sección.
- **Regla de formas:** botones, chips y segmentado = píldora. Paneles de señal = 28 px con filete interior de 20 px. Tarjetas y listas = 20 px. Campos = 14 px. Avisos y sellos = 16 px. Nada fuera de esta regla.
- Sombras: tarjetas con `shadow-panel`; paneles de señal con `shadow-senal`; flotantes con `shadow-flotante`. Nunca sombra negra pura.
- z-index: barra 40, flotantes 50, header en view transitions 100. Nada de `z-50` sueltos.

### 4.4 El objeto firma: el panel de señal

`bg-acento text-white rounded-[28px]` con un filete blanco interior: `::after { content:""; position:absolute; inset:8px; border:2px solid rgb(255 255 255 / 0.85); border-radius:20px; pointer-events:none; }`. Lleva una frase corta en Overpass 700/800 y, si lleva a algún lado, una flecha. Se usa solo para: el hero, "Tu próximo paso" (semáforo y plan), las confirmaciones (acuerdo y pago) y el veredicto de la guardia. Tonos: `azul` (por defecto), `tinta`, `roja` (solo "Posible estafa"), `verde` (solo acuerdo o pago confirmados). **Una sola señal por pantalla.**

### 4.5 Íconos

`components/iconos.tsx` se amplía con el mismo estilo (24x24, trazo 1.8, `round`, `currentColor`, `aria-hidden`): `IconoCandado`, `IconoSubir`, `IconoDocumento`, `IconoTelefono`, `IconoMicrofono`, `IconoColgar`, `IconoMensaje`, `IconoCopiar`, `IconoAlerta`, `IconoInfo`, `IconoReloj`, `IconoFlechaDerecha` (flecha de señal, trazo 2.2), `IconoCerrar`. Se mantienen todos los existentes. Prohibidos por marca: goma, tijera, papelera, tachado, balanza, mazo, columnas, moneda, alcancía, signo $ como ícono.

---

## 5. Sistema de motion

### 5.1 Tokens (en `components/movimiento.tsx`)

```ts
export const RESORTE = { type: "spring", stiffness: 520, damping: 40, mass: 0.8 };   // se mantiene
export const SUAVE = { duration: 0.2, ease: [0.2, 0.8, 0.2, 1] };                  // se mantiene (exportar)
export const SALIDA = [0.16, 1, 0.3, 1] as const;                                   // ease de entrada
export const MUELLE = { type: "spring", stiffness: 120, damping: 20 };              // medidor: rebota una vez
export const LAMPARA = { type: "spring", stiffness: 300, damping: 22 };             // encendido de lámparas
export const ESCALON = 0.05;                                                        // 50 ms entre ítems
```

Duraciones: microinteracción 150 a 200 ms; cambio de estado 240 ms; entrada de contenido 360 ms; contadores 900 ms; análisis narrado 3,2 s mínimo.

### 5.2 Transiciones de página (ViewTransition de React 19.3)

- `Transicion` (movimiento.tsx) envuelve el contenido de cada página: `<ViewTransition enter={{ "nav-forward": "nav-forward", "nav-back": "nav-back", default: "none" }} exit={{ "nav-forward": "nav-forward", "nav-back": "nav-back", default: "none" }} default="none">`. `PantallaPersona` ya la trae; la portada y el estudio la usan directo. Guía: `frontend/node_modules/next/dist/docs/app/guides/view-transitions.md`.
- Avanzar: `<Link transitionTypes={["nav-forward"]}>` o `router.push(url, { transitionTypes: ["nav-forward"] })` (también `replace`). Volver: `["nav-back"]`. `Boton` lo hace con la prop `direccion`.
- CSS en globals.css:

```css
::view-transition { pointer-events: none; }
::view-transition-old(.nav-forward) { animation: 160ms var(--ease-suave) both vt-salir-izq; }
::view-transition-new(.nav-forward) { animation: 320ms var(--ease-salida) both vt-entrar-der; }
::view-transition-old(.nav-back)    { animation: 160ms var(--ease-suave) both vt-salir-der; }
::view-transition-new(.nav-back)    { animation: 320ms var(--ease-salida) both vt-entrar-izq; }
@keyframes vt-salir-izq  { to   { opacity: 0; transform: translateX(-24px); } }
@keyframes vt-entrar-der { from { opacity: 0; transform: translateX(24px); } }
@keyframes vt-salir-der  { to   { opacity: 0; transform: translateX(24px); } }
@keyframes vt-entrar-izq { from { opacity: 0; transform: translateX(-24px); } }
::view-transition-group(site-header) { animation: none; z-index: 100; }
::view-transition-old(site-header) { display: none; }
::view-transition-new(site-header) { animation: none; }
@media (prefers-reduced-motion: reduce) {
  ::view-transition-group(*), ::view-transition-old(*), ::view-transition-new(*) { animation: none !important; }
}
```

- Morph compartido (P2): el panel "Tu próximo paso" del semáforo y el del plan llevan `<ViewTransition name="proximo-paso" share="morph" default="none">`. Funciona cuando el plan ya está en caché (caso normal).
- El botón atrás del navegador no anima (limitación conocida, aceptada).

### 5.3 Patrones

- **Entrada escalonada:** `opacity 0→1, y 12→0`, 360 ms `SALIDA`, 50 ms entre ítems. Una sola vez.
- **Revelado en orden emocional** (semáforo): veredicto en palabras (0 ms) → lámpara (120 ms) → % que cuenta y marcador del medidor con `MUELLE` (240 ms) → plata protegida que cuenta (600 ms) → hallazgo destacado (900 ms) → próximo paso (1.100 ms).
- **Contadores (`Cifra`):** `animate(0, valor, { duration: 0.9, ease: SALIDA, onUpdate: v => ref.current.textContent = formato(v) })`; nunca `setState` por frame. Cuentan una vez al montar o al entrar en viewport (`useInView`, `once: true`). Ancho estable con `.cifra` tabular (raise "celda fija").
- **Lámparas:** la anterior se apaga en 160 ms; la nueva enciende con `LAMPARA` (scale 0.9→1, opacidad 0.15→1). En la portada, al montar, una sola prueba de encendido (roja, ámbar, verde, 220 ms cada una) y queda en el nivel calculado o apagada.
- **Sello "Revisada con la ley":** entra una vez con scale 1.06→1 y rotate -2°→0°, 280 ms, como un timbre. Sin brillos.
- **Microinteracciones:** botones `active:scale-[0.98]`; hover solo cambia color (150 ms); filas clicables a `bg-hover`; chevrons rotan 90° al abrir; copiar muestra check 1,6 s.
- **Scroll (solo portada):** `useScroll` + `useTransform`; nunca `window.addEventListener("scroll")`. Solo `transform` y `opacity`.
- **Reduced motion:** `MotionConfig reducedMotion="user"` (ya está) + `useReducedMotion()` en contadores (valor final directo), prueba de lámparas (se salta), línea de ruta (completa), análisis (sin animación, mismo orden, mínimo 1,2 s) y el bloque CSS global existente.
- **Rendimiento:** solo `transform` y `opacity`; el `width` animado de `Progreso` pasa a `scaleX` con `transform-origin: left`. Sin `will-change` permanente. Sin loops infinitos salvo el orbe durante la llamada y el spinner.

---

## 6. Componentes compartidos (foundation)

Regla de compatibilidad: **todos los exports actuales siguen existiendo con las mismas props** (pueden cambiar de look), para que ningún paquete se rompa mientras trabaja. Lo nuevo se agrega.

### 6.1 `components/ui.tsx`

| Export | Props | Notas |
|---|---|---|
| `TONO` | igual | mismos tonos, clases con tokens nuevos |
| `Boton` | actuales + `direccion?: "adelante" \| "atras"`, `tamano?: "md" \| "lg"`, `cargando?: boolean`; `variante` suma `"invertido"` (blanco con texto azul, para paneles azules) | píldora; `md` h-11, `lg` h-14 y 17 px; con `href` + `direccion` pasa `transitionTypes`; `cargando` muestra `Girando`, pone `aria-busy` y deshabilita. Principal `bg-acento hover:bg-acentohondo`. Secundario `bg-panel ring-1 ring-linea hover:bg-hover`. |
| `AccionRedonda`, `Girando`, `Avatar`, `Senal`, `Pagina`, `Tarjeta`, `TituloSeccion`, `Aviso`, `Esqueleto` | igual | reestilizados; `Esqueleto` con shimmer suave (gradiente trasladado, apagado con reduced motion) |
| `Contador` | igual | delega en `Cifra` |
| `ContadorProtegido` | igual | lo usa el estudio vía `CabeceraCaso` |
| `Progreso` | igual | barra con `scaleX` |
| `CabeceraCaso` | igual | id en `num` pequeño |
| `PantallaCargando` | igual | esqueleto de dos columnas |
| `PantallaError` | igual + `accion?: { href: string; texto: string }` | título "No pudimos cargar esto", mensaje vía `mensajeHumano`; acción por defecto "Volver a la bandeja" (`/casos`). Sin "make api". |
| **`Cifra`** (nuevo) | `{ valor: number; formato?: "clp" \| "pct" \| "entero"; className?: string; animar?: boolean }` | cuenta una vez (5.3); `pct` con coma decimal ("57,8%"); `aria-label` con el valor final |
| **`Chip`** (nuevo) | `{ tono?: Tono \| "acento"; children: React.ReactNode; className?: string }` | píldora micro; texto del tono sobre su `bg` |

### 6.2 `components/senal.tsx` (nuevo)

```ts
export type NivelLuz = "verde" | "amarillo" | "rojo";
export function PanelSenal(props: { tono?: "azul" | "tinta" | "roja" | "verde"; as?: "section" | "div" | "article"; className?: string; children: React.ReactNode } & React.HTMLAttributes<HTMLElement>): React.JSX.Element;
export function SenalSemaforo(props: { nivel: NivelLuz | null; orientacion?: "vertical" | "horizontal"; tamano?: "sm" | "md" | "lg"; pruebaEncendido?: boolean; className?: string }): React.JSX.Element;
export function Medidor(props: { pct: number | null; nivel: NivelLuz | null; className?: string }): React.JSX.Element;
export function Sello(props: { children?: React.ReactNode; className?: string }): React.JSX.Element;   // por defecto "Revisada con la ley antes de enviarla"
```

- `SenalSemaforo`: carcasa `bg-tinta` en cápsula, tres lámparas en orden real (roja arriba, ámbar, verde abajo; de izquierda a derecha en horizontal). Apagada `bg-lampara`; encendida con su `--c-luz-*` y un degradado radial interior (claro arriba a la izquierda), sin halo exterior. Lámparas: sm 14 px, md 28 px, lg 64 px. `role="img"` + `aria-label` ("Semáforo en rojo", "Semáforo apagado").
- `Medidor`: pista de 12 px con tres zonas (0 a 30 en `defendidabg`, 30 a 50 en `alertabg`, 50 a 100 en `ilegalbg`); marcador de tinta (barra 4x24 px con etiqueta píldora del % encima). Posición con un contenedor absoluto de ancho completo y `x: \`${Math.min(pct,100)}%\`` animado con `MUELLE` (transform, no `left`). Marcas "0", "30%", "50%", "100%". Si `pct > 100`, el marcador queda en 100 y la etiqueta dice el valor real. Si `pct === null`, sin marcador.
- `Sello`: fila `bg-defendidabg text-defendida rounded-2xl px-3 py-2 font-semibold` con `IconoCheck` y animación de timbre.

### 6.3 `components/quita.tsx` (carcasa de la persona)

```ts
export type PasoRuta = 0 | 1 | 2 | 3 | 4;   // Semáforo, Plan, Acuerdo, Pago, Listo
export const PASOS_RUTA = ["Semáforo", "Plan", "Acuerdo", "Pago", "Listo"] as const;
export function PantallaPersona(props: { paso?: PasoRuta; atras?: string; lateral?: React.ReactNode; children: React.ReactNode; className?: string }): React.JSX.Element;
export function RutaPasos(props: { actual: PasoRuta; orientacion?: "vertical" | "horizontal" }): React.JSX.Element;
export function PersonaCargando(props: { texto: string; forma?: "semaforo" | "lista" | "propuesta" | "pago" }): React.JSX.Element;
export function PersonaError(props: { titulo?: string; mensaje: string; accion?: { href: string; texto: string } }): React.JSX.Element;
export function Norma(props: { norma: string; art: string; claro?: boolean }): React.JSX.Element;   // claro = para paneles azules
// Compatibilidad: Movil, MovilCargando, MovilError siguen exportados con sus props actuales.
```

- `PantallaPersona`: `main` con `Transicion`. Móvil: columna de 560 px máx.; `RutaPasos` horizontal compacta arriba (si hay `paso`); enlace "Volver" con `IconoAtras` (si hay `atras`, con `nav-back`). Escritorio (`lg:`): grilla `[220px_minmax(0,640px)]` centrada, `gap-14`; columna izquierda con `RutaPasos` vertical `sticky top-24` y debajo el slot `lateral`. No pinta H1: cada página pone el suyo con `.titular`.
- `RutaPasos`: `<ol>` con 5 estaciones sobre una línea. Hechas: punto tinta con check. Actual: punto azul con anillo `acentosuave` y nombre en negrita, indicador con `layoutId="ruta-actual"`. Siguiente: nombre visible en `suave` con flecha pequeña (raise "el camino se ve adelante"). Futuras: punto hueco `linea`. En horizontal móvil se ven todos los puntos y dos nombres (actual y siguiente). `aria-label="Paso 2 de 5: Plan"`.
- `PersonaCargando`: esqueletos con la forma final + `role="status"` con el texto.
- `PersonaError`: `Aviso` con título humano y mensaje traducido; botón con `accion` o "Volver al inicio" (`/`).

### 6.4 `components/movimiento.tsx`

Se mantienen `RESORTE`, `Movimiento`, `Segmentado`, `Revelar`, `Cambio`. Se agregan los tokens de 5.1 y:

```ts
export function Transicion(props: { children: React.ReactNode }): React.JSX.Element;
export function Aparecer(props: { children: React.ReactNode; retraso?: number; className?: string; as?: "div" | "li" | "section" | "p" }): React.JSX.Element;
export function Escalonado(props: { children: React.ReactNode; className?: string; as?: "ul" | "ol" | "div"; retrasoBase?: number }): React.JSX.Element;
export function AlEntrar(props: { children: React.ReactNode; className?: string; retraso?: number }): React.JSX.Element;   // whileInView once
```

`Segmentado` se reestiliza (pista `hundido`, pastilla `panel` con `shadow-panel`).

### 6.5 `components/navegacion.tsx`

`Navegacion` (dos carcasas, 3.3); `LogoQuita({ variante?: "color" | "blanco" | "todo-blanco"; className? })` con `next/image` y `preload` (no `priority`); `DatosSimulados()` (chip ámbar "Datos simulados", `title` "Todo lo que ves en esta demo usa datos de ejemplo"). Se elimina `Logo` (Respiro, sin uso) y la barra inferior móvil. Foundation copia `docs/marca/quita-logo-blanco.png` y `docs/marca/quita-logo-todo-blanco.png` a `frontend/public/`.

### 6.6 Otros de foundation

- `app/layout.tsx`: fuentes (4.2), `metadata` igual, `export const viewport = { themeColor: "#F4F5FB" }`, sin `pb-20 md:pb-0`, fallback de la barra de 64 px.
- `app/not-found.tsx` (nuevo): señal azul "Esta página no existe" + "Volver al inicio".

---

## 7. Cambios en `lib/` (foundation)

`lib/api.ts`: **no cambia nada existente.** Se agrega:

```ts
export type Contexto = "informe" | "plan" | "propuesta" | "acuerdo" | "pago" | "suscripcion" | "voz" | "guardia" | "general";
/** Traduce cualquier error a copy humano (9.5). Nunca muestra ids, rutas, inglés ni nombres de reglas. */
export function mensajeHumano(e: unknown, contexto?: Contexto): { titulo: string; motivos: string[] };
```

`lib/quita.ts` (mismos exports, tipos tolerantes, helpers nuevos):

```ts
export type NivelSemaforo = "verde" | "amarillo" | "rojo" | "sin_datos";
export type Accion = "no_pagar_derivar" | "reclamar_exceso" | "repactar" | "revisar_abogado" | "superir" | "pagar_al_dia" | "no_hacer";
// Plan.semaforo.carga_pct: number | null;  Plan.total_posiblemente_prescrito_clp?: number
export interface Borrador { ingreso_mensual_clp: number; cuotas_mensuales_clp: number; lo_llaman?: boolean; ejemplo?: boolean }
export const ACCION: Record<Accion, { etiqueta: string; tono: Tono | "acento"; queHace: string }>;
export function accionDe(a: string): { etiqueta: string; tono: Tono | "acento"; queHace: string };      // nunca undefined
export const SEMAFORO: Record<NivelSemaforo, { etiqueta: string; titular: string; tono: Tono; luz: "verde" | "amarillo" | "rojo" | null }>;
export function semaforoDe(n: string): (typeof SEMAFORO)[NivelSemaforo];                                // nunca undefined
export function totalProtegido(plan: Plan): number;  // total_protegido_clp + (total_posiblemente_prescrito_clp ?? 0); fallbacks actuales si faltan
export function nivelLocal(ingreso: number, cuotas: number): { pct: number; nivel: "verde" | "amarillo" | "rojo" } | null;  // espejo del backend R10: >50 rojo, >=30 amarillo, si no verde; 1 decimal; null si ingreso <= 0
export function proximoPaso(plan: Plan): Opcion | null;   // primera "repactar" con cuota_max_clp; si no hay, la primera opción
export function guardarBorrador(b: Borrador): void; export function leerBorrador(): Borrador | null;
export function precargarPlan(casoId: string): Promise<Plan>;   // misma clave y body que usePlan; usePlan lo reutiliza
export function marcarCasoReciente(id: string): void; export function casoReciente(): string | null;
export function reglaHumana(codigo: string): string;           // 9.4
```

Textos de `ACCION` y `SEMAFORO` en 9.3. `usePlan`, `useVolver`, `guardarRespuestas` no cambian de firma. `lib/caso.ts` no cambia. Lo que lee sessionStorage solo corre en efectos o handlers (nunca en render).

---

## 8. Pantallas

Convenciones: un solo CTA principal azul por pantalla; todo error con `mensajeHumano`; toda cifra desde la API (salvo el cálculo local del hero, rotulado); cero códigos R a la persona.

### 8.1 Portada `/` (P1, Persuade)

Objetivo: que alguien nuevo entienda qué es Quita y empiece en un gesto; que un juez vea el producto funcionando en el primer viewport. `app/page.tsx` es Server Component; las partes interactivas son Client Components en `components/landing/`.

1. **Hero (panel de señal azul, primer viewport).** Contenedor `max-w-[1280px]`; panel `min-h-[min(640px,calc(100dvh-112px))]`; padding superior del hero ≤ 6rem. Grilla interior `lg:grid-cols-[7fr_5fr]`.
   - Izquierda: H1 `.titular-hero` blanco "¿Cuánto de tu sueldo se va en deudas?"; bajada blanca al 85% "Diagnóstico gratis en 1 minuto. La ley, de tu lado."; formulario real con dos placas blancas (`rounded-[14px]`, etiqueta arriba en `suave`: "Ganas al mes" y "Pagas en cuotas al mes"; input Overpass 700 28 px tabular con "$" en `tenue`, `inputMode="numeric"`, formato es-CL al escribir). **Vacías al cargar.**
   - Botón `invertido` `lg` "Ver mi semáforo" con `IconoFlechaDerecha`. Al enviar: `guardarBorrador` y `router.push("/empezar", { transitionTypes: ["nav-forward"] })`. Sin ingreso: error inline bajo el campo "Escribe cuánto ganas al mes."
   - Junto al botón, enlace blanco subrayado "Usar un ejemplo": llena 900.000 y 520.000, marca `ejemplo: true` y muestra un `Chip` "Ejemplo simulado" sobre las placas.
   - Derecha (abajo en móvil): `SenalSemaforo` vertical `lg` con `pruebaEncendido`; bajo ella una placa blanca con `Cifra` `pct` (`.cifra-hero`) y una línea: rojo "Más de la mitad de tu sueldo", ámbar "Entre 30% y 50% de tu sueldo", verde "Menos de 30% de tu sueldo", vacío "Escribe tus números". Se recalcula con `nivelLocal` en cada tecla (**interacción firma**). Nota pequeña: "Cálculo con tus números. El diagnóstico completo sale de tu informe."
   - Móvil: panel a 12 px de los bordes, H1 2.25rem, semáforo horizontal `md` arriba de las placas con el % al lado, botón a todo el ancho.
   - Entrada: panel opacity + scale 0.98→1 (400 ms), H1 sube por líneas (50 ms), luego la prueba de encendido.
2. **Banda de cifras.** Alineada a la izquierda, sin tarjetas: "4.011.868" (`Cifra` al entrar) + "personas están morosas en Chile." (fuente: USS-Equifax, T1 2026) y "14,1%" + "de quienes tienen deudas destina más de la mitad de su ingreso a pagarlas." (fuente: CMF, 2025). Debajo: "Le pasa a millones de personas. Vamos por partes." Fuentes en `tenue` pequeño.
3. **La ruta.** H2 "Cuatro paradas hasta tu acuerdo". Una línea horizontal (vertical en móvil) que se dibuja con el scroll (`scaleX` ligado a `useScroll` del bloque, offset `["start 0.8", "end 0.6"]`) y cuatro estaciones que se encienden al pasar:
   1. "Tu semáforo" / "Sube tu informe de la CMF y responde 3 preguntas. Gratis."
   2. "Tu plan, con la ley citada" / "Qué hacer primero y qué norma te respalda."
   3. "Quita negocia por ti" / "Una propuesta revisada con la ley y, si quieres, una llamada de nuestro agente de voz. $9.990 al mes."
   4. "Pagas directo al acreedor" / "Con Payku, solo al RUT que aparece en tu informe CMF."
4. **"La IA redacta, la ley decide."** Partida: a la izquierda el H2 y tres filas con `IconoEscudo` (sin tarjetas): "Nunca te pedimos reconocer una deuda posiblemente prescrita." / "Solo pagas al acreedor que aparece en tu informe CMF." / "Ninguna cuota pasa de lo que te cabe en el sueldo." A la derecha, una vista previa hecha con componentes reales (no un mockup de divs): bloque de propuesta con `Cifra` $189.900, "36 cuotas de $5.275", `Sello` y `Norma` "Ley 19.496 art. 37", rotulado con `Chip` "Ejemplo simulado".
5. **Banda de tipo grande.** "Quita trabaja **solo para ti**. No vendemos créditos ni cobramos a los acreedores." (`solo para ti` en `text-acento`). Ancho completo, Overpass 800 `clamp(2rem,4vw,3.25rem)`, mismo fondo (theme lock).
6. **Guardia.** Partida invertida respecto de la 4: a la izquierda una burbuja de chat neutra (`hundido`) con "Abogado te borra de DICOM en 48 horas. Paga $150.000 a la cuenta RUT 12.345.678-9" y bajo ella un `Chip` ilegal "Posible estafa"; a la derecha H2 "¿Te prometen borrarte de DICOM por un pago?" + "Eso no existe. Revisa el mensaje con Quita antes de pagar nada." + botón secundario "Revisar un mensaje" (`/revisar`).
7. **Precio.** H2 "El diagnóstico es gratis." + "Para que Quita negocie por ti: $9.990 al mes." + `INCLUYE_SUSCRIPCION` en grilla 2x2 con checks + botón principal "Ver mi semáforo" (mismo texto e intención que el hero): scroll suave al hero y foco en el primer campo.
8. **Pie.** Logo, "Esta demo usa datos simulados.", "Hecho para Hack Infra Futuro 2026.", "Para estudios de abogados" (`/estudio`). Sin alianzas.

Siete familias de layout distintas; ninguna fila de tres tarjetas iguales.

### 8.2 Asistente `/empezar` (P1, Operate)

Objetivo: terminar los datos en 3 toques y mostrar el trabajo mientras se analiza. Una pregunta por pantalla; los pasos cambian con `AnimatePresence mode="wait"` (x 24→0) sin cambiar de URL; el foco va al título de cada paso. Sin `useSearchParams`.

Cabecera propia: "Volver" (paso anterior; en el primero, a `/` con `nav-back`) y tres puntos de progreso con texto accesible "Paso 2 de 3". No usa `RutaPasos` (todavía no hay caso). Columna de 560 px.

- **Paso 0 "Tus números"** (solo si no hay borrador con ingreso): las mismas placas del hero (componente compartido dentro de la carpeta de P1) con "Usar un ejemplo". CTA "Seguir".
- **Paso 1 "¿Te están llamando cobradores?"** Dos opciones grandes (botones de 64 px a todo el ancho): "Sí, me llaman" y "No me llaman". Un toque guarda y avanza. Ayuda: "Si te llaman, revisamos que respeten los horarios y la frecuencia que permite la ley."
- **Paso 2 "Tu informe de deudas".** Zona de carga principal "Informe Conoce tu Deuda de la CMF" (PDF) con `IconoSubir`; elegido muestra nombre y "Cambiar". Desplegable "¿Cómo lo consigo?": "Entra al sitio de la CMF, sección Conoce tu Deuda, con tu Clave Única y descarga el PDF. Es gratis." Desplegable "Agregar más (opcional)": informe DICOM y capturas de cobranza (imágenes, varias). Línea con `IconoCandado`: "Solo usamos lo que subes, para tu diagnóstico. Quita no consulta DICOM por su cuenta." Si `borrador.ejemplo` o si toca "Usar informes de ejemplo" (botón texto): `Chip` "Informes de ejemplo (simulados)" que se puede quitar. CTA "Analizar mis deudas", deshabilitado sin informe ni ejemplo.
- **Paso 3 Análisis narrado.** Cinco filas fijas (raise "celda fija"); cada una pasa de pendiente (círculo vacío, texto `tenue`) a en curso (`Girando`) a lista (check azul, texto tinta):
  1. "Leyendo tu informe de la CMF" (dura lo que tarde `POST /casos/desde-ocr`)
  2. "Encontramos N deudas" (N = `caso.deudas.length` si viene como arreglo; si no, "Ordenamos tus deudas")
  3. "Calculando cuánto de tu sueldo se va en cuotas" (`guardarRespuestas` + `precargarPlan`)
  4. "Revisando cobros contra lo que permite la ley"
  5. "Buscando señales de cobranza abusiva"
  Las filas 4 y 5 se completan con 450 ms de separación al terminar el plan (ese trabajo ya ocurrió en el backend). Mínimo total 3,2 s (1,2 s con reduced motion). Al final: `marcarCasoReciente(id)` y `router.replace("/mi/{id}/semaforo", { transitionTypes: ["nav-forward"] })`.
- **Errores:** 422 → "No encontramos deudas en ese archivo" / "¿Es el informe Conoce tu Deuda de la CMF? Prueba con otro PDF."; 500, 502, 503 o red → "No pudimos leer tu informe ahora" / "Intenta de nuevo en unos segundos." con "Reintentar" (repite sin perder lo elegido) y "Cambiar archivo". La fila que falló se pinta con `IconoAlerta` en `ilegal`.
- **Contrato:** `fetch("/api/backend/casos/desde-ocr", { method: "POST", body: FormData })` igual que hoy (`informe` o el mismo `PDF_EJEMPLO`, `dicom` si hay o si es ejemplo, `capturas`, `nombre` "Demo"); después `guardarRespuestas(caso.id, { ingreso_mensual_clp, cuotas_mensuales_clp, lo_llaman })`.

### 8.3 Semáforo `/mi/[id]/semaforo` (P2)

Objetivo: palabras antes que números; esperanza con cifras; una sola flecha. `PantallaPersona paso={0}` sin `atras` (volver a `/` perdería el estado; la ruta ya ubica a la persona).

1. Fila: `SenalSemaforo` horizontal `md` + H1 `.titular` con `semaforoDe(nivel).titular` ("Estás al límite, pero a tiempo.").
2. `Cifra` `pct` `.cifra-hero` en el color de texto del tono + "de tu sueldo se va en cuotas" + `Medidor`. Debajo, `semaforo.texto` del backend en `suave`.
3. Bloque "La ley te protege": "Hasta" + `Cifra` clp de `totalProtegido(plan)` en `defendida` + desglose en una línea: "$850.000 en una deuda posiblemente prescrita y $95.181 en cobros de más y gastos que puedes evitar" (montos de la API; omitir la parte que sea 0).
4. Hallazgo destacado (si hay `reclamar_exceso`): texto `ilegal` con el título de la opción ("Tienda Rubí: te cobran $78.090 de más") + `Norma`.
5. `PanelSenal` "Tu próximo paso" (`ViewTransition name="proximo-paso"`): etiqueta de acción + acreedor ("Repactar con Comercial Valle Sur SpA") y botón `invertido` "Ver mi plan · 5 acciones" (conteo de `plan.opciones.length`) con `nav-forward`.

Estados: carga `PersonaCargando forma="semaforo"` "Calculando tu semáforo…"; sin respuestas en la sesión → `PersonaError titulo="Nos faltan tus números"` "Para medir tu carga necesitamos tu ingreso y tus cuotas." acción "Volver a empezar" (`/`); `sin_datos` o `carga_pct === null` → sin cifra ni medidor, titular "Nos faltan tus números." y CTA "Completar mis números" (`/empezar`); error de API → `mensajeHumano(e, "plan")`. Lateral en escritorio: "Tus números" con ingreso y cuotas de `respuestas`.

### 8.4 Plan `/mi/[id]/plan` (P2)

Objetivo: qué hacer primero y por qué ley; ninguna opción sin explicación. `PantallaPersona paso={1} atras={"/mi/{id}/semaforo"}`.

1. H1 "Tu plan".
2. "En simple" (si hay `plan.explicacion`): bloque `bg-tinta text-white rounded-[20px] p-5`, rótulo pequeño "En simple" en `acentosuave`, texto 16 px.
3. `PanelSenal` "Tu próximo paso" (mismo `name` del morph): etiqueta de acción, `titulo`, `detalle` en blanco al 85%, "Evitas hasta $17.091" si el ahorro > 0, `Norma claro`. CTA:
   - `repactar` con `cuota_max_clp` y suscrita → `invertido` "Proponer la repactación" → `/mi/{id}/repactacion?deuda=&cuota=`.
   - `repactar` y no suscrita → `invertido` "Que Quita negocie por mí" → `/mi/{id}/suscripcion?siguiente=<repactación codificada>`; debajo, pequeño: "El diagnóstico es gratis. Para negociar: $9.990 al mes." (`PRECIO_SUSCRIPCION`).
   - otra acción → sin botón; muestra `accionDe(accion).queHace`.
4. H2 "Además" y la lista del resto (raise "profundidad": filas dentro de una sola `Tarjeta`, separadas por espacio y una línea fina; sin una tarjeta por ítem). Cada fila: etiqueta de acción en el color del tono (texto, no píldora), título 15 px semibold, ahorro a la derecha en `defendida` si > 0, y un `details` "Qué significa" con `detalle`, `queHace` y las normas. Entrada escalonada.
5. "No hagas esto" (`details` cerrado): `no_hacer` con `IconoAlerta` en `alerta`.
6. Enlace secundario "¿Te llegó un mensaje raro? Revísalo" → `/revisar`.

Estados: carga `forma="lista"` "Armando tu plan…"; sin opciones → "No encontramos cobros fuera de la ley ni deudas por repactar." + `plan.resumen`; errores como en 8.3. `accionDe` evita el crash con `pagar_al_dia` o cualquier acción nueva.

`app/mi/[id]/page.tsx`: Server Component, `export default async function MiCaso({ params }: PageProps<"/mi/[id]">) { const { id } = await params; redirect(\`/mi/${id}/semaforo\`); }`.

### 8.5 Suscripción `/mi/[id]/suscripcion` (P3)

Objetivo: cobrar después del valor, sin cortar el ritmo. `PantallaPersona paso={2} atras={"/mi/{id}/plan"}`.

1. H1 "Para que Quita negocie por ti".
2. Precio: `Cifra` `.cifra-hero` de `suscripcion?.monto_clp ?? PRECIO_SUSCRIPCION` + " al mes". Línea: "El diagnóstico sigue siendo gratis. Solo pagas si quieres que Quita negocie."
3. Línea de valor calculada (solo si el plan en caché tiene un `reclamar_exceso` con ahorro ≥ precio): "Solo el cobro de más que encontramos en Tienda Rubí ($78.090) vale más que 7 meses de Quita." (meses = `Math.floor(ahorro / precio)`). Si no, se omite.
4. Qué incluye: `INCLUYE_SUSCRIPCION` con checks.
5. `TarjetaSuscripcion` (rediseñada; mismas props + opcionales `simulado?: boolean`, `autoContinuar?: boolean`): campo correo con etiqueta arriba; si `caso.simulado`, botón chip "Usar correo de prueba" (llena `demo@quita.cl`); botón "Activar por $9.990 al mes"; junto al botón `IconoCandado` + "Pago seguro con Payku".
   - `pending` real: QR en escritorio y botón "Inscribir mi tarjeta en Payku" (pestaña nueva); "Esperando la confirmación de Payku…" con verificación cada 3 s (igual que hoy).
   - `pending` simulada (`payku_id` empieza por `mock_`): **autoconfirma** a los 900 ms con `simular-confirmacion`, mostrando "Confirmando con Payku (simulado)…". Respaldo manual: "Confirmar suscripción de prueba".
   - `active`: check verde "Quita está activo" y, si hay `continuar` y `autoContinuar`, **avanza solo** a los 1.200 ms (`router.push` con `nav-forward`), con el botón visible igual.
   - Errores: 422 → "Revisa tu correo."; 502 → "Payku no respondió. No se te cobró nada."
   - Se eliminan los pies "Payku sandbox · id" y "Simulada · mock_…".
6. `siguiente` se valida igual que hoy (solo si empieza por `/mi/{id}/`).

`PRECIO_SUSCRIPCION`, `INCLUYE_SUSCRIPCION` y `ListaIncluye` siguen exportados (los usan otros paquetes). `app/casos/[id]/suscripcion/page.tsx` pasa a Server Component con `redirect(\`/mi/${id}/suscripcion\`)`.

### 8.6 Repactación `/mi/[id]/repactacion` (P3)

Objetivo: que la propuesta se vea justa, legal y lista, con un solo camino siguiente. `PantallaPersona paso={2} atras={"/mi/{id}/plan"}`.

1. H1 "Tu propuesta a {acreedor}".
2. `Cifra` `.cifra-hero` de `monto_clp`; "36 cuotas de $5.275 al mes, sin gastos de cobranza" (o "Pago único"); `Sello`; línea "Cabe en tu sueldo: tu cuota máxima es $5.275" (de `cuota`).
3. "El mensaje": burbuja propia `bg-acentosuave rounded-2xl rounded-br-md` con `texto_corto`; secundarios "Copiar" (check 1,6 s) y "Ver documento" (pestaña nueva, mismo href).
4. "¿Cómo la enviamos?": principal `lg` "Que Quita llame por mí" (`/mi/{id}/llamada?deuda=&cuota=`, `nav-forward`) con ayuda "Nuestro agente de voz negocia con tu cuota como tope." Debajo, botón texto "La envío yo por WhatsApp" (copia y muestra "Copiado. Pégalo en el chat con {acreedor}.").
5. `details` "¿{acreedor} ya aceptó?": "En esta demo, la aceptación del acreedor es simulada." + secundario "Sí, registrar el acuerdo y pagar la 1ª cuota" → `POST acuerdos` + `POST pagos` (mismos bodies) → `router.push("/mi/{id}/pago/{pago.id}", nav-forward)`. El `details` cerrado es la fricción a propósito.
6. Errores: 409 al pedir la propuesta → "Esta deuda no se puede repactar ahora" + volver al plan; 422 en acuerdo → "La ley no permite este acuerdo" con `motivos` vía `reglaHumana`; 502 → "Payku no respondió. No se te cobró nada."

Carga: `PersonaCargando forma="propuesta"` "Redactando tu propuesta y revisándola con la ley…". Sin `deuda` en la URL: `PersonaError` "Elige la deuda a repactar desde tu plan" con acción al plan. Se mantiene el `useRef` que evita pedir dos propuestas.

### 8.7 Llamada `/mi/[id]/llamada` (P4)

Objetivo: que se vea, y se pueda auditar, que una IA negocia dentro de límites que no puede pasar. Toda la lógica actual se mantiene (voz real con `@elevenlabs/react`, sondeo de acuerdos cada 2 s, guion simulado, `POST acuerdos`, `POST pagos`, `ConversationProvider`). `PantallaPersona paso={2} atras={"/mi/{id}/repactacion?deuda=&cuota="}`.

1. H1 "Quita negocia por ti" + "Tú miras. Quita habla con {acreedor}."
2. **Orbe** (CSS + motion, sin canvas): esfera azul con anillos; estado escrito con `aria-live`: lista ("Listo para llamar"), conectando ("Conectando…", anillo que gira), escuchando ("Escuchando a {acreedor}", respiración lenta), hablando ("Quita está hablando", escala según volumen), terminada ("Llamada terminada"), error. Con voz real, si `useConversation` expone `getOutputVolume()`/`getInputVolume()` (verificar en los tipos de `node_modules/@elevenlabs/react`), leerlos con `useAnimationFrame` hacia un `MotionValue` (nunca `setState` por frame); si no, pulso fijo mientras `isSpeaking`. En simulación: pulso mientras aparece cada línea de Quita.
3. **Tablero de la llamada** (columna lateral en escritorio vía `lateral`, bajo el orbe en móvil): tres límites fijos con `IconoEscudo`: "Tope de cuota: $5.275 al mes", "Solo se paga al RUT de {acreedor}", "Cada oferta se revisa con la ley antes de aceptarla". Tarjetas que se llenan en vivo en la simulación (derivadas de una etiqueta `evento` en cada línea del guion): "Primera oferta del cobrador: el total más gastos" → "Rechazada"; "Piden pagar a la cuenta de un ejecutivo" → fila roja "Bloqueado: no es el acreedor de tu informe CMF"; "Aceptan 36 cuotas de $5.275" → "Dentro de tu tope". Con voz real solo aparece la del acuerdo.
4. **Transcripción**: burbujas con `Aparecer` (Quita a la derecha en `acento`; cobrador a la izquierda en `hundido`; eventos del sistema como fila roja con `IconoAlerta`). Texto nuevo del evento: "Quita bloqueó un pago a una cuenta personal: no es el acreedor de tu informe CMF." Sin "Guardia R08". La simulación se rotula una vez arriba: "Negociación simulada: en esta demo no hay una llamada real."
5. Acuerdo: `PanelSenal tono="verde"` "Acuerdo revisado con la ley", `Cifra`, "36 cuotas de $5.275 con {acreedor}", botón `invertido` "Pagar la 1ª cuota: $5.275" → `POST pagos` → `/mi/{id}/pago/{pid}` (`nav-forward`). Sin códigos de reglas.
6. Controles: en estado lista, principal `lg` "Iniciar la llamada" (`IconoTelefono`); en curso con voz real, "Colgar" (`IconoColgar`, variante peligro). Nota solo en estado lista: "En la demo, alguien hace de ejecutivo de cobranza y habla por el micrófono de este computador."
7. Errores: micrófono denegado → "Necesitamos tu micrófono para la llamada" / "Actívalo en el navegador y vuelve a intentar."; el resto con `mensajeHumano(e, "voz")`.

### 8.8 Pago `/mi/[id]/pago/[pagoId]` (P5, nueva)

Objetivo: pagar sin sorpresas y saber que va al acreedor real. Replica la lógica de `/casos/[id]/pago/[pagoId]` (useCaso; verificar cada 3 s si `pending` y no `mock_`; `simular-confirmacion`) con la carcasa de la persona. `PantallaPersona paso={3}` sin atrás; lateral con el acuerdo.

1. H1 "Paga tu primera cuota".
2. `Cifra` `.cifra-hero` de `split.total_clp`; "Cuota 1 de 36 a {acreedor}".
3. "A dónde va tu plata" (filas, sin tarjetas por ítem): "{acreedor}" y "RUT {rut_acreedor}, el mismo de tu informe CMF" con check `defendida`; "Quita no toca tu plata: el pago va directo al acreedor." Si `honorarios_estudio_clp > 0`, una fila "Otros cargos" con el monto.
4. CTA:
   - real con `url_pago`: principal `lg` "Pagar $5.275 con Payku" (pestaña nueva) + QR en escritorio (`#0B1020` sobre blanco) "o escanéalo con tu celular" + "Esperando la confirmación de Payku…".
   - simulado: `Chip` "Pago simulado: en esta demo no se mueve plata real." y principal "Confirmar pago de prueba".
   - Junto al CTA: `IconoCandado` "Pago seguro con Payku".
5. `success`: `Cambio` a `PanelSenal tono="verde"` "{acreedor} recibió tu pago" + "Confirmado consultando a Payku." + `invertido` "Ver cómo quedaste" → `/mi/{id}/listo`.
6. `failed`: `Aviso` "El pago no se completó" / "No se te cobró nada." + "Volver a mi propuesta".
7. Bloqueos previos (eventos `guardia_bloqueo` con regla R08): fila roja "Quita bloqueó un pago a una cuenta que no es del acreedor." con la hora. Sin "R08".

### 8.9 Listo `/mi/[id]/listo` (P5, nueva)

Objetivo: que sienta que su situación cambió y sepa qué sigue. `PantallaPersona paso={4}`. Datos: `useCaso` (acuerdo, pago, eventos, `plata_defendida_clp`) y `usePlan` (lo que sigue).

1. `PanelSenal tono="verde"`: "Acuerdo cerrado con {acreedor}." + "Pagaste la cuota 1 de 36. Las siguientes son de $5.275 al mes."
2. "Plata protegida" con `Cifra` `.cifra-hero` `defendida` de `plata_defendida_clp` (con el "+" breve de `ContadorProtegido`).
3. Línea de registro al pie del bloque (raise "firmado al pie"): "Registrado el 06-12-2026 a las 11:42, revisado con la ley." (evento `acuerdo_registrado` o `pago_confirmado`, con `fecha` y `hora`).
4. "Lo que sigue en tu plan": las otras opciones del plan (sin la repactación cerrada), compactas, con etiqueta y ahorro, enlazando a `/mi/{id}/plan`.
5. Principal "Volver a mi plan" (`nav-back`) y secundario "Revisar un mensaje" (`/revisar`).
6. Sin pago confirmado: `PersonaError` "Todavía no hay un pago confirmado" con acción al plan.

Sin confeti. Sin "Deuda pagada".

### 8.10 Guardia `/revisar` (P5)

Objetivo: proteger antes de pagar, con salida clara. `PantallaPersona` sin paso; `atras` = `/mi/{casoReciente()}/plan` si existe (leído en efecto), si no `/`.

1. H1 "¿Te llegó un mensaje de cobranza raro?" + "Pégalo o sube una foto. Te decimos si huele a estafa."
2. `textarea` con etiqueta arriba "El mensaje", **vacío** al cargar; contador de 6.000 caracteres; chip "Probar con un ejemplo" que pega el texto de ejemplo actual. Principal "Revisar". Secundario "Subir una foto" (`IconoSubir`).
3. Resultado (`Revelar`):
   - `posible_chanta`: `PanelSenal tono="roja"` "Posible estafa" (+ `titulo` del backend si viene); alertas con su `texto` (sin `regla`; el `fragmento` citado entre comillas); "Qué hacer" con `consejo`.
   - si no: fila `defendida` "No vimos señales de estafa" + `consejo` + "Igual, nunca pagues a una cuenta que no sea del acreedor de tu informe CMF."
4. Salida: con caso reciente, "Volver a mi plan"; sin caso, "Ver mi semáforo gratis" (`/`).
5. Errores: 503 en foto → "La revisión de fotos no está disponible en esta demo. Pega el texto del mensaje."; 413 → "La foto pesa más de 6 MB."; 429 → "Hiciste muchas revisiones seguidas. Espera un minuto."

### 8.11 Estudio (P6, Operate denso)

Objetivo: tablero pulido para el abogado, separado de la persona, listo si los jueces preguntan por la etapa 3.

- `/estudio`: H1 "Casos del estudio"; banda de tres métricas sin tarjetas (Plata defendida total con `Cifra`; casos con plazo de prescripción en 60 días; cobros ilegales detectados); "Para atender" como lista de colas accionables con conteo y chevron → `/casos?filtro=…`; "Casos recientes" con `ListaCasos`. Acceso "Abrir el caso de ejemplo" → `/casos/cas_01`.
- `/casos`: buscador con etiqueta, `Segmentado` de filtros (scroll horizontal `sin-barra` en móvil), lista; estado vacío con explicación.
- `/casos/[id]`: se mantiene todo el comportamiento (deudas con `layoutId="deuda-activa"`, hallazgos, formulario de acuerdo con condiciones, validar, pago, bloqueos). Cambios: **sin la tarjeta de suscripción** (es de la persona); códigos R como `Chip` pequeño junto a `reglaHumana(code)`; "Validar sin registrar", "Probar con {acreedor}" y "Probar: pagar a una cuenta personal" se agrupan en un `details` "Pruebas de la demo" al final de la columna de acción, cada uno con una línea de qué demuestra ("Muestra el bloqueo al intentar acordar una deuda posiblemente prescrita", "Muestra el bloqueo de un pago a una cuenta que no es del acreedor"). "99 simulados" pasa a un panel igual en `/estudio` y `/casos`: "Generar 99 casos de prueba".
- `/casos/[id]/pago/[pagoId]` y `/casos/[id]/cerrado`: mismo contenido, tokens nuevos, `atras` fijo a `/casos/{id}` (sin `useVolver`); historial con `describir()` en castellano y reglas traducidas con `reglaHumana` (incluye `carta_generada` → "Documento generado").
- En el estudio se puede decir "Plata defendida".

---

## 9. Guía de copy

### 9.1 Tono

Español de Chile, de tú, claro, calmado y firme. Frases cortas. Sin culpa ("Le pasa a millones de personas"). Sin humor ácido. Sin jerga en pantallas de la persona: nada de OCR, R07, sandbox, mock, API, token, webhook. Sin género para la persona: nada de "apretada" o "endeudado"; usar "tu carga", "tu sueldo", "estás al límite".

### 9.2 R12 y palabras

| Nunca | En su lugar |
|---|---|
| te quitamos la deuda, eliminamos tus deudas, borramos tu DICOM, limpiamos tu historial | negociamos una rebaja, repactamos, solo lo que corresponde por ley |
| prescrita (sola) | posiblemente prescrita |
| deuda pagada (si solo va la 1ª cuota) | acuerdo cerrado, pagaste la cuota 1 de 36 |
| Superir (sola) | renegociación en la Superintendencia de Insolvencia (Superir) |
| garantizado, seguro que ganas | lo que corresponde por ley, revisada con la ley |
| Plata defendida (en la persona) | plata protegida |

"Borrarte de DICOM" solo aparece citando la promesa de un estafador.

Puntuación: **cero guiones largos (—) y cero guiones medios (–)** en la UI. Usar punto, coma, dos puntos o paréntesis. Punto medio (·) máximo uno por línea. Comillas tipográficas en citas. Montos con `clp()` ("$189.900"), porcentajes con coma ("57,8%"), fechas "06-12-2026".

### 9.3 Textos de `lib/quita.ts`

`ACCION`:

| accion | etiqueta | tono | queHace |
|---|---|---|---|
| no_pagar_derivar | No pagues todavía | prescrita | Te conectamos con un abogado verificado, con el borrador de la demanda listo. No reconozcas esta deuda por escrito. |
| reclamar_exceso | Reclamar el cobro de más | ilegal | Reclamamos el exceso con el cálculo de la ley. Si no lo corrigen, va al SERNAC. |
| repactar | Repactar | acento | Proponemos cuotas que te caben en el sueldo, sin gastos de cobranza, y podemos negociar por ti. |
| revisar_abogado | Revisión con abogado | alerta | Un abogado verificado revisa si el plazo volvió a correr. No pagues ni negocies todavía. |
| superir | Renegociación en la Superir | neutro | La Superintendencia de Insolvencia puede citar a todos tus acreedores a un acuerdo conjunto, gratis. |
| pagar_al_dia | Sigue al día | defendida | Mantén tus pagos y revisa tu informe cada mes. |
| no_hacer | No hagas esto | neutro | (vacío) |

`SEMAFORO`:

| nivel | etiqueta | titular | tono | luz |
|---|---|---|---|---|
| rojo | Al límite | Estás al límite, pero a tiempo. | ilegal | rojo |
| amarillo | Justo | Vas justo. Mejor actuar ahora. | alerta | amarillo |
| verde | Sana | Tu carga está sana. | defendida | verde |
| sin_datos | Sin datos | Nos faltan tus números. | neutro | null |

### 9.4 `reglaHumana`

R01 "Posible prescripción del pagaré"; R01b "El plazo de prescripción pudo interrumpirse"; R02 "Gastos de cobranza sobre el tope legal"; R03 "Gastos cobrados antes de los 20 días de atraso"; R04 "Llamadas de cobranza sobre lo permitido"; R05 "Cobranza fuera del horario permitido"; R06 "Prescripción según el Código Civil"; R07 "Revisada con la ley antes de cerrar el acuerdo"; R08 "Pago solo al acreedor del informe CMF"; R09 "Interés sobre la tasa máxima"; R10 "Carga de cuotas sobre tu sueldo"; R11 "Cuota dentro de lo que te cabe"; R12 "Promesas que la ley no permite". Desconocido: "Regla de protección".

### 9.5 `mensajeHumano`

Título = qué pasó, en una línea. Motivo = qué hacer. Nunca el `detail` crudo si trae rutas, ids, "Error 500" o inglés.

| Caso | Título | Motivo |
|---|---|---|
| 503 o red | Quita no está respondiendo | Intenta de nuevo en unos segundos. |
| 502 (pago o suscripción) | Payku no respondió | No se te cobró nada. Intenta otra vez. |
| 422 con `validacion.motivos` | La ley no permite esto | cada motivo, traducido con `reglaHumana` si trae código |
| 422 en informe | No encontramos deudas en ese archivo | ¿Es el informe Conoce tu Deuda de la CMF? |
| 409 en propuesta | Esta deuda no se puede repactar ahora | Vuelve a tu plan para ver otras opciones. |
| 429 | Hiciste muchas solicitudes seguidas | Espera un minuto y vuelve a intentar. |
| otro | No pudimos completar esto | Intenta de nuevo. Si sigue pasando, vuelve al inicio. |

### 9.6 CTAs (un verbo, la acción que viene)

Ver mi semáforo · Seguir · Analizar mis deudas · Ver mi plan · Que Quita negocie por mí · Proponer la repactación · Activar por $9.990 al mes · Que Quita llame por mí · Iniciar la llamada · Pagar la 1ª cuota: $5.275 · Pagar $5.275 con Payku · Confirmar pago de prueba · Ver cómo quedaste · Volver a mi plan · Revisar · Revisar un mensaje. Ningún CTA se parte en dos líneas en escritorio. (Los montos de los CTA salen de la API.)

---

## 10. Guion de la demo (≈50 s, caso creado desde la portada)

Pre-requisito (D10): la API corre sin `MISTRAL_API_KEY` para que los informes de ejemplo funcionen. Navegador a 1440x900 en el proyector; chip "Datos simulados" visible todo el tiempo.

| t | Pantalla | Gesto | Lo que ven |
|---|---|---|---|
| 0:25 | `/` | "Los datos de esta demo son simulados." Toca "Usar un ejemplo". | Las placas se llenan con $900.000 y $520.000; el semáforo del hero se enciende en rojo y el % cuenta hasta 57,8%. |
| 0:28 | `/` → `/empezar` | "Ver mi semáforo" | Deslizamiento a la pregunta de cobradores. |
| 0:30 | `/empezar` | "Sí, me llaman" | "Tu informe" con el chip "Informes de ejemplo (simulados)". |
| 0:31 | `/empezar` | "Analizar mis deudas" | Análisis narrado, ≈3,5 s: leyendo, 5 deudas, calculando, revisando cobros, cobranza abusiva. |
| 0:35 | `/mi/X/semaforo` | (mira) | "Estás al límite, pero a tiempo." 57,8% y el marcador en rojo; "Hasta $945.181 que la ley te protege"; "Tienda Rubí: te cobran $78.090 de más · Ley 19.496 art. 37"; señal "Tu próximo paso". |
| 0:45 | `/mi/X/plan` | "Ver mi plan · 5 acciones" | La señal se transforma en la del plan: repactar con Comercial Valle Sur antes de los 90 días (llevas 63). Abajo: "No pagues todavía" Banco Austral $850.000, posiblemente prescrita; reclamo a Tienda Rubí. |
| 0:52 | `/mi/X/suscripcion` | "Que Quita negocie por mí" → "Usar correo de prueba" → "Activar por $9.990 al mes" | Se confirma sola (simulado) y avanza. |
| 0:57 | `/mi/X/repactacion` | (mira) | $189.900, 36 cuotas de $5.275, sello "Revisada con la ley antes de enviarla". |
| 1:00 | `/mi/X/repactacion` | "¿Comercial Valle Sur ya aceptó?" → "Sí, registrar el acuerdo y pagar la 1ª cuota" | Pasa a pago. |
| 1:04 | `/mi/X/pago/P` | "Confirmar pago de prueba" | "Comercial Valle Sur recibió tu pago". |
| 1:07 | `/mi/X/listo` | "Ver cómo quedaste" | "Acuerdo cerrado con Comercial Valle Sur." Plata protegida que cuenta; línea de registro fechada. |
| 1:10 | `/revisar` | "Revisar un mensaje" → "Probar con un ejemplo" → "Revisar" | Señal roja "Posible estafa" y qué hacer. |
| 1:15 | fin | | |

Para preguntas: la llamada (desde la propuesta, "Que Quita llame por mí") y el estudio ("Para estudios" en la barra).

---

## 11. Contrato con la API (no romper)

- `lib/api.ts`: `api`, `ErrorApi`, `clp`, `fecha`, `hora`, `TIPO_DEUDA`, `SALIDA`, `ESTADO_CASO` y todos los tipos quedan igual. Solo se agrega `mensajeHumano`.
- Proxy `app/api/backend/[...ruta]/route.ts`: intacto. Ninguna pantalla llama a una ruta fuera de la allowlist.
- Cuerpos idénticos a los de hoy: `desde-ocr` multipart (`informe` o el PDF de ejemplo, `dicom`, `capturas`, `nombre`); `POST /plan` `{caso_id, ingreso_mensual_clp, cuotas_mensuales_clp, lo_llaman, explicar: true}`; `propuesta-repactacion` `{deuda_id, cuota_max_clp}`; acuerdos `{deuda_id, monto_clp, cuotas}` (el estudio puede mandar `condiciones`); pagos `{acuerdo_id, beneficiario_rut: deuda.rut_acreedor}` (salvo la prueba de estafa del estudio); suscripción `{email}`; guardia `{texto}` o multipart `foto`; `voz/sesion-web?caso_id&cuota_max_clp`.
- Sondeos: pago y suscripción cada 3 s solo si `pending` y no `mock_`; llamada cada 2 s con voz real.
- Claves de sessionStorage existentes intactas (3.4).
- Hooks de URL (`useParams`, `useSearchParams`, `usePathname`) solo bajo Suspense (los layouts de `/mi/[id]` y `/casos/[id]` y el Suspense de la barra ya lo dan; en `/`, `/empezar` y `/revisar` no usar `useSearchParams`).
- Nada de `Date.now()`/`Math.random()` en render; nada de `export const dynamic`/`revalidate`; `params` es Promise en Server Components.

---

## 12. Pre-flight (cada paquete, antes de entregar)

1. Leer `/Users/andyvillarroel/.claude/skills/impeccable/reference/craft-floor.md` antes de editar UI.
2. Cero "—" y cero "–" en textos visibles: `grep -n "—\|–" <tus archivos>` sin resultados en strings de UI.
3. Cero códigos R, "mock", "sandbox", "API", "OCR" en pantallas de la persona.
4. Un CTA principal azul por pantalla; ningún CTA en dos líneas a 1440 px.
5. Contraste AA (texto `tenue` solo sobre `panel` o `fondo`).
6. Estados: carga (esqueleto con forma), vacío, error, éxito.
7. Reduced motion probado (DevTools: Emulate CSS prefers-reduced-motion).
8. Revisado en `http://localhost:3010` a 390 px y a 1440 px.
9. `cd /Users/andyvillarroel/infrafuturo/CVRA-main/frontend && npx tsc --noEmit && npx eslint <tus archivos>`. **No correr `next build`** (lo corre el orquestador al final para que los agentes no se pisen en `.next`). Si `tsc` falla en archivos de otro paquete, no los toques: repórtalo.
10. No tocar archivos de foundation ni de otro paquete. Si falta algo, créalo en un archivo propio de tu carpeta y anótalo en tu reporte.
11. No hacer git commit, push, merge ni checkout.

Datos para probar sin la portada: usar `cas_01` y pegar en la consola del navegador
`sessionStorage.setItem("quita:cas_01:respuestas", JSON.stringify({ ingreso_mensual_clp: 900000, cuotas_mensuales_clp: 520000, lo_llaman: true }))`.
Ojo: `cas_01` no tiene opción "repactar". El camino de repactación necesita un caso creado con `desde-ocr` (que hoy da 500 si la API tiene clave de Mistral, ver D10).
