"use client";

/**
 * "Cómo funciona" (id como-funciona), con el lenguaje de hoja técnica de la portada (referencia: la
 * sección "Dedicated" de wafer.ai): encabezado a la izquierda, una nube de puntos grises arriba a la
 * derecha, y un bloque de bordes compartidos con tres celdas de dibujo de líneas y una fila ancha.
 *   Lee tu informe       barras (una por deuda) sobre un plato; un cursor las lee y una queda roja
 *   Cruza con la ley     una elipse con tres normas en chips que orbitan y una deuda que la atraviesa
 *   Un semáforo honesto  un dial con los umbrales de la CMF (30% y 50%) y una aguja que cae en rojo
 *   Te sigue cuidando    una curva sobre grilla gris; un punto la recorre y enciende los tres hitos
 * Monocromo (tinta con opacidades); el color solo en los puntos del semáforo y un acento azul.
 * Movimiento: solo transform y opacity, lento; con reduced motion queda un cuadro quieto.
 */
import { motion, useInView } from "motion/react";
import { useEffect, useRef } from "react";
import { CieloMosaico } from "@/components/landing/mosaico";
import { Hoja } from "@/components/landing/oscuro";
import { SALIDA } from "@/components/movimiento";
import { useReducirMovimiento } from "@/components/landing/reducir";

const TINTA = "#0b1020";
const AZUL = "#0148f6";
const VERDE = "#19b26b";
const AMBAR = "#f5a524";
const ROJO = "#e5383b";

/** Entrada al aparecer: una vez, 12 px → 0 en 0,6 s. */
const entrada = (retraso = 0) =>
  ({
    initial: { opacity: 0, y: 12 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, amount: 0.25 },
    transition: { duration: 0.6, ease: SALIDA, delay: retraso },
  }) as const;

/** Animaciones propias de la sección (solo con movimiento permitido). */
const CSS = `
.dg-barra { opacity: .5; }
.dg-cursor { opacity: 0; }
@media (prefers-reduced-motion: no-preference) {
  .dg-barra { animation: dg-lee 3.6s linear infinite; }
  .dg-cursor { animation: dg-cursor 3.6s linear infinite; }
}
@keyframes dg-lee {
  0% { opacity: .28; }
  6% { opacity: 1; }
  24%, 100% { opacity: .28; }
}
@keyframes dg-cursor {
  0% { opacity: 0; transform: translateX(0); }
  6% { opacity: 1; transform: translateX(0); }
  46.8% { opacity: 1; transform: translateX(252px); }
  53%, 100% { opacity: 0; transform: translateX(252px); }
}
`;

/** Chip mono de las ilustraciones (como "400 TOK/S"): fondo gris claro, texto tinta. */
function Chip({ x, y, texto, punto }: { x: number; y: number; texto: string; punto?: string }) {
  const ancho = texto.length * 5.25 + (punto ? 20 : 10);
  return (
    <g transform={`translate(${x},${y})`}>
      <rect width={ancho} height="14" rx="2" fill="#eef0f4" />
      {punto && <circle cx="8" cy="7" r="2.6" fill={punto} />}
      <text x={punto ? 15 : 5} y="9.9" fontSize="8.2" letterSpacing="0.4" className="font-mono uppercase" fill={TINTA}>
        {texto}
      </text>
    </g>
  );
}

/* ---------- 1. Lee tu informe: barras sobre un plato, un cursor que las lee ---------- */

const ALTURAS = [34, 52, 28, 70, 44, 90, 38, 60, 30, 76, 48, 36, 64, 42, 58, 26, 82, 40, 54, 32, 68, 46];
const ROJA = 9;
const X0 = 52;
const PASO = 12;
const BASE = 176;

