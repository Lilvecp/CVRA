"use client";

/**
 * "Por qué la ley va primero" (fondo blanco; el diagrama va en una tarjeta tinta). A la izquierda tres pasos que avanzan solos (con barra
 * de progreso; se pueden elegir); a la derecha un diagrama que cambia con cada paso:
 *   0 encuentra lo que te cobran de más (un radar marca los cobros ilegales)
 *   1 arma caminos posibles (propuestas que salen desde tu deuda)
 *   2 solo sale la que cumple (tope de tu sueldo y tasa máxima: el resto se descarta)
 */
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { Rotulo, RIELES } from "@/components/landing/oscuro";
import { SALIDA } from "@/components/movimiento";

const PASOS = [
  { titulo: "Encuentra lo que te cobran de más", texto: "Quita revisa cada deuda contra la tasa máxima convencional, la prescripción y los gastos de cobranza permitidos." },
  { titulo: "Arma caminos posibles", texto: "Repactar, reclamar, dejar prescribir, derivar a un abogado: el motor prueba varias propuestas con tus números." },
  { titulo: "Solo sale la que cumple", texto: "Ninguna cuota pasa de lo que te cabe en el sueldo ni reconoce una deuda prescrita. La IA redacta; la ley decide." },
];
const DURACION = 6000;

const ORIGEN = { x: 60, y: 330 };
const CANDIDATAS = [
  { x: 140, y: 268, ok: true },
  { x: 196, y: 214, ok: true },
  { x: 232, y: 282, ok: true, elegida: true },
  { x: 296, y: 236, ok: false },
  { x: 334, y: 176, ok: false },
  { x: 206, y: 118, ok: false },
];
const COBROS = [
  { x: 288, y: 104, t: "+$832.141" },
  { x: 132, y: 150, t: "+$1.623.742" },
];

function Diagrama({ paso }: { paso: number }) {
  const reducir = useReducedMotion();
  return (
    <svg viewBox="0 0 400 400" className="h-full w-full" role="img" aria-label={PASOS[paso].titulo}>
      <defs>
        <radialGradient id="ley-halo" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#3a78ff" stopOpacity="0.35" />
          <stop offset="1" stopColor="#3a78ff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="400" height="400" fill="url(#ley-halo)" opacity="0.6" />
      {/* Ejes */}
      <line x1="40" y1="350" x2="380" y2="350" stroke="#fff" strokeOpacity="0.5" />
      <line x1="40" y1="350" x2="40" y2="30" stroke="#fff" strokeOpacity="0.5" />
      <text x="380" y="368" textAnchor="end" fontSize="9" fontFamily="var(--f-mono)" fill="#fff" fillOpacity="0.55" letterSpacing="1">
        CUOTA AL MES →
      </text>
      <text x="48" y="40" fontSize="9" fontFamily="var(--f-mono)" fill="#fff" fillOpacity="0.55" letterSpacing="1">
        ↑ COSTO TOTAL
      </text>

      {/* Paso 0: radar y cobros de más */}
      <AnimatePresence>
        {paso === 0 && (
          <motion.g key="radar" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.4 }}>
            {!reducir &&
              [0, 1, 2].map((i) => (
                <motion.circle
                  key={i}
                  cx="210"
                  cy="190"
                  fill="none"
                  stroke="#fff"
                  initial={{ r: 10, strokeOpacity: 0.6 }}
                  animate={{ r: 190, strokeOpacity: 0 }}
                  transition={{ duration: 2.4, repeat: Infinity, delay: i * 0.8, ease: "easeOut" }}
                />
              ))}
            {COBROS.map((c, i) => (
              <motion.g key={c.t} initial={{ opacity: 0, scale: 0.4 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.6 + i * 0.5, duration: 0.4, ease: SALIDA }} style={{ originX: `${c.x}px`, originY: `${c.y}px` }}>
                <circle cx={c.x} cy={c.y} r="14" fill="#e5383b" fillOpacity="0.18" />
                <circle cx={c.x} cy={c.y} r="5" fill="#e5383b" stroke="#fff" />
                <rect x={c.x + 10} y={c.y - 22} width={c.t.length * 6.4 + 10} height="16" rx="3" fill="#e5383b" />
                <text x={c.x + 15} y={c.y - 11} fontSize="10" fontFamily="var(--f-mono)" fill="#fff">
                  {c.t}
                </text>
              </motion.g>
            ))}
          </motion.g>
        )}
      </AnimatePresence>

      {/* Pasos 1 y 2: caminos */}
      {paso >= 1 &&
        CANDIDATAS.map((c, i) => {
          const fuera = paso === 2 && !c.ok;
          const elegida = paso === 2 && c.elegida;
          const d = `M${ORIGEN.x},${ORIGEN.y} Q${(ORIGEN.x + c.x) / 2 - 10},${c.y + 40} ${c.x},${c.y}`;
          return (
            <g key={i}>
              <motion.path
                d={d}
                fill="none"
                stroke={elegida ? "#19b26b" : fuera ? "#e5383b" : "#fff"}
                strokeWidth={elegida ? 2.4 : 1.2}
                initial={{ pathLength: 0, opacity: 0 }}
                animate={{ pathLength: 1, opacity: fuera ? 0.25 : elegida ? 1 : 0.7 }}
                transition={{ duration: 0.9, delay: paso === 1 ? i * 0.15 : 0, ease: SALIDA }}
              />
              <motion.circle
                cx={c.x}
                cy={c.y}
                initial={{ r: 0 }}
                animate={{ r: elegida ? 7 : 4.5 }}
                fill={elegida ? "#19b26b" : fuera ? "#e5383b" : "#fff"}
                fillOpacity={fuera ? 0.5 : 1}
                transition={{ delay: paso === 1 ? 0.6 + i * 0.15 : 0.2, duration: 0.3 }}
              />
              {fuera && (
                <motion.path initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }} d={`M${c.x - 6},${c.y - 6} l12,12 m0,-12 l-12,12`} stroke="#e5383b" strokeWidth="2" />
              )}
            </g>
          );
        })}
      {paso >= 1 && <circle cx={ORIGEN.x} cy={ORIGEN.y} r="6" fill="#0148f6" stroke="#fff" strokeWidth="2" />}
      {paso >= 1 && (
        <text x={ORIGEN.x + 10} y={ORIGEN.y + 4} fontSize="9" fontFamily="var(--f-mono)" fill="#fff" fillOpacity="0.8">
          TU DEUDA
        </text>
      )}

      {/* Paso 2: límites */}
      <AnimatePresence>
        {paso === 2 && (
          <motion.g key="limites" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.line x1="262" x2="262" y1="350" y2="40" stroke="#f5a524" strokeDasharray="5 5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.6 }} />
            <motion.line x1="40" x2="380" y1="160" y2="160" stroke="#f5a524" strokeDasharray="5 5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.6, delay: 0.15 }} />
            <rect x="268" y="44" width="124" height="16" rx="3" fill="#f5a524" />
            <text x="274" y="55" fontSize="9" fontFamily="var(--f-mono)" fill="#0b1020">
              TOPE: 30% DEL SUELDO
            </text>
            <rect x="46" y="164" width="86" height="16" rx="3" fill="#f5a524" />
            <text x="52" y="175" fontSize="9" fontFamily="var(--f-mono)" fill="#0b1020">
              TASA MÁXIMA
            </text>
            <motion.g initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7 }}>
              <rect x="176" y="300" width="110" height="18" rx="4" fill="#19b26b" />
              <text x="184" y="312.5" fontSize="9.5" fontFamily="var(--f-mono)" fill="#fff">
                ✓ ESTA SE ENVÍA
              </text>
            </motion.g>
          </motion.g>
        )}
      </AnimatePresence>
    </svg>
  );
}

