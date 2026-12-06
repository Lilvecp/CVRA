"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState } from "react";
import { Historial } from "@/components/estudio/historial";
import { CabeceraPanel, Entra, Punto, ROTULO } from "@/components/estudio/piezas";
import { CodigoRegla } from "@/components/estudio/reglas";
import { IconoCheck, IconoExterno, IconoFlechaDerecha } from "@/components/iconos";
import { Cambio, Transicion } from "@/components/movimiento";
import { AvisoSandbox } from "@/components/pago/piezas";
import { PanelSenal } from "@/components/senal";
import { Aviso, Boton, CabeceraCaso, Girando, Pagina, PantallaCargando, PantallaError, Tarjeta } from "@/components/ui";
import { api, clp, hora, mensajeHumano, type Pago, cobrosDeMas, prescritoDe } from "@/lib/api";
import { useCaso } from "@/lib/caso";
import { reglaHumana } from "@/lib/quita";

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
  if (!pago)
    return (
      <Pagina>
        <Tarjeta className="grid max-w-xl gap-4 p-6">
          <h1 className="titular">No encontramos este pago</h1>
          <p className="text-[15px] leading-relaxed text-suave">Puede que el enlace esté incompleto o que el pago sea de otro caso. Vuelve al caso para ver sus pagos.</p>
          <Boton variante="secundario" href={`/casos/${id}`} direccion="atras" className="w-fit">
            Volver al caso
          </Boton>
        </Tarjeta>
      </Pagina>
    );

  const { caso } = datos;
  const acuerdo = datos.acuerdos.find((a) => a.id === pago.acuerdo_id);
  const deuda = datos.deudas.find((d) => d.id === acuerdo?.deuda_id);
  // Los mensajes capturados que pedían pagar a otra cuenta no son intentos de pago: no van en el pago.
  const bloqueos = datos.eventos.filter(
    (e) => e.tipo === "guardia_bloqueo" && (e.payload as { regla?: string }).regla === "R08" && (e.payload as { fuente?: string }).fuente !== "captura",
  );
  const { acreedor_clp, honorarios_estudio_clp, total_clp } = pago.split;
  const pagado = pago.estado === "success";
  const fallo = errorPago ? mensajeHumano(errorPago, "pago") : null;

  return (
    <Transicion>
      <Pagina>
        <Entra>
          <CabeceraCaso
            nombre={(caso.usuario.nombre ?? caso.id).replace(/\s*\(simulado\)\s*$/i, "")}
            rut={caso.usuario.rut}
            id={caso.id}
            plata={cobrosDeMas(caso)}
            prescrito={prescritoDe(caso)}
            paso={pagado ? 3 : 2}
            atras={`/casos/${id}`}
          />
        </Entra>

        <div className="grid items-start gap-6 lg:grid-cols-[400px_minmax(0,1fr)]">
          {/* Estado del pago. Mientras se espera, es el panel destacado (lavado azul). */}
          <Entra retraso={0.04} className="lg:sticky lg:top-24">
            <Tarjeta className={`relative grid justify-items-center gap-5 overflow-hidden px-6 pt-12 pb-6 text-center ${pagado ? "" : "bg-acentosuave ring-1 ring-acento/15"}`} aria-label="Estado del pago">
              <span className={`${ROTULO} absolute top-0 left-0 border-r border-b border-linea bg-panel px-2.5 py-1 text-suave`}>Estado del pago</span>
              <div aria-live="polite" className="grid w-full justify-items-center gap-2">
                <Cambio clave={pago.estado} className="flex h-7 items-center">
                  {pago.estado === "pending" && (
                    <span className="inline-flex items-center gap-2 text-sm font-medium text-acento">
                      <Girando /> Esperando el pago
                    </span>
                  )}
                  {pagado && (
                    <span className="inline-flex items-center gap-1.5 text-sm font-medium text-defendida">
                      <IconoCheck className="h-4 w-4" /> {simulado ? "Pago de prueba confirmado" : "Pago confirmado por Payku"}
                    </span>
                  )}
                  {pago.estado === "failed" && (
                    <span className="inline-flex items-center gap-2 text-sm font-medium text-ilegal">
                      <Punto tono="ilegal" />
                      Payku rechazó el pago
                    </span>
                  )}
                </Cambio>
                <div className={`text-[44px] leading-none font-medium tracking-[-0.05em] tabular-nums ${pagado ? "text-tinta" : "text-acento"}`}>{clp(total_clp)}</div>
                <p className="text-sm text-suave">
                  {acuerdo && acuerdo.cuotas > 1 ? `Cuota 1 de ${acuerdo.cuotas}, ` : ""}a {deuda?.acreedor ?? "el acreedor"}
                </p>
              </div>

              {pago.url_pago ? (
                <a
                  href={pago.url_pago}
                  target="_blank"
                  rel="noreferrer"
                  className={`rounded-lg bg-panel p-3 ring-1 ring-linea transition-opacity duration-200 ${pagado ? "opacity-25" : ""}`}
                  aria-label="Abrir el pago en Payku"
                >
                  <QRCodeSVG value={pago.url_pago} size={200} marginSize={1} fgColor="#0B1020" bgColor="#FFFFFF" />
                </a>
              ) : (
                <div className="grid w-full place-items-center gap-1.5 rounded-lg border border-dashed border-tenue/35 px-6 py-7 text-sm leading-relaxed text-suave">
                  <span className="rotulo">Pago de prueba</span>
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
                <p className="rotulo">
                  Cobro en Payku · <span className="normal-case">{pago.payku_tx}</span>
                </p>
              )}
            </Tarjeta>
          </Entra>

          <div className="grid gap-6">
            {pagado && (
              <Entra retraso={0.08}>
                <PanelSenal className="grid gap-5 px-7 py-7 sm:px-9 sm:py-8">
                  <div className="grid gap-2">
                    <p className={`${ROTULO} inline-flex items-center gap-2 text-white/85`}>
                      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-luzverde" />
                      {simulado ? "Pago simulado" : "Pago confirmado"}
                    </p>
                    <h2 className="text-[26px] leading-tight font-medium tracking-[-0.04em] text-balance sm:text-[30px]">{simulado ? "Pago registrado en la demo" : "Payku confirmó el pago"}</h2>
                    <p className="text-white/85">{simulado ? "Pago de prueba: se confirmó sin cobro real." : "Se confirmó consultando a Payku, no por un aviso."}</p>
                  </div>
                  <div>
                    <Boton variante="invertido" href={`/casos/${id}/cerrado`} direccion="adelante">
                      Ver el cierre del caso
                      <IconoFlechaDerecha className="h-4 w-4" />
                    </Boton>
                  </div>
                </PanelSenal>
              </Entra>
            )}

            <Entra retraso={0.12}>
              <Tarjeta className="overflow-hidden" aria-labelledby="titulo-destino">
                <CabeceraPanel id="titulo-destino" titulo="A dónde va la plata" meta="Directo al acreedor" />
                <div aria-hidden="true" className="rotulo grid grid-cols-[minmax(0,1fr)_auto] gap-4 border-b border-linea bg-hover px-5 py-2.5 sm:px-6">
                  <span>Destino</span>
                  <span className="text-right">Monto</span>
                </div>
                <ul className="divide-y divide-linea">
                  <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-5 py-4 sm:px-6">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 font-medium">
                        <Punto tono="acento" />
                        {deuda?.acreedor ?? "Acreedor"}
                      </div>
                      <div className="mt-0.5 pl-3.5 text-sm text-suave">
                        Acreedor del informe CMF, RUT <span className="num text-[13px]">{deuda?.rut_acreedor}</span>
                      </div>
                    </div>
                    <span className="cifra text-[15px] font-medium tabular-nums">{clp(acreedor_clp)}</span>
                  </li>
                  {honorarios_estudio_clp > 0 && (
                    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-5 py-4 sm:px-6">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 font-medium">
                          <Punto tono="neutro" />
                          Honorarios del estudio
                        </div>
                        <div className="mt-0.5 pl-3.5 text-sm text-suave">Se suman a la cuota</div>
                      </div>
                      <span className="cifra text-[15px] font-medium tabular-nums">{clp(honorarios_estudio_clp)}</span>
                    </li>
                  )}
                </ul>
                <p className="border-t border-linea px-5 py-3 text-sm text-suave sm:px-6">Quita solo crea el cobro si el destinatario es el acreedor del informe CMF (R08); cualquier otro RUT se bloquea.</p>
              </Tarjeta>
            </Entra>

            <Entra retraso={0.16}>
              <Tarjeta className="overflow-hidden" aria-labelledby="titulo-guardia">
                <CabeceraPanel id="titulo-guardia" titulo="Guardia anti-estafa" accion={<CodigoRegla codigo="R08" tono="defendida" />} />
                <div className="grid gap-4 px-5 pt-4 pb-5 sm:px-6">
                  <p className="text-sm text-suave">{reglaHumana("R08")}.</p>
                  <ul className="grid divide-y divide-linea border-y border-linea text-[15px]">
                    <li className="flex items-start gap-2.5 py-2.5">
                      <IconoCheck className="mt-0.5 h-4 w-4 flex-none text-acento" />
                      El RUT de destino es el del acreedor en el informe CMF
                    </li>
                    <li className="flex items-start gap-2.5 py-2.5">
                      <IconoCheck className="mt-0.5 h-4 w-4 flex-none text-acento" />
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
                </div>
              </Tarjeta>
            </Entra>

            <Entra retraso={0.2}>
              <Tarjeta className="overflow-hidden" aria-labelledby="titulo-ultimo">
                <CabeceraPanel
                  id="titulo-ultimo"
                  titulo="Lo último del caso"
                  accion={
                    pagado ? (
                      <Link href={`/casos/${id}/cerrado`} transitionTypes={["nav-forward"]} className="rounded-full text-sm font-medium text-acento hover:underline">
                        Ver todo
                      </Link>
                    ) : undefined
                  }
                />
                <div className="px-5 pt-5 pb-6 sm:px-6">
                  <Historial datos={datos} limite={6} />
                </div>
              </Tarjeta>
            </Entra>
          </div>
        </div>
      </Pagina>
    </Transicion>
  );
}
