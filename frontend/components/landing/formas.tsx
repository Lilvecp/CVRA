"use client";

/**
 * "Cuatro formas de usar Quita" (id formas), con el lenguaje de la portada (referencia: "Four ways"
 * de wafer.ai): cuatro tarjetas blancas con borde y radio chico; arriba de cada una un render isométrico
 * en grises (caras blancas y grises, trazo tinta fino, sombra gris suave debajo) hecho aquí en SVG.
 *   Diagnóstico    un semáforo: sus tres luces se encienden por turno (más rápido al pasar el mouse)
 *   Quita negocia  un teléfono en su base, pantalla azul tenue, la voz del agente y ondas que salen
 *   Abogado        un timbre sobre una propuesta: al pasar el mouse baja y deja el sello
 *   Para estudios  una bandeja con carpetas: al pasar el mouse sube el caso nuevo
 * Color: solo las luces del semáforo y el azul de Quita, uno por dibujo y con significado.
 * Movimiento: solo transform y opacity; con reduced motion, cuadro quieto.
 */
import { motion } from "motion/react";
import Link from "next/link";
import { Hoja } from "@/components/landing/oscuro";
import { SALIDA } from "@/components/movimiento";
import { PRECIO_SUSCRIPCION } from "@/components/suscripcion";
import { clp } from "@/lib/api";

const TINTA = "#0b1020";
const AZUL = "#0148f6";

/* ---------- Isometría mínima ---------- */

type P3 = [number, number, number];
const S = 21;
const CX = 120;
const CY = 92;
const xy = ([x, y, z]: P3): [number, number] => [CX + (x - y) * 0.866 * S, CY + (x + y) * 0.5 * S - z * S];
const p = (v: P3) => xy(v).map((n) => n.toFixed(1)).join(",");
const poli = (pts: P3[]) => pts.map(p).join(" ");

/** Caras: arriba blanca, la izquierda (y+d) gris clara, la derecha (x+w) gris. */
const CARAS = { tope: "#ffffff", izq: "#f1f3f7", der: "#e3e7ee" };

function Prisma({ o, t, tope = CARAS.tope, izq = CARAS.izq, der = CARAS.der }: { o: P3; t: P3; tope?: string; izq?: string; der?: string }) {
  const [x, y, z] = o;
  const [w, d, h] = t;
  return (
    <g stroke={TINTA} strokeOpacity="0.72" strokeWidth="0.9" strokeLinejoin="round">
      <polygon fill={izq} points={poli([[x, y + d, z], [x + w, y + d, z], [x + w, y + d, z + h], [x, y + d, z + h]])} />
      <polygon fill={der} points={poli([[x + w, y, z], [x + w, y + d, z], [x + w, y + d, z + h], [x + w, y, z + h]])} />
      <polygon fill={tope} points={poli([[x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h]])} />
    </g>
  );
}

/** Puntos de un círculo sobre una cara de "y" constante, desde el ángulo a0 al a1. */
const arcoCaraY = (cx: number, y: number, cz: number, r: number, a0 = 0, a1 = Math.PI * 2, n = 24) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / n;
    return [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r] as P3;
  });
/** Puntos de un círculo sobre una cara de "z" constante (arriba). */
const circuloTope = (cx: number, cy: number, z: number, r: number, n = 28) =>
  poli(Array.from({ length: n }, (_, i) => [cx + Math.cos((i / n) * Math.PI * 2) * r, cy + Math.sin((i / n) * Math.PI * 2) * r, z] as P3));

/** Sombra gris suave en el piso, bajo el objeto. */
function Sombra({ id, c, rx, ry }: { id: string; c: P3; rx: number; ry: number }) {
  const [x, y] = xy(c);
  return (
    <>
      <defs>
        <radialGradient id={id}>
          <stop offset="0" stopColor={TINTA} stopOpacity="0.16" />
          <stop offset="0.6" stopColor={TINTA} stopOpacity="0.05" />
          <stop offset="1" stopColor={TINTA} stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx={x} cy={y + 2} rx={rx} ry={ry} fill={`url(#${id})`} />
    </>
  );
}

/* ---------- Animaciones propias (hover en la tarjeta: .fm-carta:hover) ---------- */

