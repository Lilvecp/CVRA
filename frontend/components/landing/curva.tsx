"use client";

/**
 * La curva del héroe (referencia visual: wafer.ai): una línea blanca fina a todo el ancho que ondula
 * y sube, = cuánto de tu sueldo te queda libre en un caso simulado. Primero baja (la deuda aprieta),
 * y desde que Quita lee el informe sube. Tres hitos con una marca punteada, una etiqueta y su valor en
 * mono; el punto lleva el color del semáforo de ese momento.
 *   Entrada   la línea se dibuja de izquierda a derecha y cada hito aparece cuando la línea lo alcanza.
 *   Mouse     una regla vertical fina y una lectura "te queda X% libre" en ese punto.
 * Se dibuja en píxeles reales (se mide el contenedor). Con reduced motion aparece completa y quieta.
 */
import { animate, motion, useMotionValue, useMotionValueEvent } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { SALIDA } from "@/components/movimiento";
import { useReducirMovimiento } from "@/components/landing/reducir";

type Punto = [number, number];

// Puntos normalizados (0..1, y hacia abajo).
const CURVA: Punto[] = [
  [0, 0.7],
  [0.12, 0.745],
  [0.24, 0.765],
  [0.37, 0.665],
  [0.5, 0.54],
  [0.61, 0.565],
  [0.74, 0.38],
  [0.87, 0.365],
  [1, 0.2],
];
/** % del sueldo que queda libre según la altura de la curva. */
const libreEn = (y: number) => Math.round(30 + (0.92 - y) * 75);

const HITOS = [
  { i: 2, etapa: "Informe leído", luz: "#ff6b6b" },
  { i: 4, etapa: "Plan con la ley", luz: "#ffc04d" },
  { i: 6, etapa: "Acuerdo pagado", luz: "#3ee08f" },
];

