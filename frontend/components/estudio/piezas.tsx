"use client";

/**
 * Piezas del estudio con el lenguaje de la portada (hoja técnica, referencia wafer.ai): rótulos mono,
 * filetes finos en vez de cajas, cifras tabulares y el azul Quita en lo activo. El color de estado va
 * solo en el punto o en el texto.
 *
 *   <Punto tono />                       punto de estado (Tono | "acento")
 *   <Kicker tono? className?>            rótulo mono con un punto antes ("● ESTUDIO · BANDEJA")
 *   <Entra retraso? as? className?>      entrada sutil: y 12→0, 0,6 s (respeta reduced motion)
 *   <CabeceraPanel titulo id meta? accion?>   franja de título de un panel, con filete abajo
 *   <Mono tono? title?>                  chip mono de filete fino (normas, códigos, metadatos)
 *   <Pestanas opciones valor onCambio etiqueta grupo>   pestañas con subrayado azul (filtros)
 *   <Opciones opciones valor onCambio etiqueta grupo>   segmentado: lo elegido en azul Quita
 */
import { motion } from "motion/react";
import { useEffect, useRef } from "react";
import { useReducirMovimiento } from "@/components/landing/reducir";
import { RESORTE, SALIDA } from "@/components/movimiento";
import { TONO } from "@/components/ui";
import type { Tono } from "@/lib/api";

export type TonoPunto = Tono | "acento";

/**
 * Rótulo mono como utilidades. La clase global .rotulo fija su color fuera de las capas de Tailwind
 * y le gana a text-*; cuando el rótulo necesita otro color (azul, blanco), usar ROTULO + el color.
 */
export const ROTULO = "font-mono text-[10.5px] tracking-[0.12em] uppercase";

export const colorPunto = (t: TonoPunto) => (t === "acento" ? "bg-acento" : TONO[t].punto);

export function Punto({ tono, className = "" }: { tono: TonoPunto; className?: string }) {
  return <span aria-hidden="true" className={`inline-block h-1.5 w-1.5 flex-none rounded-full ${colorPunto(tono)} ${className}`} />;
}

export function Kicker({ tono = "acento", children, className = "" }: { tono?: TonoPunto; children: React.ReactNode; className?: string }) {
  return (
    <p className={`${ROTULO} inline-flex items-center gap-2 text-suave ${className}`}>
      <Punto tono={tono} />
      {children}
    </p>
  );
}

type TagEntra = "div" | "section" | "li" | "header";

/** Entra una vez al montar, como las secciones de la portada. */
export function Entra({ children, retraso = 0, className, as = "div", ...props }: { children: React.ReactNode; retraso?: number; className?: string; as?: TagEntra } & React.AriaAttributes & { id?: string; role?: string }) {
  const reducir = useReducirMovimiento();
  const M = motion[as];
  return (
    <M
      className={className}
      initial={reducir ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: SALIDA, delay: retraso }}
      {...props}
    >
      {children}
    </M>
  );
}

/** Franja de título de un panel: título a la izquierda, metadato mono o acción a la derecha, filete abajo. */
export function CabeceraPanel({ titulo, id, meta, accion, className = "" }: { titulo: React.ReactNode; id?: string; meta?: React.ReactNode; accion?: React.ReactNode; className?: string }) {
  return (
    <div className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-linea px-5 py-4 sm:px-6 ${className}`}>
      <h2 id={id} className="text-[17px] leading-tight font-medium tracking-[-0.02em]">
        {titulo}
      </h2>
      {meta && <span className="rotulo">{meta}</span>}
      {accion}
    </div>
  );
}

/** Chip mono de filete fino, como los de la portada ("Ley 19.496"). Con tono, un punto de estado adentro. */
export function Mono({ tono, children, title, className = "" }: { tono?: TonoPunto; children: React.ReactNode; title?: string; className?: string }) {
  const azul = tono === "acento";
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1.5 rounded-[4px] border bg-panel px-1.5 py-[3px] font-mono text-[11px] leading-none tracking-[0.02em] whitespace-nowrap ${
        azul ? "border-acento/30 text-acento" : "border-linea text-tinta/80"
      } ${className}`}
    >
      {tono && tono !== "neutro" && !azul && <Punto tono={tono} className="h-[5px] w-[5px]" />}
      {children}
    </span>
  );
}

