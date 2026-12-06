"use client";

/**
 * Análisis narrado (spec 8.2, paso 3): cinco filas fijas que pasan de pendiente a en curso a lista.
 * Van en una hoja blanca con filetes; un lavado azul suave se desliza a la fila en curso. Cada fila ocupa
 * su celda: nada empuja el layout. A la derecha, el número de la fila en mono (01-05).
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
          <motion.span key="p" className="h-5 w-5 rounded-full ring-1 ring-tinta/20 ring-inset" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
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
  curso: "text-texto font-medium",
  lista: "text-texto",
  error: "text-ilegal font-medium",
};

export function FilasAnalisis({ filas, textos }: { filas: EstadoFila[]; textos: string[] }) {
  return (
    <ol className="grid divide-y divide-linea overflow-hidden rounded-xl bg-panel shadow-panel">
      {textos.map((texto, i) => {
        const estado = filas[i] ?? "pendiente";
        const activa = estado === "curso" || estado === "error";
        return (
          <li key={i} className="relative flex min-h-15 items-center gap-4 px-5 py-3.5">
            {activa && (
              <motion.span
                layoutId="fila-analisis"
                transition={RESORTE}
                className={`absolute inset-0 ${estado === "error" ? "bg-ilegalbg" : "bg-acentosuave"}`}
                aria-hidden="true"
              />
            )}
            {activa && estado === "curso" && <span aria-hidden="true" className="absolute inset-y-0 left-0 w-0.5 bg-acento" />}
            <span className="relative">
              <Marca estado={estado} />
            </span>
            <span className={`relative min-w-0 flex-1 text-[15.5px] leading-snug tracking-[-0.01em] transition-colors duration-200 ${COLOR_TEXTO[estado]}`}>{texto}</span>
            <span aria-hidden="true" className={`relative font-mono text-[10.5px] tracking-[0.08em] ${estado === "curso" ? "text-acento" : "text-tenue"}`}>
              {String(i + 1).padStart(2, "0")}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
