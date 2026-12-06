"use client";

/**
 * "Cómo funciona" (fondo blanco; la tarjeta ancha es tinta, para dar contraste). Tres tarjetas con un dibujo de líneas vivo cada una:
 *   Lee tu informe       barras (una por deuda) que un barrido ilumina; la de tasa ilegal queda roja
 *   Cruza con la ley     una órbita con tres normas que giran y un punto que las va tocando
 *   Un semáforo honesto  un arco rojo / ámbar / verde con la aguja que cae en tu nivel
 * Y una tarjeta ancha: Quita te sigue cuidando (una curva con alertas que se encienden al pasar la luz).
 */
import { motion, useInView, useReducedMotion } from "motion/react";
import { useRef } from "react";
import { Rotulo, RIELES } from "@/components/landing/oscuro";

const ALTURAS = [34, 52, 28, 70, 44, 90, 38, 60, 30, 76, 48, 36, 64, 42, 58, 26, 82, 40, 54, 32, 68, 46];
const ROJA = 9;

function DibujoInforme() {
  return (
    <div className="relative flex h-full items-end justify-center gap-[7px] px-8 pb-10">
      {ALTURAS.map((a, i) => (
        <span
          key={i}
          className={`barrido w-[5px] rounded-full ${i === ROJA ? "bg-luzroja shadow-[0_0_14px_2px_rgba(229,56,59,0.45)]" : "bg-tinta/20"}`}
          style={{ height: `${a}%`, animationDelay: `${i * 0.09}s` }}
        />
      ))}
      <span className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-md bg-tinta px-2 py-0.5 font-mono text-[10px] tracking-wide whitespace-nowrap text-white">1 deuda sobre la tasa máxima</span>
      <span className="pointer-events-none absolute inset-x-0 bottom-9 h-px bg-gradient-to-r from-transparent via-tinta/20 to-transparent" />
    </div>
  );
}

const ORBITA = "M20,60 A80,26 0 1,1 180,60 A80,26 0 1,1 20,60";

function DibujoLey() {
  const reducir = useReducedMotion();
  const normas = ["19.496", "18.010", "C.C. 2515"];
  return (
    <svg viewBox="-12 -6 250 142" className="h-full w-full" aria-hidden="true">
      <line x1="0" y1="96" x2="200" y2="40" stroke="#0b1020" strokeOpacity="0.2" strokeDasharray="3 4" />
      <line x1="100" y1="0" x2="100" y2="130" stroke="#0b1020" strokeOpacity="0.14" strokeDasharray="3 4" />
      <path d={ORBITA} fill="none" stroke="#0b1020" strokeOpacity="0.85" strokeWidth="1.4" />
      <ellipse cx="100" cy="60" rx="14" ry="5" fill="none" stroke="#0148f6" strokeOpacity="0.8" />
      <ellipse cx="100" cy="104" rx="58" ry="16" fill="none" stroke="#0b1020" strokeOpacity="0.22" />
      {normas.map((n, i) => (
        <g key={n} transform={reducir ? `translate(${[20, 180, 100][i]},${[60, 60, 34][i]})` : undefined}>
          {!reducir && <animateMotion dur="9s" repeatCount="indefinite" begin={`${-i * 3}s`} path={ORBITA} />}
          <circle r="3.2" fill={i === 1 ? "#0148f6" : "#19b26b"} stroke="#fff" strokeWidth="1.2" />
          <g transform="translate(6,-12)">
            <rect width={n.length * 5.2 + 8} height="11" rx="2" fill="#0b1020" />
            <text x="4" y="8" fontSize="7" fontFamily="var(--f-mono)" fill="#fff">
              {n}
            </text>
          </g>
        </g>
      ))}
      <circle r="2.4" fill="#0148f6">
        {!reducir && <animateMotion dur="2.4s" repeatCount="indefinite" path="M0,96 L200,40" />}
      </circle>
    </svg>
  );
}

