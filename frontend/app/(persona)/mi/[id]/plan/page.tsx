"use client";

// Plan (spec 8.4): qué hacer primero y por qué ley; ninguna opción sin explicación.
// El próximo paso va adelante y grande (misma señal que el semáforo, con morph); el resto da un paso atrás.
import Link from "next/link";
import { useParams } from "next/navigation";
import { colorAccion, ErrorDiagnostico, FlechaSenal, MorphProximoPaso } from "@/components/diagnostico/piezas";
import { pctConComa, useDiagnostico } from "@/components/diagnostico/datos";
import { IconoAlerta, IconoChevron, IconoFlechaDerecha } from "@/components/iconos";
import { Escalonado } from "@/components/movimiento";
import { Norma, PantallaPersona, PersonaCargando } from "@/components/quita";
import { PanelSenal } from "@/components/senal";
import { PRECIO_SUSCRIPCION } from "@/components/suscripcion";
import { EscucharPlan } from "@/components/plan/escuchar";
import { Boton, Tarjeta } from "@/components/ui";
import { clp } from "@/lib/api";
import { useCaso } from "@/lib/caso";
import { accionDe, montoARevisar, type Opcion, proximoPaso } from "@/lib/quita";

export default function PlanPage() {
  const { id } = useParams<{ id: string }>();
  const { plan, cargando, sinRespuestas, fallo, recargar } = useDiagnostico(id);
  const caso = useCaso(id);

  if (cargando) return <PersonaCargando texto="Armando tu plan…" forma="lista" paso={1} />;
  if (!plan) return <ErrorDiagnostico casoId={id} fallo={fallo} sinRespuestas={sinRespuestas} onListo={recargar} paso={1} />;

  const paso = proximoPaso(plan);
  const resto = plan.opciones.filter((o) => o !== paso);
  const suscripcion = caso.datos?.caso.suscripcion ?? null;
  const gratis = plan.tarifa?.gratis ?? false;
  // Quien califica para la Superir no paga: sigue directo a negociar, sin pasar por la suscripción.
  const estadoSuscripcion = gratis ? "activa" : caso.datos ? (suscripcion?.estado === "active" ? "activa" : "inactiva") : caso.error ? "inactiva" : "cargando";
  const precio = suscripcion?.monto_clp || PRECIO_SUSCRIPCION;

  return (
    <PantallaPersona paso={1} atras={`/mi/${id}/semaforo`} className="gap-8">
      <h1 className="titular">Tu plan</h1>

      {plan.explicacion && (
        <section aria-labelledby="en-simple" className="grid gap-2 rounded-[20px] bg-tinta p-5 text-white sm:p-6">
          <h2 id="en-simple" className="text-sm font-semibold text-acentosuave">
            En simple
          </h2>
          <p className="max-w-[62ch] text-base leading-relaxed">{pctConComa(plan.explicacion)}</p>
          <EscucharPlan key={plan.explicacion} casoId={id} />
        </section>
      )}

      {gratis && (
        <section aria-labelledby="sin-costo" className="grid gap-1 rounded-[20px] bg-defendidabg p-5 sm:p-6">
          <h2 id="sin-costo" className="text-[15px] font-semibold text-defendida">
            Para ti, Quita es gratis
          </h2>
          <p className="max-w-[60ch] text-[15px] text-texto">{plan.tarifa?.motivo}</p>
        </section>
      )}

      {paso ? (
        <MorphProximoPaso>
          <PanelSenal aria-labelledby="proximo-paso" className="grid gap-6 p-7 sm:p-9">
            <ProximoPaso opcion={paso} />
            <AccionPaso id={id} opcion={paso} estado={estadoSuscripcion} precio={precio} />
          </PanelSenal>
        </MorphProximoPaso>
      ) : (
        <section className="grid gap-2">
          <h2 className="subtitulo">No encontramos cobros fuera de la ley ni deudas por repactar.</h2>
          {plan.resumen && <p className="max-w-[60ch] text-[15px] text-suave">{plan.resumen}</p>}
        </section>
      )}

      {plan.prevencion && (
        <section aria-labelledby="margen" className="grid gap-3 rounded-[20px] bg-defendidabg p-5 sm:p-6">
          <h2 id="margen" className="text-[15px] font-semibold text-defendida">
            Tu margen para no salir del verde
          </h2>
          <p className="font-display text-defendida">
            <span className="text-sm font-semibold">Hasta </span>
            <span className="cifra text-[2rem] leading-none font-extrabold tracking-[-0.03em]">{clp(plan.prevencion.margen_cuota_clp)}</span>
            <span className="text-sm font-semibold"> al mes en cuotas nuevas</span>
          </p>
          <p className="max-w-[60ch] text-[15px] text-texto">{plan.prevencion.texto}</p>
          <p className="max-w-[60ch] text-sm text-suave">{plan.prevencion.si_te_atrasas}</p>
          <Boton href={`/mi/${id}/credito`} variante="secundario" direccion="adelante" className="w-full sm:w-fit">
            Simular un crédito
            <IconoFlechaDerecha className="h-4 w-4" />
          </Boton>
        </section>
      )}

      {resto.length > 0 && (
        <section aria-labelledby="ademas" className="grid gap-3">
          <h2 id="ademas" className="subtitulo">
            Además
          </h2>
          <Tarjeta as="div" className="px-1 sm:px-2">
            <Escalonado as="ul" retrasoBase={0.12} className="divide-y divide-linea">
              {resto.map((o) => (
                <FilaAccion key={`${o.accion}-${o.deuda_id}-${o.orden}`} opcion={o} id={id} />
              ))}
            </Escalonado>
          </Tarjeta>
        </section>
      )}

      {plan.no_hacer.length > 0 && (
        <details className="group rounded-[20px] bg-panel shadow-panel [&_summary::-webkit-details-marker]:hidden">
          <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-[20px] px-5 py-4 transition-colors duration-150 hover:bg-hover">
            <IconoAlerta className="h-5 w-5 flex-none text-alerta" />
            <span className="flex-1 text-[15px] font-semibold">No hagas esto</span>
            <span className="cifra text-sm text-tenue">{plan.no_hacer.length}</span>
            <IconoChevron className="h-4 w-4 flex-none text-suave transition-transform duration-150 group-open:rotate-90" />
          </summary>
          <ul className="grid gap-4 px-5 pt-1 pb-5">
            {plan.no_hacer.map((n) => (
              <li key={n.titulo} className="flex gap-3">
                <IconoAlerta className="mt-0.5 h-[18px] w-[18px] flex-none text-alerta" />
                <div className="grid min-w-0 gap-1">
                  <p className="text-[15px] leading-snug font-semibold">{n.titulo}</p>
                  {n.detalle && <p className="text-sm text-suave">{n.detalle}</p>}
                </div>
              </li>
            ))}
          </ul>
        </details>
      )}

      <div className="grid gap-3 lg:hidden">
        {[
          { href: `/mi/${id}/alertas`, texto: "Mira tus alertas y sus fechas" },
          { href: `/mi/${id}/abogado`, texto: "¿Prefieres hablar con un abogado?" },
          ...(plan.prevencion ? [] : [{ href: `/mi/${id}/credito`, texto: "¿Te ofrecen un crédito? Simúlalo antes de firmar" }]),
          { href: "/revisar", texto: "¿Te llegó un mensaje raro? Revísalo" },
        ].map((l) => (
          <Link
            key={l.href}
            href={l.href}
            transitionTypes={["nav-forward"]}
            className="inline-flex w-fit items-center gap-1.5 text-[15px] font-medium text-texto underline decoration-linea underline-offset-4 transition-colors duration-150 hover:decoration-texto"
          >
            {l.texto}
            <IconoFlechaDerecha className="h-4 w-4" />
          </Link>
        ))}
      </div>
    </PantallaPersona>
  );
}