const CSS = `
.fm-sello, .fm-sube, .fm-marca, .fm-sombra-sello { transition: transform .5s cubic-bezier(.16,1,.3,1), opacity .4s ease; }
.fm-sello { transform: translateY(-18px); }
.fm-carta:hover .fm-sello { transform: translateY(0); }
.fm-marca { opacity: 0; transition-delay: 0s; }
.fm-carta:hover .fm-marca { opacity: 1; transition-delay: .3s; }
.fm-sombra-sello { opacity: .35; }
.fm-carta:hover .fm-sombra-sello { opacity: 1; }
.fm-carta:hover .fm-sube { transform: translateY(-15px); }
.fm-voz { transform-box: fill-box; transform-origin: center; }
@media (prefers-reduced-motion: no-preference) {
  .fm-luz { opacity: .1; animation: fm-luz 4.5s steps(1) infinite; }
  .fm-luz-1 { animation-delay: -3s; }
  .fm-luz-2 { animation-delay: -1.5s; }
  .fm-carta:hover .fm-luz { animation-duration: 1.5s; }
  .fm-carta:hover .fm-luz-1 { animation-delay: -1s; }
  .fm-carta:hover .fm-luz-2 { animation-delay: -.5s; }
  .fm-voz { animation: fm-voz 1.6s ease-in-out infinite; }
  .fm-carta:hover .fm-voz { animation-duration: .8s; }
  .fm-onda { opacity: 0; animation: fm-onda 2.4s ease-out infinite; }
  .fm-carta:hover .fm-onda { animation-duration: 1.2s; }
}
@keyframes fm-luz { 0% { opacity: 1; } 33.33% { opacity: .1; } }
@keyframes fm-voz { 0%, 100% { transform: scaleY(.45); } 50% { transform: scaleY(1); } }
@keyframes fm-onda {
  0% { opacity: 0; transform: translateX(-6px); }
  30% { opacity: 1; }
  100% { opacity: 0; transform: translateX(8px); }
}
`;

/* ---------- Diagnóstico: semáforo ---------- */

/** Escala un dibujo alrededor del centro de la isometría. */
const escala = (k: number, dx = 0, dy = 0) => `translate(${CX + dx} ${CY + dy}) scale(${k}) translate(${-CX} ${-CY})`;

/** Segmento entre dos puntos 3D. */
function Linea({ a, b, o = 0.3, w = 0.8, color = TINTA }: { a: P3; b: P3; o?: number; w?: number; color?: string }) {
  const [x1, y1] = xy(a);
  const [x2, y2] = xy(b);
  return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeOpacity={o} strokeWidth={w} strokeLinecap="round" />;
}

function IsoSemaforo() {
  // Orden real del semáforo: verde, ámbar, rojo. La luz 0 es la de abajo.
  const luces = [
    { z: 1.86, c: "#19b26b" },
    { z: 2.84, c: "#f5a524" },
    { z: 3.82, c: "#e5383b" },
  ];
  return (
    <svg viewBox="0 0 240 160" className="h-full w-full" aria-hidden="true">
      <g transform={escala(0.97, 0, 37)}>
        <Sombra id="fm-sombra-semaforo" c={[0, 0, 0]} rx={50} ry={15} />
        <Prisma o={[-0.65, -0.65, 0]} t={[1.3, 1.3, 0.16]} />
        {[
          [-0.45, -0.45],
          [0.45, -0.45],
          [-0.45, 0.45],
          [0.45, 0.45],
        ].map(([x, y]) => (
          <circle key={`${x}${y}`} cx={xy([x, y, 0.16])[0]} cy={xy([x, y, 0.16])[1]} r="1.1" fill={TINTA} fillOpacity="0.45" />
        ))}
        <Prisma o={[-0.12, -0.12, 0.16]} t={[0.24, 0.24, 1.2]} />
        {/* Tablero de fondo con nervaduras */}
        <Prisma o={[-0.85, -0.5, 1.24]} t={[1.7, 0.08, 3.28]} />
        {[-0.78, -0.7, -0.62, 0.62, 0.7, 0.78].map((x) => (
          <Linea key={x} a={[x, -0.42, 1.34]} b={[x, -0.42, 4.42]} o={0.22} />
        ))}
        <Prisma o={[-0.55, -0.42, 1.36]} t={[1.1, 0.84, 2.96]} />
        {/* Rejilla en la cara derecha */}
        {Array.from({ length: 18 }, (_, i) => 1.52 + i * 0.155).map((z) => (
          <Linea key={z} a={[0.55, -0.34, z]} b={[0.55, 0.34, z]} o={0.2} w={0.7} />
        ))}
        <Prisma o={[-0.6, -0.47, 4.32]} t={[1.2, 0.94, 0.07]} />
        {luces.map((l, i) => (
          <g key={l.c}>
            <polygon points={poli(arcoCaraY(0, 0.42, l.z, 0.32))} fill={CARAS.der} stroke={TINTA} strokeOpacity="0.55" strokeWidth="0.8" />
            <polygon className={`fm-luz fm-luz-${i}`} points={poli(arcoCaraY(0, 0.42, l.z, 0.32))} fill={l.c} stroke={TINTA} strokeOpacity="0.55" strokeWidth="0.8" />
            {/* Visera: media corona que sale de la cara */}
            <polygon
              points={poli([...arcoCaraY(0, 0.42, l.z, 0.38, 0, Math.PI, 14), ...arcoCaraY(0, 0.6, l.z, 0.38, Math.PI, 0, 14)])}
              fill={CARAS.izq}
              stroke={TINTA}
              strokeOpacity="0.65"
              strokeWidth="0.8"
              strokeLinejoin="round"
            />
          </g>
        ))}
      </g>
    </svg>
  );
}

