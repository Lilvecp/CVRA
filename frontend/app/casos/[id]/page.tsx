"use client";

import { motion } from "motion/react";
import { useParams, useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { IconoEscudo } from "@/components/iconos";
import { Cambio, RESORTE, Revelar, Segmentado } from "@/components/movimiento";
import { Aviso, Avatar, Boton, CabeceraCaso, Girando, Pagina, PantallaCargando, PantallaError, Senal, Tarjeta, TONO } from "@/components/ui";
import { api, clp, ErrorApi, fecha, TIPO_DEUDA, type Acuerdo, type Pago, type Tono, type Validacion } from "@/lib/api";
import { useCaso, vistaDeuda } from "@/lib/caso";

// RUT de una persona que un "cobrador" pide usar para transferir: lo bloquea R08.
const RUT_ESTAFA = "15.111.222-6";
const CUOTAS = ["1", "3", "6", "12"] as const;

type Mensaje = { tono: Tono; titulo: string; motivos?: string[] };

export default function CasoPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { datos, error, recargar } = useCaso(id);

  const vistas = useMemo(() => (datos ? datos.deudas.map((d) => vistaDeuda(d, datos.hallazgos)) : []), [datos]);
  const negociables = vistas.filter((v) => v.negociable);

  const [vistaId, setVistaId] = useState("");
  const [deudaId, setDeudaId] = useState("");
  const [monto, setMonto] = useState("");
  const [cuotas, setCuotas] = useState<(typeof CUOTAS)[number]>("1");
  const [mensaje, setMensaje] = useState<Mensaje | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);

  if (error) return <PantallaError mensaje={error} />;
  if (!datos) return <PantallaCargando texto="Cargando el caso…" />;

  const { caso, acuerdos, pagos } = datos;
  const vista = vistas.find((v) => v.deuda.id === vistaId) ?? vistas[0];
  const seleccion = negociables.find((v) => v.deuda.id === deudaId) ?? negociables[0];
  const montoNum = Number(monto || seleccion?.despues || 0);
  const acuerdo: Acuerdo | undefined = acuerdos[acuerdos.length - 1];
  const pago: Pago | undefined = pagos[pagos.length - 1];
  const deudaAcuerdo = acuerdo ? datos.deudas.find((d) => d.id === acuerdo.deuda_id) : undefined;
  const paso = pago?.estado === "success" ? 3 : pago ? 2 : acuerdo ? 1 : 0;

  const cobrado = vistas.reduce((s, v) => s + v.antes, 0);
  const corresponde = vistas.reduce((s, v) => s + v.despues, 0);
  const infracciones = datos.hallazgos.filter((h) => h.salida === "infraccion_cobranza");
  const bloqueada = vistas.find((v) => !v.negociable);

  async function intentar(accion: string, fn: () => Promise<void>) {
    setOcupado(accion);
    setMensaje(null);
    try {
      await fn();
    } catch (e) {
      const err = e as ErrorApi;
      setMensaje({
        tono: err.status === 422 ? "ilegal" : "alerta",
        titulo: err.status === 422 ? "Bloqueado por las reglas" : err.status === 502 ? "Payku no respondió. Intenta de nuevo." : err.message,
        motivos: err.validacion?.motivos ?? (err.status === 422 || err.status === 502 ? [err.message] : undefined),
      });
    } finally {
      setOcupado(null);
    }
  }

  const oferta = () => ({ deuda_id: seleccion?.deuda.id, monto_clp: montoNum, cuotas: Number(cuotas) });

  const validar = () =>
    intentar("validar", async () => {
      const v = await api<Validacion>(`/casos/${id}/ofertas/validar`, { method: "POST", body: oferta() });
      setMensaje(v.ok ? { tono: "defendida", titulo: `Oferta válida · ${v.reglas.join(" · ")}` } : { tono: "ilegal", titulo: "La oferta no pasa R07", motivos: v.motivos });
    });

  const registrar = () =>
    intentar("registrar", async () => {
      await api<Acuerdo>(`/casos/${id}/acuerdos`, {
        method: "POST",
        body: { ...oferta(), condiciones: ["alzamiento_registro", "sin_reconocimiento_otras_deudas"] },
      });
      await recargar();
    });

  const negociarPrescrita = () =>
    intentar("prescrita", async () => {
      if (!bloqueada) return;
      await api(`/casos/${id}/acuerdos`, { method: "POST", body: { deuda_id: bloqueada.deuda.id, monto_clp: 100000, cuotas: 1 } });
    });

  const pagar = (rut: string, accion: string) =>
    intentar(accion, async () => {
      const p = await api<Pago>(`/casos/${id}/pagos`, { method: "POST", body: { acuerdo_id: acuerdo!.id, beneficiario_rut: rut } });
      router.push(`/casos/${id}/pago/${p.id}`);
    });

  const limpiar = () => setMensaje(null);
  const elegirDeuda = (d: string) => {
    setVistaId(d);
    if (negociables.some((v) => v.deuda.id === d)) {
      setDeudaId(d);
      setMonto("");
      limpiar();
    }
  };

  return (
    <Pagina>
      <CabeceraCaso nombre={caso.usuario.nombre ?? caso.id} rut={caso.usuario.rut} id={caso.id} plata={caso.plata_defendida_clp} paso={paso} />
      {caso.simulado && <Aviso tono="alerta" titulo="Caso simulado, generado por la API. No es un cliente real." />}

      <Tarjeta className="grid divide-y divide-linea sm:grid-cols-3 sm:divide-x sm:divide-y-0" aria-label="Resumen">
        {[
          ["Le cobran", clp(cobrado), `${vistas.length} deudas del informe CMF`, ""],
          ["Corresponde pagar", clp(corresponde), "Sin prescritas ni gastos ilegales", "text-defendida"],
          ["Infracciones de cobranza", String(infracciones.length), infracciones.length ? "Evidencia para el reclamo" : "Ninguna detectada", infracciones.length ? "text-ilegal" : ""],
        ].map(([t, v, d, c]) => (
          <div key={t} className="px-5 py-4 sm:px-6 sm:py-5">
            <div className="text-sm text-suave">{t}</div>
            <div className={`cifra mt-0.5 text-[26px] font-semibold ${c}`}>{v}</div>
            <div className="text-sm text-tenue">{d}</div>
          </div>
        ))}
      </Tarjeta>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        {/* Deudas: lista seleccionable y detalle de la elegida */}
        <Tarjeta className="overflow-hidden" aria-labelledby="titulo-deudas">
          <h2 id="titulo-deudas" className="px-5 pt-5 pb-3 text-lg font-semibold tracking-tight sm:px-6">
            Deudas del informe
          </h2>
          <ul className="grid gap-1 px-2 sm:px-3" role="list">
            {vistas.map((v) => {
              const activa = v.deuda.id === vista?.deuda.id;
              return (
                <li key={v.deuda.id}>
                  <button
                    type="button"
                    aria-pressed={activa}
                    onClick={() => elegirDeuda(v.deuda.id)}
                    className="relative grid w-full grid-cols-[auto_1fr_auto] items-center gap-4 rounded-2xl px-3 py-3 text-left transition-colors duration-150 hover:bg-hover"
                  >
                    {activa && <motion.span layoutId="deuda-activa" transition={RESORTE} className="absolute inset-0 rounded-2xl bg-hundido/70" aria-hidden="true" />}
                    <span className="relative">
                      <Avatar texto={v.deuda.acreedor} tono={v.tono} />
                    </span>
                    <span className="relative min-w-0">
                      <span className="block truncate font-medium">{v.deuda.acreedor}</span>
                      <Senal tono={v.tono}>{v.etiqueta}</Senal>
                    </span>
                    <span className="relative text-right">
                      <span className={`cifra block font-semibold ${v.antes !== v.despues ? TONO[v.tono].texto : ""}`}>{clp(v.despues)}</span>
                      {v.antes !== v.despues && <span className="cifra block text-[13px] text-tenue line-through">{clp(v.antes)}</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          {vista && (
            <div className="mt-3 border-t border-linea px-5 py-5 sm:px-6">
              <Cambio clave={vista.deuda.id} desplazar={8} className="grid gap-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-sm text-suave">
                    {TIPO_DEUDA[vista.deuda.tipo]}
                    {vista.deuda.cobrador ? ` · cobra ${vista.deuda.cobrador}` : ""} · vence {fecha(vista.deuda.fecha_vencimiento)}
                  </p>
                  <span className="text-sm font-medium">{vista.negociable ? "Negociable" : "No se negocia · va a demanda"}</span>
                </div>
                {vista.hallazgos.length ? (
                  <ol className="grid gap-3">
                    {vista.hallazgos.map((h) => (
                      <li key={h.id} className="grid grid-cols-[auto_1fr] gap-3 rounded-2xl bg-fondo p-4">
                        <span className="num pt-0.5 text-xs font-medium text-suave">{h.regla}</span>
                        <div>
                          <p className="text-[15px]">{h.texto}</p>
                          <p className="num mt-1 text-xs text-tenue">
                            {h.articulo.norma} art. {h.articulo.art}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="rounded-2xl bg-fondo p-4 text-[15px]">Vigente y con gastos dentro del tope. Se puede negociar una rebaja.</p>
                )}
                {vista.deuda.fuente && (
                  <p className="text-xs text-tenue">
                    Fuente: {vista.deuda.fuente.archivo}
                    {vista.deuda.fuente.pagina ? `, p. ${vista.deuda.fuente.pagina}` : ""}
                  </p>
                )}
              </Cambio>
            </div>
          )}
        </Tarjeta>

        {/* Siguiente paso, siempre a la vista */}
        <div className="grid gap-4 lg:sticky lg:top-24">
          <Tarjeta as="div" className="flex items-center justify-between gap-4 p-5">
            <div>
              <p className="font-medium">Suscripción Quita</p>
              <p className="text-sm text-suave">
                {caso.suscripcion?.estado === "active"
                  ? `Activa · ${clp(caso.suscripcion.monto_clp)} al mes`
                  : caso.suscripcion?.estado === "pending"
                    ? "Falta inscribir la tarjeta"
                    : `${clp(caso.suscripcion?.monto_clp ?? 9990)} al mes · diagnóstico gratis`}
              </p>
            </div>
            {caso.suscripcion?.estado === "active" ? (
              <Senal tono="defendida">Activa</Senal>
            ) : (
              <Boton variante="secundario" href={`/casos/${id}/suscripcion`}>
                {caso.suscripcion?.estado === "pending" ? "Continuar" : "Suscribirme"}
              </Boton>
            )}
          </Tarjeta>

          {!acuerdo && negociables.length === 0 && (
            <Tarjeta className="p-6">
              <p className="font-medium">No hay deudas negociables</p>
              <p className="mt-1 text-sm text-suave">Todas van a demanda o a revisión del abogado.</p>
            </Tarjeta>
          )}

          {!acuerdo && seleccion && (
            <Tarjeta as="div" className="p-5 sm:p-6">
              <form
                className="grid gap-5"
                aria-labelledby="titulo-acuerdo"
                onSubmit={(e) => {
                  e.preventDefault();
                  registrar();
                }}
              >
                <div>
                  <h2 id="titulo-acuerdo" className="text-lg font-semibold tracking-tight">
                    Proponer un acuerdo
                  </h2>
                  <p className="text-sm text-suave">El motor de reglas valida cada oferta (R07).</p>
                </div>

                {negociables.length > 1 && (
                  <Segmentado
                    ancho
                    etiqueta="Deuda a negociar"
                    grupo="deuda-acuerdo"
                    valor={seleccion.deuda.id}
                    onCambio={(d) => (setDeudaId(d), setVistaId(d), setMonto(""), limpiar())}
                    opciones={negociables.map((v) => ({ id: v.deuda.id, nombre: v.deuda.acreedor }))}
                  />
                )}

                <label className="grid gap-1 rounded-2xl bg-fondo px-4 py-3 ring-texto transition-shadow duration-150 focus-within:ring-2">
                  <span className="text-sm text-suave">Monto total</span>
                  <span className="flex items-baseline gap-1">
                    <span className="text-[28px] font-semibold text-tenue">$</span>
                    <input
                      inputMode="numeric"
                      autoComplete="off"
                      aria-label="Monto total en pesos"
                      value={montoNum.toLocaleString("es-CL")}
                      onChange={(e) => (setMonto(e.target.value.replace(/\D/g, "") || "0"), limpiar())}
                      className="cifra w-full bg-transparent text-[28px] font-semibold outline-none"
                    />
                  </span>
                  <span className="text-[13px] text-suave">
                    Corresponde {clp(seleccion.despues)}
                    {caso.techo_clp ? ` · techo del cliente ${clp(caso.techo_clp)}` : ""}
                  </span>
                </label>

                <div className="grid gap-2">
                  <span className="text-sm text-suave" id="etq-cuotas">
                    Cuotas
                  </span>
                  <Segmentado ancho etiqueta="Cuotas" grupo="cuotas" valor={cuotas} onCambio={(c) => (setCuotas(c), limpiar())} opciones={CUOTAS.map((c) => ({ id: c, nombre: c === "1" ? "Contado" : c }))} />
                </div>

                <div className="grid gap-2">
                  <Boton type="submit" disabled={!!ocupado}>
                    {ocupado === "registrar" && <Girando />}
                    Registrar acuerdo
                  </Boton>
                  <Boton variante="secundario" onClick={validar} disabled={!!ocupado}>
                    {ocupado === "validar" && <Girando />}
                    Validar sin registrar
                  </Boton>
                </div>
                <div aria-live="polite">
                  <Revelar visible={!!mensaje} id={mensaje?.titulo}>
                    {mensaje && <Aviso tono={mensaje.tono} titulo={mensaje.titulo} motivos={mensaje.motivos} />}
                  </Revelar>
                </div>
              </form>
            </Tarjeta>
          )}

          {!acuerdo && bloqueada && (
            <Tarjeta as="div" className="flex items-start gap-3 p-5">
              <IconoEscudo className="mt-0.5 h-5 w-5 flex-none text-prescrita" />
              <div className="grid gap-1">
                <p className="text-sm">R07 no deja negociar una deuda posiblemente prescrita.</p>
                <Boton variante="texto" onClick={negociarPrescrita} disabled={!!ocupado} className="text-sm">
                  {ocupado === "prescrita" && <Girando />}
                  Probar con {bloqueada.deuda.acreedor}
                </Boton>
              </div>
            </Tarjeta>
          )}

          {acuerdo && deudaAcuerdo && (
            <Tarjeta as="div" className="grid gap-5 p-5 sm:p-6">
              <div className="grid gap-1">
                <Senal tono="defendida">Acuerdo validado · {acuerdo.validacion.reglas.join(" ")}</Senal>
                <div className="cifra mt-1 text-[34px] leading-tight font-semibold">{clp(acuerdo.monto_clp)}</div>
                <p className="text-suave">
                  {acuerdo.cuotas > 1 ? `${acuerdo.cuotas} cuotas` : "Pago único"} con {deudaAcuerdo.acreedor} · le cobraban{" "}
                  <span className="cifra line-through">{clp(deudaAcuerdo.monto_capital_clp + deudaAcuerdo.gastos_cobranza_cobrados_clp)}</span>
                </p>
              </div>
              <div className="grid gap-3 border-t border-linea pt-5">
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-suave">Destino del pago (R08)</span>
                  <span className="num">{deudaAcuerdo.rut_acreedor}</span>
                </div>
                {pago ? (
                  <Boton href={`/casos/${id}/pago/${pago.id}`}>{pago.estado === "success" ? "Ver pago confirmado" : "Ver pago pendiente"}</Boton>
                ) : (
                  <>
                    <Boton onClick={() => pagar(deudaAcuerdo.rut_acreedor, "pagar")} disabled={!!ocupado}>
                      {ocupado === "pagar" && <Girando />}
                      {ocupado === "pagar" ? "Creando cobro…" : "Generar pago con Payku"}
                    </Boton>
                    <Boton variante="peligro" onClick={() => pagar(RUT_ESTAFA, "estafa")} disabled={!!ocupado}>
                      {ocupado === "estafa" && <Girando />}
                      Probar: pagar a una cuenta personal
                    </Boton>
                  </>
                )}
                <div aria-live="polite">
                  <Revelar visible={!!mensaje} id={mensaje?.titulo}>
                    {mensaje && <Aviso tono={mensaje.tono} titulo={mensaje.titulo} motivos={mensaje.motivos} />}
                  </Revelar>
                </div>
              </div>
            </Tarjeta>
          )}
        </div>
      </div>
    </Pagina>
  );
}
