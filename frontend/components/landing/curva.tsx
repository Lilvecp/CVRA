"use client";

/**
 * La curva del héroe: cuánto de tu sueldo te queda libre (ejemplo simulado).
 *   "Con Quita"  sube: trazo en degradado rojo → ámbar → verde, con brillo, relleno debajo y un cometa
 *                de luz que la recorre en loop una vez dibujada.
 *   "Sin Quita"  la línea punteada que baja: lo que pasa si no haces nada (más mora, más cobranza).
 *   Hitos        se encienden cuando el trazo pasa por ellos y su cifra cuenta hasta el valor.
 *   Mouse        una regla vertical sigue al cursor y dice cuánto te queda libre en ese punto.
 * Se dibuja en píxeles reales (se mide el contenedor): los círculos no se deforman y el cometa sigue
 * exactamente la línea. Con reduced motion aparece completa y quieta.
 */
import { animate, motion, useMotionValue, useMotionValueEvent, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { SALIDA } from "@/components/movimiento";

type Punto = [number, number];

// Puntos normalizados (0..1, y hacia abajo). "Con Quita" sube; "Sin Quita" cae.
const CON: Punto[] = [
  [0, 0.86],
  [0.17, 0.76],
  [0.33, 0.66],
  [0.49, 0.5],
  [0.65, 0.36],
  [0.8, 0.22],
  [1, 0.06],
];
const SIN: Punto[] = [
  [0, 0.86],
  [0.25, 0.88],
  [0.5, 0.91],
  [0.75, 0.95],
  [1, 0.99],
];
// % del sueldo libre según la altura (para la regla del mouse y las cifras).
const ESCALA: Punto[] = [
  [0.99, 28],
  [0.86, 38],
  [0.76, 42],
  [0.5, 59],
  [0.22, 71],
  [0.06, 78],
];
const HITOS = [
  { i: 1, etapa: "Informe leído", detalle: "Quita encuentra $832.141 cobrados de más", luz: "#e5383b" },
  { i: 3, etapa: "Plan con la ley", detalle: "Repactar antes de los 90 días de mora", luz: "#f5a524" },
  { i: 5, etapa: "Acuerdo pagado", detalle: "Cuota que cabe en tu sueldo", luz: "#19b26b" },
];

const libreEn = (y: number) => {
  for (let k = 0; k < ESCALA.length - 1; k++) {
    const [y0, v0] = ESCALA[k];
    const [y1, v1] = ESCALA[k + 1];
    if (y <= y0 && y >= y1) return v0 + ((y0 - y) / (y0 - y1)) * (v1 - v0);
  }
  return y > ESCALA[0][0] ? ESCALA[0][1] : ESCALA[ESCALA.length - 1][1];
};

/** Catmull-Rom → Bézier: una curva suave que pasa por todos los puntos. */
function trazo(pts: Punto[], w: number, h: number) {
  const P = pts.map(([x, y]) => [x * w, y * h] as Punto);
  let d = `M${P[0][0]},${P[0][1]}`;
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[i - 1] ?? P[i];
    const p1 = P[i];
    const p2 = P[i + 1];
    const p3 = P[i + 2] ?? p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}

function CifraHito({ valor, activa }: { valor: number; activa: boolean }) {
  const [v, setV] = useState(0);
  const reducir = useReducedMotion();
  useEffect(() => {
    if (!activa) return;
    if (reducir) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sin animación, la cifra final de una vez
      setV(valor);
      return;
    }
    const c = animate(0, valor, { duration: 0.9, ease: SALIDA, onUpdate: (x) => setV(Math.round(x)) });
    return () => c.stop();
  }, [activa, valor, reducir]);
  return <span className="cifra">{v}%</span>;
}

