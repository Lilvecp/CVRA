"use client";

// Cierre de la persona (spec 8.9): acuerdo cerrado, plata protegida y lo que sigue en su plan.
// Solo se muestra con un pago confirmado por Payku; si no, se le devuelve al plan.
import { useParams } from "next/navigation";
import { useEffect } from "react";
import { Aparecer } from "@/components/movimiento";
import { desglose } from "@/components/diagnostico/piezas";
import { LoQueSigue, PlataProtegida } from "@/components/pago/cierre";
import { PantallaPersona, PersonaCargando, PersonaError } from "@/components/quita";
import { PanelSenal } from "@/components/senal";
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

  // Lo que sigue: el resto del plan, sin la repactación que se acaba de cerrar.
  const siguientes = (plan?.opciones ?? []).filter((o) => !(o.deuda_id === deuda?.id && o.accion === "repactar")).slice(0, 4);

  return (
    <PantallaPersona paso={4}>
      <Aparecer>
        <PanelSenal tono="verde" className="grid gap-3 p-7 sm:p-9">
          <h1 className="titular text-white">Acuerdo cerrado con {acreedor}.</h1>
          <p className="max-w-[46ch] text-white/90">
            {cuotas > 1 ? (
              <>
                Pagaste la cuota 1 de {cuotas}. Las siguientes son de <span className="cifra font-semibold text-white">{clp(cuota)}</span> al mes.
              </>
            ) : (
              <>Pagaste el total acordado. No te queda nada por pagar en este acuerdo.</>
            )}
          </p>
        </PanelSenal>
      </Aparecer>

      <Aparecer retraso={0.12} className="mt-4">
        {/* Con el plan, la misma cifra y desglose del semáforo; sin él, lo que calculó el motor del caso. */}
        <PlataProtegida valor={plan ? totalProtegido(plan) : cobrosDeMas(datos.caso)} extraClp={extra} registro={registro} detalle={plan ? desglose(plan) : null} />
      </Aparecer>

      <Aparecer retraso={0.2} className="mt-4">
        <LoQueSigue opciones={siguientes} href={alPlan} cargando={!plan && !errorPlan} />
      </Aparecer>

      <Aparecer retraso={0.26} className="mt-4 flex flex-col gap-3 sm:flex-row">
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
