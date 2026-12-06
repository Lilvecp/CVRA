"use client";

/**
 * Suscripción mensual de Quita con Payku (C23, spec 8.5). La activación vale solo cuando la API
 * dice "active" (consultando a Payku, nunca por un mensaje del navegador).
 *
 *   PRECIO_SUSCRIPCION        9990 (si la API trae suscripcion.monto_clp, manda ese)
 *   INCLUYE_SUSCRIPCION       lo que incluye, en cuatro frases
 *   <TarjetaSuscripcion casoId suscripcion recargar continuar? simulado? autoContinuar? className?>
 *       Columna de acción, sin caja propia: la página la pone dentro de su tarjeta partida (o pasa
 *       className con su propio panel). Rótulo mono con el estado arriba.
 *       sin suscripción: correo (etiqueta arriba), canal de alertas (Correo o WhatsApp, con celular; D96)
 *         y "Activar por $9.990 al mes".
 *         simulado: chip "Usar correo de prueba" (llena demo+<caso><hora>@quita.cl, único para Payku).
 *       pending real: QR (escritorio) y "Inscribir mi tarjeta en Payku"; verifica cada 3 s.
 *       pending simulada (payku_id "mock_…"): se confirma sola a los 900 ms; botón de respaldo.
 *       active: "Quita está activo"; con continuar + autoContinuar avanza solo a los 1.200 ms,
 *         pero solo si se activó en esta visita (volver atrás no debe rebotar hacia adelante).
 *   <ListaIncluye>            tarjeta con lo que incluye (estudio)
 *
 * Lenguaje de la portada: campos de 10 px con filete, rótulos mono, azul para la acción y lo activo;
 * el verde solo en el punto y el texto de "activo".
 */
import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useId, useRef, useState } from "react";
import { IconoCandado, IconoCheck, IconoExterno, IconoFlechaDerecha } from "@/components/iconos";
import { AtajoDemo } from "@/components/pago/atajo-demo";
import { AvisoSandbox } from "@/components/pago/piezas";
import { useReducirMovimiento } from "@/components/landing/reducir";
import { Cambio } from "@/components/movimiento";
import { Aviso, Boton, Girando, Tarjeta } from "@/components/ui";
import { api, clp, ErrorApi, mensajeHumano, type Suscripcion } from "@/lib/api";
import { celularChileno, TELEFONO_DEMO, telefonoLegible } from "@/lib/whatsapp";

export const PRECIO_SUSCRIPCION = 9990;

export const INCLUYE_SUSCRIPCION = [
  "Plan de opciones ordenado, con la norma citada",
  "Negociación de la repactación con tu acreedor",
  "Reclamo SERNAC si te cobran de más",
  "Alerta si alguien te pide pagar a una cuenta que no es del acreedor",
];

/** Payku rechaza un correo que ya está inscrito en el plan ("registered in any plan"): uno distinto por caso y visita. */
const correoPrueba = (casoId: string) => `demo+${casoId.slice(-6)}${Date.now().toString(36).slice(-4)}@quita.cl`;
const ESPERA_AUTOCONFIRMAR_MS = 900;
const ESPERA_CONTINUAR_MS = 1200;
const VERIFICAR_CADA_MS = 3000;

type Fallo = { titulo: string; motivos: string[] };

/** Botón grande que parte línea si la columna es angosta (Boton trae alto fijo y nowrap). Nunca se corta. */
const BOTON_FLEXIBLE = "!h-auto min-h-14 max-w-full py-3 text-center !whitespace-normal text-balance";