type Opcion<T extends string> = { id: T; nombre: string; n?: number };

/** Pestañas de filtro: texto con su cuenta en mono; la elegida, en azul con un subrayado que se desliza. */
export function Pestanas<T extends string>({
  opciones,
  valor,
  onCambio,
  etiqueta,
  grupo,
  className = "",
}: {
  opciones: Opcion<T>[];
  valor: T;
  onCambio: (id: T) => void;
  etiqueta: string;
  grupo: string;
  className?: string;
}) {
  const pista = useRef<HTMLDivElement>(null);
  // Si la pestaña elegida queda fuera de la pista (celular, o al llegar con ?filtro=), se desliza hasta ella
  // sin mover la página.
  useEffect(() => {
    const el = pista.current;
    const boton = el?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!el || !boton) return;
    const desde = boton.offsetLeft - 8;
    const hasta = boton.offsetLeft + boton.offsetWidth + 8;
    if (desde < el.scrollLeft || hasta > el.scrollLeft + el.clientWidth) el.scrollTo({ left: Math.max(0, desde - 24), behavior: "smooth" });
  }, [valor]);
  return (
    <div ref={pista} className={`sin-barra max-w-full overflow-x-auto ${className}`}>
      <div role="group" aria-label={etiqueta} className="flex w-max min-w-full px-2">
        {opciones.map((o) => {
          const activa = o.id === valor;
          return (
            <button
              key={o.id}
              type="button"
              aria-pressed={activa}
              onClick={() => onCambio(o.id)}
              className={`group relative flex h-12 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium whitespace-nowrap transition-colors duration-150 focus-visible:-outline-offset-4 ${
                activa ? "text-acento" : "text-suave hover:text-texto"
              }`}
            >
              {o.nombre}
              {o.n !== undefined && (
                <span
                  className={`rounded-[4px] px-1 py-px font-mono text-[11px] leading-none tabular-nums transition-colors duration-150 ${
                    activa ? "bg-acentosuave text-acento" : "bg-hundido text-tenue group-hover:text-suave"
                  }`}
                >
                  {o.n}
                </span>
              )}
              {activa && <motion.span layoutId={grupo} transition={RESORTE} aria-hidden="true" className="absolute inset-x-2.5 bottom-0 h-[2px] rounded-full bg-acento" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Segmentado de un formulario: pista hundida y una pastilla blanca con filete azul en lo elegido. */
export function Opciones<T extends string>({
  opciones,
  valor,
  onCambio,
  etiqueta,
  grupo,
}: {
  opciones: Opcion<T>[];
  valor: T;
  onCambio: (id: T) => void;
  etiqueta: string;
  grupo: string;
}) {
  return (
    <div className="sin-barra max-w-full overflow-x-auto rounded-full">
      <div role="group" aria-label={etiqueta} className="flex w-full min-w-max gap-0.5 rounded-full bg-hundido p-1">
        {opciones.map((o) => {
          const activa = o.id === valor;
          return (
            <button
              key={o.id}
              type="button"
              aria-pressed={activa}
              onClick={() => onCambio(o.id)}
              className={`relative flex h-9 flex-1 items-center justify-center rounded-full px-4 text-sm font-medium whitespace-nowrap transition-colors duration-150 ${
                activa ? "text-acento" : "text-suave hover:text-texto"
              }`}
            >
              {activa && <motion.span layoutId={grupo} transition={RESORTE} aria-hidden="true" className="absolute inset-0 rounded-full bg-panel shadow-panel ring-1 ring-acento/50" />}
              <span className="relative">{o.nombre}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
