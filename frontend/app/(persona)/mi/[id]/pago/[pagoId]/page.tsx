"use client";

// Pago de la primera cuota, visto por la persona (spec 8.8). Misma lógica que el pago del estudio:
// se consulta a Payku cada 3 s mientras está pendiente (si no es simulado) y el pago simulado se
// confirma con simular-confirmacion. El pago siempre va al RUT del acreedor del informe CMF.
// Lenguaje de la portada, tranquilo y de confianza: el monto en grande, a dónde va la plata en una
// tabla con filetes y la acción en una tarjeta lavada de azul (el panel destacado de la pantalla).
// Con el pago confirmado, la misma forma de "resultado" que el acuerdo de la llamada.
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { IconoExterno, IconoFlechaDerecha } from "@/components/iconos";
import { Aparecer, Cambio } from "@/components/movimiento";
import { AvisoSandbox, DestinoPago, PagoSeguro, QrPayku, ResumenAcuerdo, SelloCheck } from "@/components/pago/piezas";
import { PantallaPersona, PersonaCargando, PersonaError } from "@/components/quita";
import { Aviso, Boton, Cifra, Girando } from "@/components/ui";
import { api, clp, hora, mensajeHumano, type BloqueoR08, type Pago } from "@/lib/api";
import { AtajoDemo } from "@/components/pago/atajo-demo";
import { PideAyuda } from "@/components/pago/familiar";
import { useCaso } from "@/lib/caso";
import { marcarCasoReciente } from "@/lib/quita";

