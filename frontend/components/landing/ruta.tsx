"use client";

/**
 * La ruta (spec 8.1.3): cuatro paradas sobre una línea que se dibuja con el scroll del bloque
 * (useScroll + useTransform, solo transform y opacity). Cada estación se enciende cuando la línea pasa.
 * Con reduced motion la línea está completa y todas las estaciones encendidas (por CSS, motion-reduce:,
 * para que el HTML del servidor y el del cliente sean iguales).
 */
import { motion, useScroll, useTransform, type MotionValue } from "motion/react";
import { useRef } from "react";
import { IconoFlechaDerecha } from "@/components/iconos";
import { CONTENEDOR, H2, SECCION } from "@/components/landing/estilos";
import { PRECIO_SUSCRIPCION } from "@/components/suscripcion";
import { clp } from "@/lib/api";

const PARADAS = [
  { titulo: "Tu semáforo", texto: "Sube tu informe de la CMF y responde una pregunta. Gratis." },
  { titulo: "Tu plan, con la ley citada", texto: "Qué hacer primero y qué norma te respalda." },
  {
    titulo: "Quita negocia por ti",
    texto: `Una propuesta revisada con la ley y, si quieres, una llamada de nuestro agente de voz. ${clp(PRECIO_SUSCRIPCION)} al mes.`,
  },
  { titulo: "Pagas directo al acreedor", texto: "Con Payku, solo al RUT que aparece en tu informe CMF." },
];

function Estacion({ progreso, umbral }: { progreso: MotionValue<number>; umbral: number }) {
  const encendida = useTransform(progreso, [Math.max(0, umbral - 0.04), umbral + 0.02], [0, 1]);
  const escala = useTransform(encendida, [0, 1], [0.6, 1]);
  return (
    <span className="relative grid h-6 w-6 flex-none place-items-center rounded-full bg-fondo ring-2 ring-linea ring-inset" aria-hidden="true">
      <motion.span
        className="absolute inset-0 grid place-items-center rounded-full bg-acento motion-reduce:!transform-none motion-reduce:!opacity-100"
        style={{ opacity: encendida, scale: escala }}
      >
        <span className="h-2 w-2 rounded-full bg-white" />
      </motion.span>
    </span>
  );
}

export function Ruta() {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.8", "end 0.6"] });

  return (
    <section aria-labelledby="ruta-titulo" className={`${CONTENEDOR} ${SECCION}`}>
      <h2 id="ruta-titulo" className={`${H2} max-w-[18ch]`}>
        Cuatro paradas hasta tu acuerdo
      </h2>

      <div ref={ref} className="relative mt-14 md:mt-20">
        {/* Escritorio: línea horizontal que termina en flecha. */}
        <div className="pointer-events-none absolute top-[11px] right-0 left-3 hidden h-0.5 md:block" aria-hidden="true">
          <span className="absolute inset-0 rounded-full bg-linea" />
          <motion.span className="absolute inset-0 origin-left rounded-full bg-acento motion-reduce:!transform-none" style={{ scaleX: scrollYProgress }} />
          <IconoFlechaDerecha className="absolute top-1/2 -right-1 h-6 w-6 -translate-y-1/2 text-acento" />
        </div>
        {/* Móvil: línea vertical a la izquierda. */}
        <div className="pointer-events-none absolute top-3 bottom-3 left-[11px] w-0.5 md:hidden" aria-hidden="true">
          <span className="absolute inset-0 rounded-full bg-linea" />
          <motion.span className="absolute inset-0 origin-top rounded-full bg-acento motion-reduce:!transform-none" style={{ scaleY: scrollYProgress }} />
        </div>

        <ol className="relative grid gap-10 md:grid-cols-4 md:gap-8">
          {PARADAS.map((p, i) => (
            <li key={p.titulo} className="grid grid-cols-[24px_1fr] content-start gap-x-4 md:grid-cols-1 md:gap-y-6">
              <Estacion progreso={scrollYProgress} umbral={i / PARADAS.length + 0.02} />
              <div className="grid gap-2 md:pr-6">
                <h3 className="font-display text-[1.25rem] leading-[1.2] font-bold tracking-[-0.02em] text-balance">{p.titulo}</h3>
                <p className="max-w-[34ch] text-pretty text-suave">{p.texto}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
