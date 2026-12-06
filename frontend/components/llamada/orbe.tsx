"use client";

/**
 * Orbe de la llamada (SVG + motion, sin canvas), con el lenguaje de los dibujos de la portada: un
 * instrumento de línea fina (dial con marcas, ejes punteados, rótulos mono) y un núcleo plano.
 * El azul es lo que está vivo: el núcleo mientras hay llamada, las ondas cuando Quita habla, el arco
 * cuando conecta y el rótulo de quien tiene la palabra. Sin brillos, sin halos, sin sombras de color.
 *
 *   <Orbe estado nivel acuerdo? reducir? compacto?>
 *     estado: "lista" | "conectando" | "escuchando" | "hablando" | "terminada" | "error"
 *     nivel:  MotionValue 0..1 con el volumen de la voz (real o simulada). Lo escribe la página
 *             con useAnimationFrame o con animate(); el orbe nunca hace setState por frame.
 *     acuerdo: al terminar, el núcleo pasa a verde si hubo acuerdo (tinta si no).
 *     reducir: sin loops ni escala por volumen; el estado se lee solo en el texto de la página.
 *     compacto: dial más chico, para que quepa al lado de la transcripción en un notebook.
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
  const alto = useTransform(nivel, (v) => Math.min(1, 0.18 + v * factor));
  return <motion.span className="block h-11 w-[5px] origin-center rounded-full bg-white sm:h-12" style={{ scaleY: reducir ? 0.3 : alto }} />;
}

// Marcas del dial: una cada 6°, más largas cada 30° (como el medidor de la portada).
const MARCAS = Array.from({ length: 60 }, (_, i) => {
  const a = (i * 6 * Math.PI) / 180;
  const larga = i % 5 === 0;
  const r1 = larga ? 44 : 46;
  const r2 = 48.5;
  return { x1: Math.cos(a) * r1, y1: Math.sin(a) * r1, x2: Math.cos(a) * r2, y2: Math.sin(a) * r2, larga };
});

// Núcleo: un color plano por estado (se funden con opacidad). El azul solo mientras hay llamada.
const NUCLEO = {
  lista: "bg-panel",
  vivo: "bg-acento",
  fin: "bg-tinta",
  acuerdo: "bg-defendida",
  error: "bg-ilegal",
} as const;
type TonoNucleo = keyof typeof NUCLEO;

/** Rótulo mono en la punta de un eje (como "TU DEUDA" en el dibujo de la ley). Activo = azul. */
function Rotulo({ children, activo, lado }: { children: React.ReactNode; activo: boolean; lado: "izq" | "der" }) {
  return (
    <span
      className={`absolute top-1/2 z-10 -translate-y-1/2 rounded-[4px] px-1.5 py-[3px] font-mono text-[10px] leading-none tracking-[0.06em] uppercase ring-1 transition-colors duration-300 ${
        lado === "izq" ? "left-0" : "right-0"
      } ${activo ? "bg-acento text-white ring-acento" : "bg-white text-suave ring-linea"}`}
    >
      {children}
    </span>
  );
}