/** Catmull-Rom → Bézier: una curva suave que pasa por todos los puntos. */
function trazo(pts: Punto[], w: number, h: number) {
  const P = pts.map(([x, y]) => [x * w, y * h] as Punto);
  let d = `M${P[0][0]},${P[0][1]}`;
  for (let k = 0; k < P.length - 1; k++) {
    const p0 = P[k - 1] ?? P[k];
    const p1 = P[k];
    const p2 = P[k + 1];
    const p3 = P[k + 2] ?? p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}

export function CurvaHeroe() {
  const caja = useRef<HTMLDivElement>(null);
  const linea = useRef<SVGPathElement>(null);
  const reducir = useReducirMovimiento();
  const [tam, setTam] = useState({ w: 0, h: 0 });
  const [largo, setLargo] = useState(0);
  const progreso = useMotionValue(reducir ? 1 : 0);
  const [avance, setAvance] = useState(reducir ? 1 : 0);
  const [regla, setRegla] = useState<{ x: number; y: number; libre: number } | null>(null);
  const [punta, setPunta] = useState<Punto | null>(null);
  const muestras = useRef<Punto[]>([]);

  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setTam({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { w, h } = tam;
  const d = useMemo(() => (w ? trazo(CURVA, w, h) : ""), [w, h]);

  useEffect(() => {
    const p = linea.current;
    if (!p || !d) return;
    const L = p.getTotalLength();
    setLargo(L);
    muestras.current = Array.from({ length: 300 }, (_, k) => {
      const q = p.getPointAtLength((k / 299) * L);
      return [q.x, q.y];
    });
  }, [d]);

  useEffect(() => {
    if (!largo || reducir) return;
    const c = animate(progreso, 1, { duration: 2.8, ease: [0.55, 0, 0.3, 1], delay: 0.5 });
    return () => c.stop();
  }, [largo, reducir, progreso]);

  useMotionValueEvent(progreso, "change", (v) => {
    setAvance(v);
    const p = linea.current;
    if (p && largo) {
      const q = p.getPointAtLength(v * largo);
      setPunta([q.x, q.y]);
    }
  });

  const seguir = (e: React.PointerEvent) => {
    if (!caja.current || !muestras.current.length) return;
    const r = caja.current.getBoundingClientRect();
    const x = e.clientX - r.left;
    if (x < 0 || x > r.width) return setRegla(null);
    let mejor = muestras.current[0];
    for (const m of muestras.current) if (Math.abs(m[0] - x) < Math.abs(mejor[0] - x)) mejor = m;
    setRegla({ x: mejor[0], y: mejor[1], libre: libreEn(mejor[1] / r.height) });
  };

  return (
    <div ref={caja} className="absolute inset-0" onPointerMove={seguir} onPointerLeave={() => setRegla(null)}>
      {w > 0 && (
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="absolute inset-0 overflow-visible" aria-hidden="true">
          <defs>
            <filter id="curva-halo" x="-5%" y="-80%" width="110%" height="260%">
              <feGaussianBlur stdDeviation="5" />
            </filter>
            <linearGradient id="curva-entra" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={w} y2="0">
              <stop offset="0" stopColor="#fff" stopOpacity="0.55" />
              <stop offset="0.18" stopColor="#fff" stopOpacity="1" />
            </linearGradient>
          </defs>
          {/* Halo muy suave y línea fina */}
          <path d={d} fill="none" stroke="#fff" strokeOpacity="0.45" strokeWidth="5" filter="url(#curva-halo)" pathLength={1} strokeDasharray={`${avance} 1`} />
          <path
            ref={linea}
            d={d}
            fill="none"
            stroke="url(#curva-entra)"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeDasharray={largo ? `${avance * largo} ${largo}` : undefined}
          />
          {/* Punta de la línea mientras se dibuja */}
          {punta && avance > 0 && avance < 0.999 && (
            <g transform={`translate(${punta[0]},${punta[1]})`}>
              <circle r="14" fill="#fff" opacity="0.18" />
              <circle r="3" fill="#fff" />
            </g>
          )}

          {/* Regla del mouse */}
          {regla && (
            <g>
              <line x1={regla.x} x2={regla.x} y1={0} y2={h} stroke="#fff" strokeOpacity="0.4" strokeDasharray="2 4" />
              <circle cx={regla.x} cy={regla.y} r="6" fill="#fff" fillOpacity="0.25" />
              <circle cx={regla.x} cy={regla.y} r="3" fill="#fff" />
            </g>
          )}
        </svg>
      )}

      {/* Hitos */}
      {w > 0 &&
        HITOS.map((hito, n) => {
          const [nx, ny] = CURVA[hito.i];
          const activa = avance >= nx - 0.004;
          return (
            <motion.div
              key={hito.etapa}
              className={`absolute ${n === 0 ? "hidden sm:block" : ""}`}
              style={{ left: nx * w, top: ny * h }}
              initial={false}
              animate={activa ? { opacity: 1 } : { opacity: 0 }}
              transition={{ duration: 0.5, ease: SALIDA }}
            >
              {/* Marca punteada que cruza el punto */}
              <span className="absolute -top-[30px] left-0 h-[22px] border-l border-dashed border-white/70" />
              <span className="absolute top-[8px] left-0 h-[22px] border-l border-dashed border-white/50" />
              {/* Punto con la luz del semáforo */}
              <motion.span
                className="absolute -top-[6px] -left-[6px] grid h-3 w-3 place-items-center rounded-full bg-white shadow-[0_0_0_4px_rgba(255,255,255,0.18),0_0_16px_2px_rgba(255,255,255,0.5)]"
                initial={false}
                animate={activa ? { scale: 1 } : { scale: 0.2 }}
                transition={{ type: "spring", stiffness: 420, damping: 22 }}
              >
                <span className="h-[5px] w-[5px] rounded-full" style={{ background: hito.luz }} />
              </motion.span>
              {/* Etiqueta y valor */}
              <motion.span
                className="absolute bottom-[38px] -left-px grid gap-1 whitespace-nowrap [text-shadow:0_1px_2px_rgba(16,30,70,0.55),0_0_14px_rgba(16,30,70,0.6),0_0_28px_rgba(16,30,70,0.35)]"
                initial={false}
                animate={activa ? { y: 0 } : { y: 6 }}
                transition={{ duration: 0.5, ease: SALIDA }}
              >
                <span className="text-[12.5px] leading-none text-white/85 sm:text-[13px]">{hito.etapa}</span>
                <span className="font-mono text-[14px] leading-none tracking-[0.04em] text-white sm:text-[15px]">{libreEn(ny)}% LIBRE</span>
              </motion.span>
            </motion.div>
          );
        })}

      {/* Lectura del mouse */}
      {regla && (
        <span
          className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-full bg-white/90 px-2.5 py-1 font-mono text-[11px] tracking-[0.04em] whitespace-nowrap text-tinta uppercase shadow-[0_6px_20px_-8px_rgba(20,30,50,0.5)] backdrop-blur"
          style={{ left: Math.min(Math.max(regla.x, 90), w - 90), top: Math.max(0, regla.y - 46) }}
        >
          Te queda {regla.libre}% libre
        </span>
      )}

      {/* Pastilla de vidrio azul oscuro: se lee igual sobre el cielo que sobre la nube crema */}
      <p className="absolute bottom-1 left-4 inline-flex items-center gap-1.5 rounded-full bg-[rgba(16,30,70,0.42)] px-2.5 py-1 font-mono text-[10px] tracking-[0.1em] text-white uppercase ring-1 ring-white/20 backdrop-blur-md sm:left-8 [@media(prefers-reduced-transparency:reduce)]:bg-[#2a3d66]">
        <span aria-hidden="true" className="h-1 w-1 rounded-full bg-[#a9c2ff]" />
        Caso simulado · % del sueldo que te queda libre
      </p>
    </div>
  );
}
