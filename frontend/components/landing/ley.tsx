"use client";

/**
 * "Por qué la ley va primero" (hoja técnica; referencia: "Why across-the-stack optimization matters" de wafer.ai).
 * A la izquierda el titular y, abajo, tres pasos en acordeón con filetes. Avanzan solos con una barra fina en tinta;
 * la barra se detiene (sin perder lo avanzado) al pasar el mouse, al enfocar con teclado o si la sección no se ve.
 * A la derecha, una tarjeta blanca cuadrada con un dibujo de líneas que cambia con cada paso:
 *   0 encuentra lo que te cobran de más   una lente (la ley) gira sobre el eje de tu deuda; sobre la línea de la tasa
 *                                         máxima quedan marcados dos cobros (punto rojo chico y su chip)
 *   1 arma caminos posibles               propuestas que salen desde tu deuda en un plano cuota al mes / costo total
 *   2 solo sale la que cumple             tope del 30% del sueldo y tasa máxima: lo de afuera se tacha, sale la verde
 * El dibujo es decorativo (aria-hidden); la tarjeta es el tabpanel y lleva una descripción para lectores de pantalla.
 */
import { AnimatePresence, animate, motion, useInView, useMotionValue, type AnimationPlaybackControls } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Hoja } from "@/components/landing/oscuro";
import { SALIDA } from "@/components/movimiento";
import { useReducirMovimiento } from "@/components/landing/reducir";

const PASOS = [
  {
    titulo: "Encuentra lo que te cobran de más",
    texto: "Quita revisa cada deuda contra la tasa máxima convencional, la prescripción y los gastos de cobranza permitidos.",
    dibujo: "Una lente pasa sobre tu deuda y marca dos cobros por encima de la tasa máxima: $1.623.742 y $832.141.",
  },
  {
    titulo: "Arma caminos posibles",
    texto: "Repactar, reclamar, dejar prescribir, derivar a un abogado: el motor prueba varias propuestas con tus números.",
    dibujo: "Seis propuestas salen desde tu deuda, cada una con su cuota al mes y su costo total.",
  },
  {
    titulo: "Solo sale la que cumple",
    texto: "Ninguna cuota pasa de lo que te cabe en el sueldo ni reconoce una deuda prescrita. La IA redacta; la ley decide.",
    dibujo: "Las propuestas que pasan el tope del 30% del sueldo o la tasa máxima quedan tachadas. Se envía la única que cumple las dos.",
  },
];
/** Segundos por paso. */
const DURACION = 6;

const TINTA = "#0b1020";
const ROJO = "#e5383b";
const VERDE = "#19b26b";
const AZUL = "#0148f6";

/** El dibujo vive en un viewBox de 400 × 400; los chips HTML se ubican con el mismo sistema, en porcentaje. */
const pct = (v: number) => `${(v / 400) * 100}%`;

/* ---------- Paso 0: la lente ---------- */

const EJE = 214; // y del eje de tu deuda
const TASA0 = 166; // y de la línea de la tasa máxima
const LENTE = { cx: 200, rx: 86, arriba: 54, abajo: 374 };
const GIRO = 0.62; // cuánto se angosta la lente al girar
const COBROS = [
  { x: 168, y: 104, t: "+$1.623.742", lado: "izq" as const },
  { x: 244, y: 132, t: "+$832.141", lado: "der" as const },
];