function DibujoInforme() {
  const xr = X0 + ROJA * PASO;
  const yr = BASE - ALTURAS[ROJA] * 1.2;
  return (
    <svg viewBox="0 0 360 240" className="h-full w-full" aria-hidden="true">
      <defs>
        <radialGradient id="dg-sombra-plato">
          <stop offset="0" stopColor={TINTA} stopOpacity="0.1" />
          <stop offset="1" stopColor={TINTA} stopOpacity="0" />
        </radialGradient>
        <linearGradient id="dg-plato" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#f1f3f7" />
          <stop offset="1" stopColor="#ffffff" />
        </linearGradient>
      </defs>
      <ellipse cx="180" cy="200" rx="170" ry="26" fill="url(#dg-sombra-plato)" />
      {/* Plato: borde, espesor y anillos de puntos */}
      <path d="M14,186 A166,34 0 0,0 346,186" fill="none" stroke={TINTA} strokeOpacity="0.12" />
      <ellipse cx="180" cy={BASE} rx="166" ry="34" fill="url(#dg-plato)" stroke={TINTA} strokeOpacity="0.2" />
      <ellipse cx="180" cy={BASE} rx="134" ry="26" fill="none" stroke={TINTA} strokeOpacity="0.28" strokeWidth="1.5" strokeDasharray="0.1 5" strokeLinecap="round" />
      <ellipse cx="180" cy={BASE} rx="98" ry="18" fill="none" stroke={TINTA} strokeOpacity="0.2" strokeWidth="1.5" strokeDasharray="0.1 5" strokeLinecap="round" />
      <line x1="40" y1={BASE} x2="320" y2={BASE} stroke={TINTA} strokeOpacity="0.18" />
      {/* Una barra por deuda */}
      {ALTURAS.map((a, i) =>
        i === ROJA ? null : (
          <line
            key={i}
            className="dg-barra"
            x1={X0 + i * PASO}
            x2={X0 + i * PASO}
            y1={BASE}
            y2={BASE - a * 1.2}
            stroke={TINTA}
            strokeWidth="1.6"
            strokeLinecap="round"
            style={{ animationDelay: `${i * 0.07}s` }}
          />
        ),
      )}
      <line x1={xr} x2={xr} y1={BASE} y2={yr} stroke={ROJO} strokeWidth="2.2" strokeLinecap="round" />
      {/* Cursor de lectura */}
      <g className="dg-cursor">
        <line x1={X0} x2={X0} y1="80" y2={BASE + 8} stroke={TINTA} strokeOpacity="0.45" strokeDasharray="2 3" />
        <circle cx={X0} cy={BASE} r="2.4" fill={TINTA} />
      </g>
      {/* La deuda sobre la tasa máxima */}
      <path d={`M${xr},${yr} L${xr + 14},${yr - 22} L${xr + 22},${yr - 22}`} fill="none" stroke={TINTA} strokeOpacity="0.55" />
      <circle cx={xr} cy={yr} r="3.4" fill={TINTA} stroke="#fff" strokeWidth="1.4" />
      <Chip x={xr + 24} y={yr - 29} texto="Sobre la tasa máxima" />
    </svg>
  );
}

/* ---------- 2. Cruza con la ley: elipse con normas en chips que orbitan ---------- */

const ORBITA = "M50,108 A130,40 0 1,1 310,108 A130,40 0 1,1 50,108";
const NORMAS = [
  { n: "Ley 19.496", c: TINTA },
  { n: "Ley 18.010", c: AZUL },
  { n: "C.C. 2515", c: TINTA },
];