/* ---------- Quita negocia: teléfono con la voz del agente ---------- */

const VOZ = [0.18, 0.4, 0.72, 0.5, 0.95, 0.6, 0.34, 0.55, 0.2];

function IsoTelefono() {
  const cara = 0.12;
  const [ox, oy] = xy([cara, 0, 1.95]);
  return (
    <svg viewBox="0 0 240 160" className="h-full w-full" aria-hidden="true">
      <g transform={escala(1.08, -18, 22)}>
        <Sombra id="fm-sombra-telefono" c={[0, 0, 0]} rx={54} ry={16} />
        <Prisma o={[-0.6, -0.75, 0]} t={[1.2, 1.5, 0.24]} />
        {/* Parlante de la base: fila de puntos */}
        {Array.from({ length: 13 }, (_, i) => -0.6 + i * 0.1).map((y) => (
          <circle key={y} cx={xy([0.6, y, 0.12])[0]} cy={xy([0.6, y, 0.12])[1]} r="0.75" fill={TINTA} fillOpacity="0.4" />
        ))}
        <Prisma o={[-0.1, -0.85, 0.24]} t={[0.22, 1.7, 3.3]} />
        {/* Pantalla (cara derecha): azul Quita tenue */}
        <polygon points={poli([[cara, -0.72, 0.44], [cara, 0.72, 0.44], [cara, 0.72, 3.32], [cara, -0.72, 3.32]])} fill="#e6edff" stroke={AZUL} strokeOpacity="0.5" strokeWidth="0.8" />
        <Linea a={[cara, -0.16, 3.43]} b={[cara, 0.16, 3.43]} o={0.5} w={1} />
        {VOZ.map((h, i) => {
          const y = -0.48 + i * 0.12;
          const [x1, y1] = xy([cara, y, 1.95 - h * 0.7]);
          const [x2, y2] = xy([cara, y, 1.95 + h * 0.7]);
          return <line key={i} className="fm-voz" x1={x1} y1={y1} x2={x2} y2={y2} stroke={AZUL} strokeWidth="1.8" strokeLinecap="round" style={{ animationDelay: `${-i * 0.17}s` }} />;
        })}
        {[0, 1, 2].map((i) => {
          const r = 22 + i * 12;
          return (
            <path
              key={i}
              className="fm-onda"
              d={`M${ox + r},${oy - r * 0.85} q${r * 0.4},${r * 0.85} 0,${r * 1.7}`}
              fill="none"
              stroke={TINTA}
              strokeOpacity={0.55 - i * 0.13}
              strokeWidth="1.1"
              strokeLinecap="round"
              style={{ animationDelay: `${i * 0.3}s` }}
            />
          );
        })}
      </g>
    </svg>
  );
}

/* ---------- Abogado: timbre sobre la propuesta ---------- */

const HOJAS: [number, number][] = [
  [-1.3, -0.9],
  [-1.42, -1.0],
  [-1.27, -1.1],
  [-1.36, -0.98],
];