function Lente({ reducir }: { reducir: boolean }) {
  const vuelta = { duration: 9, repeat: Infinity, ease: "easeInOut" as const };
  const { cx, rx, arriba, abajo } = LENTE;
  return (
    <>
      <ellipse cx={cx} cy={EJE} rx="160" ry="176" fill="url(#ley-niebla)" />
      <ellipse cx="336" cy={EJE} rx="74" ry="86" fill="url(#ley-niebla)" />

      {/* Guías */}
      <line x1="0" x2="400" y1={TASA0} y2={TASA0} stroke={TINTA} strokeOpacity="0.3" strokeDasharray="4 4" />
      <line x1={cx} x2={cx} y1={arriba - 14} y2={abajo + 12} stroke={TINTA} strokeOpacity="0.2" strokeDasharray="4 4" />

      {/* Anillo de entrada (se corta en el borde) y anillos de salida */}
      <ellipse cx="6" cy={EJE} rx="22" ry="46" fill="none" stroke={TINTA} strokeOpacity="0.55" strokeWidth="1.1" />
      {[318, 336, 354].map((x, i) => (
        <ellipse key={x} cx={x} cy={EJE} rx="15" ry="42" fill="#fff" fillOpacity="0.35" stroke={TINTA} strokeOpacity={0.45 + i * 0.15} strokeWidth="1.1" />
      ))}

      {/* La lente: el arco de adelante oscuro, el de atrás gris. Gira sobre su eje vertical. */}
      <motion.g animate={reducir ? undefined : { scaleX: [1, GIRO, 1] }} transition={vuelta}>
        <path d={`M${cx},${arriba} A${rx},${(abajo - arriba) / 2} 0 0,0 ${cx},${abajo}`} fill="none" stroke={TINTA} strokeOpacity="0.88" strokeWidth="1.3" />
        <path d={`M${cx},${arriba} A${rx},${(abajo - arriba) / 2} 0 0,1 ${cx},${abajo}`} fill="none" stroke={TINTA} strokeOpacity="0.26" strokeWidth="1.1" />
      </motion.g>

      {/* Eje de tu deuda */}
      <line x1="0" x2="400" y1={EJE} y2={EJE} stroke={TINTA} strokeOpacity="0.85" strokeWidth="1.2" />
      <rect x="55" y={EJE - 3} width="6" height="6" fill={AZUL} />

      {/* Puntos negros: donde la lente corta el eje (gira con ella) y el cruce de las guías */}
      <motion.circle
        cx={cx - rx}
        cy={EJE}
        r="5.5"
        fill={TINTA}
        animate={reducir ? undefined : { x: [0, rx * (1 - GIRO), 0] }}
        transition={vuelta}
      />
      <circle cx={cx} cy={TASA0} r="5.5" fill={TINTA} />

      {/* Cobros de más: sobre la línea de la tasa máxima, con su caída al eje */}
      {COBROS.map((c, i) => (
        <motion.g
          key={c.t}
          initial={reducir ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5 + i * 0.45, duration: 0.5, ease: SALIDA }}
        >
          <line x1={c.x} x2={c.x} y1={c.y + 6} y2={EJE} stroke={ROJO} strokeOpacity="0.35" strokeDasharray="2 3" />
          <circle cx={c.x} cy={c.y} r="9" fill={ROJO} fillOpacity="0.1" />
          <circle cx={c.x} cy={c.y} r="3.6" fill={ROJO} stroke="#fff" strokeWidth="1.2" />
        </motion.g>
      ))}
    </>
  );
}

/* ---------- Pasos 1 y 2: el plano de propuestas ---------- */

const PLANO = { izq: 44, der: 376, arriba: 44, abajo: 344 };
const ORIGEN = { x: 74, y: 306 };
const TOPE_X = 266; // cuota máxima: 30% del sueldo
const TASA_Y = 158; // costo máximo: tasa máxima convencional
const CANDIDATAS = [
  { x: 140, y: 258, ok: true },
  { x: 196, y: 204, ok: true },
  { x: 234, y: 276, ok: true, elegida: true },
  { x: 302, y: 230, ok: false },
  { x: 340, y: 176, ok: false },
  { x: 208, y: 110, ok: false },
];
const ELEGIDA = CANDIDATAS.find((c) => c.elegida)!;