function DibujoLey() {
  const reducir = useReducirMovimiento();
  const svg = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (reducir) svg.current?.pauseAnimations();
    else svg.current?.unpauseAnimations();
  }, [reducir]);
  return (
    <svg ref={svg} viewBox="0 0 360 240" className="h-full w-full" aria-hidden="true">
      <defs>
        <radialGradient id="dg-sombra-ley">
          <stop offset="0" stopColor={TINTA} stopOpacity="0.09" />
          <stop offset="1" stopColor={TINTA} stopOpacity="0" />
        </radialGradient>
      </defs>
      {/* Rayos de perspectiva, muy tenues */}
      {[-60, -32, -12, 12, 32, 60, 120, 148, 168, 192, 212, 240].map((g) => (
        <line
          key={g}
          x1="180"
          y1="108"
          x2={180 + Math.cos((g * Math.PI) / 180) * 240}
          y2={108 + Math.sin((g * Math.PI) / 180) * 240}
          stroke={TINTA}
          strokeOpacity="0.05"
        />
      ))}
      <ellipse cx="180" cy="122" rx="150" ry="44" fill="url(#dg-sombra-ley)" />
      <line x1="180" y1="18" x2="180" y2="228" stroke={TINTA} strokeOpacity="0.4" strokeDasharray="4 4" />
      <ellipse cx="180" cy="192" rx="80" ry="22" fill="none" stroke={TINTA} strokeOpacity="0.38" strokeWidth="1.2" />
      <path d={ORBITA} fill="none" stroke={TINTA} strokeWidth="1.6" />
      <ellipse cx="180" cy="108" rx="16" ry="5" fill="#fff" stroke={TINTA} strokeOpacity="0.85" strokeWidth="1.2" />
      {/* La deuda cruza el plano de las normas */}
      <line x1="34" y1="58" x2="330" y2="158" stroke={TINTA} strokeOpacity="0.5" strokeDasharray="5 5" />
      <circle cx="330" cy="158" r="2.2" fill={TINTA} fillOpacity="0.6" />
      <circle r="2.8" fill={TINTA}>
        <animateMotion dur="6s" repeatCount="indefinite" path="M34,58 L330,158" />
      </circle>
      {NORMAS.map(({ n, c }, i) => (
        <g key={n}>
          <animateMotion dur="27s" repeatCount="indefinite" begin={`${-i * 9 - 2}s`} path={ORBITA} />
          <rect x="-3" y="-3" width="6" height="6" fill={c} />
          <Chip x={-n.length * 2.6 - 5} y={-25} texto={n} />
        </g>
      ))}
    </svg>
  );
}

/* ---------- 3. Un semáforo honesto: dial con umbrales y aguja ---------- */

const CX = 180;
const CY = 180;
const R = 118;
/** Punto del dial para un % de sueldo (0 a la izquierda, 100 a la derecha). */
const enDial = (v: number, r: number) => {
  const a = Math.PI * (1 - v / 100);
  return [CX + Math.cos(a) * r, CY - Math.sin(a) * r] as const;
};
const VALOR = 57.8;

function DibujoSemaforo() {
  const ref = useRef<SVGSVGElement>(null);
  const enVista = useInView(ref, { once: true, amount: 0.6 });
  const giro = (v: number) => ((v - 50) / 100) * 180;
  return (
    <svg ref={ref} viewBox="0 0 360 240" className="h-full w-full" aria-hidden="true">
      <defs>
        <radialGradient id="dg-sombra-dial">
          <stop offset="0" stopColor={TINTA} stopOpacity="0.1" />
          <stop offset="1" stopColor={TINTA} stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx={CX} cy={CY + 14} rx="160" ry="30" fill="url(#dg-sombra-dial)" />
      <ellipse cx={CX} cy={CY} rx="150" ry="24" fill="none" stroke={TINTA} strokeOpacity="0.12" />
      <path d={`M${CX - 134},${CY} A134,134 0 0,1 ${CX + 134},${CY}`} fill="none" stroke={TINTA} strokeOpacity="0.14" />
      <path d={`M${CX - 94},${CY} A94,94 0 0,1 ${CX + 94},${CY}`} fill="none" stroke={TINTA} strokeOpacity="0.3" strokeWidth="1.4" strokeDasharray="0.1 5" strokeLinecap="round" />
      {/* Marcas cada 5%; largas en los umbrales */}
      {Array.from({ length: 21 }, (_, k) => {
        const v = k * 5;
        const larga = v === 0 || v === 30 || v === 50 || v === 100;
        const [x1, y1] = enDial(v, larga ? 100 : 108);
        const [x2, y2] = enDial(v, R);
        return <line key={v} x1={x1} y1={y1} x2={x2} y2={y2} stroke={TINTA} strokeOpacity={larga ? 0.75 : 0.32} />;
      })}
      <path d={`M${CX - R},${CY} A${R},${R} 0 0,1 ${CX + R},${CY}`} fill="none" stroke={TINTA} strokeWidth="1.6" />
      {/* Rótulos de los umbrales de la CMF */}
      <text x={enDial(30, 146)[0]} y={enDial(30, 146)[1]} fontSize="8.2" textAnchor="middle" className="font-mono" fill={TINTA} fillOpacity="0.55">
        30%
      </text>
      <text x={CX} y={CY - 146} fontSize="8.2" textAnchor="middle" className="font-mono uppercase" fill={TINTA} fillOpacity="0.55">
        50% CMF
      </text>
      {/* Un punto por zona: verde, ámbar, rojo */}
      {[
        [15, VERDE],
        [40, AMBAR],
        [76, ROJO],
      ].map(([v, c]) => {
        const [x, y] = enDial(v as number, R);
        return <circle key={c} cx={x} cy={y} r="4.4" fill={c as string} stroke="#fff" strokeWidth="1.6" />;
      })}
      <motion.g
        style={{ originX: 0.5, originY: 1 }}
        initial={{ rotate: -90 }}
        animate={enVista ? { rotate: [-90, giro(72), giro(VALOR)] } : undefined}
        transition={{ duration: 2.2, ease: [0.22, 1, 0.36, 1], times: [0, 0.55, 1] }}
      >
        <line x1={CX} y1={CY} x2={CX} y2={CY - 90} stroke={TINTA} strokeWidth="2" strokeLinecap="round" />
      </motion.g>
      <circle cx={CX} cy={CY} r="5.5" fill="#fff" stroke={TINTA} strokeWidth="1.6" />
      <motion.g initial={{ opacity: 0 }} animate={enVista ? { opacity: 1 } : undefined} transition={{ delay: 1.9, duration: 0.5 }}>
        <Chip x={CX + 60} y={CY - 150} texto="57,8% · rojo" punto={ROJO} />
      </motion.g>
    </svg>
  );
}

