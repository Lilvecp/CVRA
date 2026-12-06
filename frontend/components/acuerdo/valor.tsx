"use client";

/**
 * Piezas de la pantalla de suscripción (spec 8.5).
 *
 *   <LineaDeValor casoId precio>   "Solo el cobro de más que encontramos en {acreedor} ($X) vale más que
 *                                  N meses de Quita." Lee el plan guardado en la sesión (no llama a la
 *                                  API ni al modelo). Si no hay un cobro de más que cubra al menos un mes, no pinta nada.
 *   <QueIncluye>                   lo que incluye la suscripción, con checks, en dos columnas desde sm.
 */
import { useEffect, useState } from "react";
import { IconoCheck, IconoEscudo } from "@/components/iconos";
import { Escalonado } from "@/components/movimiento";
import { INCLUYE_SUSCRIPCION } from "@/components/suscripcion";
import { clp } from "@/lib/api";
import { ahorroEstimado, type Plan } from "@/lib/quita";

type Hallazgo = { acreedor: string; ahorro: number };

function cobroDeMasEnCache(casoId: string): Hallazgo | null {
  try {
    const crudo = sessionStorage.getItem(`quita:${casoId}:plan`);
    if (!crudo) return null;
    const plan = JSON.parse(crudo) as Plan;
    const mejor = (plan.opciones ?? [])
      .filter((o) => o.accion === "reclamar_exceso" && ahorroEstimado(o) > 0)
      .sort((a, b) => ahorroEstimado(b) - ahorroEstimado(a))[0];
    return mejor ? { acreedor: mejor.acreedor, ahorro: ahorroEstimado(mejor) } : null;
  } catch {
    return null;
  }
}

export function LineaDeValor({ casoId, precio }: { casoId: string; precio: number }) {
  const [hallazgo, setHallazgo] = useState<Hallazgo | null>(null);

  useEffect(() => {
    // sessionStorage solo existe en el navegador: se lee después de montar.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHallazgo(cobroDeMasEnCache(casoId));
  }, [casoId]);

  if (!hallazgo || precio <= 0 || hallazgo.ahorro < precio) return null;
  const meses = Math.floor(hallazgo.ahorro / precio);
  const exacto = hallazgo.ahorro === meses * precio;
  const periodo = meses === 1 ? "un mes" : `${meses} meses`;

  return (
    <p className="flex items-start gap-3 rounded-2xl bg-defendidabg px-4 py-3.5 text-[15px] text-texto">
      <IconoEscudo className="mt-0.5 h-5 w-5 flex-none text-defendida" />
      <span>
        Solo el cobro de más que encontramos en {hallazgo.acreedor} (<span className="cifra font-semibold">{clp(hallazgo.ahorro)}</span>){" "}
        {exacto ? "equivale a" : "vale más que"} <span className="font-semibold whitespace-nowrap">{periodo} de Quita</span>.
      </span>
    </p>
  );
}

export function QueIncluye() {
  return (
    <section aria-labelledby="que-incluye" className="grid gap-4">
      <h2 id="que-incluye" className="subtitulo">
        Qué incluye
      </h2>
      <Escalonado as="ul" className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
        {INCLUYE_SUSCRIPCION.map((t) => (
          <span key={t} className="flex items-start gap-3 text-[15px] leading-snug">
            <span className="mt-px grid h-5 w-5 flex-none place-items-center rounded-full bg-acentosuave text-acento">
              <IconoCheck className="h-3.5 w-3.5" />
            </span>
            {t}
          </span>
        ))}
      </Escalonado>
    </section>
  );
}
