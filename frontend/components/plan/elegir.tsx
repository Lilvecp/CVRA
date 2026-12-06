"use client";

/**
 * Las opciones del plan como tarjetas para elegir (estilo QuéPlan): "Opción A · $17.091 evitas", "Opción B · $78.090 de más"…
 * En escritorio caben todas en una fila; si no caben (celular), la fila se desliza de lado con snap.
 * Elegir una no navega: la pantalla muestra abajo qué hacemos con esa opción y su botón para seguir (hasta el pago).
 *
 *   <ElegirOpcion opciones elegida onElegir recomendada hechas>
 *   tituloOpcion(o)   "Repactar con Comercial Valle Sur SpA", "Reclamar el cobro de más: Tienda Rubí"
 *   rotuloCifra(o)    "evitas" | "de más" | "a revisar"
 */
import { IconoCheck } from "@/components/iconos";
import { clp } from "@/lib/api";
import { accionDe, cifraOpcion, montoARevisar, type Opcion } from "@/lib/quita";

export const letraOpcion = (i: number) => String.fromCharCode(65 + i);

/** "Repactar con Comercial Valle Sur SpA"; para otras acciones, "Etiqueta: acreedor". */
export function tituloOpcion(o: Opcion): string {
  const { etiqueta } = accionDe(o.accion);
  if (!o.acreedor) return etiqueta;
  return o.accion === "repactar" ? `${etiqueta} con ${o.acreedor}` : `${etiqueta}: ${o.acreedor}`;
}

export function rotuloCifra(o: Opcion): string {
  if (montoARevisar(o)) return "a revisar con un abogado";
  return o.accion === "reclamar_exceso" ? "te cobran de más" : "evitas en gastos";
}

/** Opciones sin cifra (la Superir): una línea corta en vez del monto. */
function sinCifra(o: Opcion): string {
  return o.accion === "superir" ? "Todas tus deudas en un solo trámite" : accionDe(o.accion).etiqueta;
}

export function ElegirOpcion({
  opciones,
  elegida,
  onElegir,
  recomendada,
  hechas,
}: {
  opciones: Opcion[];
  elegida: number;
  onElegir: (i: number) => void;
  /** Índice de la opción que el plan pone primero (el próximo paso). */
  recomendada: number;
  hechas: (o: Opcion) => boolean;
}) {
  function tecla(ev: React.KeyboardEvent<HTMLDivElement>) {
    const paso = ev.key === "ArrowRight" || ev.key === "ArrowDown" ? 1 : ev.key === "ArrowLeft" || ev.key === "ArrowUp" ? -1 : 0;
    if (!paso) return;
    ev.preventDefault();
    const i = (elegida + paso + opciones.length) % opciones.length;
    onElegir(i);
    (ev.currentTarget.querySelectorAll<HTMLButtonElement>("[role=radio]")[i] ?? null)?.focus();
  }

  return (
    <div
      role="radiogroup"
      aria-label="Opciones de tu plan"
      onKeyDown={tecla}
      className="-mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pt-1 pb-3 [scrollbar-width:thin]"
    >
      {opciones.map((o, i) => {
        const sel = i === elegida;
        const cifra = cifraOpcion(o);
        const hecha = hechas(o);
        return (
          <button
            key={`${o.accion}-${o.deuda_id}-${o.orden}`}
            type="button"
            role="radio"
            aria-checked={sel}
            tabIndex={sel ? 0 : -1}
            onClick={() => onElegir(i)}
            className={`relative grid min-w-[168px] flex-1 basis-0 snap-start content-between gap-5 rounded-xl p-4 text-left transition-[box-shadow,background-color,transform] duration-200 ease-[var(--ease-suave)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-acento sm:p-5 ${
              sel ? "bg-acentosuave shadow-[0_0_0_2px_var(--color-acento),0_10px_30px_rgb(1_72_246/0.14)]" : "bg-panel shadow-panel hover:-translate-y-0.5 hover:shadow-[0_0_0_1px_rgb(1_72_246/0.3),0_8px_24px_rgb(11_16_32/0.06)]"
            }`}
          >
            <span className="flex items-center justify-between gap-2">
              <span className={`font-mono text-[11px] tracking-[0.1em] uppercase ${sel ? "text-acento" : "text-suave"}`}>
                Opción {letraOpcion(i)}
              </span>
              <span
                aria-hidden="true"
                className={`grid h-5 w-5 flex-none place-items-center rounded-full transition-colors duration-200 ${sel ? "bg-acento text-white" : "ring-1 ring-linea ring-inset"}`}
              >
                {sel && <IconoCheck className="h-3 w-3" />}
              </span>
            </span>
            <span className="grid gap-2">
              {i === recomendada && !hecha && (
                <span className="w-fit rounded-full bg-acento px-2 py-[3px] text-[11.5px] leading-none font-medium text-white">Recomendada</span>
              )}
              <span className="text-[15px] leading-snug font-medium tracking-[-0.01em] text-balance text-texto">{tituloOpcion(o)}</span>
            </span>
            <span className="grid gap-1">
              {cifra > 0 ? (
                <>
                  <span className={`cifra text-[26px] leading-none font-medium tracking-[-0.045em]! ${montoARevisar(o) ? "text-prescrita" : "text-defendida"}`}>{clp(cifra)}</span>
                  <span className="text-[12.5px] leading-snug text-suave">{rotuloCifra(o)}</span>
                </>
              ) : (
                <span className="text-[13.5px] leading-snug text-suave">{sinCifra(o)}</span>
              )}
              {hecha && (
                <span className="mt-1 flex items-center gap-1.5 text-[12.5px] font-medium text-defendida">
                  <IconoCheck className="h-3.5 w-3.5 flex-none" />
                  Hecho
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
