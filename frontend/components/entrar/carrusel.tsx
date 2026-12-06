"use client";

/**
 * Tres mensajes de valor por rol sobre el fluido: tarjeta translúcida con texto blanco y puntos
 * abajo a la derecha. Avanza solo cada 6 s (se pausa con el mouse encima, con foco dentro o si
 * la persona prefiere menos movimiento); los puntos también se pueden tocar.
 */
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { RESORTE, SALIDA } from "@/components/movimiento";
import type { Rol } from "@/lib/sesion";

const MENSAJES: Record<Rol, { titulo: string; texto: string }[]> = {
  persona: [
    {
      titulo: "Tu carga, en un color",
      texto: "El semáforo te dice qué parte de tu sueldo se va en cuotas, en verde, ámbar o rojo.",
    },
    {
      titulo: "Antes de los 90 días",
      texto: "Negociamos una repactación cuando todavía hay opciones y no hay gastos de cobranza grandes.",
    },
    {
      titulo: "Pagas solo al acreedor",
      texto: "La cuota va directo al acreedor de tu informe CMF. Nunca a un intermediario.",
    },
  ],
  estudio: [
    {
      titulo: "Una bandeja de casos",
      texto: "Cada caso llega con el informe ya leído y ordenado por lo que hay que hacer primero.",
    },
    {
      titulo: "Diagnóstico por deuda",
      texto: "Prescripción, cobros sobre la tasa máxima y cobranza abusiva, con la norma citada.",
    },
    {
      titulo: "Cierre con Payku",
      texto: "Registra el acuerdo y la primera cuota se paga con Payku, directo al acreedor.",
    },
  ],
};

const INTERVALO_MS = 6000;

export function Carrusel({ rol }: { rol: Rol }) {
  const quieto = useReducedMotion();
  const mensajes = MENSAJES[rol];
  const [estado, setEstado] = useState({ rol, i: 0 });
  const [pausa, setPausa] = useState(false);
  // Al cambiar de rol vuelve al primer mensaje (ajuste en render, sin efecto).
  if (estado.rol !== rol) setEstado({ rol, i: 0 });
  const i = estado.rol === rol ? estado.i : 0;
  const ir = (n: number) => setEstado({ rol, i: n });

  const auto = !quieto && !pausa;
  useEffect(() => {
    if (!auto) return;
    const id = window.setTimeout(() => setEstado((e) => ({ rol: e.rol, i: (e.i + 1) % MENSAJES[e.rol].length })), INTERVALO_MS);
    return () => window.clearTimeout(id);
  }, [auto, i, rol]);

  const m = mensajes[i];

  return (
    <section
      aria-roledescription="carrusel"
      aria-label={rol === "persona" ? "Qué hace Quita por ti" : "Qué hace Quita por tu estudio"}
      onPointerEnter={() => setPausa(true)}
      onPointerLeave={() => setPausa(false)}
      onFocus={() => setPausa(true)}
      onBlur={() => setPausa(false)}
      className="relative w-full max-w-[460px]"
    >
      <div className="relative overflow-hidden rounded-[20px] bg-[rgb(6_24_96/0.34)] px-7 pt-6 pb-7 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.28),0_24px_48px_-24px_rgb(6_16_60/0.55)] ring-1 ring-white/20 ring-inset backdrop-blur-xl backdrop-saturate-150 [@media(prefers-reduced-transparency:reduce)]:bg-[#0a2a8f] [@media(prefers-reduced-transparency:reduce)]:backdrop-blur-none">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={`${rol}-${i}`}
            initial={{ opacity: 0, y: 10, filter: "blur(6px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -6, filter: "blur(4px)" }}
            transition={{ duration: 0.36, ease: SALIDA }}
            aria-live={pausa ? "polite" : "off"}
          >
            <p className="font-display text-[26px] leading-[1.1] font-extrabold tracking-[-0.03em] text-balance">{m.titulo}</p>
            <p className="mt-3 max-w-[38ch] text-[15px] leading-relaxed text-white/85">{m.texto}</p>
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="mt-5 flex justify-end">
        <div role="group" aria-label="Elegir mensaje" className="flex items-center gap-1">
          {mensajes.map((msg, n) => {
            const activo = n === i;
            return (
              <button
                key={msg.titulo}
                type="button"
                onClick={() => ir(n)}
                aria-label={`Mensaje ${n + 1} de ${mensajes.length}: ${msg.titulo}`}
                aria-current={activo ? "true" : undefined}
                className="foco-claro group grid h-8 place-items-center rounded-full px-1"
              >
                <motion.span
                  layout
                  transition={RESORTE}
                  style={{ borderRadius: 999 }}
                  className={`relative block h-2 overflow-hidden ${activo ? "w-8" : "w-2"}`}
                >
                  <span className="absolute inset-0 bg-white/40 transition-colors duration-150 group-hover:bg-white/70" />
                  {activo && (
                    <motion.span
                      key={`${rol}-${i}-${pausa}`}
                      className="absolute inset-0 origin-left bg-white"
                      initial={{ scaleX: pausa ? 1 : 0 }}
                      animate={{ scaleX: 1 }}
                      transition={pausa ? { duration: 0 } : { duration: INTERVALO_MS / 1000, ease: "linear" }}
                    />
                  )}
                </motion.span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
