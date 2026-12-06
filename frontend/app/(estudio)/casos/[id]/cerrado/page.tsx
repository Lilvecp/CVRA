"use client";

import { useParams } from "next/navigation";
import { Historial } from "@/components/estudio/historial";
import { CabeceraPanel, Entra, Punto, ROTULO } from "@/components/estudio/piezas";
import { Transicion } from "@/components/movimiento";
import { Aviso, Boton, CabeceraCaso, Pagina, PantallaCargando, PantallaError, Tarjeta } from "@/components/ui";
import { clp, cobrosDeMas, prescritoDe } from "@/lib/api";
import { useCaso, vistaDeuda } from "@/lib/caso";

export default function CerradoPage() {
  const { id } = useParams<{ id: string }>();
  const { datos, error } = useCaso(id);

  if (error) return <PantallaError mensaje={error} accion={{ href: `/casos/${id}`, texto: "Volver al caso" }} />;
  if (!datos) return <PantallaCargando texto="Cargando el caso…" />;

  const { caso, pagos, acuerdos } = datos;
  const pago = [...pagos].reverse().find((p) => p.estado === "success");
  const acuerdo = acuerdos.find((a) => a.id === pago?.acuerdo_id);
  const deuda = datos.deudas.find((d) => d.id === acuerdo?.deuda_id);
  const vistas = datos.deudas.map((d) => vistaDeuda(d, datos.hallazgos));
  const prescritas = vistas.filter((v) => v.hallazgos.some((h) => h.salida === "posiblemente_prescrita"));
  const pendientes = vistas.filter((v) => v.negociable && v.deuda.id !== deuda?.id);
  const simulado = !pago?.payku_tx || pago.payku_tx.startsWith("mock_") || !!pago?.confirmado_en_demo;

  const pctAcreedor = pago?.split.total_clp ? (pago.split.acreedor_clp / pago.split.total_clp) * 100 : 100;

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
            paso={pago ? 3 : 2}
            atras={`/casos/${id}`}
          />
        </Entra>

        {!pago && (
          <div className="grid justify-items-start gap-3">
            <Aviso tono="alerta" titulo="Este caso todavía no tiene un pago confirmado." />
            <Boton variante="secundario" href={`/casos/${id}`} direccion="atras">
              Volver al caso
            </Boton>
          </div>
        )}

        {pago && acuerdo && deuda && (
          <section className="grid gap-6" aria-labelledby="titulo-cierre">
            {/* El cierre, en el panel destacado de la pantalla: lavado azul y la cifra en azul Quita */}
            <Entra retraso={0.04} className="relative isolate overflow-hidden rounded-xl bg-acentosuave px-6 pt-6 pb-8 sm:px-10 sm:pt-8 sm:pb-11">
              <span aria-hidden="true" className={`pointer-events-none absolute inset-0 -z-10 ${GRILLA}`} />
              <div className="grid max-w-4xl justify-items-start gap-5">
                <p className={`${ROTULO} inline-flex items-center gap-2 text-acento`}>
                  <Punto tono="defendida" />
                  {acuerdo.cuotas > 1 ? `Acuerdo cerrado · cuota 1 de ${acuerdo.cuotas} pagada` : "Acuerdo cerrado y pagado"}
                </p>
                <h2 id="titulo-cierre" className="text-[30px] leading-[1.06] font-medium tracking-[-0.045em] text-balance sm:text-[46px]">
                  {deuda.acreedor} cobraba <span className="text-tenue tabular-nums line-through decoration-[1.5px]">{clp(deuda.monto_capital_clp + deuda.gastos_cobranza_cobrados_clp)}</span>.{" "}
                  {acuerdo.cuotas > 1 ? (
                    <>
                      Quedó en <span className="text-acento tabular-nums">{acuerdo.cuotas} cuotas de {clp(Math.ceil(acuerdo.monto_clp / acuerdo.cuotas))}</span>.
                    </>
                  ) : (
                    <>
                      Se cerró en <span className="text-acento tabular-nums">{clp(acuerdo.monto_clp)}</span>.
                    </>
                  )}
                </h2>
              </div>
            </Entra>

            {(prescritas.length > 0 || pendientes.length > 0) && (
              <Entra retraso={0.08}>
                <dl className="grid overflow-hidden rounded-xl bg-panel shadow-panel sm:grid-cols-2">
                  {prescritas.length > 0 && (
                    <div className="grid content-start gap-2 px-5 py-5 sm:px-6">
                      <dt className="rotulo inline-flex items-center gap-2">
                        <Punto tono="prescrita" />
                        Siguiente paso
                      </dt>
                      <dd className="leading-relaxed">
                        Un abogado verificado revisa {prescritas.map((v) => v.deuda.acreedor).join(" y ")}: posiblemente prescrita. El cliente no la paga ni la reconoce.
                      </dd>
                    </div>
                  )}
                  {pendientes.length > 0 && (
                    <div className={`grid content-start gap-2 px-5 py-5 sm:px-6 ${prescritas.length ? "border-t border-linea sm:border-t-0 sm:border-l" : ""}`}>
                      <dt className="rotulo inline-flex items-center gap-2">
                        <Punto tono="acento" />
                        Queda por negociar
                      </dt>
                      <dd className="leading-relaxed">{pendientes.map((v) => v.deuda.acreedor).join(", ")}</dd>
                    </div>
                  )}
                </dl>
              </Entra>
            )}

            <Entra retraso={0.12}>
              <Tarjeta className="overflow-hidden" aria-labelledby="titulo-reparto">
                <CabeceraPanel
                  id="titulo-reparto"
                  titulo="Cómo se repartió el pago"
                  meta={
                    simulado ? (
                      "Pago de prueba, sin cobro real"
                    ) : (
                      <>
                        Confirmado en Payku · <span className="normal-case">{pago.payku_tx}</span>
                      </>
                    )
                  }
                />
                <div className="grid gap-4 px-5 pt-5 pb-5 sm:px-6">
                  <div className="flex h-11 overflow-hidden rounded-lg text-sm font-medium">
                    <div className="crece flex min-w-0 items-center gap-2 bg-acento px-4 text-acentotexto" style={{ width: `${pctAcreedor}%` }}>
                      <span className="truncate">{deuda.acreedor}</span>
                      <span className="cifra ml-auto tabular-nums">{clp(pago.split.acreedor_clp)}</span>
                    </div>
                    {pago.split.honorarios_estudio_clp > 0 && (
                      <div className="cifra flex min-w-[6.5rem] flex-1 items-center justify-center bg-acentosuave px-2 text-acento tabular-nums">{clp(pago.split.honorarios_estudio_clp)}</div>
                    )}
                  </div>
                  <dl className="grid text-sm">
                    <div className="flex items-baseline justify-between gap-3 border-b border-linea py-2">
                      <dt className="inline-flex items-center gap-2 text-suave">
                        <span aria-hidden="true" className="h-2 w-2 rounded-[2px] bg-acento" />
                        {deuda.acreedor}, directo
                      </dt>
                      <dd className="cifra font-medium tabular-nums">{clp(pago.split.acreedor_clp)}</dd>
                    </div>
                    {pago.split.honorarios_estudio_clp > 0 && (
                      <div className="flex items-baseline justify-between gap-3 border-b border-linea py-2">
                        <dt className="inline-flex items-center gap-2 text-suave">
                          <span aria-hidden="true" className="h-2 w-2 rounded-[2px] bg-acentosuave ring-1 ring-acento/40" />
                          Honorarios del estudio
                        </dt>
                        <dd className="cifra font-medium tabular-nums">{clp(pago.split.honorarios_estudio_clp)}</dd>
                      </div>
                    )}
                    <div className="flex items-baseline justify-between gap-3 py-2">
                      <dt className="rotulo">Total</dt>
                      <dd className="cifra font-medium tabular-nums">{clp(pago.split.total_clp)}</dd>
                    </div>
                  </dl>
                </div>
              </Tarjeta>
            </Entra>
          </section>
        )}

        <BandaHistorial n={datos.eventos.length}>
          <Historial datos={datos} />
        </BandaHistorial>
      </Pagina>
    </Transicion>
  );
}

/** Grilla fina azul del panel destacado (decorativa), desvanecida hacia la izquierda. */
const GRILLA =
  "bg-[linear-gradient(rgb(1_72_246/0.07)_1px,transparent_1px),linear-gradient(90deg,rgb(1_72_246/0.07)_1px,transparent_1px)] [background-size:22px_22px] [background-position:-1px_-1px] [mask-image:radial-gradient(60%_100%_at_100%_100%,#000_20%,transparent)]";

function BandaHistorial({ children, n }: { children: React.ReactNode; n: number }) {
  return (
    <Tarjeta as="section" className="overflow-hidden" aria-labelledby="titulo-historial">
      <CabeceraPanel id="titulo-historial" titulo="Historial del caso" meta={n === 1 ? "1 movimiento" : `${n} movimientos`} />
      <div className="grid gap-5 px-5 pt-4 pb-6 sm:px-6">
        <p className="text-sm text-suave">Qué dato se leyó, qué regla se aplicó y qué se pagó, en orden.</p>
        {children}
      </div>
    </Tarjeta>
  );
}
