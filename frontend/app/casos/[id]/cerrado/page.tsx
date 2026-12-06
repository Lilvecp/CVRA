"use client";

import { useParams } from "next/navigation";
import { Aviso, Boton, CabeceraCaso, Pagina, PantallaCargando, PantallaError, Tarjeta, TONO } from "@/components/ui";
import { clp, hora, type Evento, type Tono } from "@/lib/api";
import { useVolver } from "@/lib/quita";
import { useCaso, vistaDeuda } from "@/lib/caso";

const TONO_EVENTO: Record<string, Tono> = {
  regla_disparada: "prescrita",
  guardia_bloqueo: "ilegal",
  pago_error: "ilegal",
  oferta_validada: "alerta",
  acuerdo_registrado: "defendida",
  pago_confirmado: "defendida",
};

function describir(e: Evento): string {
  const p = e.payload as Record<string, unknown>;
  switch (e.tipo) {
    case "caso_creado":
      return "Caso creado";
    case "ocr_ok":
      return `Informe CMF leído · ${(p.deudas as string[] | undefined)?.length ?? 0} deudas`;
    case "regla_disparada":
      return `Regla ${p.regla} sobre ${p.deuda_id}`;
    case "oferta_validada":
      return `Oferta ${p.ok === false ? "rechazada" : "válida"}${p.monto_clp ? ` · ${clp(Number(p.monto_clp))}` : ""}`;
    case "acuerdo_registrado":
      return `Acuerdo registrado · ${clp(Number(p.monto_clp))} en ${p.cuotas} cuota(s)`;
    case "guardia_bloqueo":
      return `${p.regla} bloqueó ${p.beneficiario_rut ? `un pago a ${p.beneficiario_rut}` : "la acción"}`;
    case "pago_creado":
      return `Cobro creado en Payku · ${p.payku_tx}`;
    case "webhook_recibido":
      return "Aviso de Payku recibido · se verificó por GET";
    case "pago_error":
      return "Payku no respondió al crear el cobro";
    case "pago_confirmado":
      return `Pago ${p.estado === "success" ? "confirmado" : "rechazado"} por Payku`;
    default:
      return e.tipo;
  }
}

export default function CerradoPage() {
  const { id } = useParams<{ id: string }>();
  const { datos, error } = useCaso(id);
  const volver = useVolver(id, `/casos/${id}`);

  if (error) return <PantallaError mensaje={error} />;
  if (!datos) return <PantallaCargando texto="Cargando el caso…" />;

  const { caso, pagos, acuerdos } = datos;
  const pago = [...pagos].reverse().find((p) => p.estado === "success");
  const acuerdo = acuerdos.find((a) => a.id === pago?.acuerdo_id);
  const deuda = datos.deudas.find((d) => d.id === acuerdo?.deuda_id);
  const vistas = datos.deudas.map((d) => vistaDeuda(d, datos.hallazgos));
  const prescritas = vistas.filter((v) => v.hallazgos.some((h) => h.salida === "posiblemente_prescrita"));
  const pendientes = vistas.filter((v) => v.negociable && v.deuda.id !== deuda?.id);

  return (
    <Pagina>
        <CabeceraCaso nombre={caso.usuario.nombre ?? caso.id} rut={caso.usuario.rut} id={caso.id} plata={caso.plata_defendida_clp} paso={pago ? 3 : 2} atras={volver} />

        {!pago && (
          <div className="grid justify-items-start gap-3">
            <Aviso tono="alerta" titulo="Este caso todavía no tiene un pago confirmado." />
            <Boton variante="secundario" href={`/casos/${id}`}>
              Volver al caso
            </Boton>
          </div>
        )}

        {pago && acuerdo && deuda && (
          <section className="grid gap-6">
            <div>
              <p className="font-medium text-defendida">{acuerdo.cuotas > 1 ? "Repactación acordada · 1ª cuota pagada" : "Deuda pagada"}</p>
              <h2 className="mt-2 max-w-4xl text-[32px] leading-[1.1] font-semibold tracking-tight sm:text-[48px]">
                {deuda.acreedor} cobraba <span className="cifra text-suave line-through">{clp(deuda.monto_capital_clp + deuda.gastos_cobranza_cobrados_clp)}</span>
                .{" "}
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
              <Tarjeta as="div" className="grid divide-y divide-linea sm:grid-cols-2 sm:divide-x sm:divide-y-0">
                {prescritas.length > 0 && (
                  <div className="p-5 sm:p-6">
                    <p className="text-sm text-suave">Siguiente paso</p>
                    <p className="mt-1 font-medium">Un abogado verificado revisa {prescritas.map((v) => v.deuda.acreedor).join(" y ")}: posiblemente prescrita, no la pagues ni la reconozcas</p>
                  </div>
                )}
                {pendientes.length > 0 && (
                  <div className="p-5 sm:p-6">
                    <p className="text-sm text-suave">Queda por negociar</p>
                    <p className="mt-1 font-medium">{pendientes.map((v) => v.deuda.acreedor).join(", ")}</p>
                  </div>
                )}
              </Tarjeta>
            )}
            <Tarjeta className="grid gap-3 p-5 sm:p-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-lg font-semibold tracking-tight">Pago Payku</h3>
                <span className="text-sm text-suave">
                  <span className="num">{pago.payku_tx}</span> · confirmado consultando a Payku
                </span>
              </div>
              <div className="flex h-12 overflow-hidden rounded-xl text-sm font-medium">
                <div
                  className="flex min-w-0 items-center gap-2 bg-acento px-4 text-acentotexto"
                  style={{ width: `${pago.split.total_clp ? (pago.split.acreedor_clp / pago.split.total_clp) * 100 : 100}%` }}
                >
                  <span className="truncate">{deuda.acreedor} recibió</span>
                  <span className="cifra ml-auto">{clp(pago.split.acreedor_clp)}</span>
                </div>
                {pago.split.honorarios_estudio_clp > 0 && (
                  <div className="cifra flex flex-1 items-center justify-center bg-defendida text-white">{clp(pago.split.honorarios_estudio_clp)}</div>
                )}
              </div>
            </Tarjeta>
          </section>
        )}

        <section className="grid gap-4" aria-labelledby="titulo-historial">
          <div>
            <h2 id="titulo-historial" className="text-lg font-semibold tracking-tight">
              Historial del caso
            </h2>
            <p className="text-sm text-suave">Qué dato se leyó, qué regla se aplicó y qué se pagó, en orden.</p>
          </div>
          <Tarjeta className="p-5 sm:p-6">
            <ol className="grid text-sm">
              {datos.eventos.map((e, i, a) => {
                const tono = TONO_EVENTO[e.tipo] ?? "neutro";
                return (
                  <li key={e.id} className="grid grid-cols-[56px_12px_1fr] gap-3 sm:grid-cols-[72px_12px_1fr]">
                    <span className="num pt-0.5 text-xs text-suave">{hora(e.ts)}</span>
                    <span className="relative flex justify-center" aria-hidden="true">
                      <span className={`mt-1.5 h-2 w-2 rounded-full ${TONO[tono].punto}`} />
                      {i < a.length - 1 && <span className="absolute top-4 bottom-0 w-px bg-linea" />}
                    </span>
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4 pb-4">
                      <span>{describir(e)}</span>
                      <span className="num text-xs text-suave">{e.tipo}</span>
                    </div>
                  </li>
                );
              })}
            </ol>
          </Tarjeta>
        </section>
    </Pagina>
  );
}