/** Grilla fina de 22 px (la del panel del semáforo en la portada), en el azul de Quita. */
const GRILLA =
  "bg-[linear-gradient(rgb(1_72_246/0.07)_1px,transparent_1px),linear-gradient(90deg,rgb(1_72_246/0.07)_1px,transparent_1px)] [background-size:22px_22px] [background-position:-1px_-1px]";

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
  // Solo los bloqueos R08 de este pago: desde D93 el evento dice de qué acuerdo/deuda era el intento y a quién sí
  // se paga. Un evento sin esos campos (anterior a D93) se sigue mostrando, como antes.
  const bloqueos = datos.eventos
    .filter((e) => e.tipo === "guardia_bloqueo" && (e.payload as BloqueoR08).regla === "R08")
    .filter((e) => {
      const p = e.payload as BloqueoR08;
      // Un mensaje capturado que pedía pagar a otra cuenta no es un intento de este pago: se ve en alertas, no aquí.
      if (p.fuente === "captura") return false;
      if (p.acuerdo_id) return p.acuerdo_id === pago.acuerdo_id;
      if (p.deuda_id) return p.deuda_id === acuerdo?.deuda_id;
      return true;
    })
    .map((e) => {
      const p = e.payload as BloqueoR08;
      return { hora: hora(e.ts).slice(0, 5), acreedor: typeof p.acreedor === "string" && p.acreedor.trim() ? p.acreedor.trim() : null };
    });
  const { acreedor_clp, honorarios_estudio_clp, total_clp } = pago.split;
  const cuotas = acuerdo?.cuotas ?? 1;
  const propuesta = deuda && acuerdo ? `/mi/${id}/repactacion?deuda=${deuda.id}&cuota=${Math.ceil(acuerdo.monto_clp / Math.max(cuotas, 1))}` : `/mi/${id}/plan`;
  const errorPago = fallo ? mensajeHumano(fallo, "pago") : null;

  return (
    <PantallaPersona paso={3} ancho="completo" className="gap-6">
      {/* Dos columnas desde lg: a la izquierda cuánto y a quién se paga; a la derecha la acción de pagar y el
          acuerdo. En un MacBook de 13" todo queda a la vista sin bajar. En celular, una columna. */}
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-10 xl:gap-14">
        <div className="grid min-w-0 content-start gap-7">
          <div aria-live="polite">
            <Cambio clave={pago.estado}>
              {pago.estado === "success" ? (
                <section aria-labelledby="pago-titulo" className="overflow-hidden rounded-xl bg-panel shadow-panel">
                  <div className="flex items-center justify-between gap-3 border-b border-linea px-5 py-2.5 sm:px-7">
                    <p className="rotulo flex items-center gap-2 !text-defendida">
                      <span className="h-1.5 w-1.5 rounded-full bg-defendida" aria-hidden="true" />
                      {pago.confirmado_en_demo || simulado ? "Pago simulado" : "Pago confirmado"}
                    </p>
                    <span className="rotulo">{cuotas > 1 ? `Cuota 1 de ${cuotas}` : "Pago único"}</span>
                  </div>
                  <div className="grid gap-5 bg-acentosuave/45 p-6 sm:p-8">
                    <SelloCheck />
                    <div className="grid gap-2">
                      <h1 id="pago-titulo" className="titular">
                        {pago.confirmado_en_demo || simulado ? "Pago registrado en la demo" : "Payku confirmó tu pago"}
                      </h1>
                      <p className="max-w-[52ch] text-[15px] leading-relaxed text-suave">
                        <span className="cifra font-medium text-texto">{clp(total_clp)}</span>
                        {cuotas > 1 ? `, cuota 1 de ${cuotas}. ` : ". "}
                        {pago.confirmado_en_demo || simulado ? "Pago simulado en la demo: no se movió plata." : "Confirmado consultando a Payku."}
                      </p>
                    </div>
                    <Boton tamano="lg" href={`/mi/${id}/listo`} direccion="adelante" className="w-full sm:w-fit">
                      Ver cómo quedaste
                      <IconoFlechaDerecha className="h-5 w-5" />
                    </Boton>
                  </div>
                </section>
              ) : (
                <div className="grid gap-4">
                  <p className="rotulo flex items-center gap-2">
                    <span className={`h-1.5 w-1.5 rounded-full ${pago.estado === "failed" ? "bg-alerta" : "bg-acento"}`} aria-hidden="true" />
                    RUT del acreedor verificado
                  </p>
                  <h1 className="titular">Paga tu primera cuota</h1>
                  <div className="grid gap-2">
                    <Cifra valor={total_clp} className="cifra-hero block" />
                    <p className="text-[15px] text-suave">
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
          <Aparecer retraso={0.08}>
            <DestinoPago acreedor={acreedor} rut={deuda?.rut_acreedor ?? null} acreedorClp={acreedor_clp} otrosCargosClp={honorarios_estudio_clp} bloqueos={bloqueos} />
          </Aparecer>
        </div>

        <div className="grid min-w-0 content-start gap-5 lg:pt-2">
          {pago.estado === "pending" && (
            <Aparecer retraso={0.14} className="grid gap-4">
              {pago.url_pago ? (
                <>
                  {/* La acción: tarjeta lavada de azul con el botón de Payku y, en escritorio, el QR. El QR va
                      al lado solo si la columna mide 33 rem o más (container query: con el menú y el lateral,
                      a 1024 px quedan ~328 px); más angosta, va debajo del texto, nunca encima. */}
                  <div className="@container">
                    <section
                      aria-label="Pagar"
                      className="relative isolate grid gap-6 overflow-clip rounded-xl bg-acentosuave/45 p-5 shadow-panel sm:p-7 lg:@min-[33rem]:grid-cols-[minmax(0,1fr)_auto] lg:@min-[33rem]:items-center"
                    >
                      <div aria-hidden="true" className={`pointer-events-none absolute inset-0 -z-10 ${GRILLA} [mask-image:linear-gradient(90deg,transparent_35%,#000)]`} />
                      <div className="grid min-w-0 justify-items-start gap-3.5">
                        <Boton tamano="lg" href={pago.url_pago} externo className="!h-auto min-h-14 w-full max-w-full py-3 text-center !whitespace-normal text-balance sm:w-fit @max-[33rem]:!px-5">
                          Pagar {clp(total_clp)} con Payku
                          <IconoExterno className="h-[18px] w-[18px] flex-none" />
                        </Boton>
                        <PagoSeguro />
                        <AvisoSandbox />
                        <p role="status" className="flex items-center gap-2 text-sm text-suave">
                          <Girando className="h-3.5 w-3.5 flex-none text-acento" />
                          Esperando la confirmación de Payku…
                        </p>
                      </div>
                      <div className="hidden lg:block">
                        <QrPayku url={pago.url_pago} />
                      </div>
                    </section>
                  </div>
                  <AtajoDemo ruta={`/casos/${id}/pagos/${pagoId}/simular-confirmacion`} texto="Simular el pago" onListo={recargar} />
                  {/* Con R08 el link ya va al RUT del acreedor del informe: lo puede pagar otra persona (C-8). */}
                  <PideAyuda url={pago.url_pago} acreedor={acreedor} rut={deuda?.rut_acreedor ?? null} montoClp={total_clp} />
                </>
              ) : (
                <section aria-label="Pagar" className="grid justify-items-start gap-3.5 rounded-xl bg-acentosuave/45 p-5 shadow-panel sm:p-7">
                  <p className="flex items-start gap-2 text-[13px] leading-snug font-medium text-alerta">
                    <span className="mt-[5px] h-1.5 w-1.5 flex-none rounded-full bg-alerta" aria-hidden="true" />
                    Pago simulado: en esta demo no se mueve plata real.
                  </p>
                  <Boton tamano="lg" onClick={confirmarPrueba} cargando={confirmando} className="w-full sm:w-fit">
                    Confirmar pago de prueba
                  </Boton>
                  <PagoSeguro />
                </section>
              )}
            </Aparecer>
          )}
          {acuerdo && deuda && <ResumenAcuerdo acreedor={deuda.acreedor} montoClp={acuerdo.monto_clp} cuotas={cuotas} />}
          {errorPago && <Aviso tono="alerta" titulo={errorPago.titulo} motivos={errorPago.motivos} />}
        </div>
      </div>
    </PantallaPersona>
  );
}
