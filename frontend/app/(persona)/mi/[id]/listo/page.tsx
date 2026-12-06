"use client";

// Cierre de la persona (spec 8.9): acuerdo cerrado, plata protegida y lo que sigue en su plan.
// Solo se muestra con un pago confirmado por Payku; si no, se le devuelve al plan.
// Con más de una cuota: el calendario (D97) y el aviso de ejemplo de la cuota 2 por el canal de alertas (D99).
// Lenguaje de la portada: el cierre abre con el cielo en mosaico (el de la portada, el único WebGL de la
// pantalla) y el titular sobre el azul; abajo, en blanco, lo que pagaste y lo que sigue.
import { useParams } from "next/navigation";
import { useEffect } from "react";
import { Aparecer } from "@/components/movimiento";
import { desglose } from "@/components/diagnostico/piezas";
import { CieloMosaico } from "@/components/landing/mosaico";
import { AlertaEjemplo, fechasCuotas } from "@/components/pago/calendario";
import { LoQueSigue, PlataProtegida } from "@/components/pago/cierre";
import { PantallaPersona, PersonaCargando, PersonaError } from "@/components/quita";
import { TablaDesarrollo, tablaSinInteres } from "@/components/transparencia";
import { Boton } from "@/components/ui";
import { clp, fecha, hora, cobrosDeMas } from "@/lib/api";
import { useCaso, vistaDeuda } from "@/lib/caso";
import { marcarCasoReciente, totalProtegido, usePlan } from "@/lib/quita";