export function Orbe({
  estado,
  nivel,
  acuerdo = false,
  reducir = false,
  compacto = false,
}: {
  estado: EstadoOrbe;
  nivel: MotionValue<number>;
  acuerdo?: boolean;
  reducir?: boolean;
  compacto?: boolean;
}) {
  const suave = useSpring(nivel, { stiffness: 280, damping: 26, mass: 0.6 });
  const escala = useTransform(suave, [0, 1], [1, 1.06]);
  const enLlamada = estado === "hablando" || estado === "escuchando";
  const tono: TonoNucleo = estado === "error" ? "error" : estado === "terminada" ? (acuerdo ? "acuerdo" : "fin") : enLlamada ? "vivo" : "lista";
  const claro = tono === "lista";

  const icono =
    estado === "error" ? (
      <IconoAlerta className="h-9 w-9" />
    ) : estado === "terminada" ? (
      acuerdo ? <IconoCheck className="h-10 w-10" /> : <IconoColgar className="h-9 w-9" />
    ) : (
      <IconoTelefono className={`h-9 w-9 ${estado === "conectando" ? "text-acento" : ""}`} />
    );

  return (
    <div className={`relative grid w-full place-items-center ${compacto ? "h-[196px] max-w-[380px]" : "h-[232px] max-w-[440px] sm:h-[292px]"}`} aria-hidden="true">
      {/* Eje horizontal punteado de punta a punta, con quien habla en cada extremo. */}
      <span className="absolute inset-x-0 top-1/2 border-t border-dashed border-tinta/15" />
      <Rotulo lado="izq" activo={estado === "hablando"}>
        Quita
      </Rotulo>
      <Rotulo lado="der" activo={estado === "escuchando"}>
        Cobranza
      </Rotulo>

      <div className={`relative grid place-items-center ${compacto ? "size-[180px]" : "size-[208px] sm:size-[264px]"}`}>
        {/* Dial: círculo exterior, marcas, círculo punteado interior y eje vertical. */}
        <svg viewBox="-50 -50 100 100" className="absolute inset-0 h-full w-full overflow-visible">
          <circle r="49.5" fill="white" stroke="rgb(11 16 32 / 0.1)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          {MARCAS.map((m, i) => (
            <line
              key={i}
              x1={m.x1}
              y1={m.y1}
              x2={m.x2}
              y2={m.y2}
              stroke={m.larga ? "rgb(11 16 32 / 0.32)" : "rgb(11 16 32 / 0.14)"}
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <circle r="38" fill="none" stroke="rgb(11 16 32 / 0.14)" strokeWidth="1" strokeDasharray="1.5 3" vectorEffect="non-scaling-stroke" />
          <line x1="0" y1="-49.5" x2="0" y2="49.5" stroke="rgb(11 16 32 / 0.12)" strokeWidth="1" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />

          {/* Hablando: ondas finas que salen del núcleo hasta el dial. */}
          {!reducir &&
            estado === "hablando" &&
            [0, 1, 2].map((i) => (
              <motion.circle
                key={`onda-${i}`}
                fill="none"
                stroke="var(--c-acento)"
                strokeWidth="1"
                vectorEffect="non-scaling-stroke"
                initial={{ r: 27, opacity: 0.7 }}
                animate={{ r: 47, opacity: 0 }}
                transition={{ duration: 2.1, repeat: Infinity, ease: "easeOut", delay: i * 0.7 }}
              />
            ))}

          {/* Escuchando: un anillo azul tenue que respira cerca del núcleo. */}
          {!reducir && estado === "escuchando" && (
            <motion.circle
              fill="none"
              stroke="var(--c-acento)"
              strokeOpacity="0.35"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
              initial={{ r: 31 }}
              animate={{ r: [31, 34, 31] }}
              transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut" }}
            />
          )}

          {/* Conectando: un arco azul que recorre el dial. */}
          {estado === "conectando" && (
            <motion.g animate={reducir ? undefined : { rotate: 360 }} transition={{ duration: 1.4, repeat: Infinity, ease: "linear" }}>
              <circle r="49.5" fill="none" stroke="var(--c-acento)" strokeWidth="2" strokeDasharray="40 271" strokeLinecap="round" vectorEffect="non-scaling-stroke" pathLength="311" />
            </motion.g>
          )}
        </svg>

        {/* Núcleo: escala de estado (afuera) y escala por volumen (adentro). */}
        <motion.div
          className="relative"
          initial={false}
          animate={{ scale: estado === "terminada" ? 0.96 : 1 }}
          transition={{ type: "spring", stiffness: 220, damping: 24 }}
        >
          <motion.div
            className={`relative grid place-items-center overflow-hidden rounded-full ${compacto ? "size-[90px]" : "size-[104px] sm:size-[132px]"} ${claro ? "text-tinta" : "text-white"}`}
            style={{ scale: reducir || !enLlamada ? 1 : escala }}
          >
            {(Object.keys(NUCLEO) as TonoNucleo[]).map((t) => (
              <motion.span
                key={t}
                className={`absolute inset-0 rounded-full ${NUCLEO[t]}`}
                initial={false}
                animate={{ opacity: tono === t ? 1 : 0 }}
                transition={{ duration: 0.36 }}
              />
            ))}
            {/* Filete interior de 1 px, como en los paneles de la portada. */}
            <span className={`absolute inset-[7px] rounded-full border transition-colors duration-300 ${claro ? "border-tinta/12" : "border-white/40"}`} />
            <span className={`absolute inset-0 rounded-full ring-1 ring-inset transition-colors duration-300 ${claro ? "ring-tinta/15" : "ring-transparent"}`} />

            <AnimatePresence mode="popLayout" initial={false}>
              {enLlamada ? (
                <motion.span
                  key="voz"
                  className="relative flex items-center gap-[6px]"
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