const TARJETAS = [
  { titulo: "Lee tu informe de la CMF", texto: "Sube el PDF o una foto. Quita saca cada deuda, su acreedor, su tasa y sus días de mora.", Dibujo: DibujoInforme },
  { titulo: "Cruza cada deuda con la ley", texto: "Tasa máxima, prescripción, gastos de cobranza: cada hallazgo trae la norma que lo respalda.", Dibujo: DibujoLey },
  { titulo: "Un semáforo que no te miente", texto: "Cuánto de tu sueldo se va en cuotas, con el umbral de la CMF. Rojo es rojo.", Dibujo: DibujoSemaforo },
];

/* ---------- 4. Te sigue cuidando: curva sobre grilla, un punto la recorre ---------- */

const CAMINO = "M0,215 C80,213 120,160 200,158 S300,192 380,178 S480,92 550,96 S650,66 720,38";
const FANTASMA = "M0,248 C110,246 190,228 280,225 S420,230 500,208 S620,168 720,152";
const VUELTA = 9000;
const HITOS = [
  { x: 200, y: 158, t: "90 días de mora", c: AMBAR, lugar: "bottom-2.5 left-2.5" },
  { x: 380, y: 178, t: "Tasa sobre el máximo", c: ROJO, lugar: "top-3 left-1/2 -translate-x-1/2" },
  { x: 550, y: 96, t: "Llegó una demanda", c: ROJO, lugar: "bottom-2.5 right-2.5" },
];

