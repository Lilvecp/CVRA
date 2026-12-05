"use client";

import { useParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState } from "react";
import { Cambio } from "@/components/movimiento";
import { Aviso, Boton, CabeceraCaso, Encabezado, Girando, Pagina, PantallaCargando, PantallaError, Superficie } from "@/components/ui";
import { api, clp, hora, type Pago } from "@/lib/api";
import { useCaso } from "@/lib/caso";

export default function PagoPage() {
  const { id, pagoId } = useParams<{ id: string; pagoId: string }>();
  const { datos, error, recargar } = useCaso(id);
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

  if (error) return <PantallaError paso={2} mensaje={error} />;
  if (!datos) return <PantallaCargando paso={2} texto="Cargando el pago…" />;
  if (!pago) return <PantallaError paso={2} mensaje={`No existe el pago ${pagoId} en este caso.`} />;

  const { caso } = datos;
  const acuerdo = datos.acuerdos.find((a) => a.id === pago.acuerdo_id);
  const deuda = datos.deudas.find((d) => d.id === acuerdo?.deuda_id);
  const bloqueos = datos.eventos.filter((e) => e.tipo === "guardia_bloqueo" && (e.payload as { regla?: string }).regla === "R08");
  const { acreedor_clp, honorarios_estudio_clp, total_clp } = pago.split;
  const pctAcreedor = total_clp ? (acreedor_clp / total_clp) * 100 : 100;
  const pagado = pago.estado === "success";

  return (
    <>
      <Encabezado paso={pagado ? 3 : 2} />
      <Pagina>
        <CabeceraCaso nombre={caso.usuario.nombre ?? caso.id} rut={caso.usuario.rut} id={caso.id} plata={caso.plata_defendida_clp} />

        {pagado && (
          <Superficie className="flex flex-wrap items-center justify-between gap-4 bg-defendidabg">
            <div>
              <h2 className="text-lg font-semibold text-defendida">El acreedor recibió el pago</h2>
              <p className="text-sm text-defendida">Confirmado consultando a Payku, no por un mensaje.</p>
            </div>
            <Boton href={`/casos/${id}/cerrado`}>Ver caso cerrado</Boton>
          </Superficie>
        )}

        <div className="grid items-start gap-6 lg:grid-cols-[400px_1fr]">
          <Superficie className="grid justify-items-center gap-5 text-center">
            <div aria-live="polite" className="w-full">
              <Cambio clave={pago.estado} className="grid justify-items-center gap-1">
                {pago.estado === "pending" && (
                  <span className="inline-flex items-center gap-2 text-sm font-medium text-alerta">
                    <Girando /> Esperando el pago
                  </span>
                )}
                {pagado && <span className="text-sm font-semibold text-defendida">✓ Pago confirmado por Payku</span>}
                {pago.estado === "failed" && <span className="text-sm font-semibold text-ilegal">Pago rechazado</span>}
              </Cambio>
              <div className={`cifra mt-2 text-4xl font-semibold ${pagado ? "text-defendida" : ""}`}>{clp(total_clp)}</div>
              <p className="mt-1 text-sm text-suave">a {deuda?.acreedor ?? "el acreedor"}</p>
            </div>

            {pago.url_pago ? (
              <a
                href={pago.url_pago}
                target="_blank"
                rel="noreferrer"
                className={`rounded-2xl bg-white p-3 ring-1 ring-linea transition-opacity duration-200 ${pagado ? "opacity-30" : ""}`}
                aria-label="Abrir el pago en Payku"
              >
                <QRCodeSVG value={pago.url_pago} size={208} marginSize={1} fgColor="#0f1b3d" />
              </a>
            ) : (
              <div className="grid h-[232px] w-[232px] place-items-center rounded-2xl bg-fondo p-6 text-sm text-suave">
                Pago simulado: la API corre sin tokens de Payku
              </div>
            )}

            {pago.estado === "pending" && (
              <div className="grid w-full gap-2">
                <p className="text-sm text-suave">El cliente escanea el código o paga desde este equipo.</p>
                {pago.url_pago && (
                  <Boton variante="secundario" href={pago.url_pago} externo>
                    Abrir pago en Payku ↗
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
            <p className="text-xs text-suave">
              {simulado ? "Simulado" : "Payku sandbox"} · <span className="num">{pago.payku_tx}</span>
            </p>
          </Superficie>

          <div className="grid gap-6">
            <Superficie className="grid gap-4">
              <div>
                <h2 className="text-lg font-semibold tracking-tight">A dónde va la plata</h2>
                <p className="text-sm text-suave">Directo al acreedor. Defensor no toca la plata.</p>
              </div>
              <div className="flex h-12 overflow-hidden rounded-xl text-sm font-medium">
                <div className="crece flex min-w-0 items-center gap-2 bg-acento px-4 text-acentotexto" style={{ width: `${pctAcreedor}%` }}>
                  <span className="truncate">{deuda?.acreedor}</span>
                  <span className="cifra ml-auto">{clp(acreedor_clp)}</span>
                </div>
                {honorarios_estudio_clp > 0 && (
                  <div className="cifra flex flex-1 items-center justify-center bg-defendida text-white" title="Honorarios del estudio">
                    {clp(honorarios_estudio_clp)}
                  </div>
                )}
              </div>
              <div className="flex flex-wrap justify-between gap-2 text-sm text-suave">
                <span>
                  RUT <span className="num">{deuda?.rut_acreedor}</span> según informe CMF
                </span>
                <span>{honorarios_estudio_clp > 0 ? "Incluye honorarios del estudio" : "Sin honorarios en este pago"}</span>
              </div>
            </Superficie>

            <Superficie className="grid gap-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-semibold tracking-tight">Guardia anti-estafa</h2>
                <span className="num text-xs text-defendida">R08 ok</span>
              </div>
              <ul className="grid gap-2 text-sm">
                <li className="flex gap-2">
                  <span className="text-defendida" aria-hidden="true">✓</span>El RUT de destino es el acreedor del informe CMF
                </li>
                <li className="flex gap-2">
                  <span className="text-defendida" aria-hidden="true">✓</span>El pago se confirma consultando a Payku
                </li>
              </ul>
              {bloqueos.map((b) => (
                <div key={b.id} className="rounded-2xl bg-ilegalbg p-4 text-sm text-ilegal">
                  <p className="font-semibold">Bloqueado a las {hora(b.ts).slice(0, 5)}</p>
                  <p className="mt-0.5">
                    Se pidió pagar al RUT <span className="num">{String((b.payload as { beneficiario_rut?: string }).beneficiario_rut)}</span>, que no es el
                    acreedor ni el cobrador del informe CMF. No se generó el cobro.
                  </p>
                </div>
              ))}
            </Superficie>
          </div>
        </div>
      </Pagina>
    </>
  );
}
