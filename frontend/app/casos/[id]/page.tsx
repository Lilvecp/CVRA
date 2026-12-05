"use client";

import { useParams, useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Revelar } from "@/components/movimiento";
import { Aviso, Boton, CabeceraCaso, Chip, Encabezado, Girando, Pagina, PantallaCargando, PantallaError, Superficie, TONO } from "@/components/ui";
import { api, clp, ErrorApi, fecha, TIPO_DEUDA, type Acuerdo, type Pago, type Tono, type Validacion } from "@/lib/api";
import { useCaso, vistaDeuda } from "@/lib/caso";

// RUT de una persona que un "cobrador" pide usar para transferir: lo bloquea R08.
const RUT_ESTAFA = "15.111.222-6";

type Mensaje = { tono: Tono; titulo: string; motivos?: string[] };

const campo =
  "h-11 w-full rounded-xl bg-fondo px-3 text-base ring-1 ring-inset ring-linea transition-shadow duration-150 hover:ring-suave focus:ring-2 focus:ring-texto focus:outline-none";

export default function CasoPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { datos, error, recargar } = useCaso(id);

  const vistas = useMemo(() => (datos ? datos.deudas.map((d) => vistaDeuda(d, datos.hallazgos)) : []), [datos]);
  const negociables = vistas.filter((v) => v.negociable);

  const [deudaId, setDeudaId] = useState<string>("");
  const [monto, setMonto] = useState<string>("");
  const [cuotas, setCuotas] = useState("1");
  const [mensaje, setMensaje] = useState<Mensaje | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);

  if (error) return <PantallaError paso={0} mensaje={error} />;
  if (!datos) return <PantallaCargando paso={0} texto="Cargando el caso…" />;

  const { caso, acuerdos, pagos } = datos;
  const seleccion = vistas.find((v) => v.deuda.id === (deudaId || negociables[0]?.deuda.id));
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

  const oferta = () => ({ deuda_id: seleccion?.deuda.id, monto_clp: montoNum, cuotas: Number(cuotas) || 1 });

  const validar = () =>
    intentar("validar", async () => {
      const v = await api<Validacion>(`/casos/${id}/ofertas/validar`, { method: "POST", body: oferta() });
      setMensaje(
        v.ok
          ? { tono: "defendida", titulo: `Oferta válida · ${v.reglas.join(" · ")}` }
          : { tono: "ilegal", titulo: "La oferta no pasa R07", motivos: v.motivos },
      );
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

  const cambiar = (f: () => void) => {
    f();
    setMensaje(null);
  };

  return (
    <>
      <Encabezado paso={paso} />
      <Pagina>
        <CabeceraCaso nombre={caso.usuario.nombre ?? caso.id} rut={caso.usuario.rut} id={caso.id} plata={caso.plata_defendida_clp} />
        {caso.simulado && <Aviso tono="alerta" titulo="Caso simulado, generado por la API. No es un cliente real." />}

        <section aria-label="Resumen" className="grid gap-px overflow-hidden rounded-3xl bg-linea sm:grid-cols-3">
          <div className="bg-panel p-5">
            <div className="text-sm text-suave">Le cobran</div>
            <div className="cifra mt-1 text-3xl font-semibold">{clp(cobrado)}</div>
            <div className="mt-1 text-sm text-suave">{vistas.length} deudas del informe CMF</div>
          </div>
          <div className="bg-panel p-5">
            <div className="text-sm text-suave">Corresponde pagar</div>
            <div className="cifra mt-1 text-3xl font-semibold text-defendida">{clp(corresponde)}</div>
            <div className="mt-1 text-sm text-suave">Sin prescritas ni gastos ilegales</div>
          </div>
          <div className="bg-panel p-5">
            <div className="text-sm text-suave">Infracciones de cobranza</div>
            <div className={`cifra mt-1 text-3xl font-semibold ${infracciones.length ? "text-ilegal" : ""}`}>{infracciones.length}</div>
            <div className="mt-1 text-sm text-suave">{infracciones.length ? "Evidencia para el reclamo" : "Ninguna detectada"}</div>
          </div>
        </section>

        <section className="grid gap-4" aria-labelledby="titulo-deudas">
          <h2 id="titulo-deudas" className="text-xl font-semibold tracking-tight">
            Diagnóstico por deuda
          </h2>
          <div className="grid gap-4 lg:grid-cols-3">
            {vistas.map((v) => (
              <Superficie as="article" key={v.deuda.id} className="grid content-start gap-4">
                <div className="flex items-center justify-between gap-2">
                  <Chip tono={v.tono}>{v.etiqueta}</Chip>
                  {v.hallazgos.length > 0 && <span className="num text-xs text-suave">{v.hallazgos.map((h) => h.regla).join(" ")}</span>}
                </div>
                <div>
                  <h3 className="text-lg font-semibold tracking-tight">{v.deuda.acreedor}</h3>
                  <p className="text-sm text-suave">
                    {TIPO_DEUDA[v.deuda.tipo]}
                    {v.deuda.cobrador ? ` · cobra ${v.deuda.cobrador}` : ""} · vence {fecha(v.deuda.fecha_vencimiento)}
                  </p>
                </div>
                <div className="flex items-baseline gap-3">
                  <span className={`cifra text-3xl font-semibold ${v.antes !== v.despues ? TONO[v.tono].texto : ""}`}>{clp(v.despues)}</span>
                  {v.antes !== v.despues && (
                    <span className="cifra text-suave line-through">
                      <span className="sr-only">antes </span>
                      {clp(v.antes)}
                    </span>
                  )}
                </div>
                {v.hallazgos.length ? (
                  <ul className="grid gap-3 border-t border-linea pt-4 text-sm">
                    {v.hallazgos.map((h) => (
                      <li key={h.id}>
                        <p>{h.texto}</p>
                        <p className="num mt-1 text-xs text-suave">
                          {h.articulo.norma} art. {h.articulo.art}
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="border-t border-linea pt-4 text-sm">Vigente y con gastos dentro del tope. Se puede negociar una rebaja.</p>
                )}
                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-linea pt-4 text-sm">
                  <span className="font-medium">{v.negociable ? "Negociable" : "No se negocia · va a demanda"}</span>
                  {v.deuda.fuente && (
                    <span className="text-xs text-suave">
                      {v.deuda.fuente.archivo}
                      {v.deuda.fuente.pagina ? ` p. ${v.deuda.fuente.pagina}` : ""}
                    </span>
                  )}
                </div>
              </Superficie>
            ))}
          </div>
        </section>

        {!acuerdo && negociables.length === 0 && (
          <Aviso tono="neutro" titulo="No hay deudas negociables en este caso: todas van a demanda o a revisión del abogado." />
        )}

        {!acuerdo && negociables.length > 0 && (
          <Superficie className="grid gap-8 lg:grid-cols-[1fr_300px]">
            <form
              className="grid content-start gap-5"
              aria-labelledby="titulo-acuerdo"
              onSubmit={(e) => {
                e.preventDefault();
                registrar();
              }}
            >
              <div>
                <h2 id="titulo-acuerdo" className="text-xl font-semibold tracking-tight">
                  Proponer un acuerdo
                </h2>
                <p className="mt-1 text-sm text-suave">Valida la oferta antes de registrarla. Si no cumple las reglas, no se registra.</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-[1fr_1fr_120px]">
                <label className="grid gap-1.5 text-sm font-medium sm:col-span-3">
                  Deuda
                  <select value={seleccion?.deuda.id} onChange={(e) => cambiar(() => (setDeudaId(e.target.value), setMonto("")))} className={campo}>
                    {negociables.map((v) => (
                      <option key={v.deuda.id} value={v.deuda.id}>
                        {v.deuda.acreedor} · corresponde {clp(v.despues)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">
                  Monto total
                  <div className="relative">
                    <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-suave">$</span>
                    <input
                      inputMode="numeric"
                      autoComplete="off"
                      value={Number(monto || seleccion?.despues || 0).toLocaleString("es-CL")}
                      onChange={(e) => cambiar(() => setMonto(e.target.value.replace(/\D/g, "")))}
                      className={`cifra pl-7 ${campo}`}
                    />
                  </div>
                </label>
                <label className="grid gap-1.5 text-sm font-medium">
                  Cuotas
                  <input
                    inputMode="numeric"
                    autoComplete="off"
                    value={cuotas}
                    onChange={(e) => cambiar(() => setCuotas(e.target.value.replace(/\D/g, "")))}
                    className={`cifra ${campo}`}
                  />
                </label>
              </div>
              <div className="flex flex-wrap gap-2">
                <Boton type="submit" disabled={!!ocupado}>
                  {ocupado === "registrar" && <Girando />}
                  Registrar acuerdo
                </Boton>
                <Boton variante="secundario" onClick={validar} disabled={!!ocupado}>
                  {ocupado === "validar" && <Girando />}
                  Validar oferta
                </Boton>
              </div>
              <div aria-live="polite">
                <Revelar visible={!!mensaje} id={mensaje?.titulo}>
                  {mensaje && <Aviso tono={mensaje.tono} titulo={mensaje.titulo} motivos={mensaje.motivos} />}
                </Revelar>
              </div>
            </form>

            <aside className="grid content-start gap-3 border-t border-linea pt-6 text-sm lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8">
              <h3 className="font-semibold">El motor de reglas (R07) rechaza</h3>
              <ul className="grid gap-2 text-suave">
                <li>Ofertas sobre una deuda posiblemente prescrita</li>
                <li>Montos sobre el techo del cliente: {caso.techo_clp ? <span className="cifra font-medium text-texto">{clp(caso.techo_clp)}</span> : "sin techo"}</li>
                <li>Montos sobre lo que corresponde por ley</li>
              </ul>
              {bloqueada && (
                <Boton variante="texto" onClick={negociarPrescrita} disabled={!!ocupado} className="justify-self-start">
                  {ocupado === "prescrita" && <Girando />}
                  Probar con la deuda de {bloqueada.deuda.acreedor} →
                </Boton>
              )}
            </aside>
          </Superficie>
        )}

        {acuerdo && deudaAcuerdo && (
          <Superficie className="grid gap-8 lg:grid-cols-[1fr_340px]">
            <div className="grid content-start justify-items-start gap-2">
              <Chip tono="defendida">Acuerdo validado · {acuerdo.validacion.reglas.join(" ")}</Chip>
              <h2 className="titulo mt-2 text-2xl sm:text-3xl">
                {acuerdo.cuotas > 1 ? `${acuerdo.cuotas} cuotas` : "Pago único"} de <span className="cifra">{clp(acuerdo.monto_clp)}</span> con{" "}
                {deudaAcuerdo.acreedor}
              </h2>
              <p className="text-suave">
                Le cobraban <span className="cifra">{clp(deudaAcuerdo.monto_capital_clp + deudaAcuerdo.gastos_cobranza_cobrados_clp)}</span>.
              </p>
            </div>
            <div className="grid content-start gap-3 border-t border-linea pt-6 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8">
              <h3 className="font-semibold">Pago con Payku</h3>
              <p className="text-sm text-suave">
                La plata va solo al RUT del acreedor según el informe CMF: <span className="num text-texto">{deudaAcuerdo.rut_acreedor}</span>
              </p>
              {pago ? (
                <Boton href={`/casos/${id}/pago/${pago.id}`}>{pago.estado === "success" ? "Ver pago confirmado" : "Ver pago pendiente"}</Boton>
              ) : (
                <>
                  <Boton onClick={() => pagar(deudaAcuerdo.rut_acreedor, "pagar")} disabled={!!ocupado}>
                    {ocupado === "pagar" && <Girando />}
                    {ocupado === "pagar" ? "Creando cobro…" : "Generar pago Payku"}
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
          </Superficie>
        )}
      </Pagina>
    </>
  );
}
