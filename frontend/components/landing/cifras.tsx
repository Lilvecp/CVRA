// Banda de cifras (spec 8.1.2): dos datos oficiales con su fuente, sin tarjetas. Las cifras cuentan al entrar.
import { AlEntrar } from "@/components/movimiento";
import { Cifra } from "@/components/ui";
import { CONTENEDOR, SECCION } from "@/components/landing/estilos";

const NUMERO = "font-display text-[3.25rem] leading-none font-extrabold tracking-[-0.045em] text-texto sm:text-[4.5rem] lg:text-[5.5rem]";

export function BandaCifras() {
  return (
    <section aria-label="El problema, en cifras" className={`${CONTENEDOR} ${SECCION}`}>
      <div className="grid gap-14 md:grid-cols-12 md:gap-x-8">
        <AlEntrar className="grid content-start gap-4 md:col-span-6">
          <Cifra valor={4_011_868} formato="entero" className={NUMERO} />
          <p className="max-w-[24ch] text-xl leading-snug text-texto sm:text-2xl">personas están morosas en Chile.</p>
          <p className="text-sm text-tenue">Fuente: USS-Equifax, primer trimestre de 2026.</p>
        </AlEntrar>
        <AlEntrar retraso={0.08} className="grid content-start gap-4 md:col-span-5 md:col-start-8 md:mt-24">
          <Cifra valor={14.1} formato="pct" className={NUMERO} />
          <p className="max-w-[30ch] text-xl leading-snug text-texto sm:text-2xl">de quienes tienen deudas destina más de la mitad de su ingreso a pagarlas.</p>
          <p className="text-sm text-tenue">Fuente: CMF, Informe de Endeudamiento 2025.</p>
        </AlEntrar>
      </div>
      <AlEntrar className="mt-16 md:mt-20">
        <p className="max-w-[30ch] font-display text-[1.25rem] leading-[1.2] font-bold tracking-[-0.02em] text-balance text-suave sm:text-[1.5rem]">Le pasa a millones de personas. Vamos por partes.</p>
      </AlEntrar>
    </section>
  );
}
