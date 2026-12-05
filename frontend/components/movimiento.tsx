"use client";

// Movimiento con `motion` (los patrones Animated Background y Transition Panel de motion-primitives).
// Resortes firmes que asientan en ~200 ms, sin rebote visible. MotionConfig respeta prefers-reduced-motion.
import { AnimatePresence, MotionConfig, motion } from "motion/react";

export const RESORTE = { type: "spring" as const, stiffness: 520, damping: 40, mass: 0.8 };
const SUAVE = { duration: 0.2, ease: [0.2, 0.8, 0.2, 1] as const };

export function Movimiento({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user" transition={SUAVE}>
      {children}
    </MotionConfig>
  );
}

/**
 * Barra segmentada: riel gris con una pastilla blanca que se desliza a la opción elegida.
 * Si las opciones no caben, el riel se desplaza horizontalmente.
 */
export function Segmentado<T extends string>({
  opciones,
  valor,
  onCambio,
  etiqueta,
  grupo,
  ancho = false,
}: {
  opciones: { id: T; nombre: string; n?: number }[];
  valor: T;
  onCambio: (id: T) => void;
  etiqueta: string;
  grupo: string;
  ancho?: boolean;
}) {
  return (
    <div className="sin-barra max-w-full overflow-x-auto rounded-[14px]">
      <div role="group" aria-label={etiqueta} className={`flex gap-0.5 rounded-[14px] bg-hundido p-1 ${ancho ? "w-full min-w-max" : "w-max"}`}>
        {opciones.map((o) => {
          const activa = o.id === valor;
          return (
            <button
              key={o.id}
              type="button"
              aria-pressed={activa}
              onClick={() => onCambio(o.id)}
              className={`relative flex h-9 flex-1 items-center justify-center gap-1.5 rounded-[10px] px-3.5 text-sm font-medium whitespace-nowrap transition-colors duration-150 ${
                activa ? "text-texto" : "text-suave hover:text-texto"
              }`}
            >
              {activa && (
                <motion.span
                  layoutId={grupo}
                  transition={RESORTE}
                  className="absolute inset-0 rounded-[10px] bg-panel shadow-[0_1px_2px_rgba(18,24,38,0.08),0_1px_1px_rgba(18,24,38,0.04)]"
                  aria-hidden="true"
                />
              )}
              <span className="relative">{o.nombre}</span>
              {o.n !== undefined && <span className={`cifra relative text-xs ${activa ? "text-suave" : "text-tenue"}`}>{o.n}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Muestra u oculta un bloque (resultado de una acción). */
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

/** Cambia un contenido por otro con un fundido corto (estado del pago, detalle de una deuda). */
export function Cambio({ clave, children, className, desplazar = 0 }: { clave: string; children: React.ReactNode; className?: string; desplazar?: number }) {
  return (
    <AnimatePresence initial={false} mode="wait">
      <motion.div
        key={clave}
        className={className}
        initial={{ opacity: 0, x: desplazar, scale: desplazar ? 1 : 0.98 }}
        animate={{ opacity: 1, x: 0, scale: 1 }}
        exit={{ opacity: 0, x: -desplazar / 2 }}
        transition={{ duration: 0.16, ease: [0.2, 0.8, 0.2, 1] }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}
