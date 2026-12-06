"use client";

/**
 * Orbe de la llamada (CSS + motion, sin canvas).
 *
 *   <Orbe estado nivel acuerdo? reducir?>
 *     estado: "lista" | "conectando" | "escuchando" | "hablando" | "terminada" | "error"
 *     nivel:  MotionValue 0..1 con el volumen de la voz (real o simulada). Lo escribe la página
 *             con useAnimationFrame o con animate(); el orbe nunca hace setState por frame.
 *     acuerdo: al terminar, el orbe pasa a verde si hubo acuerdo (tinta si no).
 *     reducir: sin loops ni escala por volumen; el estado se lee solo en el texto de la página.
 *   Es decorativo (aria-hidden): el estado escrito con aria-live lo pone la página.
 *
 *   <LectorVolumen leer nivel>  lee el volumen de la voz real en cada frame hacia el MotionValue.
 */
import { AnimatePresence, motion, useAnimationFrame, useSpring, useTransform, type MotionValue } from "motion/react";
import { IconoAlerta, IconoCheck, IconoColgar, IconoTelefono } from "@/components/iconos";
import { SALIDA } from "@/components/movimiento";

export type EstadoOrbe = "lista" | "conectando" | "escuchando" | "hablando" | "terminada" | "error";

// Barras de voz: cuánto responde cada una al volumen (la del centro, más).
const RESPUESTA = [0.45, 0.8, 1, 0.75, 0.5];

function Barra({ nivel, factor, reducir }: { nivel: MotionValue<number>; factor: number; reducir: boolean }) {
  const alto = useTransform(nivel, (v) => Math.min(1, 0.2 + v * factor));
  return <motion.span className="block h-14 w-[7px] origin-center rounded-full bg-white sm:h-16" style={{ scaleY: reducir ? 0.3 : alto }} />;
}

const NUCLEO =
  "radial-gradient(circle at 32% 26%, rgb(255 255 255 / 0.42), transparent 44%), radial-gradient(circle at 50% 62%, color-mix(in srgb, var(--c-acento) 82%, white), var(--c-acento) 56%, var(--c-acentohondo))";

// Sombra con desplazamiento, teñida del color que tiene el orbe en cada momento.
const SOMBRA = {
  azul: "var(--c-acento)",
  fin: "var(--c-tinta)",
  acuerdo: "var(--c-defendida)",
  error: "var(--c-ilegal)",
} as const;
const sombra = (color: string) => `0 30px 60px -26px color-mix(in srgb, ${color} 60%, transparent), inset 0 -10px 24px rgb(11 16 32 / 0.22)`;

const brillo = (color: string) => `radial-gradient(circle at 32% 26%, rgb(255 255 255 / 0.3), transparent 44%), ${color}`;

export function Orbe({ estado, nivel, acuerdo = false, reducir = false }: { estado: EstadoOrbe; nivel: MotionValue<number>; acuerdo?: boolean; reducir?: boolean }) {
  const suave = useSpring(nivel, { stiffness: 280, damping: 26, mass: 0.6 });
  const escala = useTransform(suave, [0, 1], [1, 1.09]);
  const enLlamada = estado === "hablando" || estado === "escuchando";
  const tono = estado === "error" ? "error" : estado === "terminada" ? (acuerdo ? "acuerdo" : "fin") : "azul";

  const icono =
    estado === "error" ? (
      <IconoAlerta className="h-11 w-11" />
    ) : estado === "terminada" ? (
      acuerdo ? <IconoCheck className="h-12 w-12" /> : <IconoColgar className="h-11 w-11" />
    ) : (
      <IconoTelefono className="h-11 w-11" />
    );

  return (
    <div className="relative grid size-[236px] place-items-center sm:size-[272px]" aria-hidden="true">
      {/* Escuchando: el aire alrededor respira lento. */}
      {!reducir && estado === "escuchando" && (
        <motion.span
          className="absolute size-[176px] rounded-full bg-acentosuave sm:size-[204px]"
          initial={{ scale: 1, opacity: 0 }}
          animate={{ scale: [1, 1.16, 1], opacity: 1 }}
          transition={{ scale: { duration: 3.2, repeat: Infinity, ease: "easeInOut" }, opacity: { duration: 0.24 } }}
        />
      )}

      {/* Hablando: ondas que salen del núcleo. */}
      {!reducir &&
        estado === "hablando" &&
        [0, 1].map((i) => (
          <motion.span
            key={i}
            className="absolute size-[176px] rounded-full border-2 border-acento sm:size-[204px]"
            initial={{ scale: 1, opacity: 0.5 }}
            animate={{ scale: 1.34, opacity: 0 }}
            transition={{ duration: 1.8, repeat: Infinity, ease: "easeOut", delay: i * 0.9 }}
          />
        ))}

      {/* Conectando: un anillo que gira. */}
      {estado === "conectando" && (
        <motion.span
          className="absolute size-[200px] rounded-full border-[3px] border-acentosuave border-t-acento sm:size-[230px]"
          animate={reducir ? undefined : { rotate: 360 }}
          transition={{ duration: 1.1, repeat: Infinity, ease: "linear" }}
        />
      )}

      {/* Núcleo: escala de estado (afuera) y escala por volumen (adentro). */}
      <motion.div
        className="relative"
        initial={false}
        animate={{ scale: estado === "terminada" ? 0.94 : estado === "lista" ? 0.97 : 1 }}
        transition={{ type: "spring", stiffness: 220, damping: 24 }}
      >
        <motion.div className="relative grid size-[176px] place-items-center overflow-hidden rounded-full text-white transition-shadow duration-300 sm:size-[204px]"
          style={{ background: NUCLEO, boxShadow: sombra(SOMBRA[tono]), scale: reducir || !enLlamada ? 1 : escala }}>
          <motion.span className="absolute inset-0" style={{ background: brillo("var(--c-tinta)") }} initial={false} animate={{ opacity: tono === "fin" ? 1 : 0 }} transition={{ duration: 0.36 }} />
          <motion.span className="absolute inset-0" style={{ background: brillo("var(--c-defendida)") }} initial={false} animate={{ opacity: tono === "acuerdo" ? 1 : 0 }} transition={{ duration: 0.36 }} />
          <motion.span className="absolute inset-0" style={{ background: brillo("var(--c-ilegal)") }} initial={false} animate={{ opacity: tono === "error" ? 1 : 0 }} transition={{ duration: 0.36 }} />

          {/* Filete blanco interior, como en los paneles de señal. */}
          <span className="absolute inset-[10px] rounded-full border-2 border-white/85" />

          <AnimatePresence mode="popLayout" initial={false}>
            {enLlamada ? (
              <motion.span
                key="voz"
                className="relative flex items-center gap-[7px]"
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8 }}
                transition={{ duration: 0.24, ease: SALIDA }}
              >
                {RESPUESTA.map((f, i) => (
                  <Barra key={i} nivel={suave} factor={f} reducir={reducir} />
                ))}
              </motion.span>
            ) : (
              <motion.span
                key={`icono-${estado}-${acuerdo}`}
                className="relative"
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8 }}
                transition={{ duration: 0.24, ease: SALIDA }}
              >
                {icono}
              </motion.span>
            )}
          </AnimatePresence>
        </motion.div>
      </motion.div>
    </div>
  );
}

/** Lee el volumen de la voz real en cada frame y lo deja en `nivel` (sin pasar por React). */
export function LectorVolumen({ leer, nivel }: { leer: () => number; nivel: MotionValue<number> }) {
  useAnimationFrame(() => {
    nivel.set(Math.min(1, leer() * 2.2));
  });
  return null;
}