export function LeyPrimero() {
  const reducir = useReducedMotion();
  const [paso, setPaso] = useState(0);
  const [quieto, setQuieto] = useState(false);

  useEffect(() => {
    if (quieto || reducir) return;
    const t = setTimeout(() => setPaso((p) => (p + 1) % PASOS.length), DURACION);
    return () => clearTimeout(t);
  }, [paso, quieto, reducir]);

  return (
    <section id="la-ley" aria-labelledby="ley-titulo" className={`relative scroll-mt-16 border-t border-linea bg-white text-tinta ${RIELES}`}>
      <Rotulo>Cómo decide Quita</Rotulo>
      <div className="mx-auto grid max-w-[1180px] items-center gap-12 px-4 py-28 sm:px-8 lg:grid-cols-[5fr_6fr] lg:gap-16">
        <div className="grid gap-10" onMouseEnter={() => setQuieto(true)} onMouseLeave={() => setQuieto(false)}>
          <div className="grid gap-4">
            <h2 id="ley-titulo" className="font-display text-[2.2rem] leading-[1.05] font-bold tracking-[-0.03em] text-balance sm:text-[2.6rem]">
              Por qué la ley va primero
            </h2>
            <p className="max-w-[46ch] text-[15px] leading-relaxed text-suave">
              Un asesor con IA que inventa no sirve. Quita cruza cada deuda con normas reales antes de proponer nada, y cada hallazgo trae su artículo.
            </p>
          </div>
          <div role="tablist" aria-label="Cómo decide Quita" className="grid border-t border-linea">
            {PASOS.map((p, i) => {
              const activo = i === paso;
              return (
                <button
                  key={p.titulo}
                  role="tab"
                  aria-selected={activo}
                  onClick={() => setPaso(i)}
                  className="relative grid gap-2 border-b border-linea py-5 text-left"
                >
                  <span className={`font-display text-[1.1rem] font-semibold transition-colors duration-200 ${activo ? "text-tinta" : "text-tenue hover:text-suave"}`}>{p.titulo}</span>
                  <AnimatePresence initial={false}>
                    {activo && (
                      <motion.span
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.35, ease: SALIDA }}
                        className="block overflow-hidden text-[14px] leading-relaxed text-suave"
                      >
                        {p.texto}
                      </motion.span>
                    )}
                  </AnimatePresence>
                  {activo && !quieto && !reducir && (
                    <motion.span key={`p-${paso}`} className="absolute -bottom-px left-0 h-[2px] w-full origin-left bg-acento" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: DURACION / 1000, ease: "linear" }} />
                  )}
                </button>
              );
            })}
          </div>
        </div>
        <div className="relative aspect-square overflow-hidden rounded-[20px] bg-tinta shadow-[0_30px_60px_-30px_rgba(11,16,32,0.5)]">
          <Diagrama paso={paso} />
        </div>
      </div>
    </section>
  );
}