function Plano({ paso, reducir }: { paso: number; reducir: boolean }) {
  const filtra = paso === 2;
  const { izq, der, arriba, abajo } = PLANO;
  return (
    <>
      <ellipse cx="210" cy="226" rx="190" ry="170" fill="url(#ley-niebla)" />

      {/* Zona que cumple (paso 2) */}
      <AnimatePresence>
        {filtra && (
          <motion.rect
            key="zona"
            x={izq}
            y={TASA_Y}
            width={TOPE_X - izq}
            height={abajo - TASA_Y}
            fill="url(#ley-trama)"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.6, delay: 0.3 }}
          />
        )}
      </AnimatePresence>

      {/* Ejes con marcas */}
      <line x1={izq} x2={der} y1={abajo} y2={abajo} stroke={TINTA} strokeOpacity="0.55" />
      <line x1={izq} x2={izq} y1={abajo} y2={arriba} stroke={TINTA} strokeOpacity="0.55" />
      {Array.from({ length: 9 }, (_, i) => izq + 36 * (i + 1)).map((x) => (
        <line key={`mx${x}`} x1={x} x2={x} y1={abajo} y2={abajo + 4} stroke={TINTA} strokeOpacity="0.3" />
      ))}
      {Array.from({ length: 8 }, (_, i) => abajo - 36 * (i + 1)).map((y) => (
        <line key={`my${y}`} x1={izq - 4} x2={izq} y1={y} y2={y} stroke={TINTA} strokeOpacity="0.3" />
      ))}

      {/* Límites de la ley (paso 2) */}
      <AnimatePresence>
        {filtra && (
          <motion.g key="limites" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
            {/* Crecen con scale (no con pathLength, que pisaría el punteado) */}
            <motion.line
              x1={TOPE_X}
              x2={TOPE_X}
              y1={abajo}
              y2={arriba - 4}
              stroke={TINTA}
              strokeOpacity="0.6"
              strokeDasharray="4 4"
              style={{ originY: 1 }}
              initial={reducir ? false : { scaleY: 0 }}
              animate={{ scaleY: 1 }}
              transition={{ duration: 0.7, ease: SALIDA }}
            />
            <motion.line
              x1={izq}
              x2={der + 8}
              y1={TASA_Y}
              y2={TASA_Y}
              stroke={TINTA}
              strokeOpacity="0.6"
              strokeDasharray="4 4"
              style={{ originX: 0 }}
              initial={reducir ? false : { scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.7, delay: 0.15, ease: SALIDA }}
            />
          </motion.g>
        )}
      </AnimatePresence>

      {/* Caminos desde tu deuda */}
      {CANDIDATAS.map((c, i) => {
        const fuera = filtra && !c.ok;
        const elegida = filtra && c.elegida;
        const d = `M${ORIGEN.x},${ORIGEN.y} Q${(ORIGEN.x + c.x) / 2 - 10},${c.y + 40} ${c.x},${c.y}`;
        return (
          <g key={i}>
            <motion.path
              d={d}
              fill="none"
              stroke={elegida ? VERDE : TINTA}
              strokeWidth={elegida ? 1.8 : 1.1}
              strokeLinecap="round"
              initial={reducir ? false : { pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: fuera ? 0.14 : elegida ? 1 : 0.5 }}
              transition={{ duration: 0.9, delay: paso === 1 ? 0.2 + i * 0.12 : 0, ease: SALIDA }}
            />
            {fuera ? (
              <motion.path
                d={`M${c.x - 4.5},${c.y - 4.5} l9,9 m0,-9 l-9,9`}
                stroke={ROJO}
                strokeWidth="1.4"
                strokeLinecap="round"
                initial={{ opacity: 0 }}
                animate={{ opacity: 0.55 }}
                transition={{ delay: 0.45 + i * 0.06, duration: 0.3 }}
              />
            ) : (
              <motion.circle
                cx={c.x}
                cy={c.y}
                fill={elegida ? VERDE : "#fff"}
                stroke={elegida ? "#fff" : TINTA}
                strokeOpacity={elegida ? 1 : 0.8}
                strokeWidth={elegida ? 1.6 : 1.2}
                initial={reducir ? false : { r: 0 }}
                animate={{ r: elegida ? 5.5 : 3.8 }}
                transition={{ delay: paso === 1 ? 0.7 + i * 0.12 : 0.25, duration: 0.35, ease: SALIDA }}
              />
            )}
            {elegida && <circle cx={c.x} cy={c.y} r="12" fill={VERDE} fillOpacity="0.1" />}
            {/* La que se envía: un punto verde recorre su camino, de tu deuda a la propuesta */}
            {elegida && !reducir && (
              <circle r="2.6" fill={VERDE} opacity="0">
                <animateMotion dur="2.6s" begin="0.9s" repeatCount="indefinite" path={d} keyPoints="0;1;1" keyTimes="0;0.7;1" calcMode="linear" />
                <animate attributeName="opacity" dur="2.6s" begin="0.9s" repeatCount="indefinite" values="0;1;1;0;0" keyTimes="0;0.08;0.62;0.7;1" />
              </circle>
            )}
          </g>
        );
      })}

      {/* Tu deuda: el único azul del dibujo */}
      <circle cx={ORIGEN.x} cy={ORIGEN.y} r="10" fill={AZUL} fillOpacity="0.08" />
      <circle cx={ORIGEN.x} cy={ORIGEN.y} r="4.5" fill={AZUL} stroke="#fff" strokeWidth="1.6" />
    </>
  );
}

