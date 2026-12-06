"use client";

import { useParams } from "next/navigation";
import { Historial } from "@/components/estudio/historial";
import { IconoCheck } from "@/components/iconos";
import { Transicion } from "@/components/movimiento";
import { Aviso, Boton, CabeceraCaso, Chip, Pagina, PantallaCargando, PantallaError, Tarjeta, TituloSeccion } from "@/components/ui";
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

  return (
    <Transicion>
      <Pagina>
        <CabeceraCaso
          nombre={(caso.usuario.nombre ?? caso.id).replace(/\s*\(simulado\)\s*$/i, "")}
          rut={caso.usuario.rut}
          id={caso.id}
          plata={cobrosDeMas(caso)}
          prescrito={prescritoDe(caso)}
          paso={pago ? 3 : 2}
          atras={`/casos/${id}`}
        />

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
            <div className="grid justify-items-start gap-3">
              <Chip tono="defendida">
                <IconoCheck className="h-3.5 w-3.5" />
                {acuerdo.cuotas > 1 ? `Acuerdo cerrado, cuota 1 de ${acuerdo.cuotas} pagada` : "Acuerdo cerrado y pagado"}
              </Chip>
              <h2 id="titulo-cierre" className="font-display max-w-4xl text-[30px] leading-[1.1] font-extrabold tracking-[-0.035em] text-balance sm:text-[44px]">
                {deuda.acreedor} cobraba <span className="cifra text-tenue line-through decoration-2">{clp(deuda.monto_capital_clp + deuda.gastos_cobranza_cobrados_clp)}</span>.{" "}
                {acuerdo.cuotas > 1 ? (
                  <>
                    Quedó en <span className="cifra text-defendida">{acuerdo.cuotas} cuotas de {clp(Math.ceil(acuerdo.monto_clp / acuerdo.cuotas))}</span>.
                  </>
                ) : (
                  <>
                    Se cerró en <span className="cifra text-defendida">{clp(acuerdo.monto_clp)}</span>.
                  </>
                )}
              </h2>
            </div>

            {(prescritas.length > 0 || pendientes.length > 0) && (
              <dl className="grid border-y border-linea sm:grid-cols-2">
                {prescritas.length > 0 && (
                  <div className="grid content-start gap-1 py-5 sm:pr-6">
                    <dt className="text-sm text-suave">Siguiente paso</dt>
                    <dd className="font-medium">
                      Un abogado verificado revisa {prescritas.map((v) => v.deuda.acreedor).join(" y ")}: posiblemente prescrita. El cliente no la paga ni la reconoce.
                    </dd>
                  </div>
                )}
                {pendientes.length > 0 && (
                  <div className={`grid content-start gap-1 py-5 ${prescritas.length ? "border-t border-linea sm:border-t-0 sm:border-l sm:pl-6" : ""}`}>
                    <dt className="text-sm text-suave">Queda por negociar</dt>
                    <dd className="font-medium">{pendientes.map((v) => v.deuda.acreedor).join(", ")}</dd>
                  </div>
                )}
              </dl>
            )}

            <Tarjeta className="grid gap-4 p-5 sm:p-6" aria-labelledby="titulo-reparto">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <TituloSeccion id="titulo-reparto">Cómo se repartió el pago</TituloSeccion>
                <span className="text-sm text-suave">
                  {simulado ? (
                    "Pago de prueba, sin cobro real"
                  ) : (
                    <>
                      Confirmado consultando a Payku, <span className="num">{pago.payku_tx}</span>
                    </>
                  )}
                </span>
              </div>
              <div className="flex h-12 overflow-hidden rounded-[14px] text-sm font-medium">
                <div
                  className="flex min-w-0 items-center gap-2 bg-acento px-4 text-acentotexto"
                  style={{ width: `${pago.split.total_clp ? (pago.split.acreedor_clp / pago.split.total_clp) * 100 : 100}%` }}
                >
                  <span className="truncate">{deuda.acreedor}</span>
                  <span className="cifra ml-auto">{clp(pago.split.acreedor_clp)}</span>
                </div>
                {pago.split.honorarios_estudio_clp > 0 && (
                  <div className="cifra flex min-w-[6.5rem] flex-1 items-center justify-center bg-defendida px-2 text-white">{clp(pago.split.honorarios_estudio_clp)}</div>
                )}
              </div>
              <p className="text-sm text-suave">
                {deuda.acreedor} recibe la cuota directo.{pago.split.honorarios_estudio_clp > 0 ? " El tramo verde son los honorarios del estudio." : ""} Total {clp(pago.split.total_clp)}.
              </p>
            </Tarjeta>
          </section>
        )}

        <BandaHistorial>
          <Historial datos={datos} />
        </BandaHistorial>
      </Pagina>
    </Transicion>
  );
}

function BandaHistorial({ children }: { children: React.ReactNode }) {
  return (
    <section className="grid gap-4" aria-labelledby="titulo-historial">
      <div className="grid gap-1">
        <h2 id="titulo-historial" className="subtitulo">
          Historial del caso
        </h2>
        <p className="text-sm text-suave">Qué dato se leyó, qué regla se aplicó y qué se pagó, en orden.</p>
      </div>
      <Tarjeta className="p-5 sm:p-6">{children}</Tarjeta>
    </section>
  );
}
