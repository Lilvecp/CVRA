"use client";

import { useParams } from "next/navigation";
import { Aviso, Cargando, Contador, Encabezado, FranjaCaso, TONO } from "@/components/ui";
import { clp, hora, type Evento, type Tono } from "@/lib/api";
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
      return `Informe leído · ${(p.deudas as string[] | undefined)?.length ?? 0} deudas`;
    case "regla_disparada":
      return `${p.regla} · ${p.deuda_id}`;
    case "oferta_validada":
      return `Oferta ${p.ok === false ? "rechazada" : "validada"}${p.monto_clp ? ` · ${clp(Number(p.monto_clp))}` : ""}`;
    case "acuerdo_registrado":
      return `Acuerdo ${clp(Number(p.monto_clp))} · ${p.cuotas} cuota(s)`;
    case "guardia_bloqueo":
      return `${p.regla} bloquea${p.beneficiario_rut ? ` pago a ${p.beneficiario_rut}` : ""}`;
    case "pago_creado":
      return `Cobro creado en Payku · ${p.payku_tx}`;
    case "webhook_recibido":
      return "Aviso de Payku recibido · se verifica por GET";
    case "pago_confirmado":
      return `Pago ${p.estado === "success" ? "confirmado" : "rechazado"} por Payku`;
    default:
      return e.tipo;
  }
}

export default function CerradoPage() {
  const { id } = useParams<{ id: string }>();
  const { datos, error } = useCaso(id);

  if (error) return (<><Encabezado paso={3} /><main className="mx-auto max-w-7xl p-6"><Aviso>{error}</Aviso></main></>);
  if (!datos) return (<><Encabezado paso={3} /><Cargando /></>);

  const { caso, pagos, acuerdos } = datos;
  const pago = [...pagos].reverse().find((p) => p.estado === "success");
  const acuerdo = acuerdos.find((a) => a.id === pago?.acuerdo_id);
  const deuda = datos.deudas.find((d) => d.id === acuerdo?.deuda_id);
  const vistas = datos.deudas.map((d) => vistaDeuda(d, datos.hallazgos));
  const prescritas = vistas.filter((v) => v.hallazgos.some((h) => h.salida === "posiblemente_prescrita"));
  const pendientes = vistas.filter((v) => v.negociable && v.deuda.id !== deuda?.id);
  const pct = pago && pago.split.total_clp ? (pago.split.acreedor_clp / pago.split.total_clp) * 100 : 100;

  return (
    <>
      <Encabezado paso={3} />
      <FranjaCaso id={caso.id} nombre={caso.usuario.nombre ?? caso.id} rut={caso.usuario.rut} plata={caso.plata_defendida_clp} />
      <main className="mx-auto grid max-w-7xl gap-6 px-4 py-8 sm:px-6">
        {!pago && <Aviso tono="alerta">Este caso todavía no tiene un pago confirmado.</Aviso>}
        {pago && acuerdo && deuda && (
          <section className="grid gap-4 rounded-marca bg-defendidabg p-6 text-defendida lg:grid-cols-[1fr_auto] lg:items-center">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider">Caso cerrado</div>
              <h2 className="titulo text-3xl">
                Deuda con {deuda.acreedor} cerrada en <span className="num">{clp(acuerdo.monto_clp)}</span>. Le cobraban{" "}
                <span className="num">{clp(deuda.monto_capital_clp + deuda.gastos_cobranza_cobrados_clp)}</span>.
              </h2>
              <p className="mt-1 text-sm">
                {prescritas.length > 0 &&
                  `Quedó listo el borrador de demanda de prescripción contra ${prescritas.map((v) => v.deuda.acreedor).join(" y ")}. `}
                {pendientes.length > 0 && `Queda por negociar: ${pendientes.map((v) => v.deuda.acreedor).join(", ")}.`}
              </p>
            </div>
            <div className="text-right">
              <div className="text-xs font-bold uppercase tracking-wider">Plata defendida</div>
              <Contador valor={caso.plata_defendida_clp} className="text-5xl font-bold" />
            </div>
          </section>
        )}

        {pago && (
          <section className="rounded-marca border border-linea bg-panel p-5">
            <h3 className="titulo text-base">Pago Payku</h3>
            <div className="mt-4 flex h-14 overflow-hidden rounded-marca text-sm font-semibold">
              <div className="crece flex min-w-0 items-center bg-acento px-4 text-acentotexto" style={{ width: `${pct}%` }}>
                {deuda?.acreedor} recibió <span className="num ml-auto pl-2">{clp(pago.split.acreedor_clp)}</span>
              </div>
              {pago.split.honorarios_estudio_clp > 0 && (
                <div className="num flex flex-1 items-center justify-center bg-defendida text-white">{clp(pago.split.honorarios_estudio_clp)}</div>
              )}
            </div>
            <div className="mt-2 text-xs text-suave">
              Directo al acreedor · <span className="num">{pago.payku_tx}</span> confirmada con GET /api/transaction
            </div>
          </section>
        )}

        <section className="rounded-marca border border-linea bg-panel p-5">
          <h3 className="titulo text-base">Línea de tiempo</h3>
          <p className="text-xs text-suave">Cada paso queda registrado: de dónde salió cada dato, qué regla se aplicó y qué se pagó.</p>
          <ol className="mt-3 grid text-sm">
            {datos.eventos.map((e, i, a) => {
              const tono = TONO_EVENTO[e.tipo] ?? "neutro";
              return (
                <li key={e.id} className="grid grid-cols-[64px_16px_1fr] gap-3">
                  <span className="num pt-0.5 text-xs text-suave">{hora(e.ts)}</span>
                  <span className="relative flex justify-center">
                    <span className={`mt-1.5 h-2.5 w-2.5 rounded-full ${TONO[tono].punto}`} />
                    {i < a.length - 1 && <span className="absolute top-4 bottom-0 w-px bg-linea" />}
                  </span>
                  <div className="pb-3">
                    <div className={`num text-xs font-semibold ${TONO[tono].texto}`}>{e.tipo}</div>
                    <div>{describir(e)}</div>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      </main>
    </>
  );
}
