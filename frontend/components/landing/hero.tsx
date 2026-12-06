"use client";

/**
 * Héroe de la portada (referencia visual: wafer.ai). El cielo es un mosaico WebGL de
 * public/portada/cielo.jpg (components/landing/mosaico.tsx) que se mece y responde al mouse.
 * Encima: rótulo mono, titular liviano, bajada y dos píldoras. Más abajo la curva fina con tres hitos
 * (components/landing/curva.tsx) y un carrusel de vidrio con hallazgos de casos simulados, con las
 * tarjetas vecinas asomando a los lados.
 */
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { IconoEscudo, IconoFlechaDerecha } from "@/components/iconos";
import { CurvaHeroe } from "@/components/landing/curva";
import { ID_HERO } from "@/components/landing/estilos";
import { CieloMosaico } from "@/components/landing/mosaico";
import { SALIDA } from "@/components/movimiento";
import { useReducirMovimiento } from "@/components/landing/reducir";

/* ---------- Carrusel de hallazgos ---------- */

const HALLAZGOS = [
  {
    cita: "Caja Los Lagos te cobraba intereses sobre la tasa máxima convencional. Pide que te los devuelvan.",
    cifra: "$127.887",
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
type Hallazgo = (typeof HALLAZGOS)[number];
const INTERVALO = 6500;
const VIDRIO = "bg-[rgba(58,72,80,0.26)] ring-1 ring-white/25 backdrop-blur-xl backdrop-saturate-[1.4]";

function Contenido({ h }: { h: Hallazgo }) {
  return (
    <>
      <blockquote className="grid content-between gap-6">
        <p className="text-[17px] leading-[1.45] font-normal tracking-[-0.01em] text-pretty text-white sm:text-[19px]">“{h.cita}”</p>
        <figcaption className="flex items-center gap-3 text-[13px] text-white/80">
          <span className="grid h-9 w-9 flex-none place-items-center rounded-full bg-white/20 text-white ring-1 ring-white/30">
            <IconoEscudo className="h-4 w-4" />
          </span>
          <span className="grid leading-tight">
            <span className="text-white">{h.tipo}</span>
            <span>Caso simulado · {h.donde}</span>
          </span>
        </figcaption>
      </blockquote>
      <div className="grid content-center gap-2 sm:justify-items-end sm:text-right">
        <span className="text-[2.5rem] leading-none font-medium tracking-[-0.045em] text-white tabular-nums sm:text-[3.4rem]">{h.cifra}</span>
        <span className="text-[13px] text-white/80">{h.bajo}</span>
        <span className="mt-1 w-fit rounded-[4px] bg-white/90 px-2 py-0.5 font-mono text-[10.5px] tracking-[0.06em] text-tinta uppercase">{h.norma}</span>
      </div>
    </>
  );
}

function Carrusel() {
  const reducir = useReducirMovimiento();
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
  const vecina = (d: number) => HALLAZGOS[(i + d + n) % n];

  return (
    <div className="relative w-full" aria-roledescription="carrusel" aria-label="Lo que Quita encontró en casos simulados">
      <div className="relative mx-auto w-full max-w-[880px] px-4">
        {/* Vecinas: asoman a los lados, desenfocadas (solo escritorio) */}
        {[-1, 1].map((d) => (
          <div
            key={d}
            aria-hidden="true"
            className={`pointer-events-none absolute top-0 bottom-0 hidden w-full max-w-[880px] overflow-hidden rounded-[10px] opacity-55 blur-[1.5px] lg:block ${VIDRIO} ${d < 0 ? "right-[calc(100%+20px)]" : "left-[calc(100%+20px)]"}`}
          >
            <div className="grid h-full gap-6 p-8 sm:grid-cols-[1fr_auto] sm:gap-10">
              <Contenido h={vecina(d)} />
            </div>
          </div>
        ))}

        <div className={`relative overflow-hidden rounded-[10px] shadow-[0_30px_80px_-40px_rgba(30,40,40,0.55)] ${VIDRIO}`} aria-live={pausa ? "polite" : "off"}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.figure
              key={i}
              initial={{ opacity: 0, x: dir * 36 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: dir * -36 }}
              transition={{ duration: 0.55, ease: SALIDA }}
              className="grid gap-6 p-6 sm:grid-cols-[1fr_auto] sm:gap-10 sm:p-8"
            >
              <Contenido h={HALLAZGOS[i]} />
            </motion.figure>
          </AnimatePresence>
          {!pausa && !reducir && (
            <motion.span key={`barra-${i}`} className="absolute bottom-0 left-0 h-px w-full origin-left bg-white/80" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: INTERVALO / 1000, ease: "linear" }} />
          )}
        </div>
      </div>

      <div className="relative mt-6 flex items-center justify-center gap-2">
        <BotonRedondo etiqueta="Anterior" onClick={() => ir(-1)}>
          <IconoFlechaDerecha className="h-3.5 w-3.5 rotate-180" />
        </BotonRedondo>
        <BotonRedondo etiqueta={pausa ? "Reanudar" : "Pausar"} onClick={() => setPausa((p) => !p)}>
          <svg viewBox="0 0 16 16" className="h-3 w-3" fill="currentColor" aria-hidden="true">
            <path d={pausa ? "M4 2.5v11l9-5.5z" : "M4 2h3v12H4zM9 2h3v12H9z"} />
          </svg>
        </BotonRedondo>
        <BotonRedondo etiqueta="Siguiente" onClick={() => ir(1)} marcado>
          <IconoFlechaDerecha className="h-3.5 w-3.5" />
        </BotonRedondo>
      </div>
    </div>
  );
}