function CurvaCuidado() {
  const reducir = useReducirMovimiento();
  const caja = useRef<HTMLDivElement>(null);
  const camino = useRef<SVGPathElement>(null);
  const luz = useRef<SVGGElement>(null);
  const puntos = useRef<(HTMLSpanElement | null)[]>([]);
  const anillos = useRef<(HTMLSpanElement | null)[]>([]);
  const rotulos = useRef<(HTMLSpanElement | null)[]>([]);
  const enVista = useInView(caja, { amount: 0.2 });

  useEffect(() => {
    const path = camino.current;
    const g = luz.current;
    if (!path || !g || reducir || !enVista) return;
    const largo = path.getTotalLength();
    // Dónde cae cada hito sobre el camino (fracción del largo), para encenderlo justo cuando pasa la luz.
    const fr = HITOS.map(({ x, y }) => {
      let mejor = 0;
      let dist = Infinity;
      for (let i = 0; i <= 300; i++) {
        const q = path.getPointAtLength((largo * i) / 300);
        const d = (q.x - x) ** 2 + (q.y - y) ** 2;
        if (d < dist) {
          dist = d;
          mejor = i / 300;
        }
      }
      return mejor;
    });
    let raf = 0;
    const t0 = performance.now();
    const cuadro = (t: number) => {
      const p = ((t - t0) / VUELTA) % 1;
      const q = path.getPointAtLength(p * largo);
      g.setAttribute("transform", `translate(${q.x.toFixed(1)} ${q.y.toFixed(1)})`);
      g.style.opacity = String(Math.max(0, Math.min(1, p / 0.04, (1 - p) / 0.04)));
      fr.forEach((f, i) => {
        const d = p - f;
        const activo = d >= 0 ? Math.max(0, 1 - d / 0.7) : 0;
        const punto = puntos.current[i];
        const anillo = anillos.current[i];
        const rotulo = rotulos.current[i];
        if (punto) {
          const golpe = d >= 0 && d < 0.05 ? Math.sin((d / 0.05) * Math.PI) : 0;
          punto.style.opacity = String(0.6 + 0.4 * activo);
          punto.style.transform = `scale(${1 + 0.6 * golpe})`;
        }
        if (anillo) {
          const k = d >= 0 && d < 0.16 ? d / 0.16 : 1;
          anillo.style.opacity = String(0.7 * (1 - k));
          anillo.style.transform = `scale(${0.6 + 2 * k})`;
        }
        if (rotulo) rotulo.style.opacity = String(0.62 + 0.38 * activo);
      });
      raf = requestAnimationFrame(cuadro);
    };
    raf = requestAnimationFrame(cuadro);
    return () => cancelAnimationFrame(raf);
  }, [reducir, enVista]);

  return (
    <div ref={caja} className="relative flex items-center overflow-hidden px-0 py-6 lg:py-0" aria-hidden="true">
      {/* Grilla gris tenue que se desvanece hacia el texto */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,rgb(11_16_32/0.07)_1px,transparent_1px),linear-gradient(to_bottom,rgb(11_16_32/0.07)_1px,transparent_1px)] bg-[size:64px_64px] bg-[position:-1px_-1px] [mask-image:linear-gradient(to_right,transparent,#000_28%,#000_90%,transparent)]" />
      <div className="relative -mx-[15%] aspect-[720/260] w-[130%] shrink-0 sm:mx-0 sm:w-full">
        <svg viewBox="0 0 720 260" className="absolute inset-0 h-full w-full overflow-visible">
          <defs>
            <radialGradient id="dg-sombra-curva">
              <stop offset="0" stopColor={TINTA} stopOpacity="0.12" />
              <stop offset="1" stopColor={TINTA} stopOpacity="0" />
            </radialGradient>
            <radialGradient id="dg-halo">
              <stop offset="0" stopColor={TINTA} stopOpacity="0.22" />
              <stop offset="1" stopColor={TINTA} stopOpacity="0" />
            </radialGradient>
          </defs>
          {/* Sombreado gris suave bajo los tramos de la curva */}
          <ellipse cx="560" cy="104" rx="110" ry="40" fill="url(#dg-sombra-curva)" />
          <ellipse cx="300" cy="186" rx="120" ry="36" fill="url(#dg-sombra-curva)" opacity="0.7" />
          <path d={FANTASMA} fill="none" stroke={TINTA} strokeOpacity="0.3" strokeWidth="1.2" strokeDasharray="4 6" />
          <path ref={camino} d={CAMINO} fill="none" stroke={TINTA} strokeWidth="1.8" strokeLinecap="round" />
          <g ref={luz} style={{ opacity: 0 }}>
            <circle r="22" fill="url(#dg-halo)" />
            <circle r="4.6" fill="#fff" stroke={TINTA} strokeWidth="1.8" />
            <circle r="1.6" fill={TINTA} />
          </g>
        </svg>
        {HITOS.map((h, i) => (
          <span key={h.t} className="absolute h-0 w-0" style={{ left: `${(h.x / 720) * 100}%`, top: `${(h.y / 260) * 100}%` }}>
            <span
              ref={(el) => {
                anillos.current[i] = el;
              }}
              className="absolute -top-[9px] -left-[9px] h-[18px] w-[18px] rounded-full border opacity-0"
              style={{ borderColor: h.c }}
            />
            <span
              ref={(el) => {
                puntos.current[i] = el;
              }}
              className="absolute -top-[4.5px] -left-[4.5px] h-[9px] w-[9px] rounded-full ring-2 ring-white"
              style={{ background: h.c }}
            />
            <span
              ref={(el) => {
                rotulos.current[i] = el;
              }}
              className={`absolute ${h.lugar} rounded-[3px] bg-[#eef0f4] px-1.5 py-[3px] font-mono text-[9px] leading-none tracking-[0.06em] whitespace-nowrap text-tinta uppercase sm:text-[10px]`}
            >
              {h.t}
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * Máscara de la nube: una cúpula (la base pegada a la grilla) cruzada con una trama de puntos redondos,
 * así la nube se lee como el ASCII de la referencia y no como una mancha.
 */
const DOMO = "radial-gradient(ellipse 50% 100% at 50% 100%, #000 40%, transparent 92%)";
const TRAMA = "radial-gradient(circle, #000 1.2px, transparent 1.6px)";
const TRAMA_NUBE: React.CSSProperties = {
  maskImage: `${DOMO}, ${TRAMA}`,
  WebkitMaskImage: `${DOMO}, ${TRAMA}`,
  maskSize: "100% 100%, 5px 5px",
  WebkitMaskSize: "100% 100%, 5px 5px",
  maskComposite: "intersect",
  WebkitMaskComposite: "source-in",
};

export function ComoFunciona() {
  return (
    <Hoja id="como-funciona" rotulo="Diagnóstico" etiqueta="como-titulo" className="px-5 pt-24 pb-16 sm:px-10 lg:px-[72px] lg:pt-28 lg:pb-20">
      <style href="quita-diagnostico" precedence="default">
        {CSS}
      </style>

      <div className="relative">
        {/* Nube de puntos grises, como el ASCII de la referencia: decorativa, detrás y a la derecha */}
        <div aria-hidden="true" className="pointer-events-none absolute right-[2%] bottom-0 hidden h-[300px] w-[400px] overflow-hidden opacity-70 lg:block xl:w-[470px]" style={TRAMA_NUBE}>
          {/* El lienzo es más grande que la caja: así la caja muestra solo el cúmulo grande de la foto. */}
          <div className="absolute bottom-0 left-1/2 -ml-[700px] h-[558px] w-[1000px]">
            <CieloMosaico tono="puntos" celda={2} />
          </div>
        </div>
        <motion.div {...entrada()} className="relative grid max-w-[560px] gap-5 pb-12 lg:pb-16">
          <h2 id="como-titulo" className="portada-h2 text-tinta">
            El diagnóstico que tu deuda necesita
          </h2>
          <p className="max-w-[56ch] text-[15px] leading-relaxed text-suave">
            El 14,1% de quienes tienen deudas en Chile destina más de la mitad del sueldo a pagarlas (CMF, 2025). Quita parte por leer lo que de verdad debes.
          </p>
        </motion.div>
      </div>

      <div className="relative overflow-hidden rounded-lg border border-linea bg-white">
        <div className="grid lg:grid-cols-3">
          {TARJETAS.map(({ titulo, texto, Dibujo }, i) => (
            <motion.article
              key={titulo}
              {...entrada(0.06 * i)}
              className={`group relative grid grid-rows-[232px_auto] ${i > 0 ? "border-t border-linea lg:border-t-0 lg:border-l" : ""}`}
            >
              <div className="relative overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(55%_55%_at_50%_62%,rgb(11_16_32/0.045),transparent_72%)] opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
                <div className="relative mx-auto h-full max-w-[400px]">
                  <Dibujo />
                </div>
              </div>
              <div className="grid content-start gap-1.5 px-6 pt-1 pb-7 lg:px-7">
                <h3 className="portada-h3 text-tinta">{titulo}</h3>
                <p className="max-w-[44ch] text-[14px] leading-relaxed text-suave">{texto}</p>
              </div>
            </motion.article>
          ))}
        </div>

        <motion.article {...entrada(0.1)} className="relative grid border-t border-linea lg:grid-cols-[minmax(0,330px)_1fr]">
          <div className="relative z-[1] grid content-center gap-2.5 px-6 pt-8 lg:py-12 lg:pr-0 lg:pl-9">
            <h3 className="text-[1.5rem] leading-[1.1] font-medium tracking-[-0.035em] text-tinta">Te sigue cuidando</h3>
            <p className="max-w-[40ch] text-[14px] leading-relaxed text-suave">
              Si una deuda se acerca a los 90 días de mora, te cobran sobre la tasa máxima o llega una demanda, Quita te avisa antes, con la fecha y la norma.
            </p>
          </div>
          <CurvaCuidado />
        </motion.article>
      </div>
    </Hoja>
  );
}
