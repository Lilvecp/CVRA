"use client";

/**
 * Tres mensajes de valor por rol sobre el cielo del login: tarjeta de vidrio como el carrusel del héroe de
 * la portada (texto blanco, filete blanco tenue, desenfoque detrás), con un contador mono arriba y una línea
 * fina al pie que marca el tiempo. Avanza solo cada 6 s (se pausa con el mouse encima, con foco dentro o si
 * la persona prefiere menos movimiento); los puntos de la cabecera también se pueden tocar.
 */
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { useReducirMovimiento } from "@/components/landing/reducir";
import { Cruce } from "@/components/entrar/cruce";
import { RESORTE } from "@/components/movimiento";
import type { Rol } from "@/lib/sesion";

const MENSAJES: Record<Rol, { titulo: string; texto: string }[]> = {
  persona: [
    {
      titulo: "Tu carga, en un color",
      texto:
        "El semáforo te dice qué parte de tu sueldo se va en cuotas, en verde, ámbar o rojo.",
    },
    {
      titulo: "Antes de los 90 días",
      texto:
        "Negociamos una repactación cuando todavía hay opciones y no hay gastos de cobranza grandes.",
    },
    {
      titulo: "Pagos con guardia",
      texto:
        "Quita solo crea el cobro de tu cuota si el RUT es el del acreedor de tu informe CMF.",
    },
  ],
  estudio: [
    {
      titulo: "Una bandeja de casos",
      texto:
        "Cada caso llega con el informe ya leído y ordenado por lo que hay que hacer primero.",
    },
    {
      titulo: "Diagnóstico por deuda",
      texto:
        "Prescripción, cobros sobre la tasa máxima y cobranza abusiva, con la norma citada.",
    },
    {
      titulo: "Cierre con Payku",
      texto:
        "Registra el acuerdo y cobra la primera cuota con Payku, con el RUT del acreedor verificado.",
    },
  ],
};

const INTERVALO_MS = 6000;

/** El vidrio del carrusel del héroe; sin transparencia (preferencia del sistema) queda un gris azulado sólido. */
const VIDRIO =
  "bg-[rgba(22,40,96,0.3)] ring-1 ring-white/25 ring-inset backdrop-blur-xl backdrop-saturate-[1.4] [@media(prefers-reduced-transparency:reduce)]:bg-[#41566b] [@media(prefers-reduced-transparency:reduce)]:backdrop-blur-none";

const dos = (n: number) => String(n).padStart(2, "0");

export function Carrusel({ rol }: { rol: Rol }) {
  const quieto = useReducirMovimiento();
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
    const id = window.setTimeout(
      () =>
        setEstado((e) => ({
          rol: e.rol,
          i: (e.i + 1) % MENSAJES[e.rol].length,
        })),
      INTERVALO_MS,
    );
    return () => window.clearTimeout(id);
  }, [auto, i, rol]);

  const m = mensajes[i];

  return (
    <section
      aria-roledescription="carrusel"
      aria-label={
        rol === "persona"
          ? "Qué hace Quita por ti"
          : "Qué hace Quita por tu estudio"
      }
      onPointerEnter={() => setPausa(true)}
      onPointerLeave={() => setPausa(false)}
      onFocus={() => setPausa(true)}
      onBlur={() => setPausa(false)}
      className="relative w-full max-w-[520px]"
    >
      <div
        className={`relative overflow-hidden rounded-[10px] text-white shadow-[0_30px_80px_-40px_rgba(20,30,50,0.55)] ${VIDRIO}`}
      >
        {/* Cabecera fija: contador mono y puntos (dentro del vidrio, para que se lean sobre las nubes) */}
        <div className="flex items-center justify-between gap-4 pt-3 pr-3.5 pl-6 xl:pl-7">
          <p className="font-mono text-[10.5px] tracking-[0.12em] text-white/80 tabular-nums">
            {dos(i + 1)} / {dos(mensajes.length)}
          </p>
          <div
            role="group"
            aria-label="Elegir mensaje"
            className="flex items-center"
          >
            {mensajes.map((msg, n) => {
              const activo = n === i;
              return (
                <button
                  key={msg.titulo}
                  type="button"
                  onClick={() => ir(n)}
                  aria-label={`Mensaje ${n + 1} de ${mensajes.length}: ${msg.titulo}`}
                  aria-current={activo ? "true" : undefined}
                  className="foco-claro group grid h-8 place-items-center rounded-full px-1.5"
                >
                  <motion.span
                    layout
                    transition={RESORTE}
                    style={{ borderRadius: 999 }}
                    className={`block h-1.5 transition-colors duration-150 ${activo ? "w-6 bg-white" : "w-1.5 bg-white/45 group-hover:bg-white/80"}`}
                  />
                </button>
              );
            })}
          </div>
        </div>

        {/* Fundido cruzado con alto animado: la tarjeta crece o se achica suave entre mensajes de distinto largo. */}
        <div aria-live={pausa ? "polite" : "off"}>
          <Cruce clave={`${rol}-${i}`}>
            <div className="px-6 pt-2 pb-6 xl:px-7 xl:pb-7">
              <p className="text-[23px] leading-[1.12] font-medium tracking-[-0.035em] text-balance xl:text-[25px]">
                {m.titulo}
              </p>
              <p className="mt-2.5 max-w-[40ch] text-[15px] leading-relaxed text-pretty text-white/85">
                {m.texto}
              </p>
            </div>
          </Cruce>
        </div>
        {auto && (
          <motion.span
            key={`barra-${rol}-${i}`}
            aria-hidden="true"
            className="absolute bottom-0 left-0 h-px w-full origin-left bg-white/80"
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: INTERVALO_MS / 1000, ease: "linear" }}
          />
        )}
      </div>
    </section>
  );
}
