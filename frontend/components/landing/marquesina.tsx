"use client";

/**
 * Cinta de quienes apoyan Hack Infra Futuro 2026 (la credencial del evento). No son clientes de Quita:
 * el rótulo lo dice. Nombres como logotipos tipográficos (sin imágenes de marca), en loop infinito
 * por CSS (referencia: la cinta de logos de wafer.ai). Se detiene al pasar el mouse y con el botón de
 * pausa de la derecha (animation-play-state); con reduced motion queda quieta y el botón no se muestra.
 */
import { useState } from "react";

const SPONSORS: { nombre: string; estilo: string }[] = [
  { nombre: "Velum Labs", estilo: "font-sans font-medium tracking-[0.02em] text-[1.6rem]" },
  { nombre: "Universidad del Desarrollo", estilo: "font-sans font-medium tracking-[-0.02em] text-[1.35rem]" },
  { nombre: "payku", estilo: "font-sans font-extrabold lowercase tracking-[-0.05em] text-[1.75rem]" },
  { nombre: "CChC", estilo: "font-sans font-black tracking-[-0.01em] text-[1.6rem]" },
  { nombre: "buk", estilo: "font-sans font-bold lowercase tracking-[-0.06em] text-[1.85rem]" },
  { nombre: "ÆMPRENDE", estilo: "font-sans font-semibold tracking-[0.06em] text-[1.35rem]" },
  { nombre: "CENIA", estilo: "font-sans font-light tracking-[0.28em] text-[1.6rem]" },
  { nombre: "Smart Plus", estilo: "font-mono font-medium uppercase tracking-[0.02em] text-[1.2rem]" },
  { nombre: "markip", estilo: "font-sans font-bold italic tracking-[-0.04em] text-[1.6rem]" },
  { nombre: "CROMA", estilo: "font-mono uppercase tracking-[0.32em] text-[1.15rem]" },
  { nombre: "ElevenLabs", estilo: "font-sans font-bold tracking-[-0.04em] text-[1.6rem]" },
  { nombre: "Firecrawl", estilo: "font-sans font-semibold tracking-[-0.03em] text-[1.6rem]" },
  { nombre: "Wispr Flow", estilo: "font-sans font-medium italic tracking-[-0.02em] text-[1.6rem]" },
  { nombre: "wallbit", estilo: "font-sans font-semibold lowercase tracking-[-0.03em] text-[1.6rem]" },
];

const ROTULO = "Hack Infra Futuro 2026 · con el apoyo de";

function Fila({ oculta = false }: { oculta?: boolean }) {
  return (
    <ul className="flex flex-none items-center gap-14 pr-14 sm:gap-[72px] sm:pr-[72px]" aria-hidden={oculta || undefined}>
      {SPONSORS.map((s) => (
        <li key={s.nombre} className={`leading-none whitespace-nowrap text-tinta/45 transition-colors duration-200 hover:text-tinta ${s.estilo}`}>
          {s.nombre}
        </li>
      ))}
    </ul>
  );
}

function IconoPausa() {
  return (
    <svg viewBox="0 0 16 16" className="h-3 w-3" fill="currentColor" aria-hidden="true">
      <rect x="3.5" y="2.5" width="3" height="11" rx="0.8" />
      <rect x="9.5" y="2.5" width="3" height="11" rx="0.8" />
    </svg>
  );
}

function IconoSeguir() {
  return (
    <svg viewBox="0 0 16 16" className="h-3 w-3 translate-x-px" fill="currentColor" aria-hidden="true">
      <path d="M4.5 2.9v10.2a.8.8 0 0 0 1.2.7l8.2-5.1a.8.8 0 0 0 0-1.4L5.7 2.2a.8.8 0 0 0-1.2.7Z" />
    </svg>
  );
}

export function Marquesina() {
  const [pausada, setPausada] = useState(false);

  return (
    <section aria-label="Con el apoyo de: sponsors de Hack Infra Futuro 2026 (no son clientes de Quita)" className="relative border-y border-linea bg-white">
      {/* Móvil: el rótulo va arriba, en su propia línea */}
      <p className="portada-mono border-b border-linea px-5 py-2.5 text-center text-[10px] text-tenue md:hidden">{ROTULO}</p>
      <div className="flex items-stretch">
        <p className="hidden flex-none items-center border-r border-linea px-6 font-mono whitespace-nowrap text-[10px] leading-[1.5] tracking-[0.1em] text-tenue uppercase md:flex">
          Hack Infra Futuro 2026
          <br />
          con el apoyo de
        </p>
        <div className="group relative flex min-w-0 flex-1 overflow-hidden py-7 [mask-image:linear-gradient(90deg,transparent,#000_6%,#000_90%,transparent)] sm:py-8">
          <div className="marquesina-pista flex group-hover:[animation-play-state:paused]" style={pausada ? { animationPlayState: "paused" } : undefined}>
            <Fila />
            <Fila oculta />
          </div>
        </div>
        <div className="flex flex-none items-center pr-4 pl-1 motion-reduce:hidden sm:pr-6">
          <button
            type="button"
            onClick={() => setPausada((p) => !p)}
            aria-label={pausada ? "Reanudar la cinta de sponsors" : "Pausar la cinta de sponsors"}
            className="grid h-8 w-8 place-items-center rounded-full bg-white text-tinta/70 ring-1 ring-linea transition-[color,box-shadow,transform] duration-150 hover:text-tinta hover:ring-tinta/25 active:scale-95"
          >
            {pausada ? <IconoSeguir /> : <IconoPausa />}
          </button>
        </div>
      </div>
    </section>
  );
}