/* ---------- Chips mono (HTML sobre el dibujo, para que el texto quede nítido en cualquier tamaño) ---------- */

function Chip({
  x,
  y,
  lado = "der",
  retraso = 0,
  children,
}: {
  x: number;
  y: number;
  /** "der": el chip crece hacia la derecha desde (x, y); "izq": termina en (x, y). */
  lado?: "der" | "izq";
  retraso?: number;
  children: React.ReactNode;
}) {
  return (
    <motion.span
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: retraso, duration: 0.5, ease: SALIDA }}
      className={`absolute inline-flex -translate-y-1/2 items-center gap-1.5 rounded-[3px] bg-[#eef0f4] px-1.5 py-[3px] ring-1 ring-tinta/[0.04] font-mono text-[9.5px] leading-none tracking-[0.06em] whitespace-nowrap text-tinta/80 uppercase sm:text-[10.5px] ${lado === "izq" ? "-translate-x-full" : ""}`}
      style={{ left: pct(x), top: pct(y) }}
    >
      {children}
    </motion.span>
  );
}

function Leyenda({ x, y, lado = "der", children }: { x: number; y: number; lado?: "der" | "izq"; children: React.ReactNode }) {
  return (
    <span
      className={`absolute -translate-y-1/2 font-mono text-[9px] leading-none tracking-[0.1em] whitespace-nowrap text-tinta/45 uppercase sm:text-[10px] ${lado === "izq" ? "-translate-x-full" : ""}`}
      style={{ left: pct(x), top: pct(y) }}
    >
      {children}
    </span>
  );
}

const CAPA = { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0.45, ease: SALIDA } };