export default function Listo() {
  const { id } = useParams<{ id: string }>();
  const { datos, error } = useCaso(id);
  const { plan, error: errorPlan } = usePlan(id);
  const alPlan = `/mi/${id}/plan`;

  useEffect(() => marcarCasoReciente(id), [id]);

  if (error) return <PersonaError mensaje={error} accion={{ href: alPlan, texto: "Volver a mi plan" }} />;
  if (!datos) return <PersonaCargando texto="Cargando cómo quedaste…" forma="pago" paso={4} />;

  const pago = [...datos.pagos].reverse().find((p) => p.estado === "success");
  if (!pago)
    return (
      <PersonaError
        titulo="Todavía no hay un pago confirmado"
        mensaje="Cuando pagues la primera cuota de tu acuerdo, aquí vas a ver cómo quedaste."
        accion={{ href: alPlan, texto: "Volver a mi plan" }}
      />
    );

  const acuerdo = datos.acuerdos.find((a) => a.id === pago.acuerdo_id);
  const deuda = datos.deudas.find((d) => d.id === acuerdo?.deuda_id);
  const acreedor = deuda?.acreedor ?? "tu acreedor";
  const cuotas = acuerdo?.cuotas ?? 1;
  const cuota = acuerdo ? Math.ceil(acuerdo.monto_clp / Math.max(cuotas, 1)) : pago.split.acreedor_clp;

  // Lo que este acuerdo bajó respecto de lo que cobraban (capital más gastos), si bajó algo.
  const antes = deuda ? vistaDeuda(deuda, datos.hallazgos).antes : 0;
  const extra = acuerdo && antes > acuerdo.monto_clp ? antes - acuerdo.monto_clp : 0;

  // Firma al pie: el registro del acuerdo o, si no está, la confirmación del pago.
  const evento =
    datos.eventos.find((e) => e.tipo === "acuerdo_registrado" && (e.payload as { id?: string }).id === acuerdo?.id) ??
    [...datos.eventos].reverse().find((e) => e.tipo === "pago_confirmado");
  const registro = evento ? `Registrado el ${fecha(evento.ts)} a las ${hora(evento.ts).slice(0, 5)}, revisado con la ley.` : null;
  // Calendario: los pagos confirmados de este acuerdo y, como cuota 1, el día de ese mismo registro.
  const pagadas = datos.pagos.filter((p) => p.acuerdo_id === pago.acuerdo_id && p.estado === "success").length;
  const yaPagadas = Math.max(1, pagadas); // esta pantalla llega con el pago confirmado
  const proxima = yaPagadas + 1;

  // Calendario: la 1ª cuota es la del pago confirmado; las demás, el mismo día de cada mes siguiente.
  const confirmado = [...datos.eventos].reverse().find((e) => e.tipo === "pago_confirmado" && (e.payload as { pago_id?: string }).pago_id === pago.id);
  const fechas = fechasCuotas(confirmado?.ts ?? new Date().toISOString(), cuotas);

  // Lo que sigue: el resto del plan, sin la repactación que se acaba de cerrar.
  const siguientes = (plan?.opciones ?? []).filter((o) => !(o.deuda_id === deuda?.id && o.accion === "repactar")).slice(0, 4);

  return (
    <PantallaPersona paso={4} ancho="completo">
      <Aparecer>
        <section aria-labelledby="listo-titulo" className="overflow-hidden rounded-xl bg-panel shadow-panel">
          {/* Cielo de la portada en mosaico, con un velo apenas más oscuro arriba para leer el titular. */}
          {/* El encuadre va arriba (cielo) y las nubes asoman abajo: el titular nunca queda sobre ellas. */}
          <div className="relative isolate flex min-h-[220px] flex-col gap-4 overflow-hidden bg-[#6f8fae] p-6 sm:min-h-[240px] sm:p-9">
            <div aria-hidden="true" className="absolute inset-0 -z-20">
              <CieloMosaico tono="color" celda={4} posicion={[0.5, 0]} zoom={1} zoomMovil={1.15} />
            </div>
            <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgba(38,58,82,0.42)_0%,rgba(38,58,82,0.16)_45%,transparent_72%)]" />
            <p className="inline-flex w-fit items-center gap-2 rounded-[5px] bg-white/10 px-2.5 py-1 font-mono text-[10.5px] tracking-[0.1em] text-white uppercase ring-1 ring-white/30 backdrop-blur-md">
              <span className="h-1.5 w-1.5 rounded-full bg-luzverde" aria-hidden="true" />
              {cuotas > 1 ? `Cuota 1 de ${cuotas} pagada` : "Pagado"}
            </p>
            <h1
              id="listo-titulo"
              className="max-w-[15ch] text-[2rem] leading-[1.04] lg:max-w-[24ch] font-medium tracking-[-0.045em] text-balance text-white [text-shadow:0_1px_24px_rgba(30,45,70,0.22)] sm:text-[2.75rem] xl:text-[3.25rem]"
            >
              Acuerdo cerrado con {acreedor}.
            </h1>
          </div>
          <p className="border-t border-linea px-6 py-4 text-[16px] leading-relaxed text-texto sm:px-9">
            {cuotas > 1 ? (
              <>
                Pagaste la cuota 1 de {cuotas}. Las siguientes son de <span className="cifra font-medium text-acento">{clp(cuota)}</span> al mes.
              </>
            ) : (
              <>Pagaste el total acordado. No te queda nada por pagar en este acuerdo.</>
            )}
          </p>
        </section>
      </Aparecer>

      {/* Desde lg, dos columnas bajo el cielo: a la izquierda la plata protegida y lo que sigue; a la derecha el
          calendario y el aviso de la próxima cuota. En celular, una columna. */}
      <div className="mt-4 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6">
        <div className="grid min-w-0 content-start gap-5">
          <Aparecer retraso={0.12}>
            {/* Con el plan, la misma cifra y desglose del semáforo; sin él, lo que calculó el motor del caso. */}
            <PlataProtegida valor={plan ? totalProtegido(plan) : cobrosDeMas(datos.caso)} extraClp={extra} registro={registro} detalle={plan ? desglose(plan) : null} />
          </Aparecer>

          <Aparecer retraso={0.2}>
            <LoQueSigue opciones={siguientes} href={alPlan} cargando={!plan && !errorPlan} />
          </Aparecer>
        </div>
        <div className="grid min-w-0 content-start gap-5">
          {acuerdo && cuotas > 1 && (
            <Aparecer retraso={0.08} className="grid gap-4">
              {/* D97: el calendario del acuerdo, con las cuotas ya pagadas (de los pagos reales) y lo que queda. */}
              <section aria-labelledby="calendario" className="grid gap-3 rounded-xl bg-panel p-5 shadow-panel sm:p-7">
                <h2 id="calendario" className="subtitulo">
                  Tu calendario de pagos
                </h2>
                <TablaDesarrollo
                  filas={tablaSinInteres(acuerdo.monto_clp, cuotas, evento?.ts ?? null)}
                  pagadas={yaPagadas}
                  resumen="Ver las cuotas, con fecha y lo que te queda"
                />
              </section>
              {/* D99: el aviso de la próxima cuota, por el canal que eligió en la suscripción (D96), con el RUT (R08). */}
              {proxima <= cuotas && (
                <AlertaEjemplo
                  casoId={id}
                  nombre={datos.caso.usuario.nombre}
                  acreedor={acreedor}
                  rut={deuda?.rut_acreedor ?? ""}
                  cuota={cuota}
                  numero={proxima}
                  total={cuotas}
                  fecha={fechas[proxima - 1]}
                  canalSuscripcion={datos.caso.suscripcion?.canal_alertas}
                  whatsapp={datos.caso.suscripcion?.whatsapp_alertas ?? null}
                />
              )}
            </Aparecer>
          )}
        </div>
      </div>

      <Aparecer retraso={0.26} className="mt-2 flex flex-col gap-3 sm:flex-row">
        <Boton tamano="lg" href={alPlan} direccion="atras" className="w-full sm:w-fit">
          Volver a mi plan
        </Boton>
        <Boton variante="secundario" tamano="lg" href="/revisar" direccion="adelante" className="w-full sm:w-fit">
          Revisar un mensaje
        </Boton>
      </Aparecer>
    </PantallaPersona>
  );
}
