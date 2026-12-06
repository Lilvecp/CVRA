"use client";

import { motion } from "motion/react";
import { useParams, useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { AbrirDemanda, BorradorDemanda, DocumentosCaso, useDocumentos } from "@/components/estudio/documentos";
import { CasoDerivado, LineaDeTiempo } from "@/components/estudio/linea-tiempo";
import { BandaMetricas } from "@/components/estudio/metricas";
import { CabeceraPanel, Entra, Opciones, Punto } from "@/components/estudio/piezas";
import { PruebasDemo, type Prueba } from "@/components/estudio/pruebas";
import { RegistrarSinAcuerdo, SiguientesPasos, ultimoSinAcuerdo } from "@/components/estudio/sin-acuerdo";
import { CodigoRegla, ListaReglas, Regla } from "@/components/estudio/reglas";
import { IconoCheck, IconoFlechaDerecha } from "@/components/iconos";
import { Cambio, RESORTE, Revelar, Transicion } from "@/components/movimiento";
import { Aviso, Boton, CabeceraCaso, Pagina, PantallaCargando, PantallaError, Senal, Tarjeta } from "@/components/ui";
import { api, clp, ErrorApi, fecha, mensajeHumano, SALIDA, TIPO_DEUDA, type Acuerdo, type Pago, type Tono, type Validacion, cobrosDeMas, prescritoDe } from "@/lib/api";
import { useCaso, vistaDeuda, type VistaDeuda } from "@/lib/caso";

// RUT de una persona que un "cobrador" pide usar para transferir: lo bloquea R08.
const RUT_ESTAFA = "15.111.222-6";
const CUOTAS = ["1", "3", "6", "12"] as const;
// Condiciones que el estudio exige en todo acuerdo (se mandan tal cual a la API).
const CONDICIONES = ["alzamiento_registro", "sin_reconocimiento_otras_deudas"];

type Origen = "accion" | "prueba";
const esPrescrita = (v: VistaDeuda) => v.hallazgos.some((h) => h.salida === "posiblemente_prescrita");
type Mensaje = {
  tono: Tono;
  titulo: string;
  motivos?: string[];
  reglas?: string[];
  origen: Origen;
};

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
  const { datos, error, status, recargar } = useCaso(id);
  const docs = useDocumentos(id, recargar);

  const vistas = useMemo(() => (datos ? datos.deudas.map((d) => vistaDeuda(d, datos.hallazgos)) : []), [datos]);
  const negociables = vistas.filter((v) => v.negociable);

  const [vistaId, setVistaId] = useState("");
  const [deudaId, setDeudaId] = useState("");
  const [monto, setMonto] = useState("");
  const [cuotas, setCuotas] = useState<(typeof CUOTAS)[number]>("1");
  const [mensaje, setMensaje] = useState<Mensaje | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  // D105: tras un "sin acuerdo" se ven los siguientes pasos; "Nueva oferta" vuelve al formulario.
  const [otraOferta, setOtraOferta] = useState(false);

  if (status === 404)
    return (
      <Pagina>
        <Tarjeta className="grid max-w-xl gap-4 p-6">
          <h1 className="titular">No encontramos este caso</h1>
          <p className="text-[15px] leading-relaxed text-suave">Puede que el enlace esté incompleto o que el caso ya no esté en la bandeja. Vuelve a la bandeja para elegir otro.</p>
          <Boton variante="secundario" href="/casos" direccion="atras" className="w-fit">
            Volver a la bandeja
          </Boton>
        </Tarjeta>
      </Pagina>
    );
  if (error) return <PantallaError mensaje={error} />;
  if (!datos) return <PantallaCargando texto="Cargando el caso…" />;

  const { caso, acuerdos, pagos } = datos;
  // Un caso derivado por prescripción abre en la deuda prescrita: lo primero es la demanda.
  const vista = vistas.find((v) => v.deuda.id === vistaId) ?? (caso.derivacion?.motivos.includes("prescripcion") ? vistas.find(esPrescrita) : undefined) ?? vistas[0];
  const prescritaElegida = vista && esPrescrita(vista) ? vista : undefined;
  // C-11: desde la tarjeta del caso derivado, la demanda en un clic.
  const derivadaPrescrita = caso.derivacion ? vistas.find(esPrescrita) : undefined;
  // Acreedores del motivo "prescripción" (mismas reglas que usa la API para derivar: R01, R06, R01b).
  const acreedoresPrescripcion = vistas.filter((v) => v.hallazgos.some((h) => ["R01", "R06", "R01b"].includes(h.regla))).map((v) => v.deuda.acreedor);
  const seleccion = negociables.find((v) => v.deuda.id === deudaId) ?? negociables[0];
  const montoNum = Number(monto || seleccion?.despues || 0);
  const acuerdo: Acuerdo | undefined = acuerdos[acuerdos.length - 1];
  const pago: Pago | undefined = pagos[pagos.length - 1];
  const deudaAcuerdo = acuerdo ? datos.deudas.find((d) => d.id === acuerdo.deuda_id) : undefined;
  const paso = pago?.estado === "success" ? 3 : pago ? 2 : acuerdo ? 1 : 0;
  const sinAcuerdo = !acuerdo && seleccion ? ultimoSinAcuerdo(datos.eventos, seleccion.deuda.id) : undefined;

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

  const oferta = () => ({
    deuda_id: seleccion?.deuda.id,
    monto_clp: montoNum,
    cuotas: Number(cuotas),
  });

  const validar = () =>
    intentar("validar", "prueba", async () => {
      const v = await api<Validacion>(`/casos/${id}/ofertas/validar`, {
        method: "POST",
        body: oferta(),
      });
      setMensaje(
        v.ok
          ? {
              tono: "defendida",
              titulo: "La oferta cumple la ley. No se registró nada.",
              reglas: v.reglas,
              origen: "prueba",
            }
          : {
              tono: "ilegal",
              titulo: "La oferta no cumple la ley",
              motivos: mensajeHumano(new ErrorApi(422, "", v), "acuerdo").motivos,
              reglas: v.reglas,
              origen: "prueba",
            },
      );
    });

  const registrar = () =>
    intentar("registrar", "accion", async () => {
      await api<Acuerdo>(`/casos/${id}/acuerdos`, {
        method: "POST",
        body: { ...oferta(), condiciones: CONDICIONES },
      });
      await recargar();
    });

  const negociarPrescrita = () =>
    intentar("prescrita", "prueba", async () => {
      if (!bloqueada) return;
      await api(`/casos/${id}/acuerdos`, {
        method: "POST",
        body: { deuda_id: bloqueada.deuda.id, monto_clp: 100000, cuotas: 1 },
      });
    });

  const pagar = (rut: string, accion: "pagar" | "estafa") =>
    intentar(accion, accion === "estafa" ? "prueba" : "accion", async () => {
      const p = await api<Pago>(`/casos/${id}/pagos`, {
        method: "POST",
        body: { acuerdo_id: acuerdo!.id, beneficiario_rut: rut },
      });
      router.push(`/casos/${id}/pago/${p.id}`, {
        transitionTypes: ["nav-forward"],
      });
    });

  const limpiar = () => setMensaje(null);
  const elegirDeuda = (d: string) => {
    setVistaId(d);
    if (negociables.some((v) => v.deuda.id === d)) {
      setDeudaId(d);
      setMonto("");
      setOtraOferta(false);
      limpiar();
    }
  };

  const pruebas: Prueba[] = [];
  if (!acuerdo && seleccion)
    pruebas.push({
      id: "validar",
      boton: "Validar sin registrar",
      queMuestra: "Revisa la oferta de arriba con la ley sin guardar ningún acuerdo.",
      accion: validar,
    });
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
        <Entra>
          <CabeceraCaso
            nombre={(caso.usuario.nombre ?? caso.id).replace(/\s*\(simulado\)\s*$/i, "")}
            rut={caso.usuario.rut}
            id={caso.id}
            plata={cobrosDeMas(caso)}
            prescrito={prescritoDe(caso)}
            paso={paso}
          />
        </Entra>
        {caso.simulado && (
          <p className="-mt-2 flex items-center gap-2.5 text-sm text-suave">
            <span className="rounded-[4px] border border-dashed border-tenue/40 px-1 py-px font-mono text-[10px] leading-none tracking-[0.06em] text-tenue uppercase">prueba</span>
            Caso de prueba, creado para la demo. No es un cliente real.
          </p>
        )}
        {caso.derivacion && (
          <CasoDerivado
            derivacion={caso.derivacion}
            casoId={id}
            alTomar={recargar}
            acreedores={{ prescripcion: acreedoresPrescripcion }}
            accion={derivadaPrescrita && <AbrirDemanda casoId={id} docs={docs} deudaId={derivadaPrescrita.deuda.id} />}
          />
        )}

        <BandaMetricas
          etiqueta="Resumen del caso"
          meta="Montos en CLP"
          metricas={[
            {
              etiqueta: "Le cobran",
              valor: <span className="cifra">{clp(cobrado)}</span>,
              detalle: `${vistas.length} ${vistas.length === 1 ? "deuda" : "deudas"} del informe CMF.`,
            },
            {
              etiqueta: "Corresponde pagar",
              destacada: true,
              valor: <span className="cifra">{clp(corresponde)}</span>,
              detalle: datos.hallazgos.some((h) => h.salida === "intereses_excesivos")
                ? "Sin las posiblemente prescritas ni los gastos ilegales. El interés sobre la tasa máxima se reclama aparte."
                : "Sin las posiblemente prescritas ni los gastos ilegales.",
            },
            {
              etiqueta: "Cobranza abusiva",
              punto: infracciones.length ? "ilegal" : undefined,
              valor: <span className={`cifra ${infracciones.length ? "" : "text-tenue"}`}>{infracciones.length}</span>,
              detalle: infracciones.length ? "Infracciones, evidencia para el reclamo." : "Ninguna detectada.",
            },
          ]}
        />

        {/* En escritorio, dos columnas: el trabajo a la izquierda y la acción fija a la derecha. En celular,
            la acción va justo después de las deudas, antes de los documentos y la línea de tiempo. */}
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px] lg:grid-rows-[auto_1fr]">
          {/* Deudas: tabla seleccionable y detalle de la elegida */}
          <Entra retraso={0.06} className="min-w-0 lg:col-start-1">
            <Tarjeta className="overflow-hidden" aria-labelledby="titulo-deudas">
              <CabeceraPanel id="titulo-deudas" titulo="Deudas del informe" meta="Elige una para ver el detalle" />
              <div aria-hidden="true" className="rotulo grid grid-cols-[minmax(0,1fr)_auto] gap-4 border-b border-linea bg-hover px-5 py-2.5 sm:px-6">
                <span>Acreedor y hallazgo</span>
                <span className="text-right">Corresponde · cobran</span>
              </div>
              <ul className="divide-y divide-linea">
                {vistas.map((v) => {
                  const activa = v.deuda.id === vista?.deuda.id;
                  return (
                    <li key={v.deuda.id}>
                      <button
                        type="button"
                        aria-pressed={activa}
                        onClick={() => elegirDeuda(v.deuda.id)}
                        className={`group relative grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-5 py-3.5 text-left transition-colors duration-150 focus-visible:-outline-offset-2 sm:px-6 ${
                          activa ? "bg-hover" : "hover:bg-hover"
                        }`}
                      >
                        {activa && <motion.span layoutId="deuda-activa" transition={RESORTE} className="absolute inset-y-0 left-0 w-[2px] bg-acento" aria-hidden="true" />}
                        <span className="min-w-0">
                          <span className={`block truncate font-medium transition-colors duration-150 ${activa ? "text-acento" : "group-hover:text-acento"}`}>
                            {v.deuda.acreedor}
                          </span>
                          <Senal tono={v.tono}>{v.etiqueta}</Senal>
                        </span>
                        <span className="text-right">
                          <span className="cifra block text-[15px] font-medium tabular-nums">{clp(v.despues)}</span>
                          {v.antes !== v.despues && <span className="cifra block text-[13px] text-tenue tabular-nums line-through">{clp(v.antes)}</span>}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>

              {vista && (
                <div className="border-t border-linea">
                  <Cambio clave={vista.deuda.id} desplazar={8}>
                    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 pt-5 pb-4 sm:px-6">
                      <p className="text-sm text-suave">
                        {TIPO_DEUDA[vista.deuda.tipo]}
                        {vista.deuda.cobrador ? `, cobra ${vista.deuda.cobrador}` : ""}. Vence el <span className="num text-[13px]">{fecha(vista.deuda.fecha_vencimiento)}</span>.
                      </p>
                      <span className="inline-flex items-center gap-2 text-sm font-medium">
                        <Punto tono={vista.negociable ? "defendida" : vista.tono} />
                        {vista.negociable ? "Se puede negociar" : "No se negocia"}
                      </span>
                    </div>
                    {vista.hallazgos.length ? (
                      <ol className="mx-5 grid divide-y divide-linea border-y border-linea sm:mx-6">
                        {vista.hallazgos.map((h) => (
                          <li key={h.id} className="grid gap-1.5 py-4">
                            <Regla codigo={h.regla} tono={SALIDA[h.salida].tono} className="text-sm font-medium" />
                            <p className="text-[15px] leading-relaxed">{h.texto}</p>
                            <p className="rotulo">
                              {h.articulo.norma} · art. {h.articulo.art}
                            </p>
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <p className="mx-5 border-y border-linea py-4 text-[15px] sm:mx-6">Vigente y con gastos dentro del tope. Se puede negociar una rebaja.</p>
                    )}
                    {vista.deuda.fuente ? (
                      <p className="rotulo px-5 pt-3 pb-4 sm:px-6">
                        Fuente: {vista.deuda.fuente.archivo}
                        {vista.deuda.fuente.pagina ? ` · página ${vista.deuda.fuente.pagina}` : ""}
                      </p>
                    ) : (
                      <div className="h-5" />
                    )}
                  </Cambio>
                </div>
              )}
            </Tarjeta>
          </Entra>

          {/* Columna de acción, siempre a la vista */}
          <Entra retraso={0.1} className="grid gap-4 lg:sticky lg:top-24 lg:col-start-2 lg:row-span-2 lg:row-start-1">
            {/* Deuda posiblemente prescrita: no se negocia, se prepara la demanda (C-2) */}
            {prescritaElegida && <BorradorDemanda casoId={id} docs={docs} deuda={prescritaElegida.deuda} />}

            {!acuerdo && !prescritaElegida && negociables.length === 0 && (
              <Tarjeta className="grid gap-1.5 p-5 sm:p-6">
                <h2 className="subtitulo">No hay deudas para negociar</h2>
                <p className="text-sm leading-relaxed text-suave">Todas son posiblemente prescritas o están en revisión del abogado. No se negocian ni se reconocen.</p>
              </Tarjeta>
            )}

            {!acuerdo && seleccion && !prescritaElegida && sinAcuerdo && !otraOferta && (
              <Tarjeta as="div" className="overflow-hidden">
                <SiguientesPasos
                  casoId={id}
                  resultado={sinAcuerdo}
                  telefono={caso.derivacion?.telefono_contacto}
                  condiciones={CONDICIONES}
                  alOtraOferta={() => (setOtraOferta(true), limpiar())}
                  alAceptar={recargar}
                />
              </Tarjeta>
            )}

            {!acuerdo && seleccion && !prescritaElegida && (!sinAcuerdo || otraOferta) && (
              <Tarjeta as="div" className="overflow-hidden">
                <form
                  aria-labelledby="titulo-acuerdo"
                  onSubmit={(e) => {
                    e.preventDefault();
                    registrar();
                  }}
                >
                  <div className="grid gap-2 border-b border-linea px-5 pt-5 pb-4 sm:px-6">
                    <h2 id="titulo-acuerdo" className="subtitulo">
                      Proponer un acuerdo
                    </h2>
                    <p className="text-sm text-suave">Cada oferta se revisa con la ley antes de registrarse.</p>
                    <Regla codigo="R07" tono="acento" className="text-[13px] text-suave" />
                  </div>

                  <div className="grid gap-5 px-5 pt-5 pb-5 sm:px-6 sm:pb-6">
                    {negociables.length > 1 && (
                      <div className="grid gap-2">
                        <span className="rotulo">Deuda</span>
                        <Opciones
                          etiqueta="Deuda a negociar"
                          grupo="deuda-acuerdo"
                          valor={seleccion.deuda.id}
                          onCambio={(d) => (setDeudaId(d), setVistaId(d), setMonto(""), setOtraOferta(false), limpiar())}
                          opciones={negociables.map((v) => ({
                            id: v.deuda.id,
                            nombre: v.deuda.acreedor,
                          }))}
                        />
                      </div>
                    )}

                    <div className="grid gap-2">
                      <label htmlFor="monto-acuerdo" className="rotulo">
                        Monto total
                      </label>
                      <div className="flex items-baseline gap-1.5 rounded-[10px] bg-hover px-4 py-3 ring-1 ring-linea transition-shadow duration-150 ring-inset focus-within:bg-panel focus-within:ring-2 focus-within:ring-acento">
                        <span className="text-[24px] font-normal text-tenue">$</span>
                        <input
                          id="monto-acuerdo"
                          inputMode="numeric"
                          autoComplete="off"
                          value={montoNum.toLocaleString("es-CL")}
                          onChange={(e) => (setMonto(e.target.value.replace(/\D/g, "") || "0"), limpiar())}
                          aria-describedby="ayuda-monto"
                          className="w-full bg-transparent text-[30px] leading-none font-medium tracking-[-0.045em] tabular-nums outline-none!"
                        />
                      </div>
                      <dl id="ayuda-monto" className="grid text-[13px]">
                        <div className="flex items-baseline justify-between gap-3 border-b border-linea py-1.5">
                          <dt className="text-suave">Corresponde</dt>
                          <dd className="cifra font-medium tabular-nums">{clp(seleccion.despues)}</dd>
                        </div>
                        {caso.techo_clp ? (
                          <div className="flex items-baseline justify-between gap-3 border-b border-linea py-1.5">
                            <dt className="text-suave">Techo del cliente</dt>
                            <dd className="cifra font-medium tabular-nums">{clp(caso.techo_clp)}</dd>
                          </div>
                        ) : null}
                      </dl>
                    </div>

                    <div className="grid gap-2">
                      <span className="rotulo">Cuotas</span>
                      <Opciones
                        etiqueta="Cuotas"
                        grupo="cuotas"
                        valor={cuotas}
                        onCambio={(c) => (setCuotas(c), limpiar())}
                        opciones={CUOTAS.map((c) => ({
                          id: c,
                          nombre: c === "1" ? "Contado" : c,
                        }))}
                      />
                    </div>

                    <ul className="grid gap-1.5 text-sm text-suave" aria-label="Condiciones del acuerdo">
                      <li className="flex items-start gap-2">
                        <IconoCheck className="mt-0.5 h-4 w-4 flex-none text-acento" />
                        El acreedor alza el registro de morosidad al pagar
                      </li>
                      <li className="flex items-start gap-2">
                        <IconoCheck className="mt-0.5 h-4 w-4 flex-none text-acento" />
                        El cliente no reconoce otras deudas
                      </li>
                    </ul>

                    <Boton type="submit" cargando={ocupado === "registrar"} disabled={!!ocupado}>
                      Registrar acuerdo
                    </Boton>
                    <Resultado mensaje={mensaje} origen="accion" />
                  </div>
                </form>
                <RegistrarSinAcuerdo casoId={id} deudaId={seleccion.deuda.id} alRegistrar={() => (setOtraOferta(false), limpiar(), recargar())} />
              </Tarjeta>
            )}

            {acuerdo && deudaAcuerdo && (
              <Tarjeta as="div" className="overflow-hidden">
                <div className="grid gap-3 px-5 pt-5 pb-5 sm:px-6">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <span className="inline-flex items-center gap-2 text-sm font-medium">
                      <Punto tono="defendida" />
                      Acuerdo revisado con la ley
                    </span>
                    <span className="flex flex-wrap gap-1.5">
                      {acuerdo.validacion.reglas.map((r) => (
                        <CodigoRegla key={r} codigo={r} tono="defendida" />
                      ))}
                    </span>
                  </div>
                  <div className="text-[40px] leading-none font-medium tracking-[-0.05em] tabular-nums">{clp(acuerdo.monto_clp)}</div>
                  <p className="text-sm leading-relaxed text-suave">
                    {acuerdo.cuotas > 1 ? `${acuerdo.cuotas} cuotas` : "Pago único"} con {deudaAcuerdo.acreedor}. Le cobraban{" "}
                    <span className="cifra line-through">{clp(deudaAcuerdo.monto_capital_clp + deudaAcuerdo.gastos_cobranza_cobrados_clp)}</span>.
                  </p>
                </div>
                <div className="grid gap-4 border-t border-linea px-5 pt-4 pb-5 sm:px-6">
                  <div className="grid gap-2">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="rotulo">Destino del pago</span>
                      <span className="num text-sm">{deudaAcuerdo.rut_acreedor}</span>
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
          </Entra>

          <div className="grid min-w-0 gap-6 lg:col-start-1">
            <DocumentosCaso casoId={id} docs={docs} deudas={datos.deudas} />
            <LineaDeTiempo eventos={datos.eventos} />
          </div>
        </div>
      </Pagina>
    </Transicion>
  );
}
