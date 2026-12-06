/**
 * Cinta de quienes apoyan Hack Infra Futuro 2026 (la credencial del evento). No son clientes de Quita:
 * el rótulo lo dice. Nombres como logotipos tipográficos (sin imágenes de marca), en loop infinito
 * por CSS; se detiene al pasar el mouse y con reduced motion queda quieta.
 */
const SPONSORS: { nombre: string; estilo: string }[] = [
  { nombre: "Velum Labs", estilo: "font-sans font-medium tracking-[0.04em]" },
  { nombre: "Universidad del Desarrollo", estilo: "font-sans font-semibold tracking-tight" },
  { nombre: "payku", estilo: "font-display font-extrabold lowercase tracking-[-0.03em] text-[1.45rem]" },
  { nombre: "CChC", estilo: "font-display font-extrabold tracking-[0.02em]" },
  { nombre: "buk", estilo: "font-sans font-semibold lowercase tracking-[-0.04em] text-[1.6rem]" },
  { nombre: "ÆMPRENDE", estilo: "font-display font-bold tracking-[0.02em]" },
  { nombre: "CENIA", estilo: "font-sans font-light tracking-[0.22em]" },
  { nombre: "Smart Plus", estilo: "font-mono font-medium uppercase tracking-[0.04em] text-[0.95rem]" },
  { nombre: "markip", estilo: "font-display font-bold italic tracking-[-0.02em]" },
  { nombre: "CROMA", estilo: "font-mono uppercase tracking-[0.3em] text-[0.95rem]" },
  { nombre: "ElevenLabs", estilo: "font-sans font-bold tracking-[-0.02em]" },
  { nombre: "Firecrawl", estilo: "font-sans font-semibold tracking-tight" },
  { nombre: "Wispr Flow", estilo: "font-sans font-bold tracking-[-0.01em]" },
  { nombre: "wallbit", estilo: "font-sans font-semibold lowercase tracking-[-0.02em]" },
];

function Fila({ oculta = false }: { oculta?: boolean }) {
  return (
    <ul className="flex flex-none items-center gap-14 pr-14" aria-hidden={oculta || undefined}>
      {SPONSORS.map((s) => (
        <li key={s.nombre} className={`text-[1.25rem] whitespace-nowrap text-tinta/45 transition-colors duration-200 hover:text-tinta ${s.estilo}`}>
          {s.nombre}
        </li>
      ))}
    </ul>
  );
}

export function Marquesina() {
  return (
    <section aria-label="Con el apoyo de: sponsors de Hack Infra Futuro 2026" className="relative border-b border-linea bg-white">
      <div className="mx-auto flex max-w-[1440px] items-stretch">
        <p className="z-10 hidden flex-none items-center border-r border-linea bg-white px-6 font-mono text-[10px] leading-tight tracking-[0.12em] text-tenue uppercase md:flex">
          Hack Infra Futuro 2026
          <br />
          con el apoyo de
        </p>
        <div className="marquesina group relative flex min-w-0 flex-1 overflow-hidden py-6 [mask-image:linear-gradient(90deg,transparent,#000_8%,#000_92%,transparent)]">
          <div className="marquesina-pista flex group-hover:[animation-play-state:paused]">
            <Fila />
            <Fila oculta />
          </div>
        </div>
      </div>
    </section>
  );
}
