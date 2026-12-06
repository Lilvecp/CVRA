"use client";

/**
 * Héroe de la portada sobre el cielo de puntos (public/portada/cielo.jpg). El cielo entra con un zoom
 * lento y se mueve apenas con el mouse. Titular centrado, botón principal con un anillo de color que
 * sigue al cursor, y la curva (components/landing/curva.tsx). Abajo, un mazo de tarjetas de vidrio con
 * hallazgos de casos simulados, cada uno con su norma.
 */
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "motion/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { IconoEscudo, IconoFlechaDerecha } from "@/components/iconos";
import { CurvaHeroe } from "@/components/landing/curva";
import { ID_HERO } from "@/components/landing/estilos";
import { SALIDA } from "@/components/movimiento";

/* ---------- Botón con anillo de color ---------- */

function BotonHalo({ href, onClick, children }: { href: string; onClick?: (e: React.MouseEvent) => void; children: React.ReactNode }) {
  const ref = useRef<HTMLAnchorElement>(null);
  const mover = (e: React.PointerEvent) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    ref.current!.style.setProperty("--mx", `${e.clientX - r.left}px`);
    ref.current!.style.setProperty("--my", `${e.clientY - r.top}px`);
  };
  return (
    <a ref={ref} href={href} onClick={onClick} onPointerMove={mover} className="boton-halo group relative inline-flex rounded-full p-[2px]">
      <span aria-hidden="true" className="boton-halo-anillo absolute inset-0 rounded-full" />
      <span aria-hidden="true" className="boton-halo-luz pointer-events-none absolute -inset-6 rounded-full opacity-0 blur-2xl transition-opacity duration-300 group-hover:opacity-100" />
      <span className="relative inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-[15px] font-semibold text-tinta">{children}</span>
    </a>
  );
}

/* ---------- Mazo de hallazgos ---------- */

const HALLAZGOS = [
  {
    cita: "Caja Los Lagos te cobraba intereses sobre la tasa máxima convencional. Pide que te los devuelvan.",
    cifra: "$832.141",
    bajo: "cobrados de más",
    norma: "Ley 18.010 art. 6",
    tipo: "Crédito de consumo",
    donde: "Puente Alto",
  },
  {
    cita: "Esta deuda de 2019 está posiblemente prescrita. No firmes nada que la reconozca.",
    cifra: "5 años",
    bajo: "sin cobro judicial",
    norma: "Código Civil art. 2515",
    tipo: "Tarjeta de casa comercial",
    donde: "Valparaíso",
  },
  {
    cita: "Repactamos en 24 cuotas que caben en tu sueldo, sin gastos de cobranza de más.",
    cifra: "$125.584",
    bajo: "cuota al mes",
    norma: "Ley 19.496 art. 37",
    tipo: "Crédito con caja de compensación",
    donde: "Concepción",
  },
  {
    cita: "Te prometían borrarte de DICOM por $150.000. Eso no existe: era una estafa.",
    cifra: "$150.000",
    bajo: "que no pagaste",
    norma: "Guardia anti-estafa",
    tipo: "Mensaje por WhatsApp",
    donde: "Temuco",
  },
];
const INTERVALO = 6000;

