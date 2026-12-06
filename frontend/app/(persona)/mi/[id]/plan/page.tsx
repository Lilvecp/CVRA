"use client";

// Plan (spec 8.4): qué hacer primero y por qué ley; ninguna opción sin explicación.
// El próximo paso va adelante y grande (misma señal que el semáforo, con morph); el resto da un paso atrás.
// Lenguaje de la portada: "En simple" en un lavado azul suave (el panel destacado), el resto en hojas
// blancas con filetes, etiquetas con punto de color y normas en chips mono.
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { colorAccion, ErrorDiagnostico, FlechaSenal, GrillaSenal, MorphProximoPaso } from "@/components/diagnostico/piezas";
import { pctConComa, useDiagnostico } from "@/components/diagnostico/datos";
import { IconoAlerta, IconoCheck, IconoChevron, IconoFlechaDerecha } from "@/components/iconos";
import { Aparecer, Escalonado } from "@/components/movimiento";
import { Antetitulo, PantallaPersona, PersonaCargando } from "@/components/quita";
import { PanelSenal } from "@/components/senal";
import { PRECIO_SUSCRIPCION } from "@/components/suscripcion";
import { ActualizarInformes } from "@/components/actualizar-informes";
import { EscucharPlan } from "@/components/plan/escuchar";
import { conFoco, NormasPorQue } from "@/components/plan/por-que";
import { Boton, TONO } from "@/components/ui";
import { api, type CasoCompleto, clp, mensajeHumano, type Pago } from "@/lib/api";
import { useCaso } from "@/lib/caso";
import { accionDe, cifraOpcion, deudasPagadas, montoARevisar, type Opcion, proximoPaso } from "@/lib/quita";

