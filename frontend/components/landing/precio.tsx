"use client";

/**
 * Precio (spec 8.1.7): diagnóstico gratis y lo que incluye la suscripción en 2x2. El CTA tiene la misma
 * intención que el del hero: vuelve al formulario y enfoca el primer campo.
 */
import { useReducedMotion } from "motion/react";
import { IconoCheck } from "@/components/iconos";
import { CONTENEDOR, H2, ID_HERO, ID_PRIMER_CAMPO, SECCION } from "@/components/landing/estilos";
import { AlEntrar } from "@/components/movimiento";
import { INCLUYE_SUSCRIPCION, PRECIO_SUSCRIPCION } from "@/components/suscripcion";
import { Boton } from "@/components/ui";
import { clp } from "@/lib/api";

export function Precio() {
  const reducir = useReducedMotion();

  function volverAlFormulario() {
    document.getElementById(ID_HERO)?.scrollIntoView({ behavior: reducir ? "auto" : "smooth", block: "start" });
    document.getElementById(ID_PRIMER_CAMPO)?.focus({ preventScroll: true });
  }

  return (
    <section aria-labelledby="precio-titulo" className={`${CONTENEDOR} ${SECCION}`}>
      <AlEntrar>
        <div className="grid gap-10 rounded-[20px] bg-panel p-7 shadow-panel sm:p-10 lg:grid-cols-[5fr_7fr] lg:gap-16 lg:p-14">
          <div className="grid content-start justify-items-start gap-4">
            <h2 id="precio-titulo" className={H2}>
              El diagnóstico es gratis.
            </h2>
            <p className="text-xl text-pretty text-suave">
              Para que Quita negocie por ti: <span className="cifra font-semibold whitespace-nowrap text-texto">{clp(PRECIO_SUSCRIPCION)} al mes</span>.
            </p>
            <Boton tamano="lg" onClick={volverAlFormulario} className="mt-4">
              Ver mi semáforo
            </Boton>
          </div>
          <ul className="grid content-start gap-x-10 gap-y-7 sm:grid-cols-2 lg:pt-2">
            {INCLUYE_SUSCRIPCION.map((t) => (
              <li key={t} className="grid grid-cols-[28px_1fr] items-start gap-3">
                <span className="mt-0.5 grid h-7 w-7 place-items-center rounded-full bg-defendidabg text-defendida" aria-hidden="true">
                  <IconoCheck className="h-4 w-4" />
                </span>
                <span className="text-[17px] leading-snug">{t}</span>
              </li>
            ))}
          </ul>
        </div>
      </AlEntrar>
    </section>
  );
}
