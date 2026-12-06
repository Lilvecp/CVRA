"use client";

/**
 * Cruce: cambia un texto por otro con un fundido cruzado suave (el viejo se va desenfocándose mientras el
 * nuevo entra), los dos en la misma celda de grilla. El alto (o el ancho, en una línea con como="span") se
 * anima del texto viejo al nuevo, así lo que viene debajo o al lado se desliza en vez de saltar cuando el
 * texto nuevo ocupa más o menos líneas. Con reduced motion queda solo el fundido, sin desplazamientos.
 *
 *   <Cruce clave={rol} className? como?="div"|"span" duracion?>...</Cruce>
 */
import { AnimatePresence, animate, motion, useMotionValue } from "motion/react";
import {
  type Dispatch,
  type SetStateAction,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useReducirMovimiento } from "@/components/landing/reducir";
import { SALIDA } from "@/components/movimiento";

type Medidas = Record<string, { w: number; h: number }>;

/** Mide su contenido (ancho y alto naturales) y lo anota bajo su clave; sigue midiendo si cambia. */
function Medida({
  clave,
  como,
  anotar,
  children,
}: {
  clave: string;
  como: "div" | "span";
  anotar: Dispatch<SetStateAction<Medidas>>;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const leer = () => {
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      anotar((m) =>
        m[clave]?.w === w && m[clave]?.h === h
          ? m
          : { ...m, [clave]: { w, h } },
      );
    };
    leer();
    const ro = new ResizeObserver(leer);
    ro.observe(el);
    return () => ro.disconnect();
  }, [clave, anotar]);
  return (
    <div ref={ref} className={como === "span" ? "w-max" : undefined}>
      {children}
    </div>
  );
}

export function Cruce({
  clave,
  children,
  className = "",
  como = "div",
  duracion = 0.5,
}: {
  clave: string;
  children: React.ReactNode;
  className?: string;
  como?: "div" | "span";
  duracion?: number;
}) {
  const reducir = useReducirMovimiento();
  const [medidas, setMedidas] = useState<Medidas>({});
  // Clave anterior (ajuste en render): mientras el texto nuevo no se ha medido, la caja se queda en la medida vieja.
  const [claves, setClaves] = useState({ actual: clave, previa: clave });
  if (claves.actual !== clave)
    setClaves({ actual: clave, previa: claves.actual });

  const m = medidas[clave] ?? medidas[claves.previa];
  const linea = como === "span";
  const valor = m ? (linea ? m.w : m.h) : null;

  // Medida fija desde la primera lectura (sin animar); después cada cambio se anima desde el valor anterior.
  const medida = useMotionValue<number | "auto">("auto");
  useLayoutEffect(() => {
    if (valor == null) return;
    if (medida.get() === "auto" || reducir) {
      medida.set(valor);
      return;
    }
    const control = animate(medida, valor, {
      duration: duracion,
      ease: SALIDA,
    });
    return () => control.stop();
  }, [valor, medida, reducir, duracion]);

  const Contenedor = como;
  const Caja = linea ? motion.span : motion.div;
  const Celda = linea ? motion.span : motion.div;

  return (
    <Contenedor className={className}>
      <Celda
        className={linea ? "inline-grid align-bottom" : "grid"}
        style={linea ? { width: medida } : { height: medida }}
      >
        <AnimatePresence initial={false}>
          <Caja
            key={clave}
            className={`[grid-area:1/1] ${linea ? "justify-self-center" : ""}`}
            initial={{
              opacity: 0,
              y: reducir ? 0 : 8,
              filter: reducir ? "none" : "blur(6px)",
            }}
            animate={{
              opacity: 1,
              y: 0,
              filter: reducir ? "none" : "blur(0px)",
            }}
            exit={{
              opacity: 0,
              y: reducir ? 0 : -6,
              filter: reducir ? "none" : "blur(6px)",
            }}
            transition={{ duration: duracion, ease: SALIDA }}
          >
            <Medida clave={clave} como={como} anotar={setMedidas}>
              {children}
            </Medida>
          </Caja>
        </AnimatePresence>
      </Celda>
    </Contenedor>
  );
}
