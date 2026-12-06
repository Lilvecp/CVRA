"use client";

// Pago de la primera cuota, visto por la persona (spec 8.8). Misma lógica que el pago del estudio:
// se consulta a Payku cada 3 s mientras está pendiente (si no es simulado) y el pago simulado se
// confirma con simular-confirmacion. El pago siempre va al RUT del acreedor del informe CMF.
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { IconoExterno, IconoFlechaDerecha } from "@/components/iconos";
import { Aparecer, Cambio } from "@/components/movimiento";
import { AvisoSandbox, DestinoPago, PagoSeguro, QrPayku, ResumenAcuerdo, SelloCheck } from "@/components/pago/piezas";
import { PantallaPersona, PersonaCargando, PersonaError } from "@/components/quita";
import { PanelSenal } from "@/components/senal";
import { Aviso, Boton, Chip, Cifra, Girando } from "@/components/ui";
import { api, clp, hora, mensajeHumano, type Pago } from "@/lib/api";
import { AtajoDemo } from "@/components/pago/atajo-demo";
import { PideAyuda } from "@/components/pago/familiar";
import { useCaso } from "@/lib/caso";
import { marcarCasoReciente } from "@/lib/quita";

export default function PagoPersona() {
  const { id, pagoId } = useParams<{ id: string; pagoId: string }>();
  const { datos, error, recargar } = useCaso(id);
  const [fallo, setFallo] = useState<unknown>(null);
  const [confirmando, setConfirmando] = useState(false);
  const pago = datos?.pagos.find((p) => p.id === pagoId);
  const simulado = !pago?.payku_tx || pago.payku_tx.startsWith("mock_");

  useEffect(() => marcarCasoReciente(id), [id]);

  // En local Payku no puede llamar al webhook: se consulta el estado cada 3 s.
  useEffect(() => {
    if (!pago || pago.estado !== "pending" || simulado) return;
    const t = setInterval(async () => {
      try {
        const p = await api<Pago>(`/casos/${id}/pagos/${pagoId}/verificar`, { method: "POST" });
        if (p.estado !== "pending") recargar();
        setFallo(null);
      } catch (e) {
        setFallo(e);
      }
    }, 3000);
    return () => clearInterval(t);
  }, [id, pagoId, pago, simulado, recargar]);

  async function confirmarPrueba() {
    setConfirmando(true);
    setFallo(null);
    try {
      await api(`/casos/${id}/pagos/${pagoId}/simular-confirmacion`, { method: "POST" });
      await recargar();
    } catch (e) {
      setFallo(e);
    } finally {
      setConfirmando(false);
    }
  }

  if (error) return <PersonaError mensaje={error} accion={{ href: `/mi/${id}/plan`, texto: "Volver a mi plan" }} />;
  if (!datos) return <PersonaCargando texto="Preparando tu pago…" forma="pago" paso={3} />;
  if (!pago)
    return (
      <PersonaError
        titulo="No encontramos este pago"
        mensaje="Puede que el enlace esté incompleto. Vuelve a tu plan para seguir."
        accion={{ href: `/mi/${id}/plan`, texto: "Volver a mi plan" }}
      />
    );

  const acuerdo = datos.acuerdos.find((a) => a.id === pago.acuerdo_id);
  const deuda = datos.deudas.find((d) => d.id === acuerdo?.deuda_id);
  const acreedor = deuda?.acreedor ?? "el acreedor";
  const bloqueos = datos.eventos
    .filter((e) => e.tipo === "guardia_bloqueo" && (e.payload as { regla?: string }).regla === "R08")
    .map((e) => hora(e.ts).slice(0, 5));
  const { acreedor_clp, honorarios_estudio_clp, total_clp } = pago.split;
  const cuotas = acuerdo?.cuotas ?? 1;
  const propuesta = deuda && acuerdo ? `/mi/${id}/repactacion?deuda=${deuda.id}&cuota=${Math.ceil(acuerdo.monto_clp / Math.max(cuotas, 1))}` : `/mi/${id}/plan`;
  const errorPago = fallo ? mensajeHumano(fallo, "pago") : null;

  return (
    <PantallaPersona paso={3} lateral={acuerdo && deuda ? <ResumenAcuerdo acreedor={deuda.acreedor} montoClp={acuerdo.monto_clp} cuotas={cuotas} /> : undefined}>
      <div aria-live="polite">
        <Cambio clave={pago.estado}>
          {pago.estado === "success" ? (
            <PanelSenal tono="verde" className="grid gap-5 p-7 sm:p-9">
              <SelloCheck />
              <div className="grid gap-2">
                <h1 className="titular text-white">{deuda?.acreedor ?? "El acreedor"} recibió tu pago</h1>
                <p className="text-white/85">
                  <span className="cifra font-semibold text-white">{clp(total_clp)}</span>
                  {cuotas > 1 ? `, cuota 1 de ${cuotas}. ` : ". "}
                  {pago.confirmado_en_demo || simulado ? "Pago simulado en la demo: no se movió plata." : "Confirmado consultando a Payku."}
                </p>
              </div>
              <Boton variante="invertido" tamano="lg" href={`/mi/${id}/listo`} direccion="adelante" className="w-full sm:w-fit">
                Ver cómo quedaste
                <IconoFlechaDerecha className="h-5 w-5" />
              </Boton>
            </PanelSenal>
          ) : (
            <div className="grid gap-4">
              <h1 className="titular">Paga tu primera cuota</h1>
              <div className="grid gap-2">
                <Cifra valor={total_clp} className="cifra-hero block" />
                <p className="text-suave">
                  {cuotas > 1 ? `Cuota 1 de ${cuotas} a ` : "Pago único a "}
                  <span className="font-medium text-texto">{acreedor}</span>
                </p>
              </div>
            </div>
          )}
        </Cambio>
      </div>

      {pago.estado === "failed" && (
        <Aparecer className="grid justify-items-start gap-3">
          <Aviso tono="alerta" titulo="El pago no se completó" motivos={["No se te cobró nada."]} />
          <Boton variante="secundario" href={propuesta} direccion="atras">
            Volver a mi propuesta
          </Boton>
        </Aparecer>
      )}

      <Aparecer retraso={0.08} className="mt-4">
        <DestinoPago acreedor={acreedor} rut={deuda?.rut_acreedor ?? null} acreedorClp={acreedor_clp} otrosCargosClp={honorarios_estudio_clp} bloqueos={bloqueos} />
      </Aparecer>

      {pago.estado === "pending" && (
        <Aparecer retraso={0.14} className="mt-4 grid gap-4">
          {pago.url_pago ? (
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
              <div className="grid justify-items-start gap-3">
                <Boton tamano="lg" href={pago.url_pago} externo className="w-full sm:w-fit">
                  Pagar {clp(total_clp)} con Payku
                  <IconoExterno className="h-[18px] w-[18px]" />
                </Boton>
                <PagoSeguro />
                <AvisoSandbox />
                <p role="status" className="flex items-center gap-2 text-sm text-suave">
                  <Girando className="h-3.5 w-3.5" />
                  Esperando la confirmación de Payku…
                </p>
                <AtajoDemo ruta={`/casos/${id}/pagos/${pagoId}/simular-confirmacion`} texto="Simular el pago" onListo={recargar} />
              </div>
              <div className="hidden lg:block">
                <QrPayku url={pago.url_pago} />
              </div>
              {/* Con R08 el link ya va al RUT del acreedor del informe: lo puede pagar otra persona (C-8). */}
              <div className="lg:col-span-2">
                <PideAyuda url={pago.url_pago} acreedor={acreedor} rut={deuda?.rut_acreedor ?? null} montoClp={total_clp} />
              </div>
            </div>
          ) : (
            <div className="grid justify-items-start gap-3">
              <Chip tono="alerta" className="!whitespace-normal py-1">
                Pago simulado: en esta demo no se mueve plata real.
              </Chip>
              <Boton tamano="lg" onClick={confirmarPrueba} cargando={confirmando} className="w-full sm:w-fit">
                Confirmar pago de prueba
              </Boton>
              <PagoSeguro />
            </div>
          )}
        </Aparecer>
      )}

      {errorPago && <Aviso tono="alerta" titulo={errorPago.titulo} motivos={errorPago.motivos} />}
    </PantallaPersona>
  );
}