/* ---------- Próximo paso ---------- */

function ProximoPaso({ opcion }: { opcion: Opcion }) {
  return (
    <div className="grid gap-3">
      <p id="proximo-paso" className="font-display text-[15px] font-bold text-white/80">
        Tu próximo paso
      </p>
      <div className="grid gap-1.5">
        <p className="text-sm font-semibold text-white/85">{accionDe(opcion.accion).etiqueta}</p>
        <h2 className="font-display text-[1.5rem] leading-[1.12] font-extrabold tracking-[-0.03em] text-balance sm:text-[1.75rem]">{opcion.titulo}</h2>
      </div>
      {opcion.detalle && <p className="max-w-[58ch] text-[15px] leading-relaxed text-white/85">{opcion.detalle}</p>}
      {(opcion.ahorro_estimado_clp > 0 || opcion.normas.length > 0) && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">
          {opcion.ahorro_estimado_clp > 0 && (
            <p className="font-display text-lg font-bold">
              {montoARevisar(opcion) ? "Monto a revisar con un abogado:" : "Evitas hasta"} <span className="cifra">{clp(opcion.ahorro_estimado_clp)}</span>
            </p>
          )}
          {opcion.normas.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {opcion.normas.map((n) => (
                <Norma key={n.norma + n.art} {...n} claro />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function AccionPaso({ id, opcion, estado, precio }: { id: string; opcion: Opcion; estado: "activa" | "inactiva" | "cargando"; precio: number }) {
  if (opcion.accion !== "repactar" || opcion.cuota_max_clp == null) {
    const { queHace } = accionDe(opcion.accion);
    const abogado = PIDE_ABOGADO.has(opcion.accion);
    if (!queHace && !abogado) return null;
    return (
      <div className="grid gap-4 border-t border-white/25 pt-5">
        {queHace && <p className="max-w-[58ch] text-[15px] leading-relaxed text-white">{queHace}</p>}
        {abogado && (
          <Boton href={`/mi/${id}/abogado`} direccion="adelante" variante="invertido" tamano="lg" className="w-full sm:w-fit">
            Hablar con un abogado
            <FlechaSenal />
          </Boton>
        )}
      </div>
    );
  }

  const repactacion = `/mi/${id}/repactacion?deuda=${encodeURIComponent(opcion.deuda_id)}&cuota=${opcion.cuota_max_clp}`;
  if (estado === "activa")
    return (
      <Boton href={repactacion} direccion="adelante" variante="invertido" tamano="lg" className="w-full sm:w-fit">
        Proponer la repactación
        <FlechaSenal />
      </Boton>
    );

  return (
    <div className="grid gap-3">
      {estado === "cargando" ? (
        <Boton variante="invertido" tamano="lg" cargando className="w-full sm:w-fit">
          Que Quita negocie por mí
        </Boton>
      ) : (
        <Boton
          href={`/mi/${id}/suscripcion?siguiente=${encodeURIComponent(repactacion)}`}
          direccion="adelante"
          variante="invertido"
          tamano="lg"
          className="w-full sm:w-fit"
        >
          Que Quita negocie por mí
          <FlechaSenal />
        </Boton>
      )}
      <p className="text-sm text-white/85">
        El diagnóstico es gratis. Para negociar: <span className="cifra font-semibold text-white">{clp(precio)}</span> al mes.
      </p>
    </div>
  );
}

/* ---------- Además ---------- */

/** Acciones del plan que se resuelven con un abogado (prescripción, revisión): llevan a /mi/[id]/abogado (C38). */
const PIDE_ABOGADO = new Set(["no_pagar_derivar", "revisar_abogado"]);

function FilaAccion({ opcion, id }: { opcion: Opcion; id: string }) {
  const { etiqueta, queHace } = accionDe(opcion.accion);
  // El detalle del backend a veces ya dice lo mismo que queHace: no repetirlo.
  const inicio = queHace.split(" ").slice(0, 4).join(" ").toLowerCase();
  const explica = queHace && !(inicio && opcion.detalle.toLowerCase().includes(inicio)) ? queHace : "";
  return (
    <div className="grid gap-2 px-4 py-5">
      <div className="flex items-start justify-between gap-4">
        <div className="grid min-w-0 gap-1">
          <span className={`text-[13px] font-semibold ${colorAccion(opcion.accion)}`}>{etiqueta}</span>
          <h3 className="text-[15px] leading-snug font-semibold">{opcion.titulo}</h3>
        </div>
        {opcion.ahorro_estimado_clp > 0 && (
          <p className="grid flex-none text-right">
            <span className="text-xs text-tenue">{montoARevisar(opcion) ? "Monto a revisar con un abogado" : "Evitas hasta"}</span>
            <span className={`cifra font-display text-[17px] font-bold ${montoARevisar(opcion) ? "text-prescrita" : "text-defendida"}`}>
              {clp(opcion.ahorro_estimado_clp)}
            </span>
          </p>
        )}
      </div>
      <details className="group/que [&_summary::-webkit-details-marker]:hidden">
        <summary className="-ml-2 inline-flex h-9 cursor-pointer list-none items-center gap-1 rounded-full px-2 text-sm font-medium text-suave transition-colors duration-150 hover:bg-hundido hover:text-texto">
          Qué significa
          <IconoChevron className="h-3.5 w-3.5 transition-transform duration-150 group-open/que:rotate-90" />
        </summary>
        <div className="grid gap-2.5 pt-1 pb-1 text-sm leading-relaxed">
          {opcion.detalle && <p className="max-w-[60ch] text-suave">{opcion.detalle}</p>}
          {explica && <p className="max-w-[60ch] text-texto">{explica}</p>}
          {opcion.ruta && <p className="max-w-[60ch] text-texto">{opcion.ruta}</p>}
          {opcion.normas.length + (opcion.normas_ruta?.length ?? 0) > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {[...opcion.normas, ...(opcion.normas_ruta ?? [])].map((n) => (
                <Norma key={n.norma + n.art} {...n} />
              ))}
            </div>
          )}
        </div>
      </details>
      {PIDE_ABOGADO.has(opcion.accion) && (
        <Link
          href={`/mi/${id}/abogado`}
          transitionTypes={["nav-forward"]}
          className="inline-flex w-fit items-center gap-1 text-sm font-semibold text-acento hover:underline"
        >
          Hablar con un abogado
          <IconoFlechaDerecha className="h-3.5 w-3.5" />
        </Link>
      )}
    </div>
  );
}
