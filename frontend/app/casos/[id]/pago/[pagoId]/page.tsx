"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState } from "react";
import { Aviso, Cargando, Encabezado, FranjaCaso, TONO } from "@/components/ui";
import { api, clp, type Pago } from "@/lib/api";
import { useCaso } from "@/lib/caso";

export default function PagoPage() {
  const { id, pagoId } = useParams<{ id: string; pagoId: string }>();
  const { datos, error, recargar } = useCaso(id);
  const [errorPago, setErrorPago] = useState<string | null>(null);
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
    await api(`/casos/${id}/pagos/${pagoId}/simular-confirmacion`, { method: "POST" });
    recargar();
  }

  if (error) return (<><Encabezado paso={2} /><main className="mx-auto max-w-7xl p-6"><Aviso>{error}</Aviso></main></>);
  if (!datos) return (<><Encabezado paso={2} /><Cargando /></>);
  if (!pago) return (<><Encabezado paso={2} /><main className="mx-auto max-w-7xl p-6"><Aviso>No existe el pago {pagoId}</Aviso></main></>);

  const { caso } = datos;
  const acuerdo = datos.acuerdos.find((a) => a.id === pago.acuerdo_id);
  const deuda = datos.deudas.find((d) => d.id === acuerdo?.deuda_id);
  const bloqueos = datos.eventos.filter((e) => e.tipo === "guardia_bloqueo" && (e.payload as { regla?: string }).regla === "R08");
  const { acreedor_clp, honorarios_estudio_clp, total_clp } = pago.split;
  const pctAcreedor = total_clp ? (acreedor_clp / total_clp) * 100 : 100;
  const estado = {
    pending: { tono: "alerta" as const, texto: "Esperando pago" },
    success: { tono: "defendida" as const, texto: "✓ Pago confirmado por Payku" },
    failed: { tono: "ilegal" as const, texto: "Pago rechazado" },
  }[pago.estado];

  return (
    <>
      <Encabezado paso={pago.estado === "success" ? 3 : 2} />
      <FranjaCaso id={caso.id} nombre={caso.usuario.nombre ?? caso.id} rut={caso.usuario.rut} plata={caso.plata_defendida_clp} />
      <main className="mx-auto grid max-w-7xl gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[420px_1fr]">
        <section className="grid content-start justify-items-center gap-4 rounded-marca border border-linea bg-panel p-6 text-center">
          <div className="text-xs font-bold uppercase tracking-wider text-suave">Escanea para pagar</div>
          <div className="titulo num text-3xl">{clp(total_clp)}</div>
          <div className="text-sm text-suave">
            Acuerdo con {deuda?.cobrador ?? deuda?.acreedor} · deuda {deuda?.acreedor}
          </div>
          {pago.url_pago ? (
            <a href={pago.url_pago} target="_blank" rel="noreferrer" className="rounded-marca bg-white p-3 ring-1 ring-linea" aria-label="Abrir el pago en Payku">
              <QRCodeSVG value={pago.url_pago} size={224} marginSize={1} />
            </a>
          ) : (
            <div className="grid h-56 w-56 place-items-center rounded-marca bg-fondo text-xs text-suave">Pago simulado: sin QR</div>
          )}
          <div className={`flex items-center gap-2 rounded-marca px-4 py-2 text-sm font-semibold ${TONO[estado.tono].suave}`}>
            {pago.estado === "pending" && <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />}
            {estado.texto}
          </div>
          <div className="text-xs text-suave">
            {simulado ? "Pago simulado (sin tokens de Payku)" : "Payku sandbox"} · transacción <span className="num">{pago.payku_tx}</span>
          </div>
          {pago.url_pago && pago.estado === "pending" && (
            <a href={pago.url_pago} target="_blank" rel="noreferrer" className="text-xs font-semibold underline">
              Abrir el pago en otra pestaña
            </a>
          )}
          {simulado && pago.estado === "pending" && (
            <button type="button" onClick={simularConfirmacion} className="rounded-marca border border-linea px-3 py-1.5 text-xs font-semibold">
              Simular webhook de pago
            </button>
          )}
          {errorPago && <div className="text-xs text-ilegal">{errorPago}</div>}
        </section>

        <section className="grid content-start gap-4">
          <div className="rounded-marca border border-linea bg-panel p-5">
            <h2 className="titulo text-base">A dónde va la plata</h2>
            <p className="text-sm text-suave">El pago llega directo al acreedor. Defensor no toca la plata.</p>
            <div className="mt-4 flex h-12 overflow-hidden rounded-marca text-sm font-semibold">
              <div className="crece flex min-w-0 items-center bg-acento px-3 text-acentotexto" style={{ width: `${pctAcreedor}%` }}>
                Acreedor · {deuda?.acreedor} <span className="num ml-auto pl-2">{clp(acreedor_clp)}</span>
              </div>
              {honorarios_estudio_clp > 0 && (
                <div className="num flex flex-1 items-center justify-center bg-defendida text-white" title="Honorarios del estudio">
                  {clp(honorarios_estudio_clp)}
                </div>
              )}
            </div>
            <div className="mt-2 flex justify-between text-xs text-suave">
              <span>
                RUT acreedor <span className="num">{deuda?.rut_acreedor}</span> (según informe CMF)
              </span>
              <span>{honorarios_estudio_clp > 0 ? "Honorarios del estudio" : "Sin honorarios en este pago"}</span>
            </div>
          </div>

          <div className="rounded-marca border border-linea bg-panel p-5">
            <div className="flex items-center justify-between">
              <h2 className="titulo text-base">Guardia anti-estafa</h2>
              <span className="num rounded-marca bg-defendidabg px-2 py-0.5 text-xs font-bold text-defendida">R08 ok</span>
            </div>
            <ul className="mt-3 grid gap-2 text-sm">
              <li className="flex gap-2">
                <span className="text-defendida">✓</span>El RUT de destino coincide con el acreedor del informe CMF
              </li>
              <li className="flex gap-2">
                <span className="text-defendida">✓</span>El pago se confirma consultando a Payku, no con lo que diga un mensaje
              </li>
            </ul>
          </div>

          {bloqueos.map((b) => (
            <div key={b.id} className="rounded-marca border border-ilegal bg-ilegalbg p-5 text-ilegal">
              <div className="flex items-center justify-between gap-2">
                <h2 className="titulo text-base">Pago bloqueado a las {b.ts.slice(11, 16)}</h2>
                <span className="num rounded-marca bg-panel px-2 py-0.5 text-xs font-bold">R08 bloquea</span>
              </div>
              <p className="mt-1 text-sm">
                Se pidió pagar al RUT <span className="num">{String((b.payload as { beneficiario_rut?: string }).beneficiario_rut)}</span>, que
                no es el acreedor ni el cobrador del informe CMF. No se generó el pago.
              </p>
            </div>
          ))}

          {pago.estado === "success" && (
            <Link href={`/casos/${id}/cerrado`} className="rounded-marca bg-acento px-5 py-3 text-center font-semibold text-acentotexto">
              Ver caso cerrado →
            </Link>
          )}
        </section>
      </main>
    </>
  );
}
