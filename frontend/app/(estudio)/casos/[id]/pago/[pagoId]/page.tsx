"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState } from "react";
import { Historial } from "@/components/estudio/historial";
import { Regla } from "@/components/estudio/reglas";
import { IconoCheck, IconoExterno, IconoFlechaDerecha } from "@/components/iconos";
import { Cambio, Transicion } from "@/components/movimiento";
import { AvisoSandbox } from "@/components/pago/piezas";
import { PanelSenal } from "@/components/senal";
import { Aviso, Avatar, Boton, CabeceraCaso, Girando, Pagina, PantallaCargando, PantallaError, Tarjeta, TituloSeccion } from "@/components/ui";
import { api, clp, hora, mensajeHumano, type Pago, cobrosDeMas, prescritoDe } from "@/lib/api";
import { useCaso } from "@/lib/caso";

export default function PagoPage() {
  const { id, pagoId } = useParams<{ id: string; pagoId: string }>();
  const { datos, error, recargar } = useCaso(id);
  const [errorPago, setErrorPago] = useState<unknown>(null);
  const [simulando, setSimulando] = useState(false);
  const pago = datos?.pagos.find((p) => p.id === pagoId);
  const simulado = !pago?.payku_tx || pago.payku_tx.startsWith("mock_") || !!pago?.confirmado_en_demo;

  // En local Payku no puede llamar al webhook, así que se consulta el estado cada 3 s.
  useEffect(() => {
    if (!pago || pago.estado !== "pending" || simulado) return;
    const t = setInterval(async () => {
      try {
        const p = await api<Pago>(`/casos/${id}/pagos/${pagoId}/verificar`, { method: "POST" });
        if (p.estado !== "pending") recargar();
        setErrorPago(null);
      } catch (e) {
        setErrorPago(e);
      }
    }, 3000);
    return () => clearInterval(t);
  }, [id, pagoId, pago, simulado, recargar]);

  async function simularConfirmacion() {
    setSimulando(true);
    try {
      await api(`/casos/${id}/pagos/${pagoId}/simular-confirmacion`, { method: "POST" });
      await recargar();
      setErrorPago(null);
    } catch (e) {
      setErrorPago(e);
    } finally {
      setSimulando(false);
    }
  }

  if (error) return <PantallaError mensaje={error} accion={{ href: `/casos/${id}`, texto: "Volver al caso" }} />;
  if (!datos) return <PantallaCargando texto="Cargando el pago…" />;
  if (!pago) return <PantallaError mensaje="Este pago no existe en el caso." accion={{ href: `/casos/${id}`, texto: "Volver al caso" }} />;

  const { caso } = datos;
  const acuerdo = datos.acuerdos.find((a) => a.id === pago.acuerdo_id);
  const deuda = datos.deudas.find((d) => d.id === acuerdo?.deuda_id);
  const bloqueos = datos.eventos.filter((e) => e.tipo === "guardia_bloqueo" && (e.payload as { regla?: string }).regla === "R08");
  const { acreedor_clp, honorarios_estudio_clp, total_clp } = pago.split;
  const pagado = pago.estado === "success";
  const fallo = errorPago ? mensajeHumano(errorPago, "pago") : null;

  return (
    <Transicion>
      <Pagina>
        <CabeceraCaso
          nombre={(caso.usuario.nombre ?? caso.id).replace(/\s*\(simulado\)\s*$/i, "")}
          rut={caso.usuario.rut}
          id={caso.id}
          plata={cobrosDeMas(caso)}
          prescrito={prescritoDe(caso)}
          paso={pagado ? 3 : 2}
          atras={`/casos/${id}`}
        />

        <div className="grid items-start gap-6 lg:grid-cols-[400px_minmax(0,1fr)]">
          <Tarjeta className="grid justify-items-center gap-5 p-6 text-center lg:sticky lg:top-24" aria-label="Estado del pago">
            <div aria-live="polite" className="grid w-full justify-items-center gap-1.5">
              <Cambio clave={pago.estado} className="flex h-7 items-center">
                {pago.estado === "pending" && (
                  <span className="inline-flex items-center gap-2 text-sm font-medium text-alerta">
                    <Girando /> Esperando el pago
                  </span>
                )}
                {pagado && (
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-defendida">
                    <IconoCheck className="h-4 w-4" /> {simulado ? "Pago de prueba confirmado" : "Pago confirmado por Payku"}
                  </span>
                )}
                {pago.estado === "failed" && <span className="text-sm font-semibold text-ilegal">Payku rechazó el pago</span>}
              </Cambio>
              <div className={`cifra font-display text-[40px] leading-tight font-extrabold tracking-[-0.04em] ${pagado ? "text-defendida" : ""}`}>{clp(total_clp)}</div>
              <p className="text-sm text-suave">
                {acuerdo && acuerdo.cuotas > 1 ? `Cuota 1 de ${acuerdo.cuotas}, ` : ""}a {deuda?.acreedor ?? "el acreedor"}
              </p>
            </div>

            {pago.url_pago ? (
              <a
                href={pago.url_pago}
                target="_blank"
                rel="noreferrer"
                className={`rounded-[20px] bg-panel p-3 ring-1 ring-linea transition-opacity duration-200 ${pagado ? "opacity-25" : ""}`}
                aria-label="Abrir el pago en Payku"
              >
                <QRCodeSVG value={pago.url_pago} size={200} marginSize={1} fgColor="#0B1020" bgColor="#FFFFFF" />
              </a>
            ) : (
              <div className="grid w-full place-items-center gap-1 rounded-[20px] bg-fondo px-6 py-8 text-sm text-suave">
                <span className="font-medium text-texto">Pago de prueba</span>
                La demo corre sin conexión a Payku, así que no hay código para escanear.
              </div>
            )}

            {pago.estado === "pending" && (
              <div className="grid w-full gap-2">
                {pago.url_pago && (
                  <>
                    <Boton href={pago.url_pago} externo>
                      Abrir en Payku <IconoExterno className="h-4 w-4" />
                    </Boton>
                    <AvisoSandbox className="justify-center text-center" />
                  </>
                )}
                {simulado && (
                  <Boton onClick={simularConfirmacion} cargando={simulando}>
                    Confirmar pago de prueba
                  </Boton>
                )}
              </div>
            )}
            {fallo && (
              <div className="w-full text-left">
                <Aviso tono="alerta" titulo={fallo.titulo} motivos={fallo.motivos} />
              </div>
            )}
            {!simulado && (
              <p className="text-xs text-tenue">
                Cobro en Payku <span className="num">{pago.payku_tx}</span>
              </p>
            )}
          </Tarjeta>

          <div className="grid gap-6">
            {pagado && (
              <PanelSenal tono="verde" className="grid gap-4 px-7 py-7 sm:px-9">
                <div className="grid gap-1">
                  <h2 className="font-display text-[26px] leading-tight font-extrabold tracking-[-0.03em]">{deuda?.acreedor ?? "El acreedor"} recibió el pago</h2>
                  <p className="text-white/90">{simulado ? "Pago de prueba: se confirmó sin cobro real." : "Se confirmó consultando a Payku, no por un aviso."}</p>
                </div>
                <div>
                  <Boton variante="invertido" href={`/casos/${id}/cerrado`} direccion="adelante" className="!text-defendida">
                    Ver el cierre del caso
                    <IconoFlechaDerecha className="h-4 w-4" />
                  </Boton>
                </div>
              </PanelSenal>
            )}

            <Tarjeta className="overflow-hidden" aria-labelledby="titulo-destino">
              <div className="px-5 pt-5 pb-3 sm:px-6">
                <TituloSeccion id="titulo-destino">A dónde va la plata</TituloSeccion>
              </div>
              <ul className="divide-y divide-linea border-t border-linea">
                <li className="flex items-center gap-4 px-5 py-4 sm:px-6">
                  <Avatar texto={deuda?.acreedor ?? "Acreedor"} />
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">{deuda?.acreedor ?? "Acreedor"}</div>
                    <div className="text-sm text-suave">
                      Acreedor del informe CMF, RUT <span className="num">{deuda?.rut_acreedor}</span>
                    </div>
                  </div>
                  <span className="cifra font-semibold">{clp(acreedor_clp)}</span>
                </li>
                {honorarios_estudio_clp > 0 && (
                  <li className="flex items-center gap-4 px-5 py-4 sm:px-6">
                    <Avatar texto="Estudio" tono="defendida" />
                    <div className="min-w-0 flex-1">
                      <div className="font-medium">Honorarios del estudio</div>
                      <div className="text-sm text-suave">Se suman a la cuota</div>
                    </div>
                    <span className="cifra font-semibold">{clp(honorarios_estudio_clp)}</span>
                  </li>
                )}
              </ul>
              <p className="border-t border-linea px-5 py-3 text-sm text-suave sm:px-6">Quita no toca la plata: el pago va directo al acreedor.</p>
            </Tarjeta>

            <Tarjeta className="grid gap-4 p-5 sm:p-6" aria-labelledby="titulo-guardia">
              <div className="grid gap-1.5">
                <TituloSeccion id="titulo-guardia">Guardia anti-estafa</TituloSeccion>
                <Regla codigo="R08" tono="defendida" className="text-sm text-suave" />
              </div>
              <ul className="grid gap-2 text-[15px]">
                <li className="flex items-start gap-2.5">
                  <IconoCheck className="mt-0.5 h-4 w-4 flex-none text-defendida" />
                  El RUT de destino es el del acreedor en el informe CMF
                </li>
                <li className="flex items-start gap-2.5">
                  <IconoCheck className="mt-0.5 h-4 w-4 flex-none text-defendida" />
                  El pago se confirma consultando a Payku, no por un aviso
                </li>
              </ul>
              {bloqueos.map((b) => (
                <Aviso key={b.id} titulo={`Pago bloqueado a las ${hora(b.ts).slice(0, 5)}`}>
                  <p className="mt-0.5">
                    Se pidió pagar al RUT <span className="num">{String((b.payload as { beneficiario_rut?: string }).beneficiario_rut ?? "sin informar")}</span>, que no es el acreedor
                    ni el cobrador del informe CMF. No se generó el cobro.
                  </p>
                </Aviso>
              ))}
            </Tarjeta>

            <Tarjeta className="grid gap-4 p-5 sm:p-6" aria-labelledby="titulo-ultimo">
              <TituloSeccion
                id="titulo-ultimo"
                accion={
                  pagado ? (
                    <Link href={`/casos/${id}/cerrado`} transitionTypes={["nav-forward"]} className="rounded-full text-sm font-medium text-acento hover:underline">
                      Ver todo
                    </Link>
                  ) : undefined
                }
              >
                Lo último del caso
              </TituloSeccion>
              <Historial datos={datos} limite={6} />
            </Tarjeta>
          </div>
        </div>
      </Pagina>
    </Transicion>
  );
}