function Mazo() {
  const reducir = useReducedMotion();
  const [i, setI] = useState(0);
  const [pausa, setPausa] = useState(false);
  const [dir, setDir] = useState(1);
  const n = HALLAZGOS.length;

  useEffect(() => {
    if (pausa || reducir) return;
    const t = setTimeout(() => {
      setDir(1);
      setI((v) => (v + 1) % n);
    }, INTERVALO);
    return () => clearTimeout(t);
  }, [i, pausa, reducir, n]);

  const ir = (d: number) => {
    setDir(d);
    setI((v) => (v + d + n) % n);
  };
  const h = HALLAZGOS[i];

  return (
    <div className="relative mx-auto w-full max-w-[760px] px-4" aria-roledescription="carrusel" aria-label="Lo que Quita encontró en casos simulados">
      <div className="relative">
        {/* Placas detrás: el mazo */}
        <span aria-hidden="true" className="absolute inset-x-10 top-3 -bottom-3 rounded-[22px] bg-white/10 ring-1 ring-white/20 backdrop-blur-sm" />
        <span aria-hidden="true" className="absolute inset-x-5 top-1.5 -bottom-1.5 rounded-[22px] bg-white/[0.14] ring-1 ring-white/25 backdrop-blur-md" />
        <div className="relative overflow-hidden rounded-[22px] bg-white/[0.18] shadow-[0_30px_80px_-30px_rgba(10,30,60,0.6)] ring-1 ring-white/40 backdrop-blur-xl" aria-live={pausa ? "polite" : "off"}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.figure
              key={i}
              initial={{ opacity: 0, x: dir * 50, filter: "blur(6px)" }}
              animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, x: dir * -50, filter: "blur(6px)" }}
              transition={{ duration: 0.5, ease: SALIDA }}
              className="grid gap-5 p-6 sm:grid-cols-[1fr_auto] sm:items-center sm:gap-8 sm:p-7"
            >
              <blockquote className="grid gap-4">
                <p className="font-display text-[1.15rem] leading-snug font-semibold text-balance text-white [text-shadow:0_1px_12px_rgba(20,40,70,0.35)] sm:text-[1.3rem]">“{h.cita}”</p>
                <figcaption className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-white/85">
                  <span className="grid h-8 w-8 place-items-center rounded-full bg-white/25 text-white">
                    <IconoEscudo className="h-4 w-4" />
                  </span>
                  <span>
                    <span className="font-semibold text-white">{h.tipo}</span> · Caso simulado · {h.donde}
                  </span>
                </figcaption>
              </blockquote>
              <div className="grid gap-1 sm:text-right">
                <span className="cifra font-display text-[2.4rem] leading-none font-extrabold tracking-[-0.04em] text-white [text-shadow:0_2px_18px_rgba(20,40,70,0.35)] sm:text-[2.7rem]">{h.cifra}</span>
                <span className="text-[13px] text-white/85">{h.bajo}</span>
                <span className="mt-1 w-fit rounded-full bg-white px-2.5 py-0.5 font-mono text-[11px] tracking-wide text-tinta sm:ml-auto">{h.norma}</span>
              </div>
            </motion.figure>
          </AnimatePresence>
          {!pausa && !reducir && (
            <motion.span key={`barra-${i}`} className="absolute bottom-0 left-0 h-[2px] w-full origin-left bg-white" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: INTERVALO / 1000, ease: "linear" }} />
          )}
        </div>
      </div>

      <div className="relative mt-7 flex items-center justify-center gap-2">
        <BotonMazo etiqueta="Anterior" onClick={() => ir(-1)}>
          <IconoFlechaDerecha className="h-4 w-4 rotate-180" />
        </BotonMazo>
        <BotonMazo etiqueta={pausa ? "Reanudar" : "Pausar"} onClick={() => setPausa((p) => !p)}>
          <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true">
            <path d={pausa ? "M4 2.5v11l9-5.5z" : "M4 2h3v12H4zM9 2h3v12H9z"} />
          </svg>
        </BotonMazo>
        <BotonMazo etiqueta="Siguiente" onClick={() => ir(1)}>
          <IconoFlechaDerecha className="h-4 w-4" />
        </BotonMazo>
        <span className="ml-2 font-mono text-[11px] text-white/85">
          {i + 1} / {n}
        </span>
      </div>
    </div>
  );
}

function BotonMazo({ etiqueta, onClick, children }: { etiqueta: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={etiqueta}
      onClick={onClick}
      className="grid h-9 w-9 place-items-center rounded-full bg-white/20 text-white ring-1 ring-white/40 backdrop-blur transition-colors duration-150 hover:bg-white/35"
    >
      {children}
    </button>
  );
}

/* ---------- Héroe ---------- */

