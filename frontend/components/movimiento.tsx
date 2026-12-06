"use client";

/**
 * Movimiento de Quita (spec 5). Solo transform y opacity; todo respeta prefers-reduced-motion
 * (MotionConfig reducedMotion="user" + bloque CSS global).
 *
 * Tokens:
 *   RESORTE  resorte firme, asienta en ~200 ms sin rebote (pastillas, indicadores con layoutId)
 *   SUAVE    transición por defecto, 200 ms
 *   SALIDA   ease de entrada [0.16, 1, 0.3, 1] (entradas de contenido, contadores)
 *   MUELLE   resorte que rebota una vez (marcador del medidor)
 *   LAMPARA  encendido de lámparas del semáforo
 *   ESCALON  50 ms entre ítems de una entrada escalonada
 *
 * Componentes:
 *   <Movimiento>                         MotionConfig global (va en el layout raíz)
 *   <Transicion>                         envuelve el contenido de cada página: desliza según el tipo
 *                                        de navegación ("nav-forward" / "nav-back"); sin tipo, no anima
 *   <Aparecer retraso? as? className?>   entra una vez: opacidad 0→1, y 12→0, 360 ms
 *   <Escalonado as? retrasoBase? className?>  cada hijo directo entra con 50 ms de separación
 *   <AlEntrar retraso? className?>       como Aparecer, pero al entrar en pantalla (una vez)
 *   <Segmentado>, <Revelar>, <Cambio>    sin cambios de API
 */
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { Children, isValidElement, ViewTransition } from "react";

export const RESORTE = { type: "spring" as const, stiffness: 520, damping: 40, mass: 0.8 };
export const SUAVE = { duration: 0.2, ease: [0.2, 0.8, 0.2, 1] as const };
export const SALIDA = [0.16, 1, 0.3, 1] as const;
export const MUELLE = { type: "spring" as const, stiffness: 120, damping: 20 };
export const LAMPARA = { type: "spring" as const, stiffness: 300, damping: 22 };
export const ESCALON = 0.05;

const ENTRADA = { duration: 0.36, ease: SALIDA };

export function Movimiento({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user" transition={SUAVE}>
      {children}
    </MotionConfig>
  );
}

/**
 * Transición direccional de página (React ViewTransition). Avanzar: Link/router con
 * transitionTypes={["nav-forward"]}; volver: ["nav-back"]. La barra (site-header) queda quieta.
 */
export function Transicion({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition
      enter={{ "nav-forward": "nav-forward", "nav-back": "nav-back", default: "none" }}
      exit={{ "nav-forward": "nav-forward", "nav-back": "nav-back", default: "none" }}
      default="none"
    >
      {children}
    </ViewTransition>
  );
}

type TagAparecer = "div" | "li" | "section" | "p";

/** Entra una vez al montar: opacidad y un desplazamiento corto hacia arriba. */
export function Aparecer({ children, retraso = 0, className, as = "div" }: { children: React.ReactNode; retraso?: number; className?: string; as?: TagAparecer }) {
  const M = motion[as];
  return (
    <M className={className} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ ...ENTRADA, delay: retraso }}>
      {children}
    </M>
  );
}

const PADRE = { oculto: {}, visible: {} };
const HIJO = { oculto: { opacity: 0, y: 12 }, visible: { opacity: 1, y: 0, transition: ENTRADA } };

/** Cada hijo directo entra en orden, 50 ms después del anterior. Con as="ul"|"ol" cada hijo se envuelve en <li>. */
export function Escalonado({ children, className, as = "div", retrasoBase = 0 }: { children: React.ReactNode; className?: string; as?: "ul" | "ol" | "div"; retrasoBase?: number }) {
  const M = motion[as];
  const Item = as === "div" ? motion.div : motion.li;
  return (
    <M
      className={className}
      variants={PADRE}
      initial="oculto"
      animate="visible"
      transition={{ staggerChildren: ESCALON, delayChildren: retrasoBase }}
    >
      {Children.toArray(children).map((hijo, i) => (
        <Item key={isValidElement(hijo) && hijo.key != null ? hijo.key : i} variants={HIJO}>
          {hijo}
        </Item>
      ))}
    </M>
  );
}

/** Entra una vez cuando aparece en pantalla (30% visible). */
export function AlEntrar({ children, className, retraso = 0 }: { children: React.ReactNode; className?: string; retraso?: number }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.3 }}
      transition={{ ...ENTRADA, delay: retraso }}
    >
      {children}
    </motion.div>
  );
}

/**
 * Barra segmentada: pista hundida con una pastilla blanca que se desliza a la opción elegida.
 * Si las opciones no caben, la pista se desplaza horizontalmente.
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
    <div className="sin-barra max-w-full overflow-x-auto rounded-full">
      <div role="group" aria-label={etiqueta} className={`flex gap-0.5 rounded-full bg-hundido p-1 ${ancho ? "w-full min-w-max" : "w-max"}`}>
        {opciones.map((o) => {
          const activa = o.id === valor;
          return (
            <button
              key={o.id}
              type="button"
              aria-pressed={activa}
              onClick={() => onCambio(o.id)}
              className={`relative flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full px-4 text-sm font-medium whitespace-nowrap transition-colors duration-150 ${
                activa ? "text-texto" : "text-suave hover:text-texto"
              }`}
            >
              {activa && <motion.span layoutId={grupo} transition={RESORTE} className="absolute inset-0 rounded-full bg-panel shadow-panel" aria-hidden="true" />}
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