function BotonRedondo({ etiqueta, onClick, marcado, children }: { etiqueta: string; onClick: () => void; marcado?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={etiqueta}
      onClick={onClick}
      className={`grid h-9 w-9 place-items-center rounded-full bg-[rgba(16,30,70,0.42)] text-white backdrop-blur-md transition-colors duration-150 hover:bg-[rgba(16,30,70,0.6)] [@media(prefers-reduced-transparency:reduce)]:bg-[#2a3d66] ${marcado ? "ring-1 ring-white/70" : "ring-1 ring-white/25"}`}
    >
      {children}
    </button>
  );
}

/* ---------- Héroe ---------- */

export function HeroPortada() {
  const reducir = useReducirMovimiento();
  // Dónde empiezan las nubes del cielo: un poco bajo el borde de arriba de la curva (se re-mide con el layout).
  const curva = useRef<HTMLDivElement>(null);
  const [horizonte, setHorizonte] = useState<number>();
  useEffect(() => {
    const el = curva.current;
    if (!el?.parentElement) return;
    const ro = new ResizeObserver(() => setHorizonte(el.offsetTop + 96));
    ro.observe(el.parentElement);
    return () => ro.disconnect();
  }, []);

  const irAPrueba = (e: React.MouseEvent) => {
    const destino = document.getElementById(ID_HERO);
    if (!destino) return;
    e.preventDefault();
    destino.scrollIntoView({ behavior: reducir ? "auto" : "smooth", block: "start" });
  };

  const entra = (retraso: number) => ({
    initial: { opacity: 0, y: reducir ? 0 : 10 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.7, ease: SALIDA, delay: reducir ? 0 : retraso },
  });

  return (
    <section aria-labelledby="hero-titulo" className="relative isolate overflow-hidden bg-[#6f8fae] pt-[124px] pb-16 sm:pt-[124px] sm:pb-20">
      {/* Cielo de mosaico (a sangre completa) y un velo apenas más oscuro arriba para leer el titular */}
      <div aria-hidden="true" className="absolute inset-0 -z-20">
        {/* La foto al ancho con las nubes empezando a la altura de la curva: franja de lado a lado */}
        <CieloMosaico tono="color" celda={4} posicion={[0.6, 0.96]} zoom={1.08} zoomMovil={2.4} horizonte={horizonte} />
      </div>
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgba(38,58,82,0.30)_0%,rgba(38,58,82,0.08)_34%,transparent_52%)]" />

      <div className="mx-auto grid max-w-[880px] justify-items-center gap-5 px-5 text-center">
        <motion.p
          {...entra(0)}
          className="inline-flex items-center gap-2 rounded-[5px] bg-white/10 px-2.5 py-1 font-mono text-[11px] tracking-[0.08em] text-white/95 uppercase ring-1 ring-white/25 backdrop-blur-md"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-[#a9c2ff] shadow-[0_0_8px_1px_rgba(169,194,255,0.9)]" aria-hidden="true" />
          4.011.868 personas morosas en Chile
        </motion.p>
        <h1 id="hero-titulo" className="portada-h1 text-white [text-shadow:0_1px_24px_rgba(30,45,70,0.18)]">
          {["Tus deudas,", "con la ley de tu lado"].map((linea, k) => (
            <span key={linea} className="block overflow-hidden pb-[0.08em]">
              <motion.span
                className="block"
                initial={{ y: reducir ? "0%" : "105%" }}
                animate={{ y: "0%" }}
                transition={{ duration: 0.9, ease: SALIDA, delay: reducir ? 0 : 0.12 + k * 0.08 }}
              >
                {linea}
              </motion.span>
            </span>
          ))}
        </h1>
        <motion.p {...entra(0.32)} className="max-w-[42ch] text-[17px] leading-[1.5] text-balance text-white/90 sm:text-[18px]">
          Quita lee tu informe de la CMF, encuentra lo que te cobran de más, negocia por ti y te deja pagar directo al acreedor. El diagnóstico es gratis.
        </motion.p>
        <motion.div {...entra(0.42)} className="mt-1 flex flex-col items-center gap-3 sm:flex-row">
          <a
            href={`#${ID_HERO}`}
            onClick={irAPrueba}
            className="group inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-[15px] font-medium text-tinta shadow-[0_1px_0_rgba(255,255,255,0.6)_inset,0_8px_24px_-12px_rgba(20,30,50,0.45)] transition-transform duration-200 hover:-translate-y-px"
          >
            Ver mi semáforo gratis
            <IconoFlechaDerecha className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
          </a>
          <Link
            href="/entrar?rol=persona"
            className="inline-flex h-11 items-center gap-3 rounded-full bg-white/[0.08] px-5 text-[15px] font-medium text-white ring-1 ring-white/40 backdrop-blur-md transition-colors duration-200 hover:bg-white/20"
          >
            Entrar a la demo <span aria-hidden="true" className="text-white/80">↗</span>
          </Link>
        </motion.div>
      </div>

      {/* La curva, a lo ancho */}
      <div ref={curva} className="relative mt-8 h-[260px] w-full sm:mt-6 sm:h-[320px] lg:h-[340px]">
        <CurvaHeroe />
      </div>

      <div className="mt-2 sm:mt-0">
        <Carrusel />
      </div>
    </section>
  );
}