function Chips({ paso }: { paso: number }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      <AnimatePresence>
        {paso === 0 && (
          <motion.div key="c0" className="absolute inset-0" {...CAPA}>
            <Chip x={48} y={EJE + 20}>
              Tu deuda
            </Chip>
            <Chip x={392} y={TASA0 - 14} lado="izq">
              Tasa máxima
            </Chip>
            {COBROS.map((c, i) => (
              <Chip key={c.t} x={c.lado === "izq" ? c.x - 12 : c.x + 12} y={c.y} lado={c.lado} retraso={0.6 + i * 0.45}>
                {c.t}
              </Chip>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {paso >= 1 && (
          <motion.div key="c1" className="absolute inset-0" {...CAPA}>
            <Chip x={ORIGEN.x + 10} y={ORIGEN.y + 20}>
              Tu deuda
            </Chip>
            <Leyenda x={PLANO.der} y={PLANO.abajo + 22} lado="izq">
              Cuota al mes →
            </Leyenda>
            <Leyenda x={PLANO.izq - 4} y={PLANO.arriba - 16}>
              ↑ Costo total
            </Leyenda>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {paso === 2 && (
          <motion.div key="c2" className="absolute inset-0" {...CAPA}>
            <Chip x={TOPE_X - 6} y={PLANO.arriba + 10} lado="izq" retraso={0.3}>
              Tope: 30% del sueldo
            </Chip>
            <Chip x={PLANO.izq + 8} y={TASA_Y - 13} retraso={0.4}>
              Tasa máxima
            </Chip>
            <Chip x={ELEGIDA.x + 12} y={ELEGIDA.y + 24} retraso={0.75}>
              <svg viewBox="0 0 10 10" className="size-[9px]" aria-hidden="true">
                <path d="M1.5 5.2 4 7.6 8.6 2.6" fill="none" stroke={VERDE} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Esta se envía
            </Chip>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** `visto`: el dibujo se monta la primera vez que la sección entra en pantalla, para que su entrada se vea. */
function Diagrama({ paso, visto }: { paso: number; visto: boolean }) {
  const reducir = useReducirMovimiento();
  return (
    <>
      <svg viewBox="0 0 400 400" className="absolute inset-0 h-full w-full" aria-hidden="true">
        <defs>
          <radialGradient id="ley-fondo" cx="50%" cy="54%" r="64%">
            <stop offset="0" stopColor={TINTA} stopOpacity="0.045" />
            <stop offset="1" stopColor={TINTA} stopOpacity="0" />
          </radialGradient>
          <radialGradient id="ley-niebla">
            <stop offset="0" stopColor={TINTA} stopOpacity="0.06" />
            <stop offset="0.55" stopColor={TINTA} stopOpacity="0.025" />
            <stop offset="1" stopColor={TINTA} stopOpacity="0" />
          </radialGradient>
          <pattern id="ley-trama" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="6" height="6" fill={TINTA} fillOpacity="0.018" />
            <line x1="0" y1="0" x2="0" y2="6" stroke={TINTA} strokeOpacity="0.08" />
          </pattern>
        </defs>
        <rect width="400" height="400" fill="url(#ley-fondo)" />
        {/* Sin initial={false}: bloquearía también el giro infinito de la lente en el primer montaje. */}
        <AnimatePresence>
          {visto &&
            (paso === 0 ? (
              <motion.g key="lente" {...CAPA}>
                <Lente reducir={reducir} />
              </motion.g>
            ) : (
              <motion.g key="plano" {...CAPA}>
                <Plano paso={paso} reducir={reducir} />
              </motion.g>
            ))}
        </AnimatePresence>
      </svg>
      {visto && <Chips paso={paso} />}
    </>
  );
}

export function LeyPrimero() {
  const reducir = useReducirMovimiento();
  const [paso, setPaso] = useState(0);
  const [encima, setEncima] = useState(false);
  const [foco, setFoco] = useState(false);
  const zona = useRef<HTMLDivElement>(null);
  const enVista = useInView(zona, { amount: 0.35 });
  const visto = useInView(zona, { once: true, amount: 0.35 });
  const pestanas = useRef<(HTMLButtonElement | null)[]>([]);

  // Avance: una animación de 0 a 1 por paso; al terminar pasa al siguiente. Pausarla conserva lo avanzado.
  const progreso = useMotionValue(0);
  const control = useRef<AnimationPlaybackControls | null>(null);
  const corriendo = enVista && !encima && !foco;

  useEffect(() => {
    if (reducir) return;
    progreso.set(0);
    const c = animate(progreso, 1, {
      duration: DURACION,
      ease: "linear",
      onComplete: () => setPaso((p) => (p + 1) % PASOS.length),
    });
    c.pause();
    control.current = c;
    return () => {
      c.stop();
      control.current = null;
    };
  }, [paso, reducir, progreso]);

  useEffect(() => {
    const c = control.current;
    if (!c) return;
    if (corriendo) c.play();
    else c.pause();
  }, [corriendo, paso, reducir]);

  const teclas = (e: React.KeyboardEvent, i: number) => {
    const n = PASOS.length;
    const destino =
      e.key === "ArrowDown" || e.key === "ArrowRight" ? (i + 1) % n : e.key === "ArrowUp" || e.key === "ArrowLeft" ? (i - 1 + n) % n : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : -1;
    if (destino < 0) return;
    e.preventDefault();
    setPaso(destino);
    pestanas.current[destino]?.focus();
  };

  const entrada = (retraso = 0) =>
    reducir
      ? {}
      : {
          initial: { opacity: 0, y: 12 },
          whileInView: { opacity: 1, y: 0 },
          viewport: { once: true, amount: 0.3 },
          transition: { duration: 0.6, ease: SALIDA, delay: retraso },
        };

  return (
    <Hoja id="la-ley" rotulo="Cómo decide Quita" etiqueta="ley-titulo">
      <div
        ref={zona}
        onMouseEnter={() => setEncima(true)}
        onMouseLeave={() => setEncima(false)}
        className="grid gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-20"
      >
        <div className="flex flex-col justify-between gap-12">
          <motion.div {...entrada()} className="grid max-w-[440px] gap-4">
            <h2 id="ley-titulo" className="portada-h2 text-tinta">
              Por qué la ley va primero
            </h2>
            <p className="max-w-[46ch] text-[15px] leading-relaxed text-suave">
              Un asesor con IA que inventa no sirve. Quita cruza cada deuda con normas reales antes de proponer nada, y cada hallazgo trae su artículo.
            </p>
          </motion.div>

          <motion.div
            {...entrada(0.1)}
            role="tablist"
            aria-label="Cómo decide Quita"
            aria-orientation="vertical"
            onFocus={(e) => setFoco(e.target.matches(":focus-visible"))}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFoco(false);
            }}
            className="max-w-[440px] border-t border-linea"
          >
            {PASOS.map((p, i) => {
              const activo = i === paso;
              return (
                <div key={p.titulo} className="relative border-b border-linea">
                  <button
                    ref={(el) => {
                      pestanas.current[i] = el;
                    }}
                    id={`ley-tab-${i}`}
                    type="button"
                    role="tab"
                    aria-selected={activo}
                    aria-controls="ley-panel"
                    tabIndex={activo ? 0 : -1}
                    onClick={() => setPaso(i)}
                    onKeyDown={(e) => teclas(e, i)}
                    className={`portada-h3 block w-full cursor-pointer py-4 text-left transition-colors duration-200 ${activo ? "text-tinta" : "text-tenue hover:text-suave"}`}
                  >
                    {p.titulo}
                  </button>
                  <AnimatePresence initial={false}>
                    {activo && (
                      <motion.div
                        key="texto"
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.4, ease: SALIDA }}
                        className="overflow-hidden"
                      >
                        <p className="max-w-[44ch] pb-5 text-[14px] leading-relaxed text-suave">{p.texto}</p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                  {activo && !reducir && (
                    <motion.span aria-hidden="true" className="absolute -bottom-px left-0 h-px w-full origin-left bg-acento" style={{ scaleX: progreso }} />
                  )}
                </div>
              );
            })}
          </motion.div>
        </div>

        <motion.div
          {...entrada(0.15)}
          id="ley-panel"
          role="tabpanel"
          aria-labelledby={`ley-tab-${paso}`}
          className="relative aspect-square w-full overflow-hidden rounded-lg border border-linea bg-white"
        >
          <p className="sr-only">{PASOS[paso].dibujo}</p>
          <Diagrama paso={paso} visto={visto || reducir} />
        </motion.div>
      </div>
    </Hoja>
  );
}