export function TarjetaSuscripcion({
  casoId,
  suscripcion,
  recargar,
  continuar,
  simulado = false,
  autoContinuar = false,
  className = "p-5 sm:p-7",
}: {
  casoId: string;
  suscripcion: Suscripcion | null;
  recargar: () => unknown;
  /** A dónde sigue la persona cuando la suscripción queda activa. */
  continuar?: { href: string; texto: string };
  /** Caso de demo: ofrece "Usar correo de prueba". */
  simulado?: boolean;
  /** Avanza solo a `continuar` cuando se activa en esta visita. */
  autoContinuar?: boolean;
  /** Clases del contenedor (padding, fondo). */
  className?: string;
}) {
  const router = useRouter();
  const reducir = useReducirMovimiento();
  const idCampo = useId();
  const [email, setEmail] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [errorCorreo, setErrorCorreo] = useState<string | null>(null);
  // Canal de las alertas (D96): correo por defecto; WhatsApp pide el celular. Todavía no se envía nada.
  const [canal, setCanal] = useState<"correo" | "whatsapp">("correo");
  const [whatsapp, setWhatsapp] = useState("");
  const [errorWhatsapp, setErrorWhatsapp] = useState<string | null>(null);
  const [fallo, setFallo] = useState<Fallo | null>(null);
  const [autoFallo, setAutoFallo] = useState(false);
  const sus = suscripcion;
  const estado = sus?.estado ?? "nueva";
  const simulada = !!sus?.payku_id?.startsWith("mock_");
  const activa = estado === "active";
  const pendienteReal = estado === "pending" && !simulada;
  const pendienteSimulada = estado === "pending" && simulada;
  const monto = sus?.monto_clp ?? PRECIO_SUSCRIPCION;

  // Si al montar ya estaba activa, no se avanza solo (la persona volvió con "atrás").
  const [activaAlMontar] = useState(activa);
  const autoIntentado = useRef<string | null>(null);

  // C10: en local Payku no puede llamar al webhook, así que se consulta el estado cada 3 s.
  useEffect(() => {
    if (!pendienteReal) return;
    const t = setInterval(async () => {
      try {
        const s = await api<Suscripcion>(`/casos/${casoId}/suscripcion/verificar`, { method: "POST" });
        if (s.estado !== "pending") await recargar();
        setFallo(null);
      } catch (e) {
        setFallo(mensajeHumano(e, "suscripcion"));
      }
    }, VERIFICAR_CADA_MS);
    return () => clearInterval(t);
  }, [casoId, pendienteReal, recargar]);

  // Simulada: se confirma sola (una vez por suscripción), como lo haría Payku.
  useEffect(() => {
    const clave = sus?.payku_id ?? null;
    if (!pendienteSimulada || !clave || autoIntentado.current === clave) return;
    const t = setTimeout(async () => {
      autoIntentado.current = clave;
      try {
        await api(`/casos/${casoId}/suscripcion/simular-confirmacion`, { method: "POST" });
        await recargar();
      } catch (e) {
        setAutoFallo(true);
        setFallo(mensajeHumano(e, "suscripcion"));
      }
    }, ESPERA_AUTOCONFIRMAR_MS);
    return () => clearTimeout(t);
  }, [casoId, pendienteSimulada, sus?.payku_id, recargar]);

  const avanzaSolo = activa && !activaAlMontar && autoContinuar && !!continuar;
  const destino = continuar?.href;

  useEffect(() => {
    if (!avanzaSolo || !destino) return;
    const t = setTimeout(() => router.push(destino, { transitionTypes: ["nav-forward"] }), ESPERA_CONTINUAR_MS);
    return () => clearTimeout(t);
  }, [avanzaSolo, destino, router]);

  async function activar(e: React.FormEvent) {
    e.preventDefault();
    const correo = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
      setErrorCorreo("Revisa tu correo. Escríbelo completo, por ejemplo nombre@correo.cl.");
      return;
    }
    const celular = canal === "whatsapp" ? celularChileno(whatsapp) : null;
    if (canal === "whatsapp" && !celular) {
      setErrorWhatsapp("Escribe un celular chileno: +56 9 y 8 dígitos.");
      return;
    }
    setOcupado(true);
    setErrorCorreo(null);
    setErrorWhatsapp(null);
    setFallo(null);
    setAutoFallo(false);
    try {
      const cuerpo = celular ? { email: correo, canal_alertas: "whatsapp", whatsapp: celular } : { email: correo };
      await api<Suscripcion>(`/casos/${casoId}/suscripcion`, { method: "POST", body: cuerpo });
      await recargar();
    } catch (e) {
      if (e instanceof ErrorApi && e.status === 422) setErrorCorreo("Revisa tu correo. Escríbelo completo, por ejemplo nombre@correo.cl.");
      else setFallo(mensajeHumano(e, "suscripcion"));
    } finally {
      setOcupado(false);
    }
  }

  async function confirmarPrueba() {
    setOcupado(true);
    setFallo(null);
    try {
      await api(`/casos/${casoId}/suscripcion/simular-confirmacion`, { method: "POST" });
      await recargar();
    } catch (e) {
      setFallo(mensajeHumano(e, "suscripcion"));
    } finally {
      setOcupado(false);
    }
  }

  const sinSuscripcion = estado === "nueva" || estado === "cancelled";

  const rotulo = activa
    ? { texto: "Activa", punto: "bg-defendida" }
    : estado === "pending"
      ? { texto: "Esperando a Payku", punto: "bg-acento" }
      : { texto: "Activa Quita", punto: "bg-acento" };

  return (
    <section className={`grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-5 ${className}`} aria-labelledby={`${idCampo}-titulo`}>
      <h2 id={`${idCampo}-titulo`} className="sr-only">
        Activar Quita
      </h2>
      {/* El estado en un rótulo mono, como los de la portada (decorativo: el estado real se anuncia abajo). */}
      <p aria-hidden="true" className="rotulo flex items-center gap-2">
        <span className={`h-1.5 w-1.5 flex-none rounded-full ${rotulo.punto}`} />
        {rotulo.texto}
      </p>
      <div aria-live="polite" className="min-w-0">
        <Cambio clave={estado} className="grid grid-cols-[minmax(0,1fr)] gap-5">
          {sinSuscripcion && (
            <form onSubmit={activar} className="grid gap-5" noValidate>
              {estado === "cancelled" && <Aviso tono="neutro" titulo="Tu suscripción anterior se canceló" motivos={["Puedes activarla de nuevo cuando quieras."]} />}
              <div className="grid gap-2">
                <div className="flex min-h-7 flex-wrap items-center justify-between gap-2">
                  <label htmlFor={idCampo} className="text-sm font-medium text-texto">
                    Tu correo
                  </label>
                  {simulado && (
                    <button
                      type="button"
                      onClick={() => {
                        setEmail(correoPrueba(casoId));
                        setErrorCorreo(null);
                      }}
                      className="inline-flex h-7 max-w-full items-center rounded-full bg-acentosuave px-3 text-xs font-medium text-acento transition-colors duration-150 hover:bg-acento hover:text-white active:scale-[0.98]"
                    >
                      Usar correo de prueba
                    </button>
                  )}
                </div>
                <input
                  id={idCampo}
                  type="email"
                  required
                  maxLength={50}
                  autoComplete="email"
                  inputMode="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errorCorreo) setErrorCorreo(null);
                  }}
                  placeholder="nombre@correo.cl"
                  aria-invalid={errorCorreo ? true : undefined}
                  aria-describedby={errorCorreo ? `${idCampo}-error` : `${idCampo}-ayuda`}
                  className={`h-12 w-full rounded-[10px] bg-panel px-3.5 text-[16px] text-texto ring-1 transition-shadow duration-150 ring-inset outline-none placeholder:text-tenue hover:ring-tinta/25 focus-visible:ring-2 focus-visible:ring-acento ${
                    errorCorreo ? "ring-ilegal" : "ring-linea"
                  }`}
                />
                {errorCorreo ? (
                  <p id={`${idCampo}-error`} className="text-sm font-medium text-ilegal">
                    {errorCorreo}
                  </p>
                ) : (
                  <p id={`${idCampo}-ayuda`} className="text-[13px] text-suave">
                    Ahí te llega el comprobante de Payku.
                  </p>
                )}
              </div>
              <fieldset className="grid gap-2">
                <legend className="mb-2 text-sm font-medium text-texto">Tus alertas te llegan por</legend>
                <div role="radiogroup" className="flex w-fit gap-1 rounded-full bg-hover p-1 ring-1 ring-linea ring-inset">
                  {(["correo", "whatsapp"] as const).map((c) => (
                    <button
                      key={c}
                      type="button"
                      role="radio"
                      aria-checked={canal === c}
                      onClick={() => {
                        setCanal(c);
                        setErrorWhatsapp(null);
                      }}
                      className={`h-8 rounded-full px-4 text-sm font-medium transition-colors duration-150 active:scale-[0.98] ${
                        canal === c ? "bg-panel text-texto shadow-panel" : "text-suave hover:text-texto"
                      }`}
                    >
                      {c === "correo" ? "Correo" : "WhatsApp"}
                    </button>
                  ))}
                </div>
                {canal === "whatsapp" && (
                  <div className="grid gap-2">
                    <div className="flex min-h-7 flex-wrap items-center justify-between gap-2">
                      <label htmlFor={`${idCampo}-wsp`} className="text-sm font-medium text-texto">
                        Tu WhatsApp
                      </label>
                      {simulado && (
                        <button
                          type="button"
                          onClick={() => {
                            setWhatsapp(telefonoLegible(TELEFONO_DEMO));
                            setErrorWhatsapp(null);
                          }}
                          className="inline-flex h-7 max-w-full items-center rounded-full bg-acentosuave px-3 text-xs font-medium text-acento transition-colors duration-150 hover:bg-acento hover:text-white active:scale-[0.98]"
                        >
                          Usar número de prueba
                        </button>
                      )}
                    </div>
                    <input
                      id={`${idCampo}-wsp`}
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      maxLength={20}
                      value={whatsapp}
                      onChange={(e) => {
                        setWhatsapp(e.target.value);
                        if (errorWhatsapp) setErrorWhatsapp(null);
                      }}
                      placeholder="+56 9 1234 5678"
                      aria-invalid={errorWhatsapp ? true : undefined}
                      aria-describedby={`${idCampo}-wsp-ayuda`}
                      className={`h-12 w-full rounded-[10px] bg-panel px-3.5 text-[16px] text-texto ring-1 transition-shadow duration-150 ring-inset outline-none placeholder:text-tenue hover:ring-tinta/25 focus-visible:ring-2 focus-visible:ring-acento ${
                        errorWhatsapp ? "ring-ilegal" : "ring-linea"
                      }`}
                    />
                  </div>
                )}
                <p id={`${idCampo}-wsp-ayuda`} className={`text-[13px] ${errorWhatsapp ? "font-medium text-ilegal" : "text-suave"}`}>
                  {errorWhatsapp ?? "Plazos, cobros fuera de la ley y fechas que importan. En la demo todavía no se envía nada."}
                </p>
              </fieldset>
              <div className="grid gap-3">
                <Boton type="submit" tamano="lg" cargando={ocupado} className={`w-full ${BOTON_FLEXIBLE}`}>
                  {ocupado ? "Activando…" : `Activar por ${clp(monto)} al mes`}
                </Boton>
                <PagoSeguro />
              </div>
            </form>
          )}

          {pendienteReal && (
            <div className="grid gap-5">
              <div className="grid gap-1">
                <p className="text-[17px] font-medium tracking-[-0.015em]">Inscribe tu tarjeta en Payku</p>
                <p className="text-sm text-suave">Quita se activa apenas Payku confirme la inscripción. Puedes cancelar cuando quieras.</p>
              </div>
              {sus?.url_registro && (
                <>
                  <div className="hidden min-w-0 items-center gap-5 sm:flex">
                    <a
                      href={sus.url_registro}
                      target="_blank"
                      rel="noreferrer"
                      className="flex-none rounded-lg bg-white p-3 ring-1 ring-linea ring-inset transition-shadow duration-150 hover:ring-tinta/25"
                      aria-label="Abrir la inscripción en Payku"
                    >
                      <QRCodeSVG value={sus.url_registro} size={132} marginSize={0} fgColor="#0B1020" bgColor="#FFFFFF" />
                    </a>
                    <p className="min-w-0 text-sm text-suave">Escanéalo con tu celular o usa el botón.</p>
                  </div>
                  <Boton href={sus.url_registro} externo tamano="lg" className={`w-full ${BOTON_FLEXIBLE}`}>
                    Inscribir mi tarjeta en Payku <IconoExterno className="h-4 w-4 flex-none" />
                  </Boton>
                </>
              )}
              <p role="status" className="flex items-center gap-2 text-sm text-suave">
                <Girando className="h-3.5 w-3.5 text-acento" />
                Esperando la confirmación de Payku…
              </p>
              <PagoSeguro />
              <AvisoSandbox que="inscripción" className="justify-center" />
              <AtajoDemo ruta={`/casos/${casoId}/suscripcion/simular-confirmacion`} texto="Simular la inscripción" onListo={recargar} />
            </div>
          )}

          {pendienteSimulada && (
            <div className="grid gap-4">
              {!autoFallo ? (
                <p role="status" className="flex min-h-14 items-center justify-center gap-2.5 rounded-full bg-acentosuave px-5 py-2 text-center text-[15px] font-medium text-acento">
                  <Girando />
                  Confirmando con Payku (simulado)…
                </p>
              ) : null}
              <div className="flex justify-center">
                <Boton variante={autoFallo ? "secundario" : "texto"} onClick={confirmarPrueba} cargando={ocupado} className={autoFallo ? `w-full ${BOTON_FLEXIBLE}` : "text-sm text-suave underline decoration-texto/30 underline-offset-4"}>
                  Confirmar suscripción de prueba
                </Boton>
              </div>
              <PagoSeguro />
            </div>
          )}

          {activa && (
            <div className="grid gap-5">
              <div className="grid gap-1.5">
                <p className="flex min-w-0 items-center gap-2.5 text-[22px] leading-tight font-medium tracking-[-0.03em]">
                  <span className="grid h-7 w-7 flex-none place-items-center rounded-full text-defendida ring-1 ring-defendida/40">
                    <IconoCheck className="h-4 w-4" />
                  </span>
                  Quita está activo
                </p>
                <p className="text-sm text-suave">
                  {sus?.confirmada_en_demo ? "Activada con el atajo de la demo, sin inscribir tarjeta." : "Confirmado consultando a Payku."} {clp(monto)} al mes, cancelas cuando
                  quieras.
                </p>
              </div>
              {continuar && (
                <div className="grid gap-2">
                  <Boton href={continuar.href} direccion="adelante" tamano="lg" className={`w-full ${BOTON_FLEXIBLE}`}>
                    {continuar.texto} <IconoFlechaDerecha className="h-[18px] w-[18px] flex-none" />
                  </Boton>
                  {avanzaSolo && <AvanceAutomatico reducir={reducir} />}
                </div>
              )}
            </div>
          )}
        </Cambio>
      </div>

      {fallo && <Aviso tono="alerta" titulo={fallo.titulo} motivos={fallo.motivos} />}
    </section>
  );
}