export function CurvaHeroe() {
  const caja = useRef<HTMLDivElement>(null);
  const linea = useRef<SVGPathElement>(null);
  const reducir = useReducedMotion();
  const [tam, setTam] = useState({ w: 0, h: 0 });
  const [largo, setLargo] = useState(0);
  const progreso = useMotionValue(reducir ? 1 : 0);
  const [avance, setAvance] = useState(reducir ? 1 : 0);
  const [cometa, setCometa] = useState<{ x: number; y: number } | null>(null);
  const [regla, setRegla] = useState<{ x: number; y: number; libre: number } | null>(null);
  const muestras = useRef<Punto[]>([]);

  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setTam({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { w, h } = tam;
  const dCon = useMemo(() => (w ? trazo(CON, w, h) : ""), [w, h]);
  const dSin = useMemo(() => (w ? trazo(SIN, w, h) : ""), [w, h]);

  // Largo de la línea y muestras para la regla del mouse.
  useEffect(() => {
    const p = linea.current;
    if (!p || !dCon) return;
    const L = p.getTotalLength();
    setLargo(L);
    muestras.current = Array.from({ length: 240 }, (_, k) => {
      const q = p.getPointAtLength((k / 239) * L);
      return [q.x, q.y];
    });
  }, [dCon]);

  // Se dibuja una vez al tener medidas.
  useEffect(() => {
    if (!largo || reducir) return;
    const c = animate(progreso, 1, { duration: 2.6, ease: [0.65, 0, 0.35, 1], delay: 0.6 });
    return () => c.stop();
  }, [largo, reducir, progreso]);

  useMotionValueEvent(progreso, "change", (v) => {
    setAvance(v);
    const p = linea.current;
    if (p && largo) {
      const q = p.getPointAtLength(v * largo);
      setCometa({ x: q.x, y: q.y });
    }
  });

  const seguir = (e: React.PointerEvent) => {
    if (!caja.current || !muestras.current.length) return;
    const r = caja.current.getBoundingClientRect();
    const x = e.clientX - r.left;
    if (x < 0 || x > r.width) return setRegla(null);
    let mejor = muestras.current[0];
    for (const m of muestras.current) if (Math.abs(m[0] - x) < Math.abs(mejor[0] - x)) mejor = m;
    setRegla({ x: mejor[0], y: mejor[1], libre: Math.round(libreEn(mejor[1] / r.height)) });
  };

  const hecho = avance >= 0.999;

  return (
    <div ref={caja} className="absolute inset-0" onPointerMove={seguir} onPointerLeave={() => setRegla(null)}>
      {w > 0 && (
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="absolute inset-0 overflow-visible" aria-hidden="true">
          <defs>
            <linearGradient id="curva-color" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={w} y2="0">
              <stop offset="0" stopColor="#ffffff" stopOpacity="0.6" />
              <stop offset="0.14" stopColor="#ff5a5d" />
              <stop offset="0.48" stopColor="#ffb33a" />
              <stop offset="0.82" stopColor="#2fd486" />
              <stop offset="1" stopColor="#7cf2bd" />
            </linearGradient>
            <linearGradient id="curva-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#ffffff" stopOpacity="0.45" />
              <stop offset="0.7" stopColor="#ffffff" stopOpacity="0.04" />
              <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
            </linearGradient>
            <filter id="curva-brillo" x="-10%" y="-60%" width="120%" height="220%">
              <feGaussianBlur stdDeviation="9" />
            </filter>
            <radialGradient id="cometa">
              <stop offset="0" stopColor="#ffffff" />
              <stop offset="0.35" stopColor="#ffffff" stopOpacity="0.8" />
              <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
            </radialGradient>
            <clipPath id="curva-hasta">
              <rect x="0" y={-h} width={Math.max(0, avance * w + 2)} height={h * 3} />
            </clipPath>
          </defs>

          {/* Sin Quita: punteada, cae */}
          <motion.path
            d={dSin}
            fill="none"
            stroke="#ffffff"
            strokeOpacity="0.55"
            strokeWidth="1.5"
            strokeDasharray="2 7"
            strokeLinecap="round"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: reducir ? 0 : 1.2, duration: 0.8 }}
          />

          {/* Relleno bajo la curva, revelado con el trazo */}
          <g clipPath="url(#curva-hasta)">
            <path d={`${dCon} L${w},${h} L0,${h} Z`} fill="url(#curva-area)" />
          </g>
          {/* Brillo y trazo */}
          <path d={dCon} fill="none" stroke="url(#curva-color)" strokeWidth="10" strokeLinecap="round" filter="url(#curva-brillo)" opacity="0.85" pathLength={1} strokeDasharray={`${avance} 1`} />
          <path
            ref={linea}
            d={dCon}
            fill="none"
            stroke="url(#curva-color)"
            strokeWidth="3.5"
            strokeLinecap="round"
            pathLength={largo ? undefined : 1}
            strokeDasharray={largo ? `${avance * largo} ${largo}` : undefined}
          />
          {/* Pulso de luz que recorre la línea en loop, ya dibujada */}
          {hecho && !reducir && largo > 0 && (
            <path d={dCon} fill="none" stroke="#ffffff" strokeWidth="3.5" strokeLinecap="round" className="pulso-curva" style={{ ["--largo" as string]: `${largo}` }} strokeDasharray={`90 ${largo}`} />
          )}

          {/* Cometa mientras se dibuja */}
          {cometa && !hecho && (
            <g transform={`translate(${cometa.x},${cometa.y})`}>
              <circle r="26" fill="url(#cometa)" opacity="0.7" />
              <circle r="5" fill="#ffffff" />
            </g>
          )}

          {/* Regla del mouse */}
          {regla && (
            <g>
              <line x1={regla.x} x2={regla.x} y1={0} y2={h} stroke="#ffffff" strokeOpacity="0.35" strokeDasharray="3 4" />
              <circle cx={regla.x} cy={regla.y} r="7" fill="#ffffff" fillOpacity="0.25" />
              <circle cx={regla.x} cy={regla.y} r="4" fill="#ffffff" />
            </g>
          )}
        </svg>
      )}

      {/* Hitos */}
      {w > 0 &&
        HITOS.map((hito, n) => {
          const [nx, ny] = CON[hito.i];
          const activa = avance >= nx - 0.005;
          const ultimo = n === HITOS.length - 1;
          return (
            <motion.div
              key={hito.etapa}
              className="absolute"
              style={{ left: nx * w, top: ny * h }}
              initial={false}
              animate={activa ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.5 }}
              transition={{ duration: 0.45, ease: SALIDA }}
            >
              <span className="absolute -top-[9px] -left-[9px] grid h-[18px] w-[18px] place-items-center rounded-full bg-white shadow-[0_0_0_7px_rgba(255,255,255,0.22),0_0_24px_6px_rgba(255,255,255,0.45)]">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: hito.luz }} />
              </span>
              {activa && !reducir && <span className="absolute -top-[9px] -left-[9px] h-[18px] w-[18px] animate-ping rounded-full bg-white/70 [animation-iteration-count:2]" />}
              <span className="absolute bottom-[14px] left-0 h-[52px] w-px bg-gradient-to-t from-white/90 to-white/0" />
              <span
                className={`absolute bottom-[66px] ${ultimo ? "right-[-12px]" : "left-[-12px]"} ${n === 0 ? "hidden sm:grid" : "grid"} min-w-[168px] gap-0.5 rounded-xl bg-white/15 px-3 py-2.5 text-white shadow-[0_12px_40px_-12px_rgba(0,0,0,0.35)] ring-1 ring-white/35 backdrop-blur-md`}
              >
                <span className="flex items-center gap-1.5 font-mono text-[10px] tracking-[0.1em] uppercase opacity-85">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: hito.luz }} />
                  {hito.etapa}
                </span>
                <span className="font-display text-[1.6rem] leading-none font-extrabold tracking-[-0.03em]">
                  <CifraHito valor={Math.round(libreEn(ny))} activa={activa} /> <span className="text-[13px] font-semibold opacity-85">libre</span>
                </span>
                <span className="hidden text-[12px] leading-snug opacity-85 md:block">{hito.detalle}</span>
              </span>
            </motion.div>
          );
        })}

      {/* Etiqueta de "Sin Quita" al final de la punteada */}
      {w > 0 && (
        <motion.span
          className="absolute right-3 rounded-md bg-tinta/55 px-2 py-0.5 font-mono text-[10px] tracking-[0.1em] whitespace-nowrap text-white uppercase backdrop-blur-sm"
          style={{ top: SIN[SIN.length - 1][1] * h - 28 }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: reducir ? 0 : 1.6 }}
        >
          Sin Quita · {Math.round(libreEn(SIN[SIN.length - 1][1]))}% libre ↘
        </motion.span>
      )}

      {/* Lectura del mouse */}
      {regla && (
        <span
          className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-full bg-white px-3 py-1 font-mono text-[12px] font-medium whitespace-nowrap text-tinta shadow-lg"
          style={{ left: regla.x, top: Math.max(0, regla.y - 44) }}
        >
          Te queda <span className="cifra font-semibold text-acento">{regla.libre}%</span> libre
        </span>
      )}
    </div>
  );
}