export default function PlanPage() {
  const { id } = useParams<{ id: string }>();
  const { plan, cargando, sinRespuestas, fallo, recargar } = useDiagnostico(id);
  const caso = useCaso(id);

  if (cargando) return <PersonaCargando texto="Armando tu plan…" forma="lista" paso={1} />;
  if (!plan) return <ErrorDiagnostico casoId={id} fallo={fallo} sinRespuestas={sinRespuestas} onListo={recargar} paso={1} />;

  // Deudas con la 1ª cuota pagada: el próximo paso salta a lo que sigue y ellas quedan abajo como hechas.
  const hechas = caso.datos ? deudasPagadas(caso.datos) : new Set<string>();
  const paso = proximoPaso(plan, hechas);
  const esHecha = (o: Opcion) => !!o.deuda_id && hechas.has(o.deuda_id);
  const cerradas = (caso.datos?.deudas ?? []).filter((d) => hechas.has(d.id)).map((d) => d.acreedor);
  // Lo pendiente primero, lo ya pagado al final.
  const resto = plan.opciones.filter((o) => o !== paso).sort((a, b) => Number(esHecha(a)) - Number(esHecha(b)));
  const suscripcion = caso.datos?.caso.suscripcion ?? null;
  const gratis = plan.tarifa?.gratis ?? false;
  // Quien califica para la Superir no paga: sigue directo a negociar, sin pasar por la suscripción.
  const estadoSuscripcion = gratis ? "activa" : caso.datos ? (suscripcion?.estado === "active" ? "activa" : "inactiva") : caso.error ? "inactiva" : "cargando";
  const precio = suscripcion?.monto_clp || PRECIO_SUSCRIPCION;
  // Si la deuda del próximo paso ya tiene acuerdo (y quizá la 1ª cuota pagada), se muestra como hecha, sin el CTA.
  const hecho = paso && caso.datos ? avanceDeuda(caso.datos, paso.deuda_id) : null;

  return (
    <PantallaPersona paso={1} atras={`/mi/${id}/semaforo`} className="gap-8">
      <Aparecer className="grid gap-3">
        <Antetitulo>
          {plan.opciones.length} {plan.opciones.length === 1 ? "acción" : "acciones"} con la ley de tu lado
        </Antetitulo>
        <h1 className="titular">Tu plan</h1>
      </Aparecer>

      {plan.explicacion && (
        <Aparecer retraso={0.04}>
          <section aria-labelledby="en-simple" className="grid gap-3 rounded-xl bg-acentosuave p-6 ring-1 ring-acento/10 ring-inset sm:p-7">
            <Antetitulo as="h2" id="en-simple" className="text-acento">
              En simple
            </Antetitulo>
            <EnSimple texto={pctConComa(plan.explicacion)} />
            {cerradas.length > 0 && (
              <p className="flex max-w-[62ch] items-start gap-2 text-[14px] leading-snug font-medium text-defendida">
                <IconoCheck className="mt-0.5 h-3.5 w-3.5 flex-none" />
                Ya cerraste el acuerdo con {cerradas.join(" y ")} y pagaste la 1ª cuota. Este resumen es de tu diagnóstico inicial.
              </p>
            )}
            {plan.revisado_por?.length ? (
              <p className="max-w-[62ch] text-[13px] leading-snug text-suave">
                {plan.explicacion_modelo !== "inkling" && plan.explicacion_modelo !== "mistral"
                  ? "Cada cifra y cada ley salen de reglas revisadas, no de una IA."
                  : plan.revisado_por.includes("inkling")
                    ? "Lo redactó una IA y lo revisó otra (Inkling) contra las reglas. Ninguna cifra ni norma sale de la IA."
                    : "Lo redactó una IA y lo revisamos contra las reglas. Ninguna cifra ni norma sale de la IA."}
              </p>
            ) : null}
            <EscucharPlan key={plan.explicacion} casoId={id} />
          </section>
        </Aparecer>
      )}

      {gratis && (
        <section aria-labelledby="sin-costo" className="grid gap-2 rounded-xl bg-defendidabg/70 p-5 ring-1 ring-defendida/15 sm:p-6">
          <Antetitulo as="h2" id="sin-costo" punto="verde" className="text-defendida">
            Para ti, Quita es gratis
          </Antetitulo>
          <p className="max-w-[60ch] text-[15px] leading-relaxed text-texto">{plan.tarifa?.motivo}</p>
        </section>
      )}

      {paso ? (
        <MorphProximoPaso>
          <PanelSenal aria-labelledby="proximo-paso" className="grid gap-7 p-7 sm:p-9">
            <GrillaSenal />
            <ProximoPaso opcion={paso} rotulo={hecho ? (hecho.pagado ? "Paso cumplido" : "Paso en marcha") : undefined} />
            {hecho ? <PasoHecho id={id} avance={hecho} /> : <AccionPaso id={id} opcion={paso} estado={estadoSuscripcion} precio={precio} />}
          </PanelSenal>
        </MorphProximoPaso>
      ) : (
        <section className="grid gap-2 rounded-xl bg-panel p-6 shadow-panel sm:p-7">
          <h2 className="subtitulo">No encontramos cobros fuera de la ley ni deudas por repactar.</h2>
          {plan.resumen && <p className="max-w-[60ch] text-[15px] text-suave">{plan.resumen}</p>}
        </section>
      )}

      {plan.prevencion && (
        <section aria-labelledby="margen" className="grid gap-3 rounded-xl bg-panel p-6 shadow-panel sm:p-7">
          <Antetitulo as="h2" id="margen" punto="verde">
            Tu margen para no salir del verde
          </Antetitulo>
          <p className="flex flex-wrap items-baseline gap-x-2 text-defendida">
            <span className="text-sm font-medium">Hasta</span>
            <span className="cifra text-[2.25rem] leading-none font-medium tracking-[-0.045em]!">{clp(plan.prevencion.margen_cuota_clp)}</span>
            <span className="text-sm font-medium">al mes en cuotas nuevas</span>
          </p>
          <p className="max-w-[60ch] text-[15px] leading-relaxed text-texto">{plan.prevencion.texto}</p>
          <p className="max-w-[60ch] text-sm text-suave">{plan.prevencion.si_te_atrasas}</p>
          <Boton href={`/mi/${id}/credito`} variante="secundario" direccion="adelante" className="mt-1 w-full sm:w-fit">
            Simular un crédito
            <IconoFlechaDerecha className="h-4 w-4" />
          </Boton>
        </section>
      )}

      {resto.length > 0 && (
        <section aria-labelledby="ademas" className="grid gap-4">
          <div className="flex items-baseline justify-between gap-4">
            <div className="grid gap-1">
              <h2 id="ademas" className="subtitulo">
                Tus otras acciones
              </h2>
              <p className="text-sm text-suave">
                {hecho?.pagado ? (
                  <span className="font-medium text-defendida">Ya cumpliste tu primer paso. Sigue con estas, en cualquier orden.</span>
                ) : (
                  "En cualquier orden, cuando quieras."
                )}
              </p>
            </div>
            <span className="rotulo flex-none">
              {resto.length} {resto.length === 1 ? "acción" : "acciones"}
            </span>
          </div>
          <div className="overflow-hidden rounded-xl bg-panel shadow-panel">
            <Escalonado as="ul" retrasoBase={0.12} className="divide-y divide-linea">
              {resto.map((o) => (
                <FilaAccion key={`${o.accion}-${o.deuda_id}-${o.orden}`} opcion={o} id={id} hecha={esHecha(o)} />
              ))}
            </Escalonado>
          </div>
        </section>
      )}

      {plan.no_hacer.length > 0 && (
        <details className="group rounded-xl bg-panel shadow-panel [&_summary::-webkit-details-marker]:hidden">
          <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-xl px-5 py-4 transition-colors duration-150 hover:bg-hover sm:px-6">
            <IconoAlerta className="h-[18px] w-[18px] flex-none text-alerta" />
            <span className="flex-1 text-[15px] font-medium tracking-[-0.01em]">No hagas esto</span>
            <span className="rounded-[4px] px-1.5 py-[3px] font-mono text-[11px] leading-none text-suave ring-1 ring-linea ring-inset">{plan.no_hacer.length}</span>
            <IconoChevron className="h-4 w-4 flex-none text-suave transition-transform duration-150 group-open:rotate-90" />
          </summary>
          <ul className="mx-5 grid divide-y divide-linea border-t border-linea sm:mx-6">
            {plan.no_hacer.map((n) => (
              <li key={n.titulo} className="grid gap-1 py-4">
                <p className="text-[15px] leading-snug font-medium tracking-[-0.01em]">{n.titulo}</p>
                {n.detalle && <p className="max-w-[62ch] text-sm leading-relaxed text-suave">{n.detalle}</p>}
              </li>
            ))}
          </ul>
        </details>
      )}

      <nav aria-label="Más ayuda" className="grid gap-3 lg:hidden">
        <p className="rotulo">También puedes</p>
        <ul className="divide-y divide-linea overflow-hidden rounded-xl bg-panel shadow-panel">
          {[
            { href: `/mi/${id}/alertas`, texto: "Mira tus alertas y sus fechas" },
            { href: `/mi/${id}/abogado`, texto: "¿Prefieres hablar con un abogado?" },
            { href: `/mi/${id}/audio`, texto: "¿Te amenazaron por teléfono? Sube el audio" },
            ...(plan.prevencion ? [] : [{ href: `/mi/${id}/credito`, texto: "¿Te ofrecen un crédito? Simúlalo antes de firmar" }]),
            { href: "/revisar", texto: "¿Te llegó un mensaje raro? Revísalo" },
          ].map((l) => (
            <li key={l.href}>
              <Link
                href={l.href}
                transitionTypes={["nav-forward"]}
                className="group flex min-h-13 items-center justify-between gap-3 px-5 py-3.5 text-[15px] font-medium tracking-[-0.01em] text-texto transition-colors duration-150 hover:bg-hover"
              >
                {l.texto}
                <IconoFlechaDerecha className="h-4 w-4 flex-none text-tenue transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-acento" />
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {/* En celular no hay panel lateral: "Tus informes" va al pie del plan (D98). */}
      <ActualizarInformes caso={id} className="lg:hidden" />
    </PantallaPersona>
  );
}

/* ---------- En simple ---------- */

/** Poco texto a la vista: la primera frase grande; el resto, plegado, para quien quiera leerlo. */
function EnSimple({ texto }: { texto: string }) {
  const corte = texto.search(/[.!?]\s/);
  const primera = corte > 0 ? texto.slice(0, corte + 1) : texto;
  const resto = corte > 0 ? texto.slice(corte + 2).trim() : "";
  return (
    <div className="grid gap-2">
      <p className="max-w-[48ch] text-[19px] leading-snug font-medium tracking-[-0.015em] text-pretty text-texto">{primera}</p>
      {resto && (
        <details className="group/simple max-w-[62ch] [&_summary::-webkit-details-marker]:hidden">
          <summary className="-ml-2 inline-flex h-9 cursor-pointer list-none items-center gap-1 rounded-full px-2 text-sm font-medium text-acento transition-colors duration-150 hover:bg-white/60">
            Leer el resto
            <IconoChevron className="h-3.5 w-3.5 transition-transform duration-150 group-open/simple:rotate-90" />
          </summary>
          <p className="pt-1 text-[15px] leading-relaxed text-texto">{resto}</p>
        </details>
      )}
    </div>
  );
}

/* ---------- Próximo paso ---------- */

function ProximoPaso({ opcion, rotulo = "Tu próximo paso" }: { opcion: Opcion; rotulo?: string }) {
  const cifra = cifraOpcion(opcion);
  // El detalle del backend a veces ya trae "Evitas hasta $X": no repetir la misma cifra abajo.
  const cifraEnDetalle = cifra > 0 && opcion.detalle.includes(clp(cifra));
  const mostrarCifra = cifra > 0 && !cifraEnDetalle;
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <p id="proximo-paso" className="flex items-center gap-2 font-mono text-[11px] tracking-[0.12em] text-white/80 uppercase">
          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-white" />
          {rotulo}
        </p>
        <span className="rounded-[4px] bg-white/12 px-1.5 py-[4px] font-mono text-[10.5px] leading-none tracking-[0.06em] text-white uppercase ring-1 ring-white/30 ring-inset">
          {accionDe(opcion.accion).etiqueta}
        </span>
      </div>
      <h2 className="max-w-[24ch] text-[1.625rem] leading-[1.08] font-medium tracking-[-0.04em] text-balance sm:text-[2rem]">{opcion.titulo}</h2>
      {opcion.detalle && <p className="max-w-[58ch] text-[15px] leading-relaxed text-white/85">{opcion.detalle}</p>}
      {(mostrarCifra || opcion.normas.length > 0) && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">
          {mostrarCifra && (
            <p className="text-[17px] font-medium tracking-[-0.02em]">
              {montoARevisar(opcion) ? "Monto a revisar con un abogado:" : opcion.accion === "reclamar_exceso" ? "Te cobran de más" : "Evitas hasta"}{" "}
              <span className="cifra">{clp(cifra)}</span>
            </p>
          )}
          {opcion.normas.length > 0 && <NormasPorQue normas={conFoco(opcion.normas, opcion.reglas)} claro />}
        </div>
      )}
    </div>
  );
}

function AccionPaso({ id, opcion, estado, precio }: { id: string; opcion: Opcion; estado: "activa" | "inactiva" | "cargando"; precio: number }) {
  if (opcion.accion !== "repactar" || opcion.cuota_max_clp == null) {
    const { queHace } = accionDe(opcion.accion);
    const abogado = PIDE_ABOGADO.has(opcion.accion);
    const reclamo = opcion.accion === "reclamar_exceso";
    if ((!queHace || opcion.detalle) && !abogado && !reclamo) return null;
    return (
      <div className="grid gap-4 border-t border-white/20 pt-6">
        {queHace && !opcion.detalle && <p className="max-w-[58ch] text-[15px] leading-relaxed text-white">{queHace}</p>}
        {reclamo && (
          <Boton href={urlReclamo(id, opcion.deuda_id)} direccion="adelante" variante="invertido" tamano="lg" className="w-full sm:w-fit">
            Armar mi reclamo
            <FlechaSenal />
          </Boton>
        )}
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
        El diagnóstico es gratis. Para negociar: <span className="cifra font-medium text-white">{clp(precio)}</span> al mes.
      </p>
    </div>
  );
}

/* ---------- Paso ya hecho (acuerdo registrado / 1ª cuota pagada) ---------- */

interface Avance {
  acuerdoId: string;
  rutAcreedor: string | null;
  cuotas: number;
  pagado: boolean;
  /** Pago pendiente del acuerdo, para retomarlo. */
  pagoPendiente: string | null;
}

/** El último acuerdo de la deuda y si su pago ya se confirmó. Null si la deuda no tiene acuerdo. */
function avanceDeuda(datos: CasoCompleto, deudaId: string): Avance | null {
  const acuerdo = [...datos.acuerdos].reverse().find((a) => a.deuda_id === deudaId);
  if (!acuerdo) return null;
  const pagos = datos.pagos.filter((p) => p.acuerdo_id === acuerdo.id);
  const pagado = pagos.some((p) => p.estado === "success");
  const pendiente = pagado ? null : ([...pagos].reverse().find((p) => p.estado === "pending")?.id ?? null);
  const rutAcreedor = datos.deudas.find((d) => d.id === deudaId)?.rut_acreedor ?? null;
  return { acuerdoId: acuerdo.id, rutAcreedor, cuotas: Math.max(acuerdo.cuotas, 1), pagado, pagoPendiente: pendiente };
}

function PasoHecho({ id, avance }: { id: string; avance: Avance }) {
  const router = useRouter();
  const [pagando, setPagando] = useState(false);
  const [errorPago, setErrorPago] = useState<string | null>(null);
  const estado = avance.pagado ? (avance.cuotas > 1 ? "Acuerdo registrado · 1ª cuota pagada" : "Acuerdo registrado · pagado") : "Acuerdo registrado · falta pagar la 1ª cuota";

  // Acuerdo sin pago (se salió de la llamada antes de pagar): se crea el pago aquí, igual que en la llamada.
  async function pagar() {
    if (!avance.rutAcreedor) return;
    setPagando(true);
    setErrorPago(null);
    try {
      const pago = await api<Pago>(`/casos/${id}/pagos`, { method: "POST", body: { acuerdo_id: avance.acuerdoId, beneficiario_rut: avance.rutAcreedor } });
      router.push(`/mi/${id}/pago/${pago.id}`, { transitionTypes: ["nav-forward"] });
    } catch (e) {
      const m = mensajeHumano(e, "pago");
      setErrorPago([m.titulo, ...m.motivos].join(". "));
      setPagando(false);
    }
  }

  return (
    <div className="grid gap-4 border-t border-white/20 pt-6">
      <p className="flex items-center gap-2.5 text-[17px] font-medium tracking-[-0.02em] text-white">
        <span aria-hidden="true" className="grid h-6 w-6 flex-none place-items-center rounded-full bg-white text-acento">
          <IconoCheck className="h-3.5 w-3.5" />
        </span>
        {estado}
      </p>
      {avance.pagado ? (
        <Boton href={`/mi/${id}/listo`} direccion="adelante" variante="invertido" tamano="lg" className="w-full sm:w-fit">
          Ver cómo quedaste
          <FlechaSenal />
        </Boton>
      ) : avance.pagoPendiente ? (
        <Boton href={`/mi/${id}/pago/${encodeURIComponent(avance.pagoPendiente)}`} direccion="adelante" variante="invertido" tamano="lg" className="w-full sm:w-fit">
          {avance.cuotas > 1 ? "Pagar la 1ª cuota" : "Pagar"}
          <FlechaSenal />
        </Boton>
      ) : avance.rutAcreedor ? (
        <Boton onClick={pagar} cargando={pagando} variante="invertido" tamano="lg" className="w-full sm:w-fit">
          {avance.cuotas > 1 ? "Pagar la 1ª cuota" : "Pagar"}
          {!pagando && <FlechaSenal />}
        </Boton>
      ) : null}
      {errorPago && <p className="text-sm text-white/85">{errorPago}</p>}
    </div>
  );
}

/* ---------- Además ---------- */

/** Acciones del plan que se resuelven con un abogado (prescripción, revisión): llevan a /mi/[id]/abogado (C38). */
const PIDE_ABOGADO = new Set(["no_pagar_derivar", "revisar_abogado"]);

/** "Armar mi reclamo" (reclamar_exceso): el texto para el SERNAC con la norma y el monto. */
const urlReclamo = (id: string, deudaId: string) => `/mi/${id}/reclamo?deuda=${encodeURIComponent(deudaId)}`;

function FilaAccion({ opcion, id, hecha = false }: { opcion: Opcion; id: string; hecha?: boolean }) {
  const { etiqueta, queHace, tono } = accionDe(opcion.accion);
  // El detalle del backend a veces ya dice lo mismo que queHace: no repetirlo.
  const inicio = queHace.split(" ").slice(0, 4).join(" ").toLowerCase();
  const explica = queHace && !(inicio && opcion.detalle.toLowerCase().includes(inicio)) ? queHace : "";
  const punto = tono === "acento" ? "bg-acento" : TONO[tono].punto;
  return (
    <div className="grid gap-2.5 px-5 py-5 sm:px-6">
      <div className="flex items-start justify-between gap-4">
        <div className="grid min-w-0 gap-1.5">
          {hecha ? (
            <span className="flex items-center gap-2 text-[13px] font-medium text-defendida">
              <IconoCheck className="h-3.5 w-3.5 flex-none" />
              Hecho · acuerdo registrado y 1ª cuota pagada
            </span>
          ) : (
            <span className={`flex items-center gap-2 text-[13px] font-medium ${colorAccion(opcion.accion)}`}>
              <span aria-hidden="true" className={`h-1.5 w-1.5 flex-none rounded-full ${punto}`} />
              {etiqueta}
            </span>
          )}
          <h3 className="text-[16px] leading-snug font-medium tracking-[-0.015em]">{opcion.titulo}</h3>
        </div>
        {cifraOpcion(opcion) > 0 && (
          <p className="grid flex-none justify-items-end gap-1 text-right">
            <span className="font-mono text-[10px] tracking-[0.1em] text-tenue uppercase">{montoARevisar(opcion) ? "A revisar con un abogado" : opcion.accion === "reclamar_exceso" ? "De más" : "Evitas hasta"}</span>
            <span className={`cifra text-[18px] leading-none font-medium tracking-[-0.035em]! ${montoARevisar(opcion) ? "text-prescrita" : "text-defendida"}`}>{clp(cifraOpcion(opcion))}</span>
          </p>
        )}
      </div>
      <details className="group/que [&_summary::-webkit-details-marker]:hidden">
        <summary className="-ml-2 inline-flex h-9 cursor-pointer list-none items-center gap-1 rounded-full px-2 text-sm font-medium text-suave transition-colors duration-150 hover:bg-hundido hover:text-texto">
          Qué significa
          <IconoChevron className="h-3.5 w-3.5 transition-transform duration-150 group-open/que:rotate-90" />
        </summary>
        <div className="grid gap-2.5 border-l border-linea pt-1 pb-1 pl-4 text-sm leading-relaxed">
          {opcion.detalle && <p className="max-w-[60ch] text-suave">{opcion.detalle}</p>}
          {explica && <p className="max-w-[60ch] text-texto">{explica}</p>}
          {opcion.ruta && <p className="max-w-[60ch] text-texto">{opcion.ruta}</p>}
          {opcion.normas.length + (opcion.normas_ruta?.length ?? 0) > 0 && <NormasPorQue normas={[...conFoco(opcion.normas, opcion.reglas), ...(opcion.normas_ruta ?? [])]} />}
        </div>
      </details>
      <AccionDeFila opcion={opcion} id={id} />
    </div>
  );
}

const SUPERIR = "https://www.superir.gob.cl";

/** El botón de cada acción de "Tus otras acciones": que nadie se quede sin saber cómo seguir. */
function AccionDeFila({ opcion, id }: { opcion: Opcion; id: string }) {
  if (PIDE_ABOGADO.has(opcion.accion))
    return (
      <Boton href={`/mi/${id}/abogado`} variante="secundario" direccion="adelante" className="mt-1 w-full sm:w-fit">
        Hablar con un abogado
        <IconoFlechaDerecha className="h-4 w-4" />
      </Boton>
    );
  if (opcion.accion === "reclamar_exceso")
    return (
      <Boton href={urlReclamo(id, opcion.deuda_id)} variante="secundario" direccion="adelante" className="mt-1 w-full sm:w-fit">
        Armar mi reclamo contra {opcion.acreedor}
        <IconoFlechaDerecha className="h-4 w-4" />
      </Boton>
    );
  if (opcion.accion === "repactar")
    return (
      <Boton
        href={`/mi/${id}/repactacion?deuda=${encodeURIComponent(opcion.deuda_id)}&cuota=${opcion.cuota_max_clp ?? 0}`}
        variante="secundario"
        direccion="adelante"
        className="mt-1 w-full sm:w-fit"
      >
        Preparar la propuesta a {opcion.acreedor}
        <IconoFlechaDerecha className="h-4 w-4" />
      </Boton>
    );
  if (opcion.accion === "superir")
    return (
      <div className="mt-1 flex flex-col gap-2 sm:flex-row">
        <Boton href={SUPERIR} externo variante="secundario" className="w-full sm:w-fit">
          Ver la renegociación en la Superir
        </Boton>
        <Boton href={`/mi/${id}/abogado`} variante="texto" direccion="adelante" className="w-full sm:w-fit">
          Que me oriente un abogado
        </Boton>
      </div>
    );
  return null;
}
