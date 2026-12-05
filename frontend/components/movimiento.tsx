"use client";

// Transiciones discretas, siguiendo dos patrones de motion-primitives (Animated Background y Transition Panel)
// sobre la librería `motion`. MotionConfig respeta prefers-reduced-motion.
import { AnimatePresence, MotionConfig, motion } from "motion/react";

const RAPIDO = { duration: 0.2, ease: [0.2, 0.8, 0.2, 1] as const };

export function Movimiento({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user" transition={RAPIDO}>
      {children}
    </MotionConfig>
  );
}

/** Pestañas con un fondo que se desliza a la elegida (150–200 ms). */
export function Pestanas<T extends string>({
  opciones,
  valor,
  onCambio,
  etiqueta,
  grupo,
}: {
  opciones: { id: T; nombre: string; n?: number }[];
  valor: T;
  onCambio: (id: T) => void;
  etiqueta: string;
  grupo: string;
}) {
  return (
    <div role="group" aria-label={etiqueta} className="sin-barra -mx-4 flex gap-1 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
      {opciones.map((o) => {
        const activa = o.id === valor;
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={activa}
            onClick={() => onCambio(o.id)}
            className={`relative flex h-10 flex-none items-center gap-1.5 rounded-full px-4 text-sm font-medium transition-colors duration-150 ${
              activa ? "text-acentotexto" : "text-suave hover:text-texto"
            }`}
          >
            {activa && <motion.span layoutId={grupo} className="absolute inset-0 rounded-full bg-acento" aria-hidden="true" />}
            <span className="relative">{o.nombre}</span>
            {o.n !== undefined && <span className={`cifra relative text-xs ${activa ? "opacity-70" : "opacity-60"}`}>{o.n}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** Muestra u oculta un bloque (resultado de una acción) sin saltos bruscos. */
export function Revelar({ visible, id, children }: { visible: boolean; id?: string; children: React.ReactNode }) {
  return (
    <AnimatePresence initial={false}>
      {visible && (
        <motion.div key={id} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Cambia un contenido por otro con un fundido corto (estado del pago). */
export function Cambio({ clave, children, className }: { clave: string; children: React.ReactNode; className?: string }) {
  return (
    <AnimatePresence initial={false} mode="wait">
      <motion.div key={clave} className={className} initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
        {children}
      </motion.div>
    </AnimatePresence>
  );
}