export function HeroPortada() {
  const reducir = useReducedMotion();
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const sx = useSpring(mx, { stiffness: 60, damping: 20 });
  const sy = useSpring(my, { stiffness: 60, damping: 20 });
  const fx = useTransform(sx, (v) => v * -14);
  const fy = useTransform(sy, (v) => v * -8);

  const mover = (e: React.PointerEvent<HTMLElement>) => {
    if (reducir) return;
    const r = e.currentTarget.getBoundingClientRect();
    mx.set((e.clientX - r.left) / r.width - 0.5);
    my.set((e.clientY - r.top) / r.height - 0.5);
  };

  const irAPrueba = (e: React.MouseEvent) => {
    const destino = document.getElementById(ID_HERO);
    if (!destino) return;
    e.preventDefault();
    destino.scrollIntoView({ behavior: reducir ? "auto" : "smooth", block: "start" });
  };

  return (
    <section aria-labelledby="hero-titulo" onPointerMove={mover} className="relative isolate overflow-hidden bg-[#6c8597] pt-28 pb-20 sm:pt-36">
      {/* Cielo: zoom de entrada y un leve paralaje con el mouse */}
      <motion.div
        aria-hidden="true"
        className="absolute -inset-6 -z-20 bg-[url(/portada/cielo.jpg)] bg-cover bg-[center_bottom]"
        style={{ x: fx, y: fy }}
        initial={{ scale: reducir ? 1 : 1.12 }}
        animate={{ scale: 1 }}
        transition={{ duration: 2.4, ease: SALIDA }}
      />
      {/* Un velo azul Quita arriba, para leer el titular y amarrar la marca */}
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgba(1,72,246,0.28)_0%,rgba(1,72,246,0.08)_38%,transparent_60%)]" />

      <div className="mx-auto grid max-w-[900px] justify-items-center gap-6 px-4 text-center">
        <motion.p
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: SALIDA }}
          className="inline-flex items-center gap-2 rounded-md bg-white/15 px-2.5 py-1 font-mono text-[11px] tracking-[0.08em] text-white uppercase ring-1 ring-white/30 backdrop-blur-md"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-luzverde shadow-[0_0_8px_2px_rgba(25,178,107,0.8)]" aria-hidden="true" />
          4.011.868 personas morosas en Chile
        </motion.p>
        <h1
          id="hero-titulo"
          className="font-display text-[2.7rem] leading-[1.0] font-extrabold tracking-[-0.045em] text-balance text-white [text-shadow:0_2px_30px_rgba(20,40,80,0.25)] sm:text-[3.8rem] lg:text-[4.8rem]"
        >
          {["Tus deudas,", "con la ley de tu lado"].map((linea, i) => (
            <span key={linea} className="block overflow-hidden pb-[0.07em]">
              <motion.span className="block" initial={{ y: "105%" }} animate={{ y: "0%" }} transition={{ duration: 0.8, ease: SALIDA, delay: 0.15 + i * 0.09 }}>
                {linea}
              </motion.span>
            </span>
          ))}
        </h1>
        <motion.p
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: SALIDA, delay: 0.35 }}
          className="max-w-[52ch] text-[17px] leading-relaxed text-pretty text-white/95 [text-shadow:0_1px_14px_rgba(20,40,80,0.3)] sm:text-lg"
        >
          Quita lee tu informe de la CMF, encuentra lo que te cobran de más, negocia por ti y te deja pagar directo al acreedor. El diagnóstico es gratis.
        </motion.p>
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: SALIDA, delay: 0.45 }}
          className="flex flex-col items-center gap-3 sm:flex-row"
        >
          <BotonHalo href={`#${ID_HERO}`} onClick={irAPrueba}>
            Ver mi semáforo gratis
            <IconoFlechaDerecha className="h-4 w-4 text-acento transition-transform duration-150 group-hover:translate-x-0.5" />
          </BotonHalo>
          <Link
            href="/entrar?rol=persona"
            className="inline-flex h-12 items-center gap-2 rounded-full bg-white/15 px-6 text-[15px] font-semibold text-white ring-1 ring-white/45 backdrop-blur-md transition-colors duration-150 hover:bg-white/25"
          >
            Entrar a la demo <span aria-hidden="true">↗</span>
          </Link>
        </motion.div>
      </div>

      {/* La curva */}
      <div className="relative mx-auto mt-6 h-[320px] w-full max-w-[1440px] sm:h-[380px] lg:h-[420px]">
        <div className="absolute inset-x-4 top-[130px] bottom-8 sm:inset-x-10 lg:inset-x-16">
          <CurvaHeroe />
        </div>
        <p className="absolute bottom-0 left-4 font-mono text-[10px] tracking-[0.1em] text-white/85 uppercase sm:left-10 lg:left-16">
          Ejemplo simulado · % del sueldo que te queda libre · pasa el mouse por la curva
        </p>
      </div>

      <div className="mt-6">
        <Mazo />
      </div>
    </section>
  );
}
