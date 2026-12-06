"use client";

/**
 * "Cuatro formas de usar Quita": tarjetas con un dibujo isométrico de líneas (hecho aquí, en SVG)
 * que reacciona al pasar el mouse: el semáforo cambia de luz, el teléfono emite ondas, el sello se
 * apoya en la propuesta y la bandeja del estudio sube un caso.
 */
import Link from "next/link";
import { PRECIO_SUSCRIPCION } from "@/components/suscripcion";
import { clp } from "@/lib/api";

/* ---------- Isometría mínima ---------- */

type P3 = [number, number, number];
const S = 22;
const CX = 110;
const CY = 70;
const p = ([x, y, z]: P3) => `${(CX + (x - y) * 0.866 * S).toFixed(1)},${(CY + (x + y) * 0.5 * S - z * S).toFixed(1)}`;
const poli = (pts: P3[]) => pts.map(p).join(" ");

function Prisma({ o, t, clase = "", tope = "#ffffff", izq = "#eef1f8", der = "#dfe4f1" }: { o: P3; t: P3; clase?: string; tope?: string; izq?: string; der?: string }) {
  const [x, y, z] = o;
  const [w, d, h] = t;
  return (
    <g className={clase} stroke="#0b1020" strokeOpacity="0.85" strokeWidth="1" strokeLinejoin="round">
      <polygon fill={izq} points={poli([[x, y + d, z], [x + w, y + d, z], [x + w, y + d, z + h], [x, y + d, z + h]])} />
      <polygon fill={der} points={poli([[x + w, y, z], [x + w, y + d, z], [x + w, y + d, z + h], [x + w, y, z + h]])} />
      <polygon fill={tope} points={poli([[x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h]])} />
    </g>
  );
}

/** Círculo sobre una cara de "y" constante (la cara frontal izquierda). */
const circuloCaraY = (cx: number, y: number, cz: number, r: number) =>
  poli(Array.from({ length: 20 }, (_, i) => [cx + Math.cos((i / 20) * Math.PI * 2) * r, y, cz + Math.sin((i / 20) * Math.PI * 2) * r] as P3));
/** Círculo sobre una cara de "z" constante (arriba). */
const circuloTope = (cx: number, cy: number, z: number, r: number) =>
  poli(Array.from({ length: 24 }, (_, i) => [cx + Math.cos((i / 24) * Math.PI * 2) * r, cy + Math.sin((i / 24) * Math.PI * 2) * r, z] as P3));

function IsoSemaforo() {
  const luces = [
    { z: 2.95, c: "#e5383b", clase: "luz-1" },
    { z: 1.85, c: "#f5a524", clase: "luz-2" },
    { z: 0.75, c: "#19b26b", clase: "luz-3" },
  ];
  return (
    <svg viewBox="0 0 220 150" className="h-full w-full" aria-hidden="true">
      <g transform="translate(18,40)">
        <Prisma o={[-0.6, -0.6, -0.5]} t={[1.2, 1.2, 3.8]} />
        {luces.map((l) => (
          <polygon key={l.c} className={`luz-iso ${l.clase}`} points={circuloCaraY(0, 0.6, l.z - 0.4, 0.38)} fill={l.c} stroke="#0b1020" strokeOpacity="0.6" strokeWidth="0.8" />
        ))}
        <Prisma o={[-0.15, -0.15, -1.6]} t={[0.3, 0.3, 1.1]} />
        <polygon points={circuloTope(0, 0, -1.6, 1.1)} fill="none" stroke="#0b1020" strokeOpacity="0.25" />
      </g>
    </svg>
  );
}

function IsoTelefono() {
  return (
    <svg viewBox="0 0 220 150" className="h-full w-full" aria-hidden="true">
      <g transform="translate(-6,34)">
        <Prisma o={[-0.9, 0, -0.4]} t={[1.8, 0.25, 3.3]} />
        <polygon points={poli([[-0.72, 0.25, -0.15], [0.72, 0.25, -0.15], [0.72, 0.25, 2.65], [-0.72, 0.25, 2.65]])} fill="#0148f6" fillOpacity="0.85" stroke="#0b1020" strokeOpacity="0.6" strokeWidth="0.8" />
        <g className="ondas" fill="none" stroke="#0148f6" strokeLinecap="round">
          {[0, 1, 2].map((i) => (
            <path key={i} className={`onda onda-${i}`} d={`M${150 + i * 16},${42 - i * 6} q${14 + i * 4},${22 + i * 6} 0,${44 + i * 12}`} strokeOpacity={0.8 - i * 0.2} strokeWidth="1.4" />
          ))}
        </g>
      </g>
    </svg>
  );
}

