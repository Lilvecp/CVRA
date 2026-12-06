"use client";

/**
 * Señalética de Quita (spec 4.4 y 6.2). Una sola señal por pantalla.
 *
 *   <PanelSenal tono? as? className? ...atributos>
 *       Panel de color con filete blanco interior (28 px, filete a 8 px). tono: "azul" (por defecto),
 *       "tinta", "roja" (solo "Posible estafa"), "verde" (solo acuerdo o pago confirmados).
 *       Trae padding propio (p-7 sm:p-9) salvo que className traiga uno (p-*, px-*, py-*...).
 *       Dentro, usar <Boton variante="invertido"> y <Norma claro>.
 *   <SenalSemaforo nivel orientacion? tamano? pruebaEncendido? className?>
 *       Carcasa tinta con tres lámparas en orden real (roja, ámbar, verde). nivel null = apagado.
 *       tamano: "sm" (14 px) | "md" (28 px, por defecto) | "lg" (64 px). pruebaEncendido: al montar
 *       prende roja, ámbar y verde (220 ms cada una) y queda en el nivel (se salta con reduced motion).
 *   <Medidor pct nivel className?>
 *       Pista con zonas 0-30 / 30-50 / 50-100 y marcador de tinta que llega con resorte.
 *       pct > 100: el marcador queda al final y la etiqueta dice el valor real. pct null: sin marcador.
 *   <Sello>  "Revisada con la ley antes de enviarla" (o el texto que se pase), entra como un timbre.
 */
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { IconoCheck } from "@/components/iconos";
import { LAMPARA, MUELLE } from "@/components/movimiento";

export type NivelLuz = "verde" | "amarillo" | "rojo";

/* ---------- Panel de señal ---------- */

const FONDO_PANEL = {
  azul: "bg-acento text-white",
  tinta: "bg-tinta text-white",
  roja: "bg-ilegal text-white",
  verde: "bg-defendida text-white",
} as const;

export function PanelSenal({
  tono = "azul",
  as: Tag = "section",
  className = "",
  children,
  ...props
}: { tono?: "azul" | "tinta" | "roja" | "verde"; as?: "section" | "div" | "article"; className?: string; children: React.ReactNode } & React.HTMLAttributes<HTMLElement>) {
  const padding = /(^|\s)p[xytblrse]?-/.test(className) ? "" : "p-7 sm:p-9";
  return (
    <Tag data-tono={tono} className={`panel-senal foco-claro ${FONDO_PANEL[tono]} ${padding} ${className}`} {...props}>
      {children}
    </Tag>
  );
}

/* ---------- Semáforo ---------- */

const ORDEN: NivelLuz[] = ["rojo", "amarillo", "verde"];
const LUZ: Record<NivelLuz, string> = { rojo: "var(--c-luz-roja)", amarillo: "var(--c-luz-ambar)", verde: "var(--c-luz-verde)" };
const NOMBRE: Record<NivelLuz, string> = { rojo: "rojo", amarillo: "amarillo", verde: "verde" };

const MEDIDA = {
  sm: { lampara: "h-3.5 w-3.5", carcasa: "p-1.5", gap: "gap-1" },
  md: { lampara: "h-7 w-7", carcasa: "p-2.5", gap: "gap-2" },
  lg: { lampara: "h-16 w-16", carcasa: "p-4", gap: "gap-3.5" },
} as const;

const PASO_PRUEBA_MS = 220;

function Lampara({ color, encendida, clase }: { color: NivelLuz; encendida: boolean; clase: string }) {
  return (
    <span className={`relative block flex-none rounded-full bg-lampara ${clase}`}>
      <motion.span
        className="absolute inset-0 rounded-full"
        style={{ background: `radial-gradient(circle at 34% 30%, rgb(255 255 255 / 0.5), transparent 58%), ${LUZ[color]}` }}
        initial={false}
        animate={encendida ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.9 }}
        transition={encendida ? LAMPARA : { duration: 0.16, ease: [0.2, 0.8, 0.2, 1] }}
      />
    </span>
  );
}