function IsoSello() {
  const zTope = HOJAS.length * 0.065 - 0.015;
  const [hx, hy] = HOJAS[HOJAS.length - 1];
  const marca: P3 = [0.62, 0.12, zTope];
  return (
    <svg viewBox="0 0 240 160" className="h-full w-full" aria-hidden="true">
      <g transform={escala(1.16, 0, 8)}>
        <Sombra id="fm-sombra-propuesta" c={[0, -0.05, 0]} rx={66} ry={22} />
        {HOJAS.map(([x, y], i) => (
          <Prisma key={i} o={[x, y, i * 0.065]} t={[2.6, 1.9, 0.05]} />
        ))}
        {/* Encabezado, renglones y firma de la propuesta */}
        <polygon points={poli([[hx + 0.22, hy + 0.2, zTope], [hx + 0.62, hy + 0.2, zTope], [hx + 0.62, hy + 0.42, zTope], [hx + 0.22, hy + 0.42, zTope]])} fill={CARAS.der} stroke={TINTA} strokeOpacity="0.4" strokeWidth="0.7" />
        {[2.0, 2.2, 1.7, 2.1, 1.2].map((largo, j) => {
          const y = hy + 0.66 + j * 0.2;
          return <Linea key={j} a={[hx + 0.22, y, zTope]} b={[hx + 0.22 + largo * (j > 2 ? 0.45 : 0.62), y, zTope]} o={0.26} />;
        })}
        <Linea a={[hx + 0.22, hy + 1.68, zTope]} b={[hx + 0.95, hy + 1.68, zTope]} o={0.5} w={0.9} />
        {/* Sello que queda al bajar: azul Quita */}
        <g className="fm-marca" fill="none" stroke={AZUL} strokeLinejoin="round">
          <polygon points={circuloTope(marca[0], marca[1], zTope, 0.44)} strokeWidth="1.3" />
          <polygon points={circuloTope(marca[0], marca[1], zTope, 0.31)} strokeWidth="0.9" strokeDasharray="2 2" />
        </g>
        <ellipse className="fm-sombra-sello" cx={xy(marca)[0]} cy={xy(marca)[1]} rx="20" ry="10" fill="url(#fm-sombra-propuesta)" />
        {/* Timbre: base, cuello y mango */}
        <g className="fm-sello">
          <Prisma o={[marca[0] - 0.36, marca[1] - 0.36, zTope + 0.02]} t={[0.72, 0.72, 0.22]} />
          <Linea a={[marca[0] - 0.36, marca[1] + 0.36, zTope + 0.13]} b={[marca[0] + 0.36, marca[1] + 0.36, zTope + 0.13]} o={0.3} w={0.7} />
          <Prisma o={[marca[0] - 0.13, marca[1] - 0.13, zTope + 0.24]} t={[0.26, 0.26, 0.6]} />
          <Prisma o={[marca[0] - 0.26, marca[1] - 0.26, zTope + 0.84]} t={[0.52, 0.52, 0.3]} />
          <Prisma o={[marca[0] - 0.18, marca[1] - 0.18, zTope + 1.14]} t={[0.36, 0.36, 0.08]} />
        </g>
      </g>
    </svg>
  );
}

/* ---------- Para estudios: bandeja con carpetas ---------- */

const CARPETAS = [
  { y: -0.8, h: 1.55, tab: -1.05 },
  { y: -0.38, h: 1.45, tab: -0.3 },
  { y: 0.04, h: 1.35, tab: 0.42 },
  { y: 0.46, h: 1.22, tab: -0.68 },
];