function DibujoSemaforo() {
  const ref = useRef<SVGSVGElement>(null);
  const enVista = useInView(ref, { once: true, amount: 0.6 });
  return (
    <svg ref={ref} viewBox="0 0 200 130" className="h-full w-full" aria-hidden="true">
      <path d="M30,108 A70,70 0 0,1 76,43" fill="none" stroke="#19b26b" strokeWidth="5" strokeLinecap="round" />
      <path d="M82,40 A70,70 0 0,1 124,42" fill="none" stroke="#f5a524" strokeWidth="5" strokeLinecap="round" />
      <path d="M130,45 A70,70 0 0,1 170,108" fill="none" stroke="#e5383b" strokeWidth="5" strokeLinecap="round" />
      <path d="M44,108 A56,56 0 0,1 156,108" fill="none" stroke="#0b1020" strokeOpacity="0.2" strokeDasharray="2 5" />
      <motion.g
        style={{ originX: "100px", originY: "108px" }}
        initial={{ rotate: -80 }}
        animate={enVista ? { rotate: [-80, 70, 38] } : undefined}
        transition={{ duration: 2.2, ease: [0.22, 1, 0.36, 1], times: [0, 0.55, 1] }}
      >
        <line x1="100" y1="108" x2="100" y2="62" stroke="#0b1020" strokeWidth="2.4" strokeLinecap="round" />
      </motion.g>
      <circle cx="100" cy="108" r="6" fill="#fff" stroke="#0b1020" strokeWidth="2.4" />
      <motion.g initial={{ opacity: 0, y: 6 }} animate={enVista ? { opacity: 1, y: 0 } : undefined} transition={{ delay: 2, duration: 0.4 }}>
        <rect x="8" y="8" width="68" height="15" rx="3" fill="#0b1020" />
        <text x="15" y="18.5" fontSize="7.5" fontFamily="var(--f-mono)" fill="#fff">
          57,8% · ROJO
        </text>
      </motion.g>
    </svg>
  );
}

const TARJETAS = [
  { titulo: "Lee tu informe de la CMF", texto: "Sube el PDF o una foto. Quita saca cada deuda, su acreedor, su tasa y sus días de mora.", Dibujo: DibujoInforme },
  { titulo: "Cruza cada deuda con la ley", texto: "Tasa máxima, prescripción, gastos de cobranza: cada hallazgo trae la norma que lo respalda.", Dibujo: DibujoLey },
  { titulo: "Un semáforo que no te miente", texto: "Cuánto de tu sueldo se va en cuotas, con el umbral de la CMF. Rojo es rojo.", Dibujo: DibujoSemaforo },
];

/** Curva ancha: alertas que se encienden cuando la luz pasa por ellas. */
const CAMINO = "M0,120 C80,118 120,70 200,74 S320,130 400,100 S520,30 600,44 S740,96 820,60 S940,20 1000,24";

function CurvaCuidado() {
  const reducir = useReducedMotion();
  const alertas = [
    { x: 20, y: 74, t: "90 días de mora", c: "#f5a524" },
    { x: 60, y: 44, t: "Tasa sobre el máximo", c: "#e5383b" },
    { x: 82, y: 60, t: "Llegó una demanda", c: "#e5383b", izq: true },
  ];
  return (
    <div className="pointer-events-none absolute inset-y-0 right-0 left-0 lg:left-[34%]" aria-hidden="true">
      <svg viewBox="0 0 1000 160" preserveAspectRatio="none" className="absolute inset-x-0 top-[22%] h-[56%] w-full">
        <defs>
          <filter id="brillo-cuidado" x="-20%" y="-50%" width="140%" height="200%">
            <feGaussianBlur stdDeviation="5" />
          </filter>
          <linearGradient id="borde-cuidado" x1="0" x2="1">
            <stop offset="0" stopColor="#fff" stopOpacity="0" />
            <stop offset="0.25" stopColor="#fff" stopOpacity="0.7" />
            <stop offset="1" stopColor="#fff" stopOpacity="0.9" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3, 4].map((i) => (
          <line key={i} x1={i * 250} x2={i * 250} y1="0" y2="160" stroke="#fff" strokeOpacity="0.06" vectorEffect="non-scaling-stroke" />
        ))}
        <path d="M0,140 C120,138 200,110 300,116 S480,140 600,100 S800,80 1000,70" fill="none" stroke="#fff" strokeOpacity="0.25" strokeDasharray="5 6" vectorEffect="non-scaling-stroke" />
        <path d={CAMINO} fill="none" stroke="#3a78ff" strokeWidth="6" filter="url(#brillo-cuidado)" opacity="0.8" vectorEffect="non-scaling-stroke" />
        <path d={CAMINO} fill="none" stroke="url(#borde-cuidado)" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
        {!reducir && (
          <circle r="5" fill="#fff" filter="url(#brillo-cuidado)">
            <animateMotion dur="7s" repeatCount="indefinite" path={CAMINO} />
          </circle>
        )}
      </svg>
      {alertas.map((a, i) => (
        <span key={a.t} className="absolute" style={{ left: `${a.x}%`, top: `${22 + (a.y / 160) * 56}%` }}>
          <span className="alerta-titila absolute -top-[5px] -left-[5px] h-[10px] w-[10px] rounded-full" style={{ background: a.c, boxShadow: `0 0 12px 3px ${a.c}`, animationDelay: `${(a.x / 100) * 7 - 0.3}s` }} />
          <span className={`absolute -top-8 ${"izq" in a ? "right-2" : "left-2"} rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[10px] tracking-[0.06em] whitespace-nowrap text-white/85 uppercase ring-1 ring-white/15 backdrop-blur`} style={{ animationDelay: `${i}s` }}>
            {a.t}
          </span>
        </span>
      ))}
    </div>
  );
}

