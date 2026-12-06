"use client";

import { motion } from "motion/react";
import { useParams, useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { AbrirDemanda, BorradorDemanda, DocumentosCaso, useDocumentos } from "@/components/estudio/documentos";
import { CasoDerivado, LineaDeTiempo } from "@/components/estudio/linea-tiempo";
import { BandaMetricas } from "@/components/estudio/metricas";
import { PruebasDemo, type Prueba } from "@/components/estudio/pruebas";
import { CodigoRegla, ListaReglas, Regla } from "@/components/estudio/reglas";
import { IconoCheck, IconoFlechaDerecha } from "@/components/iconos";
import { Cambio, RESORTE, Revelar, Segmentado, Transicion } from "@/components/movimiento";
import { Aviso, Avatar, Boton, CabeceraCaso, Chip, Pagina, PantallaCargando, PantallaError, Senal, Tarjeta, TONO } from "@/components/ui";
import { api, clp, ErrorApi, fecha, mensajeHumano, SALIDA, TIPO_DEUDA, type Acuerdo, type Pago, type Tono, type Validacion, cobrosDeMas, prescritoDe } from "@/lib/api";
import { useCaso, vistaDeuda, type VistaDeuda } from "@/lib/caso";

// RUT de una persona que un "cobrador" pide usar para transferir: lo bloquea R08.
const RUT_ESTAFA = "15.111.222-6";
const CUOTAS = ["1", "3", "6", "12"] as const;
// Condiciones que el estudio exige en todo acuerdo (se mandan tal cual a la API).
const CONDICIONES = ["alzamiento_registro", "sin_reconocimiento_otras_deudas"];

type Origen = "accion" | "prueba";
const esPrescrita = (v: VistaDeuda) => v.hallazgos.some((h) => h.salida === "posiblemente_prescrita");
type Mensaje = { tono: Tono; titulo: string; motivos?: string[]; reglas?: string[]; origen: Origen };

function Resultado({ mensaje, origen }: { mensaje: Mensaje | null; origen: Origen }) {
  const visible = !!mensaje && mensaje.origen === origen;
  return (
    <div aria-live="polite">
      <Revelar visible={visible} id={mensaje?.titulo}>
        {mensaje && (
          <Aviso tono={mensaje.tono} titulo={mensaje.titulo} motivos={mensaje.motivos}>
            {mensaje.reglas && mensaje.reglas.length > 0 && (
              <div className="mt-2">
                <ListaReglas codigos={mensaje.reglas} tono={mensaje.tono} />
              </div>
            )}
          </Aviso>
        )}
      </Revelar>
    </div>
  );
}

export default function CasoPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { datos, error, recargar } = useCaso(id);
  const docs = useDocumentos(id, recargar);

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
  // Un caso derivado por prescripción abre en la deuda prescrita: lo primero es la demanda.
  const vista = vistas.find((v) => v.deuda.id === vistaId) ?? (caso.derivacion?.motivos.includes("prescripcion") ? vistas.find(esPrescrita) : undefined) ?? vistas[0];
  const prescritaElegida = vista && esPrescrita(vista) ? vista : undefined;
  // C-11: desde la tarjeta del caso derivado, la demanda en un clic.
  const derivadaPrescrita = caso.derivacion ? vistas.find(esPrescrita) : undefined;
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

  async function intentar(accion: string, origen: Origen, fn: () => Promise<void>) {
    setOcupado(accion);
    setMensaje(null);
    try {
      await fn();
    } catch (e) {
      const err = e as ErrorApi;
      const { titulo, motivos } = mensajeHumano(err, accion === "pagar" || accion === "estafa" ? "pago" : "acuerdo");
      setMensaje({
        tono: err.status === 422 ? "ilegal" : "alerta",
        titulo: err.status === 422 ? "Bloqueado: la ley no permite esto" : titulo,
        motivos,
        reglas: err.validacion?.reglas,
        origen,
      });
    } finally {
      setOcupado(null);
    }
  }

  const oferta = () => ({ deuda_id: seleccion?.deuda.id, monto_clp: montoNum, cuotas: Number(cuotas) });

  const validar = () =>
    intentar("validar", "prueba", async () => {
      const v = await api<Validacion>(`/casos/${id}/ofertas/validar`, { method: "POST", body: oferta() });
      setMensaje(
        v.ok
          ? { tono: "defendida", titulo: "La oferta cumple la ley. No se registró nada.", reglas: v.reglas, origen: "prueba" }
          : { tono: "ilegal", titulo: "La oferta no cumple la ley", motivos: mensajeHumano(new ErrorApi(422, "", v), "acuerdo").motivos, reglas: v.reglas, origen: "prueba" },
      );
    });

  const registrar = () =>
    intentar("registrar", "accion", async () => {
      await api<Acuerdo>(`/casos/${id}/acuerdos`, { method: "POST", body: { ...oferta(), condiciones: CONDICIONES } });
      await recargar();
    });

  const negociarPrescrita = () =>
    intentar("prescrita", "prueba", async () => {
      if (!bloqueada) return;
      await api(`/casos/${id}/acuerdos`, { method: "POST", body: { deuda_id: bloqueada.deuda.id, monto_clp: 100000, cuotas: 1 } });
    });

  const pagar = (rut: string, accion: "pagar" | "estafa") =>
    intentar(accion, accion === "estafa" ? "prueba" : "accion", async () => {
      const p = await api<Pago>(`/casos/${id}/pagos`, { method: "POST", body: { acuerdo_id: acuerdo!.id, beneficiario_rut: rut } });
      router.push(`/casos/${id}/pago/${p.id}`, { transitionTypes: ["nav-forward"] });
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

  const pruebas: Prueba[] = [];
  if (!acuerdo && seleccion)
    pruebas.push({ id: "validar", boton: "Validar sin registrar", queMuestra: "Revisa la oferta de arriba con la ley sin guardar ningún acuerdo.", accion: validar });
  if (!acuerdo && bloqueada)
    pruebas.push({
      id: "prescrita",
      boton: `Probar con ${bloqueada.deuda.acreedor}`,
      queMuestra: "Muestra el bloqueo al intentar acordar una deuda posiblemente prescrita.",
      accion: negociarPrescrita,
      regla: "R07",
    });
  if (acuerdo && deudaAcuerdo && !pago)
    pruebas.push({
      id: "estafa",
      boton: "Probar: pagar a una cuenta personal",
      queMuestra: "Muestra el bloqueo de un pago a una cuenta que no es del acreedor.",
      accion: () => pagar(RUT_ESTAFA, "estafa"),
      regla: "R08",
    });

  return (
    <Transicion>
      <Pagina>
        <CabeceraCaso
          nombre={(caso.usuario.nombre ?? caso.id).replace(/\s*\(simulado\)\s*$/i, "")}
          rut={caso.usuario.rut}
          id={caso.id}
          plata={cobrosDeMas(caso)}
          prescrito={prescritoDe(caso)}
          paso={paso}
        />
        {caso.simulado && <Aviso tono="neutro" titulo="Caso de prueba, creado para la demo. No es un cliente real." />}
        {caso.derivacion && (
          <CasoDerivado
            derivacion={caso.derivacion}
            accion={derivadaPrescrita && <AbrirDemanda casoId={id} docs={docs} deudaId={derivadaPrescrita.deuda.id} />}
          />
        )}

        <BandaMetricas
          etiqueta="Resumen del caso"
          metricas={[
            {
              etiqueta: "Le cobran",
              valor: <span className="cifra">{clp(cobrado)}</span>,
              detalle: `${vistas.length} ${vistas.length === 1 ? "deuda" : "deudas"} del informe CMF`,
            },
            {
              etiqueta: "Corresponde pagar",
              valor: <span className="cifra">{clp(corresponde)}</span>,
              detalle: "Sin las posiblemente prescritas ni los gastos ilegales",
              clase: "text-defendida",
            },
            {
              etiqueta: "Cobranza abusiva",
              valor: <span className="cifra">{infracciones.length}</span>,
              detalle: infracciones.length ? "Infracciones, evidencia para el reclamo" : "Ninguna detectada",
              clase: infracciones.length ? "text-ilegal" : "",
            },
          ]}
        />

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
          <div className="grid gap-6">
            {/* Deudas: lista seleccionable y detalle de la elegida */}
            <Tarjeta className="overflow-hidden" aria-labelledby="titulo-deudas">
              <h2 id="titulo-deudas" className="subtitulo px-5 pt-5 pb-3 sm:px-6">
                Deudas del informe
              </h2>
              <ul className="grid gap-1 px-2 sm:px-3">
                {vistas.map((v) => {
                  const activa = v.deuda.id === vista?.deuda.id;
                  return (
                    <li key={v.deuda.id}>
                      <button
                        type="button"
                        aria-pressed={activa}
                        onClick={() => elegirDeuda(v.deuda.id)}
                        className="relative grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 rounded-2xl px-3 py-3 text-left transition-colors duration-150 hover:bg-hover"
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
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm text-suave">
                        {TIPO_DEUDA[vista.deuda.tipo]}
                        {vista.deuda.cobrador ? `, cobra ${vista.deuda.cobrador}` : ""}. Vence el {fecha(vista.deuda.fecha_vencimiento)}.
                      </p>
                      {vista.negociable ? <Chip tono="defendida">Se puede negociar</Chip> : <Chip tono={vista.tono}>No se negocia</Chip>}
                    </div>
                    {vista.hallazgos.length ? (
                      <ol className="grid gap-2.5">
                        {vista.hallazgos.map((h) => (
                          <li key={h.id} className="grid gap-1.5 rounded-2xl bg-fondo p-4">
                            <Regla codigo={h.regla} tono={SALIDA[h.salida].tono} className="text-sm font-semibold" />
                            <p className="text-[15px] leading-relaxed">{h.texto}</p>
                            <p className="text-xs text-tenue">
                              {h.articulo.norma}, art. {h.articulo.art}
                            </p>
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <p className="rounded-2xl bg-fondo p-4 text-[15px]">Vigente y con gastos dentro del tope. Se puede negociar una rebaja.</p>
                    )}
                    {vista.deuda.fuente && (
                      <p className="text-xs text-tenue">
                        Fuente: {vista.deuda.fuente.archivo}
                        {vista.deuda.fuente.pagina ? `, página ${vista.deuda.fuente.pagina}` : ""}
                      </p>
                    )}
                  </Cambio>
                </div>
              )}
            </Tarjeta>
            <DocumentosCaso casoId={id} docs={docs} deudas={datos.deudas} />
            <LineaDeTiempo eventos={datos.eventos} />
          </div>

          {/* Columna de acción, siempre a la vista */}
          <div className="grid gap-4 lg:sticky lg:top-24">
            {/* Deuda posiblemente prescrita: no se negocia, se prepara la demanda (C-2) */}
            {prescritaElegida && <BorradorDemanda casoId={id} docs={docs} deuda={prescritaElegida.deuda} />}

            {!acuerdo && !prescritaElegida && negociables.length === 0 && (
              <Tarjeta className="grid gap-1 p-5 sm:p-6">
                <h2 className="subtitulo">No hay deudas para negociar</h2>
                <p className="text-sm text-suave">Todas son posiblemente prescritas o están en revisión del abogado. No se negocian ni se reconocen.</p>
              </Tarjeta>
            )}

            {!acuerdo && seleccion && !prescritaElegida && (
              <Tarjeta as="div" className="p-5 sm:p-6">
                <form
                  className="grid gap-5"
                  aria-labelledby="titulo-acuerdo"
                  onSubmit={(e) => {
                    e.preventDefault();
                    registrar();
                  }}
                >
                  <div className="grid gap-1.5">
                    <h2 id="titulo-acuerdo" className="subtitulo">
                      Proponer un acuerdo
                    </h2>
                    <p className="text-sm text-suave">Cada oferta se revisa con la ley antes de registrarse.</p>
                    <Regla codigo="R07" tono="acento" className="text-sm" />
                  </div>

                  {negociables.length > 1 && (
                    <div className="grid gap-2">
                      <span className="text-sm font-medium text-suave">Deuda</span>
                      <Segmentado
                        ancho
                        etiqueta="Deuda a negociar"
                        grupo="deuda-acuerdo"
                        valor={seleccion.deuda.id}
                        onCambio={(d) => (setDeudaId(d), setVistaId(d), setMonto(""), limpiar())}
                        opciones={negociables.map((v) => ({ id: v.deuda.id, nombre: v.deuda.acreedor }))}
                      />
                    </div>
                  )}

                  <div className="grid gap-2">
                    <label htmlFor="monto-acuerdo" className="text-sm font-medium text-suave">
                      Monto total
                    </label>
                    <div className="flex items-baseline gap-1 rounded-[14px] bg-fondo px-4 py-3 ring-1 ring-linea transition-shadow duration-150 ring-inset focus-within:ring-2 focus-within:ring-acento">
                      <span className="font-display text-[26px] font-bold text-tenue">$</span>
                      <input
                        id="monto-acuerdo"
                        inputMode="numeric"
                        autoComplete="off"
                        value={montoNum.toLocaleString("es-CL")}
                        onChange={(e) => (setMonto(e.target.value.replace(/\D/g, "") || "0"), limpiar())}
                        aria-describedby="ayuda-monto"
                        className="cifra font-display w-full bg-transparent text-[26px] font-extrabold tracking-[-0.03em] outline-none"
                      />
                    </div>
                    <p id="ayuda-monto" className="text-[13px] text-suave">
                      Corresponde {clp(seleccion.despues)}.{caso.techo_clp ? ` Techo del cliente: ${clp(caso.techo_clp)}.` : ""}
                    </p>
                  </div>

                  <div className="grid gap-2">
                    <span className="text-sm font-medium text-suave">Cuotas</span>
                    <Segmentado
                      ancho
                      etiqueta="Cuotas"
                      grupo="cuotas"
                      valor={cuotas}
                      onCambio={(c) => (setCuotas(c), limpiar())}
                      opciones={CUOTAS.map((c) => ({ id: c, nombre: c === "1" ? "Contado" : c }))}
                    />
                  </div>

                  <ul className="grid gap-1.5 text-sm text-suave" aria-label="Condiciones del acuerdo">
                    <li className="flex items-start gap-2">
                      <IconoCheck className="mt-0.5 h-4 w-4 flex-none text-defendida" />
                      El acreedor alza el registro de morosidad al pagar
                    </li>
                    <li className="flex items-start gap-2">
                      <IconoCheck className="mt-0.5 h-4 w-4 flex-none text-defendida" />
                      El cliente no reconoce otras deudas
                    </li>
                  </ul>

                  <Boton type="submit" cargando={ocupado === "registrar"} disabled={!!ocupado}>
                    Registrar acuerdo
                  </Boton>
                  <Resultado mensaje={mensaje} origen="accion" />
                </form>
              </Tarjeta>
            )}

            {acuerdo && deudaAcuerdo && (
              <Tarjeta as="div" className="grid gap-5 p-5 sm:p-6">
                <div className="grid gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Chip tono="defendida">
                      <IconoCheck className="h-3.5 w-3.5" />
                      Acuerdo revisado con la ley
                    </Chip>
                    {acuerdo.validacion.reglas.map((r) => (
                      <CodigoRegla key={r} codigo={r} tono="defendida" />
                    ))}
                  </div>
                  <div className="cifra font-display text-[34px] leading-tight font-extrabold tracking-[-0.035em]">{clp(acuerdo.monto_clp)}</div>
                  <p className="text-suave">
                    {acuerdo.cuotas > 1 ? `${acuerdo.cuotas} cuotas` : "Pago único"} con {deudaAcuerdo.acreedor}. Le cobraban{" "}
                    <span className="cifra line-through">{clp(deudaAcuerdo.monto_capital_clp + deudaAcuerdo.gastos_cobranza_cobrados_clp)}</span>.
                  </p>
                </div>
                <div className="grid gap-3 border-t border-linea pt-5">
                  <div className="grid gap-1.5 text-sm">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-suave">Destino del pago</span>
                      <span className="num">{deudaAcuerdo.rut_acreedor}</span>
                    </div>
                    <Regla codigo="R08" tono="defendida" className="text-[13px] text-suave" />
                  </div>
                  {pago ? (
                    <div className="grid gap-2">
                      <Boton href={`/casos/${id}/pago/${pago.id}`} direccion="adelante">
                        {pago.estado === "success" ? "Ver pago confirmado" : "Ver pago pendiente"}
                        <IconoFlechaDerecha className="h-4 w-4" />
                      </Boton>
                      {pago.estado === "success" && (
                        <Boton variante="secundario" href={`/casos/${id}/cerrado`} direccion="adelante">
                          Ver el cierre del caso
                        </Boton>
                      )}
                    </div>
                  ) : (
                    <Boton onClick={() => pagar(deudaAcuerdo.rut_acreedor, "pagar")} cargando={ocupado === "pagar"} disabled={!!ocupado}>
                      {ocupado === "pagar" ? "Creando el cobro…" : "Generar pago con Payku"}
                    </Boton>
                  )}
                  <Resultado mensaje={mensaje} origen="accion" />
                </div>
              </Tarjeta>
            )}

            {pruebas.length > 0 && (
              <PruebasDemo pruebas={pruebas} ocupado={ocupado}>
                <Resultado mensaje={mensaje} origen="prueba" />
              </PruebasDemo>
            )}
          </div>
        </div>
      </Pagina>
    </Transicion>
  );
}
