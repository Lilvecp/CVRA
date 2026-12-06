// "La IA redacta, la ley decide." (spec 8.1.4): tres garantías en filas, sin tarjetas, y a la derecha
// una propuesta de ejemplo hecha con componentes reales.
import { IconoEscudo } from "@/components/iconos";
import { AlEntrar } from "@/components/movimiento";
import { CONTENEDOR, H2, SECCION } from "@/components/landing/estilos";
import { VistaPropuesta } from "@/components/landing/vista-propuesta";

const GARANTIAS = [
  "Nunca te pedimos reconocer una deuda posiblemente prescrita.",
  "Solo pagas al acreedor que aparece en tu informe CMF.",
  "Ninguna cuota pasa de lo que te cabe en el sueldo.",
];

export function LeyDecide() {
  return (
    <section aria-labelledby="ley-titulo" className={`${CONTENEDOR} ${SECCION}`}>
      <div className="grid items-center gap-14 lg:grid-cols-[6fr_5fr] lg:gap-20">
        <div className="grid gap-10">
          <h2 id="ley-titulo" className={`${H2} max-w-[14ch]`}>
            La IA redacta, la ley decide.
          </h2>
          <ul className="grid gap-7">
            {GARANTIAS.map((g) => (
              <li key={g} className="grid grid-cols-[40px_1fr] items-start gap-4">
                <span className="grid h-10 w-10 place-items-center rounded-full bg-acentosuave text-acento" aria-hidden="true">
                  <IconoEscudo className="h-5 w-5" />
                </span>
                <p className="max-w-[40ch] pt-2 text-lg leading-snug text-pretty text-texto">{g}</p>
              </li>
            ))}
          </ul>
        </div>
        <AlEntrar>
          <VistaPropuesta />
        </AlEntrar>
      </div>
    </section>
  );
}
