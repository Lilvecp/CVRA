"use client";

/**
 * Tablero de la llamada: los límites que Quita no puede pasar y lo que va ocurriendo.
 *
 *   <TableroLlamada acreedor tope cuotas cuota eventos variante>
 *     tope:    cuota máxima al mes (0 = sin dato)
 *     cuotas, cuota: lo que aceptó el acreedor (para la tarjeta "acepta_cuotas")
 *     eventos: en orden de llegada; en la simulación vienen del guion, con voz real solo el acuerdo
 *     variante: "lateral" (columna de 220 px en escritorio, sin caja) | "bloque" (tarjeta, móvil)
 */
import { AnimatePresence, motion } from "motion/react";
import { IconoAlerta, IconoCerrar, IconoCheck, IconoEscudo } from "@/components/iconos";
import { SALIDA } from "@/components/movimiento";
import { clp } from "@/lib/api";
import type { EventoLlamada } from "./guion";

function Tarjeta({ evento, cuotas, cuota, dentroDelTope }: { evento: EventoLlamada; cuotas: number; cuota: number; dentroDelTope: boolean }) {
  if (evento === "oferta_rechazada")
    return (
      <div className="grid gap-1 rounded-2xl bg-hundido px-3.5 py-3">
        <p className="text-[14px] leading-snug">Primera oferta de cobranza: el total más gastos</p>
        <p className="flex items-center gap-1.5 text-[13px] font-semibold text-suave">
          <IconoCerrar className="h-3.5 w-3.5 flex-none" />
          Rechazada
        </p>
      </div>
    );
  if (evento === "pago_bloqueado")
    return (
      <div className="grid gap-1 rounded-2xl bg-ilegalbg px-3.5 py-3 text-ilegal">
        <p className="text-[14px] leading-snug text-texto">Piden pagar a la cuenta de un ejecutivo</p>
        <p className="flex items-start gap-1.5 text-[13px] leading-snug font-semibold">
          <IconoAlerta className="mt-px h-3.5 w-3.5 flex-none" />
          Bloqueado: no es el acreedor de tu informe CMF
        </p>
      </div>
    );
  return (
    <div className="grid gap-1 rounded-2xl bg-defendidabg px-3.5 py-3 text-defendida">
      <p className="text-[14px] leading-snug text-texto">
        Aceptan <span className="cifra font-semibold">{cuotas}</span> {cuotas === 1 ? "cuota" : "cuotas"} de <span className="cifra font-semibold">{clp(cuota)}</span>
      </p>
      <p className="flex items-center gap-1.5 text-[13px] font-semibold">
        <IconoCheck className="h-3.5 w-3.5 flex-none" />
        {dentroDelTope ? "Dentro de tu tope" : "Revisado con la ley"}
      </p>
    </div>
  );
}

export function TableroLlamada({
  acreedor,
  tope,
  cuotas,
  cuota,
  eventos,
  variante,
}: {
  acreedor: string;
  tope: number;
  cuotas: number;
  cuota: number;
  eventos: EventoLlamada[];
  variante: "lateral" | "bloque";
}) {
  const lateral = variante === "lateral";
  const idTitulo = `tablero-${variante}`;
  const limites = [
    tope > 0 ? (
      <>
        Tope de cuota: <span className="cifra font-semibold whitespace-nowrap">{clp(tope)}</span> al mes
      </>
    ) : (
      "Tope de cuota: el de tu propuesta"
    ),
    <>Solo se paga al RUT de {acreedor}</>,
    "Cada oferta se revisa con la ley antes de aceptarla",
  ];

  return (
    <section aria-labelledby={idTitulo} className={lateral ? "grid gap-6 rounded-[20px] bg-panel p-6 shadow-panel" : "grid gap-6 rounded-[20px] bg-panel p-5 shadow-panel"}>
      <div className="grid gap-3">
        <h2 id={idTitulo} className="font-display text-[17px] leading-tight font-bold tracking-[-0.015em]">
          Límites de la llamada
        </h2>
        <ul className="grid gap-2.5">
          {limites.map((texto, i) => (
            <li key={i} className={`flex gap-2.5 leading-snug ${lateral ? "text-[14px]" : "text-[15px]"}`}>
              <IconoEscudo className="mt-0.5 h-[18px] w-[18px] flex-none text-texto" />
              <span>{texto}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="grid gap-3">
        <h3 className="font-display text-[15px] leading-tight font-bold tracking-[-0.01em] text-suave">En la llamada</h3>
        {eventos.length === 0 ? (
          <p className="text-[14px] leading-snug text-tenue">Aquí verás cada oferta y lo que Quita hizo con ella.</p>
        ) : (
          <ol className="grid gap-2" aria-live="polite">
            <AnimatePresence initial={false}>
              {eventos.map((e) => (
                <motion.li
                  key={e}
                  layout="position"
                  initial={{ opacity: 0, y: 10, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.36, ease: SALIDA }}
                >
                  <Tarjeta evento={e} cuotas={cuotas} cuota={cuota} dentroDelTope={tope <= 0 || cuota <= tope} />
                </motion.li>
              ))}
            </AnimatePresence>
          </ol>
        )}
      </div>
    </section>
  );
}