function IsoSello() {
  return (
    <svg viewBox="0 0 220 150" className="h-full w-full" aria-hidden="true">
      <g transform="translate(0,48)">
        {[0, 1, 2].map((i) => (
          <Prisma key={i} o={[-1.3 + i * 0.12, -1 - i * 0.1, i * 0.32]} t={[2.6, 2, 0.1]} />
        ))}
        {[0, 1, 2, 3].map((i) => (
          <line key={i} x1={p([-0.7, -0.8 + i * 0.35, 0.75]).split(",")[0]} y1={p([-0.7, -0.8 + i * 0.35, 0.75]).split(",")[1]} x2={p([0.6, -0.8 + i * 0.35, 0.75]).split(",")[0]} y2={p([0.6, -0.8 + i * 0.35, 0.75]).split(",")[1]} stroke="#0b1020" strokeOpacity="0.3" />
        ))}
        <g className="sello-iso">
          <Prisma o={[0.3, 0.35, 0.75]} t={[0.7, 0.7, 0.9]} tope="#0148f6" izq="#0035c2" der="#00238a" />
          <polygon points={circuloTope(0.65, 0.7, 0.76, 0.62)} fill="none" stroke="#3a78ff" strokeWidth="1.2" />
        </g>
      </g>
    </svg>
  );
}

function IsoBandeja() {
  return (
    <svg viewBox="0 0 220 150" className="h-full w-full" aria-hidden="true">
      <g transform="translate(0,52)">
        <Prisma o={[-1.5, -1.1, 0]} t={[3, 2.2, 0.35]} />
        {[0, 1, 2].map((i) => (
          <g key={i} className={i === 2 ? "caso-sube" : ""}>
            <Prisma o={[-1.2, -0.75 + i * 0.6, 0.35]} t={[2.4, 0.08, 1.5 - i * 0.15]} tope={i === 2 ? "#0148f6" : "#ffffff"} />
          </g>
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

export function Formas() {
  return (
    <section id="formas" aria-labelledby="formas-titulo" className="relative scroll-mt-16 bg-white text-tinta">
      <div className="mx-auto max-w-[1180px] border-t border-linea px-4 py-24 sm:px-8">
        <h2 id="formas-titulo" className="font-display text-[2rem] leading-tight font-bold tracking-[-0.03em] sm:text-[2.4rem]">
          Cuatro formas de usar Quita.
        </h2>
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FORMAS.map(({ nombre, precio, texto, cta, Dibujo }) => (
            <article
              key={nombre}
              className="forma group grid grid-rows-[170px_auto] overflow-hidden rounded-[16px] border border-linea bg-white transition-[border-color,box-shadow,transform] duration-300 hover:-translate-y-1 hover:border-acento/30 hover:shadow-[0_24px_48px_-24px_rgba(1,72,246,0.35)]"
            >
              <div className="relative border-b border-linea bg-[radial-gradient(60%_70%_at_50%_60%,rgba(1,72,246,0.07),transparent_70%)] bg-fondo/60">
                <Dibujo />
              </div>
              <div className="grid content-start gap-2 p-5">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <h3 className="font-display text-[1.2rem] font-bold">{nombre}</h3>
                  <span className="text-[12px] font-medium text-acento">{precio}</span>
                </div>
                <p className="text-[14px] leading-relaxed text-suave">{texto}</p>
                {cta.href.startsWith("#") ? (
                  <a href={cta.href} className="mt-2 inline-flex w-fit items-center gap-1.5 text-[14px] font-semibold text-acento hover:underline">
                    {cta.texto} <span aria-hidden="true">↗</span>
                  </a>
                ) : (
                  <Link href={cta.href} className="mt-2 inline-flex w-fit items-center gap-1.5 text-[14px] font-semibold text-acento hover:underline">
                    {cta.texto} <span aria-hidden="true">↗</span>
                  </Link>
                )}
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
