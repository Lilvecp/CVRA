"use client";

/**
 * Llamado final (referencia: el CTA de wafer.ai). Hoja sin rótulo: kicker mono, titular centrado, bajada
 * y un solo botón (vuelve a la prueba con tus números). Detrás, las nubes de la portada hechas de puntos
 * grises (CieloMosaico "puntos") que se funden arriba y abajo, y un velo claro para leer el texto.
 */
import { motion } from "motion/react";
import { IconoFlechaDerecha } from "@/components/iconos";
import { ID_HERO } from "@/components/landing/estilos";
import { CieloMosaico } from "@/components/landing/mosaico";
import { Hoja } from "@/components/landing/oscuro";
import { SALIDA } from "@/components/movimiento";
import { useReducirMovimiento } from "@/components/landing/reducir";

/**
 * Máscara de las nubes: una trama de puntos redondos alineada con las celdas del mosaico (4 px), así
 * las nubes se leen como semitono y no como manchas; y un fundido arriba y abajo.
 */
const MASCARA = ["radial-gradient(circle, #000 1.15px, transparent 1.45px)", "linear-gradient(180deg, transparent, #000 34%, #000 80%, transparent)"].join(", ");
const TRAMA: React.CSSProperties = {
  maskImage: MASCARA,
  WebkitMaskImage: MASCARA,
  maskSize: "4px 4px, 100% 100%",
  WebkitMaskSize: "4px 4px, 100% 100%",
  maskComposite: "intersect",
  WebkitMaskComposite: "source-in",
};

export function LlamadoFinal() {
  const reducir = useReducirMovimiento();

  const irAPrueba = (e: React.MouseEvent) => {
    const destino = document.getElementById(ID_HERO);
    if (!destino) return;
    e.preventDefault();
    destino.scrollIntoView({ behavior: reducir ? "auto" : "smooth", block: "start" });
  };

  const entra = (retraso: number) => ({
    initial: reducir ? false : { opacity: 0, y: 12 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, amount: 0.6 },
    transition: { duration: 0.6, ease: SALIDA, delay: retraso },
  });

  return (
    <Hoja etiqueta="final-titulo" className="relative isolate overflow-hidden px-5 pt-24 pb-40 sm:px-10 sm:pt-28 lg:pt-32 lg:pb-44">
      {/* Nubes de puntos: ocupan la mitad de abajo y se funden en los bordes */}
      <div aria-hidden="true" className="absolute inset-x-0 top-[22%] bottom-0 -z-20" style={TRAMA}>
        <CieloMosaico tono="puntos" celda={4} posicion={[0.5, 0.92]} />
      </div>
      {/* Velo claro detrás del texto */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(42%_40%_at_50%_42%,rgb(250_251_252)_30%,rgb(250_251_252/0.82)_58%,transparent_100%)]"
      />

      <div className="mx-auto grid max-w-[720px] justify-items-center text-center">
        <motion.p {...entra(0)} className="portada-mono inline-flex items-center gap-2 text-suave">
          <span className="h-1.5 w-1.5 rounded-full bg-acento" aria-hidden="true" />
          Tu sueldo, defendido
        </motion.p>
        <motion.h2 {...entra(0.06)} id="final-titulo" className="portada-h2 mt-5 text-[clamp(2.15rem,4.2vw,3.35rem)]! text-tinta">
          Antes de pagar, mira qué dice la ley
        </motion.h2>
        <motion.p {...entra(0.12)} className="mt-5 max-w-[44ch] text-[15px] leading-relaxed text-pretty text-suave sm:text-[16px]">
          El diagnóstico es gratis y toma un minuto. Si quieres que Quita negocie por ti, lo activas después.
        </motion.p>
        <motion.div {...entra(0.18)} className="mt-8">
          <a
            href={`#${ID_HERO}`}
            onClick={irAPrueba}
            className="group inline-flex h-11 items-center gap-2 rounded-full bg-acento px-5 text-[14px] font-medium text-white transition-[background-color,transform] duration-150 hover:bg-acentohondo active:scale-[0.98]"
          >
            Ver mi semáforo gratis
            <IconoFlechaDerecha className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
          </a>
        </motion.div>
      </div>
    </Hoja>
  );
}
