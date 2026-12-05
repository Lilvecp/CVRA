"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Aviso, Cargando, Encabezado, FranjaCaso, TONO } from "@/components/ui";
import { api, clp, ErrorApi, fecha, TIPO_DEUDA, type Acuerdo, type Pago, type Validacion } from "@/lib/api";
import { useCaso, vistaDeuda } from "@/lib/caso";

// RUT de una persona que un "cobrador" pide usar para transferir: lo bloquea R08.
const RUT_ESTAFA = "15.111.222-6";

export default function CasoPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { datos, error, recargar } = useCaso(id);

  const vistas = useMemo(() => (datos ? datos.deudas.map((d) => vistaDeuda(d, datos.hallazgos)) : []), [datos]);
  const negociables = vistas.filter((v) => v.negociable);

  const [deudaId, setDeudaId] = useState<string>("");
  const [monto, setMonto] = useState<string>("");
  const [cuotas, setCuotas] = useState("1");
  const [validacion, setValidacion] = useState<Validacion | null>(null);
  const [mensaje, setMensaje] = useState<{ tono: "ilegal" | "defendida" | "alerta"; texto: string; motivos?: string[] } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  if (error) return (<><Encabezado paso={0} /><main className="mx-auto max-w-7xl p-6"><Aviso>{error}</Aviso></main></>);
  if (!datos) return (<><Encabezado paso={0} /><Cargando texto="Cargando el caso…" /></>);

  const { caso, acuerdos, pagos } = datos;
  const seleccion = vistas.find((v) => v.deuda.id === (deudaId || negociables[0]?.deuda.id));
  const montoNum = Number(monto || seleccion?.despues || 0);
  const acuerdo: Acuerdo | undefined = acuerdos[acuerdos.length - 1];
  const pago: Pago | undefined = pagos[pagos.length - 1];
  const deudaAcuerdo = acuerdo ? datos.deudas.find((d) => d.id === acuerdo.deuda_id) : undefined;
  const paso = pago ? 2 : acuerdo ? 1 : 0;

  const cobrado = vistas.reduce((s, v) => s + v.antes, 0);
  const corresponde = vistas.reduce((s, v) => s + v.despues, 0);
  const infracciones = datos.hallazgos.filter((h) => h.salida === "infraccion_cobranza");

  async function intentar(fn: () => Promise<void>) {
    setOcupado(true);
    setMensaje(null);
    try {
      await fn();
    } catch (e) {
      const err = e as ErrorApi;
      setMensaje({
        tono: err.status === 422 ? "ilegal" : "alerta",
        texto: err.status === 422 ? "Las reglas no lo permiten" : err.status === 502 ? "Payku no respondió" : err.message,
        motivos: err.validacion?.motivos ?? (err.status === 422 || err.status === 502 ? [err.message] : undefined),
      });
    } finally {
      setOcupado(false);
    }
  }

  const oferta = (d = seleccion?.deuda.id) => ({ deuda_id: d, monto_clp: montoNum, cuotas: Number(cuotas) || 1 });

  const validar = () =>
    intentar(async () => {
      const v = await api<Validacion>(`/casos/${id}/ofertas/validar`, { method: "POST", body: oferta() });
      setValidacion(v);
      if (!v.ok) setMensaje({ tono: "ilegal", texto: "Oferta rechazada por R07", motivos: v.motivos });
    });

  const registrar = () =>
    intentar(async () => {
      await api<Acuerdo>(`/casos/${id}/acuerdos`, {
        method: "POST",
        body: { ...oferta(), condiciones: ["alzamiento_registro", "sin_reconocimiento_otras_deudas"] },
      });
      setMensaje({ tono: "defendida", texto: "Acuerdo registrado y validado por el motor de reglas" });
      await recargar();
    });

  const negociarPrescrita = () =>
    intentar(async () => {
      const p = vistas.find((v) => !v.negociable);
      if (!p) return;
      await api(`/casos/${id}/acuerdos`, { method: "POST", body: { deuda_id: p.deuda.id, monto_clp: 100000, cuotas: 1 } });
    });

  const pagar = (rut: string) =>
    intentar(async () => {
      const p = await api<Pago>(`/casos/${id}/pagos`, { method: "POST", body: { acuerdo_id: acuerdo!.id, beneficiario_rut: rut } });
      router.push(`/casos/${id}/pago/${p.id}`);
    });

  return (
    <>
      <Encabezado paso={paso} />
      <FranjaCaso id={caso.id} nombre={caso.usuario.nombre ?? caso.id} rut={caso.usuario.rut} plata={caso.plata_defendida_clp} />
      <main className="mx-auto grid max-w-7xl gap-6 px-4 py-8 sm:px-6">
        {caso.simulado && <Aviso tono="alerta">Caso simulado, generado por la API para la bandeja. No es un cliente real.</Aviso>}

        <section className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-marca border border-linea bg-panel p-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-suave">Le cobran</div>
            <div className="num mt-1 text-2xl font-bold">{clp(cobrado)}</div>
            <div className="text-xs text-suave">Suma de las {vistas.length} deudas del informe CMF</div>
          </div>
          <div className="rounded-marca border border-linea bg-panel p-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-suave">Lo que corresponde pagar</div>
            <div className="num mt-1 text-2xl font-bold text-defendida">{clp(corresponde)}</div>
            <div className="text-xs text-suave">Sin deudas posiblemente prescritas ni gastos ilegales</div>
          </div>
          <div className="rounded-marca border border-linea bg-panel p-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-suave">Infracciones de cobranza</div>
            <div className="num mt-1 text-2xl font-bold text-ilegal">{infracciones.length}</div>
            <div className="text-xs text-suave">{infracciones[0]?.texto ?? "Sin infracciones detectadas"}</div>
          </div>
        </section>

        <section className="grid gap-4 lg:grid-cols-3">
          {vistas.map((v) => (
            <article
              key={v.deuda.id}
              className="entra grid content-start gap-3 rounded-marca border border-linea bg-panel p-5"
              style={{ borderTop: `5px solid var(--c-${v.tono})` }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`rounded-marca px-2.5 py-1 text-xs font-bold ${TONO[v.tono].suave}`}>{v.etiqueta}</span>
                <span className="num text-xs text-suave">{v.hallazgos.map((h) => h.regla).join(" · ") || "Sin hallazgos"}</span>
              </div>
              <div>
                <h3 className="titulo text-lg">{v.deuda.acreedor}</h3>
                <div className="text-xs text-suave">
                  {TIPO_DEUDA[v.deuda.tipo]}
                  {v.deuda.cobrador ? ` · cobra ${v.deuda.cobrador}` : ""} · vence <span className="num">{fecha(v.deuda.fecha_vencimiento)}</span>
                </div>
              </div>
              <div className="num text-2xl font-bold">
                {v.antes !== v.despues ? (
                  <>
                    <span className="text-base text-suave line-through">{clp(v.antes)}</span>{" "}
                    <span className={TONO[v.tono].texto}>{clp(v.despues)}</span>
                  </>
                ) : (
                  clp(v.antes)
                )}
              </div>
              {v.hallazgos.length ? (
                <ul className="grid gap-2 text-sm">
                  {v.hallazgos.map((h) => (
                    <li key={h.id}>
                      {h.texto}
                      <div className="num mt-1 rounded-marca bg-fondo px-3 py-1.5 text-xs text-suave">
                        § {h.articulo.norma} art. {h.articulo.art}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm">Deuda vigente y gastos dentro del tope. Se puede negociar con rebaja.</p>
              )}
              <div className="flex items-center justify-between gap-2 pt-1 text-sm font-semibold">
                <span>{v.negociable ? "Se puede negociar" : "No se negocia: va a demanda"}</span>
                {!v.negociable && <span className={`text-xs ${TONO[v.tono].texto}`}>Comisión $0</span>}
              </div>
              {v.deuda.fuente && (
                <div className="text-[11px] text-suave">
                  Fuente: {v.deuda.fuente.archivo} p. {v.deuda.fuente.pagina} · confianza OCR {v.deuda.fuente.confianza.toFixed(2)}
                </div>
              )}
            </article>
          ))}
        </section>

        {mensaje && (
          <Aviso tono={mensaje.tono}>
            <div className="font-semibold">{mensaje.texto}</div>
            {mensaje.motivos && (
              <ul className="mt-1 list-disc pl-5">
                {mensaje.motivos.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            )}
          </Aviso>
        )}

        {!acuerdo && negociables.length > 0 && (
          <section className="grid gap-4 lg:grid-cols-[1fr_380px]">
            <div className="grid content-start gap-4 rounded-marca border border-linea bg-panel p-5">
              <div>
                <h2 className="titulo text-lg">Proponer un acuerdo</h2>
                <p className="text-sm text-suave">
                  Toda oferta pasa por el motor de reglas (R07): nunca sobre una deuda posiblemente prescrita, ni sobre el techo que
                  autorizó el cliente ({caso.techo_clp ? clp(caso.techo_clp) : "sin techo"}), ni sobre el máximo legal.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="grid gap-1 text-sm sm:col-span-3">
                  <span className="font-semibold">Deuda</span>
                  <select
                    value={seleccion?.deuda.id}
                    onChange={(e) => {
                      setDeudaId(e.target.value);
                      setMonto("");
                      setValidacion(null);
                    }}
                    className="rounded-marca border border-linea bg-panel px-3 py-2"
                  >
                    {negociables.map((v) => (
                      <option key={v.deuda.id} value={v.deuda.id}>
                        {v.deuda.acreedor} · corresponde {clp(v.despues)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1 text-sm sm:col-span-2">
                  <span className="font-semibold">Monto total (CLP)</span>
                  <input
                    inputMode="numeric"
                    value={monto || String(seleccion?.despues ?? "")}
                    onChange={(e) => {
                      setMonto(e.target.value.replace(/\D/g, ""));
                      setValidacion(null);
                    }}
                    className="num rounded-marca border border-linea bg-panel px-3 py-2"
                  />
                </label>
                <label className="grid gap-1 text-sm">
                  <span className="font-semibold">Cuotas</span>
                  <input
                    inputMode="numeric"
                    value={cuotas}
                    onChange={(e) => {
                      setCuotas(e.target.value.replace(/\D/g, ""));
                      setValidacion(null);
                    }}
                    className="num rounded-marca border border-linea bg-panel px-3 py-2"
                  />
                </label>
              </div>
              {validacion?.ok && (
                <div className="text-sm font-semibold text-defendida">
                  ✓ Oferta válida · techo {validacion.techo_clp ? clp(validacion.techo_clp) : "—"} · {validacion.reglas.join(" · ")}
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={validar} disabled={ocupado} className="rounded-marca border border-linea px-4 py-2 text-sm font-semibold hover:border-acento disabled:opacity-60">
                  Validar oferta
                </button>
                <button type="button" onClick={registrar} disabled={ocupado} className="rounded-marca bg-acento px-4 py-2 text-sm font-semibold text-acentotexto disabled:opacity-60">
                  Registrar acuerdo
                </button>
              </div>
            </div>
            <div className="grid content-start gap-3 rounded-marca bg-acento p-5 text-acentotexto">
              <div className="text-xs font-bold uppercase tracking-wider opacity-80">Guardia legal</div>
              <div className="titulo text-xl">La IA no decide lo legal</div>
              <p className="text-sm opacity-85">
                El agente propone, pero cada monto lo valida código determinista con tests. Prueba negociar la deuda posiblemente
                prescrita: el sistema la bloquea.
              </p>
              {vistas.some((v) => !v.negociable) && (
                <button type="button" onClick={negociarPrescrita} disabled={ocupado} className="justify-self-start rounded-marca bg-panel px-3 py-2 text-sm font-semibold text-texto disabled:opacity-60">
                  Intentar negociar la prescrita
                </button>
              )}
            </div>
          </section>
        )}

        {acuerdo && deudaAcuerdo && (
          <section className="grid gap-4 lg:grid-cols-[1fr_380px]">
            <div className="grid content-start gap-2 rounded-marca bg-defendidabg p-5 text-defendida">
              <div className="text-xs font-bold uppercase tracking-wider">Acuerdo validado por el motor de reglas</div>
              <div className="titulo text-2xl">
                {acuerdo.cuotas > 1 ? `${acuerdo.cuotas} cuotas` : "Pago único"} de <span className="num">{clp(acuerdo.monto_clp)}</span> con{" "}
                {deudaAcuerdo.acreedor}
              </div>
              <div className="text-sm">
                Le cobraban <span className="num">{clp(deudaAcuerdo.monto_capital_clp + deudaAcuerdo.gastos_cobranza_cobrados_clp)}</span> ·{" "}
                {acuerdo.validacion.reglas.join(" · ")} ok
              </div>
            </div>
            <div className="grid content-start gap-3 rounded-marca border border-linea bg-panel p-5">
              <h2 className="titulo text-base">Pago por Payku</h2>
              <p className="text-sm text-suave">
                Solo se paga al RUT del acreedor que aparece en el informe CMF (R08): <span className="num font-semibold text-texto">{deudaAcuerdo.rut_acreedor}</span>
              </p>
              {pago ? (
                <Link href={`/casos/${id}/pago/${pago.id}`} className="rounded-marca bg-acento px-4 py-2.5 text-center text-sm font-semibold text-acentotexto">
                  Ver pago {pago.estado === "success" ? "confirmado" : "pendiente"} →
                </Link>
              ) : (
                <>
                  <button type="button" onClick={() => pagar(deudaAcuerdo.rut_acreedor)} disabled={ocupado} className="rounded-marca bg-acento px-4 py-2.5 text-sm font-semibold text-acentotexto disabled:opacity-60">
                    {ocupado ? "Creando cobro…" : "Generar pago Payku →"}
                  </button>
                  <button type="button" onClick={() => pagar(RUT_ESTAFA)} disabled={ocupado} className="rounded-marca border border-ilegal px-3 py-2 text-xs font-semibold text-ilegal disabled:opacity-60">
                    Simular: un cobrador pide pagar a una cuenta personal
                  </button>
                </>
              )}
            </div>
          </section>
        )}
      </main>
    </>
  );
}
