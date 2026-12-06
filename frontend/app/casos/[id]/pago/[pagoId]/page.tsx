"use client";

import { useParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState } from "react";
import { IconoCheck, IconoExterno } from "@/components/iconos";
import { Cambio } from "@/components/movimiento";
import { Aviso, Avatar, Boton, CabeceraCaso, Girando, Pagina, PantallaCargando, PantallaError, Tarjeta } from "@/components/ui";
import { api, clp, hora, type Pago } from "@/lib/api";
import { useCaso } from "@/lib/caso";
import { useVolver } from "@/lib/quita";

export default function PagoPage() {
  const { id, pagoId } = useParams<{ id: string; pagoId: string }>();
  const { datos, error, recargar } = useCaso(id);
  const volver = useVolver(id, `/casos/${id}`);
  const [errorPago, setErrorPago] = useState<string | null>(null);
  const [simulando, setSimulando] = useState(false);
  const pago = datos?.pagos.find((p) => p.id === pagoId);
  const simulado = !pago?.payku_tx || pago.payku_tx.startsWith("mock_");

  // C10: en local Payku no puede llamar al webhook, así que se consulta el estado cada 3 s.
  useEffect(() => {
    if (!pago || pago.estado !== "pending" || simulado) return;
    const t = setInterval(async () => {
      try {
        const p = await api<Pago>(`/casos/${id}/pagos/${pagoId}/verificar`, { method: "POST" });
        if (p.estado !== "pending") recargar();
        setErrorPago(null);
      } catch (e) {
        setErrorPago((e as Error).message);
      }
    }, 3000);
    return () => clearInterval(t);
  }, [id, pagoId, pago, simulado, recargar]);

  async function simularConfirmacion() {
    setSimulando(true);
    try {
      await api(`/casos/${id}/pagos/${pagoId}/simular-confirmacion`, { method: "POST" });
      await recargar();
    } catch (e) {
      setErrorPago((e as Error).message);
    } finally {
      setSimulando(false);
    }
  }

  if (error) return <PantallaError mensaje={error} />;
  if (!datos) return <PantallaCargando texto="Cargando el pago…" />;
  if (!pago) return <PantallaError mensaje={`No existe el pago ${pagoId} en este caso.`} />;

  const { caso } = datos;
  const acuerdo = datos.acuerdos.find((a) => a.id === pago.acuerdo_id);
  const deuda = datos.deudas.find((d) => d.id === acuerdo?.deuda_id);
  const bloqueos = datos.eventos.filter((e) => e.tipo === "guardia_bloqueo" && (e.payload as { regla?: string }).regla === "R08");
  const { acreedor_clp, honorarios_estudio_clp, total_clp } = pago.split;
  const pagado = pago.estado === "success";

  return (
    <Pagina>
      <CabeceraCaso nombre={caso.usuario.nombre ?? caso.id} rut={caso.usuario.rut} id={caso.id} plata={caso.plata_defendida_clp} paso={pagado ? 3 : 2} atras={volver} />

      <div className="grid items-start gap-6 lg:grid-cols-[400px_minmax(0,1fr)]">
        <Tarjeta className="grid justify-items-center gap-5 p-6 text-center">
          <div aria-live="polite" className="grid w-full justify-items-center gap-1">
            <Cambio clave={pago.estado} className="flex h-7 items-center">
              {pago.estado === "pending" && (
                <span className="inline-flex items-center gap-2 text-sm font-medium text-alerta">
                  <Girando /> Esperando el pago
                </span>
              )}
              {pagado && (
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-defendida">
                  <IconoCheck className="h-4 w-4" /> Pago confirmado por Payku
                </span>
              )}
              {pago.estado === "failed" && <span className="text-sm font-semibold text-ilegal">Pago rechazado</span>}
            </Cambio>
            <div className={`cifra text-[40px] leading-tight font-semibold ${pagado ? "text-defendida" : ""}`}>{clp(total_clp)}</div>
            <p className="text-sm text-suave">
              {acuerdo && acuerdo.cuotas > 1 ? `Cuota 1 de ${acuerdo.cuotas} · ` : ""}a {deuda?.acreedor ?? "el acreedor"}
            </p>
          </div>

          {pago.url_pago ? (
            <a
              href={pago.url_pago}
              target="_blank"
              rel="noreferrer"
              className={`rounded-3xl bg-fondo p-4 transition-opacity duration-200 ${pagado ? "opacity-25" : ""}`}
              aria-label="Abrir el pago en Payku"
            >
              <QRCodeSVG value={pago.url_pago} size={200} marginSize={1} fgColor="#121826" bgColor="#f2f3f5" />
            </a>
          ) : (
            <div className="grid h-[232px] w-[232px] place-items-center rounded-3xl bg-fondo p-6 text-sm text-suave">Pago simulado: la API corre sin tokens de Payku</div>
          )}

          {pago.estado === "pending" && (
            <div className="grid w-full gap-2">
              {pago.url_pago && (
                <Boton variante="secundario" href={pago.url_pago} externo>
                  Abrir en Payku <IconoExterno className="h-4 w-4" />
                </Boton>
              )}
              {simulado && (
                <Boton variante="secundario" onClick={simularConfirmacion} disabled={simulando}>
                  {simulando && <Girando />}
                  Simular confirmación de Payku
                </Boton>
              )}
            </div>
          )}
          {errorPago && <Aviso tono="alerta" titulo="No pudimos consultar a Payku" motivos={[errorPago]} />}
          <p className="text-xs text-tenue">
            {simulado ? "Simulado" : "Payku sandbox"} · <span className="num">{pago.payku_tx}</span>
          </p>
        </Tarjeta>

        <div className="grid gap-6">
          {pagado && (
            <Tarjeta className="flex flex-wrap items-center justify-between gap-4 bg-defendidabg p-5 sm:p-6">
              <div>
                <h2 className="text-lg font-semibold text-defendida">{deuda?.acreedor ?? "El acreedor"} recibió tu pago</h2>
                <p className="text-sm text-defendida">Confirmado consultando a Payku, no por un mensaje.</p>
              </div>
              <Boton href={`/casos/${id}/cerrado`}>Ver resumen</Boton>
            </Tarjeta>
          )}

          <Tarjeta className="overflow-hidden">
            <h2 className="px-5 pt-5 pb-2 text-lg font-semibold tracking-tight sm:px-6">A dónde va la plata</h2>
            <ul className="divide-y divide-linea">
              <li className="flex items-center gap-4 px-5 py-4 sm:px-6">
                <Avatar texto={deuda?.acreedor ?? "Acreedor"} />
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{deuda?.acreedor}</div>
                  <div className="text-sm text-suave">
                    Acreedor del informe CMF · <span className="num">{deuda?.rut_acreedor}</span>
                  </div>
                </div>
                <span className="cifra font-semibold">{clp(acreedor_clp)}</span>
              </li>
              {honorarios_estudio_clp > 0 && (
                <li className="flex items-center gap-4 px-5 py-4 sm:px-6">
                  <Avatar texto="Estudio demo" tono="defendida" />
                  <div className="flex-1 font-medium">Honorarios del estudio</div>
                  <span className="cifra font-semibold">{clp(honorarios_estudio_clp)}</span>
                </li>
              )}
            </ul>
            <p className="border-t border-linea px-5 py-3 text-sm text-suave sm:px-6">Quita no toca la plata: el pago va directo al acreedor.</p>
          </Tarjeta>

          <Tarjeta className="grid gap-3 p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold tracking-tight">Guardia anti-estafa</h2>
              <span className="num text-xs text-defendida">R08</span>
            </div>
            <ul className="grid gap-2 text-[15px]">
              <li className="flex items-center gap-2.5">
                <IconoCheck className="h-4 w-4 flex-none text-defendida" />
                El RUT de destino es el acreedor del informe CMF
              </li>
              <li className="flex items-center gap-2.5">
                <IconoCheck className="h-4 w-4 flex-none text-defendida" />
                El pago se confirma consultando a Payku
              </li>
            </ul>
            {bloqueos.map((b) => (
              <Aviso key={b.id} titulo={`Bloqueado a las ${hora(b.ts).slice(0, 5)}`}>
                <p className="mt-0.5">
                  Se pidió pagar al RUT <span className="num">{String((b.payload as { beneficiario_rut?: string }).beneficiario_rut)}</span>, que no es el acreedor ni el cobrador del informe
                  CMF. No se generó el cobro.
                </p>
              </Aviso>
            ))}
          </Tarjeta>
        </div>
      </div>
    </Pagina>
  );
}
