"use client";

/**
 * Análisis narrado (spec 8.2, paso 3): cinco filas fijas que pasan de pendiente a en curso a lista.
 * Una pastilla blanca se desliza a la fila en curso. Cada fila ocupa su celda: nada empuja el layout.
 *
 *   <FilasAnalisis filas textos />
 */
import { AnimatePresence, motion } from "motion/react";
import { IconoAlerta, IconoCheck } from "@/components/iconos";
import { LAMPARA, RESORTE } from "@/components/movimiento";
import { Girando } from "@/components/ui";

export type EstadoFila = "pendiente" | "curso" | "lista" | "error";

function Marca({ estado }: { estado: EstadoFila }) {
  return (
    <span className="relative grid h-6 w-6 flex-none place-items-center" aria-hidden="true">
      <AnimatePresence initial={false} mode="popLayout">
        {estado === "pendiente" && (
          <motion.span key="p" className="h-5 w-5 rounded-full ring-2 ring-linea ring-inset" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
        )}
        {estado === "curso" && (
          <motion.span key="c" className="grid place-items-center text-acento" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <Girando className="h-5 w-5" />
          </motion.span>
        )}
        {estado === "lista" && (
          <motion.span
            key="l"
            className="grid h-6 w-6 place-items-center rounded-full bg-acento text-white"
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={LAMPARA}
          >
            <IconoCheck className="h-3.5 w-3.5" />
          </motion.span>
        )}
        {estado === "error" && (
          <motion.span key="e" className="grid place-items-center text-ilegal" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }}>
            <IconoAlerta className="h-6 w-6" />
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}

const COLOR_TEXTO: Record<EstadoFila, string> = {
  pendiente: "text-tenue",
  curso: "text-texto font-semibold",
  lista: "text-texto",
  error: "text-ilegal font-semibold",
};

export function FilasAnalisis({ filas, textos }: { filas: EstadoFila[]; textos: string[] }) {
  return (
    <ol className="grid gap-1">
      {textos.map((texto, i) => {
        const estado = filas[i] ?? "pendiente";
        const activa = estado === "curso" || estado === "error";
        return (
          <li key={i} className="relative flex min-h-14 items-center gap-4 px-4 py-3">
            {activa && (
              <motion.span
                layoutId="fila-analisis"
                transition={RESORTE}
                className={`absolute inset-0 rounded-2xl ${estado === "error" ? "bg-ilegalbg" : "bg-panel shadow-panel"}`}
                aria-hidden="true"
              />
            )}
            <span className="relative">
              <Marca estado={estado} />
            </span>
            <span className={`relative min-w-0 text-[16px] leading-snug transition-colors duration-200 ${COLOR_TEXTO[estado]}`}>{texto}</span>
          </li>
        );
      })}
    </ol>
  );
}
