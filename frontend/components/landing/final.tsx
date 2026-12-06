// Llamado final: una franja de puntos que ondula detrás del titular y un solo botón (vuelve a la prueba).
import Link from "next/link";
import { ID_HERO } from "@/components/landing/estilos";
import { CampoPuntos } from "@/components/landing/puntos";

export function LlamadoFinal() {
  return (
    <section aria-labelledby="final-titulo" className="relative isolate overflow-hidden border-t border-linea bg-white py-28 text-tinta sm:py-36">
      <CampoPuntos modo="banda" paso={6} color="1,72,246" alfa={0.75} className="-z-10" />
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[radial-gradient(48%_42%_at_50%_50%,rgba(255,255,255,0.96),rgba(255,255,255,0.55)_70%,transparent)]" />
      <div className="mx-auto grid max-w-[720px] justify-items-center gap-5 px-4 text-center">
        <p className="inline-flex items-center gap-2 font-mono text-[11px] tracking-[0.12em] text-suave uppercase">
          <span className="h-1.5 w-1.5 rounded-full bg-luzverde shadow-[0_0_8px_2px_rgba(25,178,107,0.7)]" aria-hidden="true" />
          Tu sueldo, defendido
        </p>
        <h2 id="final-titulo" className="font-display text-[2.4rem] leading-[1.03] font-bold tracking-[-0.035em] text-balance sm:text-[3.4rem]">
          Antes de pagar, mira qué dice la ley
        </h2>
        <p className="max-w-[46ch] text-[16px] leading-relaxed text-suave">El diagnóstico es gratis y toma un minuto. Si quieres que Quita negocie por ti, lo activas después.</p>
        <div className="mt-2 flex flex-col items-center gap-3 sm:flex-row">
          <a href={`#${ID_HERO}`} className="inline-flex h-12 items-center rounded-full bg-acento px-6 text-[15px] font-semibold text-white shadow-senal transition-transform duration-150 hover:scale-[1.03]">
            Ver mi semáforo gratis
          </a>
          <Link href="/entrar?rol=persona" className="inline-flex h-12 items-center rounded-full bg-white px-6 text-[15px] font-semibold text-tinta ring-1 ring-linea transition-colors duration-150 hover:bg-hundido">
            Entrar a la demo ↗
          </Link>
        </div>
      </div>
    </section>
  );
}