function PagoSeguro() {
  return (
    <p className="flex items-center justify-center gap-1.5 text-[13px] text-suave">
      <IconoCandado className="h-4 w-4 flex-none" />
      Pago seguro con Payku
    </p>
  );
}

/** Línea fina que se llena mientras la pantalla avanza sola: explica por qué cambia sin tocar nada. */
function AvanceAutomatico({ reducir }: { reducir: boolean }) {
  return (
    <div className="grid gap-1.5" role="status">
      <div className="h-0.5 overflow-hidden rounded-full bg-hundido" aria-hidden="true">
        <motion.div
          className="h-full origin-left rounded-full bg-acento"
          initial={{ scaleX: reducir ? 1 : 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: ESPERA_CONTINUAR_MS / 1000, ease: "linear" }}
        />
      </div>
      <p className="rotulo text-center">Seguimos en un momento…</p>
    </div>
  );
}

export function ListaIncluye() {
  return (
    <Tarjeta className="grid gap-4 p-5 sm:p-6">
      <h2 className="subtitulo">Qué incluye</h2>
      <ul className="grid gap-3">
        {INCLUYE_SUSCRIPCION.map((t) => (
          <li key={t} className="flex items-start gap-3 text-[15px]">
            <IconoCheck className="mt-0.5 h-[18px] w-[18px] flex-none text-acento" />
            {t}
          </li>
        ))}
      </ul>
      <p className="border-t border-linea pt-4 text-sm text-suave">
        Quita no vende créditos ni cobra a los acreedores: solo trabaja para ti. Los abogados a los que te derivamos no nos pagan por recibir casos.
      </p>
    </Tarjeta>
  );
}