export function SenalSemaforo({
  nivel,
  orientacion = "vertical",
  tamano = "md",
  pruebaEncendido = false,
  className = "",
}: {
  nivel: NivelLuz | null;
  orientacion?: "vertical" | "horizontal";
  tamano?: "sm" | "md" | "lg";
  pruebaEncendido?: boolean;
  className?: string;
}) {
  const reducir = useReducedMotion();
  const [prueba, setPrueba] = useState<NivelLuz | null>(null);

  useEffect(() => {
    if (!pruebaEncendido || reducir) return;
    const timers = ORDEN.map((luz, i) => setTimeout(() => setPrueba(luz), i * PASO_PRUEBA_MS));
    timers.push(setTimeout(() => setPrueba(null), ORDEN.length * PASO_PRUEBA_MS));
    return () => timers.forEach(clearTimeout);
  }, [pruebaEncendido, reducir]);

  const activa = prueba ?? nivel;
  const m = MEDIDA[tamano];
  return (
    <div
      role="img"
      aria-label={nivel ? `Semáforo en ${NOMBRE[nivel]}` : "Semáforo apagado"}
      className={`inline-flex h-fit w-fit flex-none rounded-full bg-tinta ${orientacion === "vertical" ? "flex-col" : "flex-row"} ${m.carcasa} ${m.gap} ${className}`}
    >
      {ORDEN.map((luz) => (
        <Lampara key={luz} color={luz} encendida={activa === luz} clase={m.lampara} />
      ))}
    </div>
  );
}

/* ---------- Medidor ---------- */

export function Medidor({ pct, nivel, className = "" }: { pct: number | null; nivel: NivelLuz | null; className?: string }) {
  const posicion = pct == null ? 0 : Math.max(0, Math.min(pct, 100));
  // La etiqueta se alinea hacia adentro en los extremos para no salirse de la pista.
  const alineacion = posicion > 88 ? "right-0" : posicion < 12 ? "left-0" : "left-0 -translate-x-1/2";
  const texto = pct == null ? "" : `${pct.toLocaleString("es-CL", { maximumFractionDigits: 1 })}%`;
  return (
    <div className={`grid gap-2 ${className}`}>
      <div className={`relative @container ${pct == null ? "" : "pt-9"}`}>
        <div className="flex h-3 overflow-hidden rounded-full" aria-hidden="true">
          {/* Zonas con el color de las lámparas: en un proyector los pasteles se leían como una barra gris. */}
          <span className="w-[30%] bg-luzverde" />
          <span className="w-[20%] border-x-2 border-panel bg-luzambar" />
          <span className="w-[50%] bg-luzroja" />
        </div>
        {pct != null && (
          <motion.div
            className="pointer-events-none absolute bottom-[-6px] left-0 h-0 w-0"
            initial={{ x: "0cqw" }}
            animate={{ x: `${posicion}cqw` }}
            transition={MUELLE}
            aria-hidden="true"
          >
            <span className="absolute bottom-0 left-0 h-6 w-1 -translate-x-1/2 rounded-full bg-tinta" />
            <span
              className={`cifra absolute bottom-8 rounded-full bg-tinta px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-white ${alineacion}`}
            >
              {texto}
            </span>
          </motion.div>
        )}
      </div>
      <div className="relative h-4 text-[11px] text-tenue" aria-hidden="true">
        <span className="absolute left-0">0</span>
        <span className="absolute left-[30%] -translate-x-1/2">30%</span>
        <span className="absolute left-[50%] -translate-x-1/2">50%</span>
        <span className="absolute right-0">100%</span>
      </div>
      {pct != null && (
        <span className="sr-only">
          {texto} de tu sueldo{nivel ? `, nivel ${NOMBRE[nivel]}` : ""}
        </span>
      )}
    </div>
  );
}

/* ---------- Sello ---------- */

export function Sello({ children = "Revisada con la ley antes de enviarla", className = "" }: { children?: React.ReactNode; className?: string }) {
  return (
    <motion.span
      className={`inline-flex w-fit items-center gap-2 rounded-2xl bg-defendidabg px-3 py-2 text-sm font-semibold text-defendida ${className}`}
      initial={{ opacity: 0, scale: 1.06, rotate: -2 }}
      animate={{ opacity: 1, scale: 1, rotate: 0 }}
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
    >
      <IconoCheck className="h-[18px] w-[18px] flex-none" />
      {children}
    </motion.span>
  );
}
