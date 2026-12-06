"use client";

/**
 * Piezas del cierre de la persona (spec 8.9). Solo las usa app/mi/[id]/listo.
 *
 *   <PlataProtegida valor extraClp registro detalle?>
 *       "Plata protegida": los cobros de más (D89); lo posiblemente prescrito va solo en el
 *       detalle, nunca sumado; detalle = desglose del plan;
 *       extraClp > 0 suma la señal "+$X con este acuerdo";
 *       registro firma el bloque al pie ("Registrado el 06-12-2026 a las 11:42, revisado con la ley.")
 *       y entra cuando la cifra termina de contar.
 *   <LoQueSigue opciones href cargando>
 *       Las otras opciones del plan en filas compactas: acreedor, la acción como señal (punto y texto
 *       en su color) y el ahorro en azul.
 *
 * Lenguaje de la portada: tarjetas de 12 px con filete fino, rótulos mono, filas con filetes; los
 * colores de estado solo en punto y texto.
 */
import Link from "next/link";
import { IconoCheck, IconoFlechaDerecha } from "@/components/iconos";
import { Aparecer } from "@/components/movimiento";
import { Cifra, Esqueleto, TONO } from "@/components/ui";
import { clp } from "@/lib/api";
import { accionDe, cifraOpcion, montoARevisar, type Opcion } from "@/lib/quita";

export function PlataProtegida({ valor, extraClp, registro, detalle }: { valor: number; extraClp: number; registro: string | null; detalle?: string | null }) {
  return (
    <section aria-labelledby="plata-titulo" className="overflow-hidden rounded-xl bg-panel shadow-panel">
      <div className="grid gap-3 p-6 sm:p-7">
        <h2 id="plata-titulo" className="rotulo flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full bg-defendida" aria-hidden="true" />
          Plata protegida
        </h2>
        <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
          <Cifra valor={valor} className="text-[44px] leading-none font-medium tracking-[-0.05em] text-defendida sm:text-[56px]" />
          {extraClp > 0 && (
            <span className="mb-1.5 inline-flex items-center gap-1.5 text-sm font-medium text-defendida">
              <span className="h-1.5 w-1.5 rounded-full bg-defendida" aria-hidden="true" />
              <span className="cifra">+{clp(extraClp)}</span> con este acuerdo
            </span>
          )}
        </div>
        <p className="max-w-[56ch] text-sm leading-relaxed text-suave">{detalle ?? "Lo que la ley te puede proteger en todo tu caso."}</p>
      </div>
      {registro && (
        <Aparecer retraso={0.95} as="p" className="flex items-start gap-2 border-t border-linea bg-hover px-6 py-3 text-[13.5px] leading-snug text-suave sm:px-7">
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
        <Esqueleto className="h-36" />
      ) : (
        <ul className="divide-y divide-linea overflow-hidden rounded-xl bg-panel shadow-panel">
          {opciones.map((o) => {
            const info = accionDe(o.accion);
            const color = info.tono === "acento" ? { texto: "text-acento", punto: "bg-acento" } : TONO[info.tono];
            return (
              <li key={`${o.accion}-${o.deuda_id}-${o.orden}`}>
                <Link
                  href={href}
                  transitionTypes={["nav-back"]}
                  className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-5 py-4 transition-colors duration-150 hover:bg-hover sm:px-6"
                >
                  <span className="truncate text-[15px] font-medium tracking-[-0.01em]">{o.acreedor || (o.accion === "superir" ? "Todos tus acreedores" : "")}</span>
                  <IconoFlechaDerecha className="row-span-2 h-[18px] w-[18px] text-tenue transition-[color,transform] duration-150 group-hover:translate-x-0.5 group-hover:text-acento" />
                  <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-[13.5px]">
                    <span className={`inline-flex items-center gap-1.5 font-medium ${color.texto}`}>
                      <span className={`h-1.5 w-1.5 flex-none rounded-full ${color.punto}`} aria-hidden="true" />
                      {info.etiqueta}
                    </span>
                    {cifraOpcion(o) > 0 && (
                      <span className="text-suave">
                        {montoARevisar(o) ? "A revisar con un abogado" : "Ahorro estimado"} <span className="cifra font-medium text-acento">{clp(cifraOpcion(o))}</span>
                      </span>
                    )}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
