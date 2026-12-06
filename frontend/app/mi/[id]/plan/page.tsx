"use client";

// Etapa 1 · paso 3 (wireframe "Plan de opciones"): opciones ordenadas con su norma y lo que no hay que hacer.
import { useParams } from "next/navigation";
import { PRECIO_SUSCRIPCION } from "@/components/suscripcion";
import { IconoChevron } from "@/components/iconos";
import { Movil, MovilCargando, MovilError, Norma } from "@/components/quita";
import { Boton, Tarjeta, TONO } from "@/components/ui";
import { clp } from "@/lib/api";
import { useCaso } from "@/lib/caso";
import { ACCION, type Opcion, usePlan } from "@/lib/quita";

function colorAccion(o: Opcion) {
  const t = ACCION[o.accion].tono;
  return t === "acento" ? "text-acento" : TONO[t].texto;
}

export default function PlanPage() {
  const { id } = useParams<{ id: string }>();
  const { plan, error } = usePlan(id);
  const { datos } = useCaso(id);
  const suscrito = datos?.caso.suscripcion?.estado === "active";

  if (error) return <MovilError mensaje={error} />;
  if (!plan) return <MovilCargando texto="Armando tu plan…" />;

  return (
    <Movil titulo="Tu plan" atras={`/mi/${id}/semaforo`}>
      {plan.explicacion && (
        <div className="rounded-[20px] bg-[#0b1020] p-4 text-[15px] text-white">
          <p className="mb-1 text-[11px] font-semibold tracking-[0.06em] text-[#9fb0ff] uppercase">En simple</p>
          {plan.explicacion}
        </div>
      )}

      <ol className="grid gap-3">
        {plan.opciones.map((o) => (
          <li key={`${o.accion}-${o.deuda_id}-${o.orden}`}>
            <Tarjeta as="article" className="grid gap-2 p-4">
              <span className={`text-xs font-semibold ${colorAccion(o)}`}>{ACCION[o.accion].etiqueta}</span>
              <h2 className="text-[15px] leading-snug font-semibold">{o.titulo}</h2>
              <p className="text-sm text-suave">{o.detalle}</p>
              <div className="flex flex-wrap items-center gap-2">
                {o.normas.map((n) => (
                  <Norma key={n.norma + n.art} {...n} />
                ))}
                {o.ahorro_estimado_clp > 0 && <span className="cifra ml-auto font-semibold text-defendida">{clp(o.ahorro_estimado_clp)}</span>}
              </div>
              {o.accion === "repactar" && o.cuota_max_clp && (() => {
                const repactar = `/mi/${id}/repactacion?deuda=${o.deuda_id}&cuota=${o.cuota_max_clp}`;
                return suscrito ? (
                  <Boton href={repactar} className="mt-1">
                    Proponer repactación
                  </Boton>
                ) : (
                  <div className="mt-1 grid gap-2 rounded-2xl bg-fondo p-3">
                    <p className="text-sm">
                      El diagnóstico es gratis. Para que Quita negocie por ti: <span className="cifra font-semibold">{clp(PRECIO_SUSCRIPCION)}</span> al mes.
                    </p>
                    <Boton href={`/mi/${id}/suscripcion?siguiente=${encodeURIComponent(repactar)}`}>Activar Quita y repactar</Boton>
                  </div>
                );
              })()}
            </Tarjeta>
          </li>
        ))}
      </ol>

      {plan.no_hacer.length > 0 && (
        <details className="group rounded-[20px] bg-panel p-4 [&_summary::-webkit-details-marker]:hidden">
          <summary className="flex cursor-pointer list-none items-center justify-between font-semibold">
            No hagas esto
            <IconoChevron className="h-4 w-4 text-suave transition-transform duration-150 group-open:rotate-90" />
          </summary>
          <ul className="mt-3 grid gap-3">
            {plan.no_hacer.map((n) => (
              <li key={n.titulo} className="grid gap-0.5">
                <p className="text-[15px] font-medium">{n.titulo}</p>
                <p className="text-sm text-suave">{n.detalle}</p>
              </li>
            ))}
          </ul>
        </details>
      )}

      <Boton variante="secundario" href="/revisar">
        ¿Te llegó un mensaje raro? Revísalo
      </Boton>
    </Movil>
  );
}
