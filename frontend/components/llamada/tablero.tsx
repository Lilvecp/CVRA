"use client";

/**
 * Tablero de la llamada: los límites que Quita no puede pasar y lo que va ocurriendo.
 *
 *   <TableroLlamada acreedor tope cuotas cuota eventos variante>
 *     tope:    cuota máxima al mes (0 = sin dato)
 *     cuotas, cuota: lo que aceptó el acreedor (para la tarjeta "acepta_cuotas")
 *     eventos: en orden de llegada; en la simulación vienen del guion, con voz real solo el acuerdo
 *     variante: "lateral" (columna derecha en escritorio) | "bloque" (en el flujo, móvil)
 *
 * Lenguaje de la portada: una tarjeta con filete fino partida en dos (límites arriba, bitácora abajo),
 * rótulos mono, íconos de línea en azul y el tope en azul. Cada evento es una fila numerada en mono;
 * el color de estado va solo en el punto y el texto del resultado.
 */
import { AnimatePresence, motion } from "motion/react";
import { IconoEscudo } from "@/components/iconos";
import { SALIDA } from "@/components/movimiento";
import { clp } from "@/lib/api";
import type { EventoLlamada } from "./guion";

function Evento({ evento, n, cuotas, cuota, dentroDelTope }: { evento: EventoLlamada; n: number; cuotas: number; cuota: number; dentroDelTope: boolean }) {
  const { texto, resultado, color, punto } =
    evento === "oferta_rechazada"
      ? { texto: <>Primera oferta de cobranza: el total más gastos</>, resultado: "Rechazada", color: "text-suave", punto: "bg-tenue" }
      : evento === "pago_bloqueado"
        ? { texto: <>Piden pagar a la cuenta de un ejecutivo</>, resultado: "Bloqueado: no es el acreedor de tu informe CMF", color: "text-ilegal", punto: "bg-ilegal" }
        : {
            texto: (
              <>
                Aceptan <span className="cifra font-medium">{cuotas}</span> {cuotas === 1 ? "cuota" : "cuotas"} de <span className="cifra font-medium">{clp(cuota)}</span>
              </>
            ),
            resultado: dentroDelTope ? "Dentro de tu tope" : "Revisado con la ley",
            color: "text-defendida",
            punto: "bg-defendida",
          };
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 rounded-lg bg-panel px-3.5 py-3 ring-1 ring-linea">
      <span className="num pt-[3px] text-[11px] leading-none text-tenue">{String(n).padStart(2, "0")}</span>
      <p className="text-[14px] leading-snug text-texto">{texto}</p>
      <p className={`col-start-2 flex items-start gap-1.5 text-[13px] leading-snug font-medium ${color}`}>
        <span className={`mt-[6px] h-1.5 w-1.5 flex-none rounded-full ${punto}`} aria-hidden="true" />
        {resultado}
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
        Tope de cuota: <span className="cifra font-medium whitespace-nowrap text-acento">{clp(tope)}</span> al mes
      </>
    ) : (
      "Tope de cuota: el de tu propuesta"
    ),
    <>Solo se paga al RUT de {acreedor}</>,
    "Cada oferta se revisa con la ley antes de aceptarla",
  ];

  return (
    <section aria-labelledby={idTitulo} className="overflow-hidden rounded-xl bg-panel shadow-panel">
      <div className="grid gap-2 p-5">
        <h2 id={idTitulo} className="rotulo flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full bg-acento" aria-hidden="true" />
          Límites de la llamada
        </h2>
        <ul className="grid">
          {limites.map((texto, i) => (
            <li key={i} className={`flex gap-2.5 py-2.5 leading-snug ${i > 0 ? "border-t border-linea" : ""} ${lateral ? "text-[14px]" : "text-[15px]"}`}>
              <IconoEscudo className="mt-px h-[17px] w-[17px] flex-none text-acento" />
              <span>{texto}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="grid gap-3 border-t border-linea bg-hover p-5">
        <h3 className="rotulo">En la llamada</h3>
        {eventos.length === 0 ? (
          <p className="text-[14px] leading-snug text-tenue">Aquí verás cada oferta y lo que Quita hizo con ella.</p>
        ) : (
          <ol className="grid gap-2" aria-live="polite">
            <AnimatePresence initial={false}>
              {eventos.map((e, i) => (
                <motion.li
                  key={e}
                  layout="position"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.36, ease: SALIDA }}
                >
                  <Evento evento={e} n={i + 1} cuotas={cuotas} cuota={cuota} dentroDelTope={tope <= 0 || cuota <= tope} />
                </motion.li>
              ))}
            </AnimatePresence>
          </ol>
        )}
      </div>
    </section>
  );
}
