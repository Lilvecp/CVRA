"use client";

/**
 * Vista previa de una propuesta, hecha con los componentes reales (Cifra, Norma, Sello, Chip) y
 * rotulada "Ejemplo simulado". El sello entra como timbre cuando la vista aparece en pantalla.
 */
import { useInView } from "motion/react";
import { useRef } from "react";
import { Norma } from "@/components/quita";
import { Sello } from "@/components/senal";
import { Chip, Cifra } from "@/components/ui";
import { clp } from "@/lib/api";

const EJEMPLO = { monto: 189_900, cuotas: 36, cuota: 5_275, acreedor: "Comercial Valle Sur" };

export function VistaPropuesta() {
  const ref = useRef<HTMLDivElement>(null);
  const enVista = useInView(ref, { once: true, amount: 0.6 });
  return (
    <figure className="relative">
      <div ref={ref} className="grid gap-6 rounded-[20px] bg-panel p-6 shadow-flotante ring-1 ring-linea ring-inset sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="grid gap-0.5">
            <p className="text-sm text-suave">Propuesta de repactación</p>
            <p className="font-semibold">{EJEMPLO.acreedor}</p>
          </div>
          <Chip tono="alerta">Ejemplo simulado</Chip>
        </div>

        <div className="grid gap-2">
          <Cifra valor={EJEMPLO.monto} className="font-display text-[3rem] leading-none font-extrabold text-texto sm:text-[3.5rem]" />
          <p className="text-lg text-suave">
            <span className="cifra font-semibold text-texto">{EJEMPLO.cuotas}</span> cuotas de{" "}
            <span className="cifra font-semibold text-texto">{clp(EJEMPLO.cuota)}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-linea pt-5">
          <span className="text-sm text-suave">Respaldo:</span>
          <Norma norma="Ley 19.496" art="37" />
        </div>

        <div className="min-h-10">{enVista && <Sello />}</div>
      </div>
      <figcaption className="sr-only">Ejemplo simulado de una propuesta de repactación revisada con la ley.</figcaption>
    </figure>
  );
}
