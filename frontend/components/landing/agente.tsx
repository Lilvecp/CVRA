"use client";

/**
 * "Un agente que negocia en tu nombre" (hoja técnica).
 * Tarjeta partida con borde fino: a la izquierda el cielo de la portada en mosaico "pizarra" (monocromo gris azulado)
 * con el titular arriba y la frase abajo; a la derecha, capa por capa, qué hace Quita y con qué (chips mono).
 * Las capas entran una tras otra al aparecer; el hover de fila es sutil (fondo y bordes de los chips).
 */
import { motion } from "motion/react";
import { CieloMosaico } from "@/components/landing/mosaico";
import { Hoja } from "@/components/landing/oscuro";
import { SALIDA } from "@/components/movimiento";
import { useReducirMovimiento } from "@/components/landing/reducir";

const CAPAS = [
  { titulo: "Lee tu informe de la CMF", texto: "Del PDF o la foto a una lista de deudas con acreedor, RUT, tasa y mora.", chips: ["OCR", "Informe CMF", "Mistral"] },
  { titulo: "Revisa cada deuda con la ley", texto: "Reglas deterministas, no opiniones: cada hallazgo trae su artículo y su fuente.", chips: ["Ley 19.496", "Ley 18.010", "Código Civil"] },
  { titulo: "Negocia por voz", texto: "Tu agente negocia en voz con la cobranza, en vivo en tu navegador, con tu propuesta y sin pasar nunca tu tope.", chips: ["ElevenLabs", "En el navegador", "Tope de cuota"] },
  { titulo: "Pagos con guardia", texto: "Quita solo crea el cobro si el RUT es el del acreedor de tu informe, y lo confirma consultando a Payku, no por un aviso.", chips: ["Payku", "Confirmado por API", "RUT verificado"] },
  { titulo: "Te cuida de las estafas", texto: "¿Te prometen borrarte de DICOM? Quita revisa el mensaje antes de que pagues.", chips: ["Guardia", "Fotos", "Reglas"] },
];

export function Agente() {
  const reducir = useReducirMovimiento();
  const entrada = (retraso = 0) =>
    reducir
      ? {}
      : {
          initial: { opacity: 0, y: 12 },
          whileInView: { opacity: 1, y: 0 },
          viewport: { once: true, amount: 0.2 },
          transition: { duration: 0.6, ease: SALIDA, delay: retraso },
        };

  return (
    <Hoja etiqueta="agente-titulo">
      <motion.div {...entrada()} className="grid overflow-hidden rounded-lg border border-linea bg-white lg:grid-cols-2">
        <div className="relative isolate flex min-h-[400px] flex-col justify-between gap-10 overflow-hidden p-7 sm:min-h-[460px] sm:p-9 lg:min-h-0">
          <CieloMosaico tono="pizarra" posicion={[0.5, 0.82]} className="-z-10" />
          <h2 id="agente-titulo" className="portada-h2 max-w-[12ch] text-tinta" style={{ fontSize: "clamp(2.2rem, 3.7vw, 3.2rem)", lineHeight: 1.02 }}>
            Un agente que negocia en tu nombre
          </h2>
          <p className="text-[14px] font-medium tracking-[-0.005em] text-tinta">La IA redacta. La ley decide.</p>
        </div>

        <ul className="grid border-t border-linea lg:border-t-0 lg:border-l">
          {CAPAS.map((c, i) => (
            <motion.li
              key={c.titulo}
              {...entrada(0.08 + i * 0.06)}
              className={`group grid content-center gap-2 px-6 py-6 transition-colors duration-200 hover:bg-[#fafbfc] sm:px-8 ${i > 0 ? "border-t border-linea" : ""}`}
            >
              <h3 className="portada-h3 text-tinta">{c.titulo}</h3>
              <p className="max-w-[54ch] text-[14px] leading-relaxed text-suave">{c.texto}</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {c.chips.map((chip) => (
                  <span
                    key={chip}
                    className="rounded-[4px] border border-linea bg-white px-2 py-[5px] font-mono text-[11px] leading-none text-tinta/80 transition-colors duration-200 group-hover:border-tinta/20 group-hover:text-tinta"
                  >
                    {chip}
                  </span>
                ))}
              </div>
            </motion.li>
          ))}
        </ul>
      </motion.div>
    </Hoja>
  );
}