export function ComoFunciona() {
  return (
    <section id="como-funciona" aria-labelledby="como-titulo" className={`relative scroll-mt-16 bg-white text-tinta ${RIELES}`}>
      <Rotulo>Diagnóstico</Rotulo>
      <div className="mx-auto max-w-[1180px] px-4 pt-24 pb-24 sm:px-8 lg:pt-28">
        <div className="grid max-w-[620px] gap-4">
          <h2 id="como-titulo" className="font-display text-[2.2rem] leading-[1.05] font-bold tracking-[-0.03em] text-balance sm:text-[2.8rem]">
            El diagnóstico que tu deuda necesita
          </h2>
          <p className="max-w-[54ch] text-[16px] leading-relaxed text-suave">
            El 14,1% de quienes tienen deudas en Chile destina más de la mitad del sueldo a pagarlas (CMF, 2025). Quita parte por leer lo que de verdad debes.
          </p>
        </div>

        <div className="mt-14 grid overflow-hidden rounded-[20px] border border-linea bg-white shadow-[0_1px_2px_rgba(11,16,32,0.04)] md:grid-cols-3">
          {TARJETAS.map(({ titulo, texto, Dibujo }, i) => (
            <article key={titulo} className={`group grid grid-rows-[220px_auto] ${i > 0 ? "border-t border-linea md:border-t-0 md:border-l" : ""}`}>
              <div className="relative overflow-hidden bg-[radial-gradient(60%_60%_at_50%_55%,rgba(1,72,246,0.08),transparent_70%)] transition-[background] duration-500 group-hover:bg-[radial-gradient(70%_70%_at_50%_55%,rgba(1,72,246,0.16),transparent_70%)]">
                <Dibujo />
              </div>
              <div className="grid content-start gap-2 px-6 pt-2 pb-8">
                <h3 className="text-[17px] font-semibold">{titulo}</h3>
                <p className="text-[14px] leading-relaxed text-suave">{texto}</p>
              </div>
            </article>
          ))}
        </div>

        <article className="relative mt-6 grid min-h-[260px] overflow-hidden rounded-[20px] bg-tinta text-white lg:min-h-[240px]">
          <CurvaCuidado />
          <div className="relative grid max-w-[360px] content-center gap-2 p-8 lg:p-10">
            <h3 className="font-display text-[1.6rem] leading-tight font-bold tracking-[-0.02em]">Te sigue cuidando</h3>
            <p className="text-[14px] leading-relaxed text-white/60">
              Si una deuda se acerca a los 90 días de mora, te cobran sobre la tasa máxima o llega una demanda, Quita te avisa antes, con la fecha y la norma.
            </p>
          </div>
        </article>
      </div>
    </section>
  );
}
