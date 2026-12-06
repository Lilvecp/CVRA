"use client";

// Etapa 1 (spec 8.6): la propuesta de repactación revisada con la ley, el mensaje listo para enviar y
// un solo camino siguiente: que Quita llame. Si el acreedor ya aceptó, acuerdo + cobro de la 1ª cuota.
// D97: lo que se paga de verdad (costo total, CAE, tabla de desarrollo) y la contraoferta del acreedor revisada.
import { useParams, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { YaAcepto } from "@/components/acuerdo/aceptado";
import { EnviarPropuesta, MensajePropuesta, MontoPropuesta } from "@/components/acuerdo/propuesta";
import { Contraoferta, FichaPropuesta } from "@/components/transparencia";
import { Antetitulo, PantallaPersona, PersonaCargando, PersonaError } from "@/components/quita";
import { api, ErrorApi, mensajeHumano, type CasoCompleto } from "@/lib/api";
import type { Propuesta } from "@/lib/quita";

export default function Repactacion() {
  const { id } = useParams<{ id: string }>();
  const busqueda = useSearchParams();
  const deudaId = busqueda.get("deuda") ?? "";
  const cuotaMax = Number(busqueda.get("cuota") ?? 0) || 0;
  const [propuesta, setPropuesta] = useState<Propuesta | null>(null);
  const [acreedor, setAcreedor] = useState<{ nombre: string; rut: string } | null>(null);
  const [fallo, setFallo] = useState<unknown>(null);
  const pedida = useRef(false);
  const plan = `/mi/${id}/plan`;

  useEffect(() => {
    if (pedida.current || !deudaId) return;
    pedida.current = true; // una sola propuesta por visita (React monta dos veces en desarrollo)
    const clave = `quita:${id}:propuesta:${deudaId}`;
    (async () => {
      try {
        const completo = await api<CasoCompleto>(`/casos/${id}/completo`);
        const deuda = completo.deudas.find((d) => d.id === deudaId);
        if (deuda) setAcreedor({ nombre: deuda.acreedor, rut: deuda.rut_acreedor });
        const guardada = sessionStorage.getItem(clave);
        if (guardada) return setPropuesta(JSON.parse(guardada) as Propuesta);
        const p = await api<Propuesta>(`/casos/${id}/propuesta-repactacion`, { method: "POST", body: { deuda_id: deudaId, cuota_max_clp: cuotaMax } });
        sessionStorage.setItem(clave, JSON.stringify(p));
        setPropuesta(p);
      } catch (e) {
        setFallo(e);
      }
    })();
  }, [id, deudaId, cuotaMax]);

  if (!deudaId)
    return (
      <PersonaError
        titulo="Elige la deuda a repactar desde tu plan"
        mensaje="Tu plan muestra qué deuda conviene repactar primero y con qué cuota."
        accion={{ href: plan, texto: "Volver a mi plan" }}
      />
    );

  if (fallo) {
    if (fallo instanceof ErrorApi && fallo.status === 409)
      return <PersonaError titulo="Esta deuda no se puede repactar ahora" mensaje="Vuelve a tu plan para ver otras opciones." accion={{ href: plan, texto: "Volver a mi plan" }} />;
    const { titulo, motivos } = mensajeHumano(fallo, "propuesta");
    return <PersonaError titulo={titulo} mensaje={motivos.join(" ")} accion={{ href: plan, texto: "Volver a mi plan" }} />;
  }

  if (!propuesta) return <PersonaCargando texto="Redactando tu propuesta y revisándola con la ley…" forma="propuesta" paso={2} />;

  const { monto_clp, cuotas, cuota_clp } = propuesta.propuesta;
  const nombre = acreedor?.nombre ?? "tu acreedor";
  const llamada = `/mi/${id}/llamada?deuda=${encodeURIComponent(deudaId)}&cuota=${cuotaMax}`;

  return (
    <PantallaPersona paso={2} atras={plan} ancho="completo" className="gap-6">
      {/* Dos columnas desde lg: a la izquierda qué se propone y cuánto cuesta de verdad; a la derecha cómo se envía,
          con el botón a la vista sin bajar (MacBook de 13" en adelante). En celular, una columna en el mismo orden. */}
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-10 xl:gap-14">
        <div className="grid min-w-0 content-start gap-8">
          <div className="grid gap-5">
            <div className="grid gap-3">
              <Antetitulo>Propuesta de repactación</Antetitulo>
              <h1 className="titular max-w-[22ch]">Tu propuesta a {nombre}</h1>
            </div>
            <MontoPropuesta monto={monto_clp} cuotas={cuotas} cuota={cuota_clp} cuotaMax={cuotaMax || undefined} />
          </div>

          <FichaPropuesta monto={monto_clp} cuotas={cuotas} />

          <Contraoferta casoId={id} deudaId={deudaId} acreedor={nombre} propuesta={{ cuotas, cuota_clp: cuota_clp }} />
        </div>

        <div className="grid min-w-0 content-start gap-5 lg:pt-2">
          <div className="grid gap-7 rounded-2xl bg-panel p-5 shadow-panel sm:p-7">
            <EnviarPropuesta llamada={llamada} acreedor={nombre} texto={propuesta.texto_corto} />
            <div className="border-t border-linea pt-6">
              <MensajePropuesta texto={propuesta.texto_corto} documento={`/api/backend/casos/${id}/documentos/${propuesta.id}`} />
            </div>
          </div>

          <YaAcepto casoId={id} deudaId={deudaId} acreedor={acreedor} propuesta={{ monto_clp, cuotas }} />
        </div>
      </div>
    </PantallaPersona>
  );
}