function IsoBandeja() {
  return (
    <svg viewBox="0 0 240 160" className="h-full w-full" aria-hidden="true">
      <g transform={escala(1.08, 0, 10)}>
        <Sombra id="fm-sombra-bandeja" c={[0, 0, 0]} rx={80} ry={24} />
        <Prisma o={[-1.5, -1.1, 0]} t={[3, 2.2, 0.12]} />
        <Prisma o={[-1.5, -1.1, 0.12]} t={[3, 0.1, 0.62]} />
        <Prisma o={[-1.5, -1.0, 0.12]} t={[0.1, 2.1, 0.62]} />
        {CARPETAS.map((c, i) => (
          <g key={i} className={i === CARPETAS.length - 1 ? "fm-sube" : undefined}>
            <Prisma o={[c.tab, c.y, 0.12 + c.h]} t={[0.62, 0.05, 0.2]} />
            <Prisma o={[-1.22, c.y, 0.12]} t={[2.44, 0.05, c.h]} />
            <Linea a={[-0.98, c.y + 0.05, 0.12 + c.h * 0.76]} b={[-0.2, c.y + 0.05, 0.12 + c.h * 0.76]} o={0.38} />
            <Linea a={[-0.98, c.y + 0.05, 0.12 + c.h * 0.62]} b={[-0.5, c.y + 0.05, 0.12 + c.h * 0.62]} o={0.22} />
          </g>
        ))}
        <Prisma o={[1.4, -1.0, 0.12]} t={[0.1, 2.0, 0.4]} />
        <Prisma o={[-1.4, 1.0, 0.12]} t={[2.9, 0.1, 0.4]} />
        {/* Rejilla en el frente de la bandeja */}
        {Array.from({ length: 14 }, (_, i) => -1.22 + i * 0.19).map((x) => (
          <Linea key={x} a={[x, 1.1, 0.2]} b={[x, 1.1, 0.44]} o={0.3} w={0.7} />
        ))}
      </g>
    </svg>
  );
}

const FORMAS = [
  {
    nombre: "Diagnóstico",
    precio: "Gratis",
    texto: "Tu semáforo, tu plan y las normas que te respaldan, en minutos.",
    cta: { href: "#prueba", texto: "Ver mi semáforo" },
    Dibujo: IsoSemaforo,
  },
  {
    nombre: "Quita negocia",
    precio: `${clp(PRECIO_SUSCRIPCION)} al mes`,
    texto: "Propuesta revisada con la ley, una llamada de nuestro agente de voz y el pago directo al acreedor con Payku.",
    cta: { href: "/entrar?rol=persona", texto: "Empezar" },
    Dibujo: IsoTelefono,
  },
  {
    nombre: "Abogado",
    precio: "Precio fijo o gratis",
    texto: "Si hay una demanda o una deuda prescrita, te derivamos con tu informe ya leído. Solo con tu sí.",
    cta: { href: "/entrar?rol=persona", texto: "Ver opciones" },
    Dibujo: IsoSello,
  },
  {
    nombre: "Para estudios",
    precio: "Casos con informe leído",
    texto: "Los casos que la persona aceptó derivar llegan a tu bandeja con el diagnóstico listo.",
    cta: { href: "/entrar?rol=estudio", texto: "Soy estudio" },
    Dibujo: IsoBandeja,
  },
];

const ENLACE = "mt-auto inline-flex w-fit items-center gap-1.5 pt-4 text-[13px] font-medium text-tinta underline-offset-4 hover:underline";

export function Formas() {
  return (
    <Hoja id="formas" etiqueta="formas-titulo" borde={false} className="px-5 pb-24 sm:px-10 lg:px-[72px] lg:pb-28">
      <style href="quita-formas" precedence="default">
        {CSS}
      </style>
      <div className="border-t border-linea pt-14 lg:pt-16">
        <motion.h2
          id="formas-titulo"
          className="portada-h2 text-tinta"
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.6 }}
          transition={{ duration: 0.6, ease: SALIDA }}
        >
          Cuatro formas de usar Quita.
        </motion.h2>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FORMAS.map(({ nombre, precio, texto, cta, Dibujo }, i) => (
            <motion.article
              key={nombre}
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.6, ease: SALIDA, delay: 0.06 * i }}
              className="fm-carta flex flex-col overflow-hidden rounded-lg border border-linea bg-white transition-colors duration-300 hover:border-tinta/25"
            >
              <div className="relative h-[176px] border-b border-linea">
                <Dibujo />
              </div>
              <div className="flex flex-1 flex-col p-5">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <h3 className="portada-h3 text-tinta">{nombre}</h3>
                  <span className="text-[12px] text-tenue">{precio}</span>
                </div>
                <p className="mt-2 text-[14px] leading-relaxed text-suave">{texto}</p>
                {cta.href.startsWith("#") ? (
                  <a href={cta.href} className={ENLACE}>
                    {cta.texto} <span aria-hidden="true">↗</span>
                  </a>
                ) : (
                  <Link href={cta.href} className={ENLACE}>
                    {cta.texto} <span aria-hidden="true">↗</span>
                  </Link>
                )}
              </div>
            </motion.article>
          ))}
        </div>
      </div>
    </Hoja>
  );
}
