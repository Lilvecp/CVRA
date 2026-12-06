"use client";

/**
 * Piezas del cierre de la persona (spec 8.9). Solo las usa app/mi/[id]/listo.
 *
 *   <PlataProtegida valor extraClp registro detalle?>
 *       "Plata protegida": "Hasta" + la cifra que cuenta (incluye deudas posiblemente prescritas, que
 *       solo se ganan alegándolas, por eso nunca va como hecho); detalle = desglose del plan;
 *       extraClp > 0 suma una píldora "+$X con este acuerdo";
 *       registro firma el bloque al pie ("Registrado el 06-12-2026 a las 11:42, revisado con la ley.")
 *       y entra cuando la cifra termina de contar.
 *   <LoQueSigue opciones href cargando>
 *       Las otras opciones del plan en filas compactas: etiqueta de la acción, acreedor y ahorro.
 */
import Link from "next/link";
import { IconoCheck, IconoChevron } from "@/components/iconos";
import { Aparecer } from "@/components/movimiento";
import { Chip, Cifra, Esqueleto } from "@/components/ui";
import { clp } from "@/lib/api";
import { accionDe, type Opcion } from "@/lib/quita";

export function PlataProtegida({ valor, extraClp, registro, detalle }: { valor: number; extraClp: number; registro: string | null; detalle?: string | null }) {
  return (
    <section aria-labelledby="plata-titulo" className="grid gap-4 rounded-[20px] bg-panel p-6 shadow-panel sm:p-7">
      <div className="grid gap-2">
        <h2 id="plata-titulo" className="text-[15px] font-medium text-suave">
          Plata protegida
        </h2>
        <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
          <p className="flex flex-wrap items-baseline gap-x-2.5 font-display text-defendida">
            <span className="text-2xl font-bold tracking-[-0.02em]">Hasta</span>
            <Cifra valor={valor} className="cifra-hero" />
          </p>
          {extraClp > 0 && (
            <Chip tono="defendida" className="mb-1.5 font-semibold">
              <span className="cifra">+{clp(extraClp)}</span> con este acuerdo
            </Chip>
          )}
        </div>
        <p className="max-w-[56ch] text-sm text-suave">{detalle ?? "Lo que la ley te puede proteger en todo tu caso."}</p>
      </div>
      {registro && (
        <Aparecer retraso={0.95} as="p" className="flex items-start gap-2 border-t border-linea pt-4 text-sm text-suave">
          <IconoCheck className="mt-px h-4 w-4 flex-none text-defendida" />
          {registro}
        </Aparecer>
      )}
    </section>
  );
}

export function LoQueSigue({ opciones, href, cargando }: { opciones: Opcion[]; href: string; cargando: boolean }) {
  if (!cargando && opciones.length === 0) return null;
  return (
    <section aria-labelledby="sigue-titulo" className="grid gap-3">
      <h2 id="sigue-titulo" className="subtitulo">
        Lo que sigue en tu plan
      </h2>
      {cargando ? (
        <Esqueleto className="h-36 rounded-[20px]" />
      ) : (
        <ul className="divide-y divide-linea overflow-hidden rounded-[20px] bg-panel shadow-panel">
          {opciones.map((o) => {
            const info = accionDe(o.accion);
            return (
              <li key={`${o.accion}-${o.deuda_id}-${o.orden}`}>
                <Link
                  href={href}
                  transitionTypes={["nav-back"]}
                  className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-5 py-4 transition-colors duration-150 hover:bg-hover sm:px-6"
                >
                  <span className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                    <Chip tono={info.tono}>{info.etiqueta}</Chip>
                    <span className="truncate font-medium">{o.acreedor || (o.accion === "superir" ? "Todos tus acreedores" : "")}</span>
                  </span>
                  <IconoChevron className="row-span-2 h-5 w-5 text-tenue transition-transform duration-150 group-hover:translate-x-0.5" />
                  {o.ahorro_estimado_clp > 0 && (
                    <span className="text-sm text-suave">
                      Ahorro estimado <span className="cifra font-semibold text-texto">{clp(o.ahorro_estimado_clp)}</span>
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
