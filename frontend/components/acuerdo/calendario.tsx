"use client";

/**
 * Lo que sigue después de "Acuerdo cerrado" (app/mi/[id]/listo): el calendario de cuotas y cómo llega el aviso.
 *
 *   <CalendarioCuotas casoId acreedor montoClp cuotas pagadas desde suscripcion>
 *       Dos tarjetas: "Tus cuotas" (lista ordenada: n°, fecha, monto, Pagada/Pendiente) y el aviso de ejemplo
 *       por el canal que la persona eligió al suscribirse (D96).
 *       El acuerdo no trae fechas: la cuota 1 es el día del registro (`desde`) y las demás caen el mismo día
 *       de cada mes (31 ene → 28 feb). El monto es el del backend (ceil); la última cuota cierra el total.
 *       Más de 6 cuotas: la última pagada y las 3 próximas, con "Ver las N cuotas".
 *       WhatsApp: "Probar en WhatsApp" abre wa.me con el aviso escrito. Quita no envía nada: es un ejemplo.
 *   calendarioCuotas, textoAviso, fechaCorta: lo mismo sin interfaz.
 *
 * Lenguaje de la app: tarjetas de 12 px, filas con filete, rótulos mono; verde solo en lo pagado, azul en lo próximo.
 */
import { AnimatePresence, motion } from "motion/react";
import { useId, useState } from "react";
import { IconoCheck, IconoWhatsApp } from "@/components/iconos";
import { SALIDA } from "@/components/movimiento";
import { Boton } from "@/components/ui";
import { clp, type Suscripcion } from "@/lib/api";
import { enlaceWhatsApp, telefonoLegible } from "@/lib/whatsapp";

/** Días antes del vencimiento en que llega el aviso. */
export const DIAS_AVISO = 3;
/** Con más cuotas que esto, la lista parte plegada. */
const PLEGAR_SOBRE = 6;
const PROXIMAS = 3;

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** Día de calendario sin hora ni zona (m: 0-11). */
type Dia = { y: number; m: number; d: number };

export type Cuota = { numero: number; fecha: Dia; monto: number; pagada: boolean };

/** "2026-12-06T07:58:37-03:00" → 6 dic 2026: la fecha tal como la escribió el backend (hora de Chile). */
function diaDe(iso: string): Dia | null {
  const r = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return r ? { y: Number(r[1]), m: Number(r[2]) - 1, d: Number(r[3]) } : null;
}

/** Mismo día `meses` después; si ese mes es más corto, su último día. */
function sumarMeses(base: Dia, meses: number): Dia {
  const total = base.m + meses;
  const y = base.y + Math.floor(total / 12);
  const m = total % 12;
  const ultimo = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return { y, m, d: Math.min(base.d, ultimo) };
}

function restarDias(f: Dia, dias: number): Dia {
  const t = new Date(Date.UTC(f.y, f.m, f.d - dias));
  return { y: t.getUTCFullYear(), m: t.getUTCMonth(), d: t.getUTCDate() };
}

const isoDe = (f: Dia) => `${f.y}-${String(f.m + 1).padStart(2, "0")}-${String(f.d).padStart(2, "0")}`;

/** "6 ene"; el año solo si cambia respecto del de referencia ("6 ene 2027"). */
export const fechaCorta = (f: Dia, anioRef: number) => `${f.d} ${MESES[f.m]}${f.y !== anioRef ? ` ${f.y}` : ""}`;

export function calendarioCuotas({ montoClp, cuotas, pagadas, desde }: { montoClp: number; cuotas: number; pagadas: number; desde: string }): Cuota[] {
  const base = diaDe(desde);
  if (!base) return [];
  const n = Math.max(1, cuotas);
  const cuota = Math.ceil(montoClp / n); // mismo cálculo que el backend (casos.py)
  return Array.from({ length: n }, (_, i) => ({
    numero: i + 1,
    fecha: sumarMeses(base, i),
    monto: i < n - 1 ? cuota : Math.max(0, montoClp - cuota * (n - 1)),
    pagada: i < pagadas,
  }));
}

/** El aviso, tal cual llegaría. La fecha lleva año solo si el aviso sale un año antes (29 dic → 1 ene 2027). */
export function textoAviso({ cuota, total, acreedor, enlace }: { cuota: Cuota; total: number; acreedor: string; enlace: string }) {
  const sale = restarDias(cuota.fecha, DIAS_AVISO);
  return (
    `Quita: tu cuota ${cuota.numero} de ${total} a ${acreedor}, ${clp(cuota.monto)}, vence el ${fechaCorta(cuota.fecha, sale.y)}. ` +
    `Págala solo por el link de Quita: ${enlace}. El pago va directo a ${acreedor} por Payku. Si alguien te pide pagar a otra cuenta, no pagues.`
  );
}

export function CalendarioCuotas({
  casoId,
  acreedor,
  montoClp,
  cuotas,
  pagadas,
  desde,
  suscripcion,
}: {
  casoId: string;
  acreedor: string;
  montoClp: number;
  cuotas: number;
  /** Pagos confirmados de este acuerdo. */
  pagadas: number;
  /** ISO del registro del acuerdo (o de la confirmación del pago): la fecha de la cuota 1. */
  desde: string;
  suscripcion: Suscripcion | null;
}) {
  const ids = useId();
  const [todas, setTodas] = useState(false);
  const lista = calendarioCuotas({ montoClp, cuotas, pagadas, desde });
  if (lista.length < 2) return null;

  const n = lista.length;
  const hechas = Math.min(pagadas, n);
  const proxima = lista[hechas] ?? null;
  const restante = lista.slice(hechas).reduce((s, c) => s + c.monto, 0);
  const anioRef = lista[0].fecha.y;
  const plegable = n > PLEGAR_SOBRE;
  const desdeFila = Math.max(0, hechas - 1);
  const visibles = plegable && !todas ? lista.slice(desdeFila, hechas + PROXIMAS) : lista;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <section aria-labelledby={`${ids}-cuotas`} className="overflow-hidden rounded-xl bg-panel shadow-panel">
        <div className="grid gap-3 p-6 sm:p-7">
          <h2 id={`${ids}-cuotas`} className="subtitulo">
            Tus cuotas
          </h2>
          <p className="max-w-[56ch] text-[15px] leading-relaxed text-suave">
            {hechas} de {n} {hechas === 1 ? "pagada" : "pagadas"}.{" "}
            {proxima ? (
              <>
                Te quedan <span className="cifra font-medium text-texto">{clp(restante)}</span> en {n - hechas} {n - hechas === 1 ? "cuota" : "cuotas"}, una al mes.
              </>
            ) : (
              "No te queda nada por pagar en este acuerdo."
            )}{" "}
            Cada cuota se paga por Payku y va directo a {acreedor}.
          </p>
          <Avance hechas={hechas} total={n} />
        </div>

        <ol id={`${ids}-lista`} className="divide-y divide-linea border-t border-linea">
          <AnimatePresence initial={false}>
            {visibles.map((c) => (
              <motion.li
                key={c.numero}
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, ease: SALIDA }}
                className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 px-6 py-3.5 sm:px-7"
              >
                <span
                  aria-hidden="true"
                  className={`grid h-8 w-8 place-items-center rounded-full font-mono text-[12px] ${
                    c.pagada ? "bg-defendidabg text-defendida" : c === proxima ? "bg-acentosuave text-acento ring-1 ring-acento/25 ring-inset" : "text-suave ring-1 ring-linea ring-inset"
                  }`}
                >
                  {c.pagada ? <IconoCheck className="h-4 w-4" /> : c.numero}
                </span>
                <span className="grid min-w-0 gap-0.5">
                  <span className="flex flex-wrap items-center gap-x-2 text-[15px] font-medium tracking-[-0.01em]">
                    <time dateTime={isoDe(c.fecha)}>{fechaCorta(c.fecha, anioRef)}</time>
                    {c === proxima && <span className="rotulo text-acento">Próxima</span>}
                  </span>
                  <span className="text-[13px] text-suave">
                    Cuota {c.numero} de {n}
                  </span>
                </span>
                <span className="grid justify-items-end gap-0.5 text-right">
                  <span className="cifra text-[15px] font-medium">{clp(c.monto)}</span>
                  {c.pagada ? (
                    <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-defendida">
                      <span className="h-1.5 w-1.5 rounded-full bg-defendida" aria-hidden="true" />
                      Pagada
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-[13px] text-suave">
                      <span className="h-1.5 w-1.5 rounded-full ring-1 ring-tenue ring-inset" aria-hidden="true" />
                      Pendiente
                    </span>
                  )}
                </span>
              </motion.li>
            ))}
          </AnimatePresence>
        </ol>

        {plegable && (
          <button
            type="button"
            aria-expanded={todas}
            aria-controls={`${ids}-lista`}
            onClick={() => setTodas((v) => !v)}
            className="flex w-full items-center justify-center gap-2 border-t border-linea px-6 py-3.5 text-[14px] font-medium text-acento transition-colors duration-150 hover:bg-hover focus-visible:bg-hover"
          >
            {todas ? "Ver solo las próximas" : `Ver las ${n} cuotas`}
            <svg aria-hidden="true" viewBox="0 0 24 24" className={`h-4 w-4 transition-transform duration-200 ${todas ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>
        )}
      </section>

      {proxima && <AvisoEjemplo casoId={casoId} acreedor={acreedor} cuota={proxima} total={n} suscripcion={suscripcion} />}
    </div>
  );
}

/** Barra de tramos (uno por cuota) como la del avance del caso; sobre 24 cuotas, una sola barra. */
function Avance({ hechas, total }: { hechas: number; total: number }) {
  const etiqueta = `${hechas} de ${total} cuotas pagadas`;
  if (total > 24)
    return (
      <div role="img" aria-label={etiqueta} className="h-1 overflow-hidden rounded-full bg-hundido">
        <div className="h-full rounded-full bg-defendida" style={{ width: `${(hechas / total) * 100}%` }} />
      </div>
    );
  return (
    <div role="img" aria-label={etiqueta} className="grid gap-1" style={{ gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))` }}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={`h-1 rounded-full ${i < hechas ? "bg-defendida" : i === hechas ? "bg-acento/45" : "bg-hundido"}`} />
      ))}
    </div>
  );
}

function AvisoEjemplo({ casoId, acreedor, cuota, total, suscripcion }: { casoId: string; acreedor: string; cuota: Cuota; total: number; suscripcion: Suscripcion | null }) {
  const ids = useId();
  // Solo se renderiza en el navegador (la página carga el caso en el cliente); el respaldo es para el servidor.
  const sitio = typeof window === "undefined" ? "quita.cl" : window.location.host;
  const texto = textoAviso({ cuota, total, acreedor, enlace: `${sitio}/mi/${casoId}/listo` });
  const sale = restarDias(cuota.fecha, DIAS_AVISO);
  const vigente = suscripcion && suscripcion.estado !== "cancelled" ? suscripcion : null;
  const canal = vigente ? (vigente.canal_alertas ?? "correo") : null;
  const telefono = canal === "whatsapp" ? (vigente?.whatsapp_alertas ?? null) : null;

  return (
    <section aria-labelledby={`${ids}-aviso`} className="grid grid-cols-[minmax(0,1fr)] gap-4 rounded-xl bg-panel p-6 shadow-panel sm:p-7">
      <div className="grid gap-1.5">
        <h2 id={`${ids}-aviso`} className="subtitulo">
          Así te llegará {DIAS_AVISO} días antes de cada cuota:
        </h2>
        <p className="max-w-[56ch] text-[15px] leading-relaxed text-suave">
          {canal === "whatsapp" ? (
            <>Quita te acompaña mes a mes. Los avisos te llegan por WhatsApp{telefono ? <>, al <span className="cifra whitespace-nowrap text-texto">{telefonoLegible(telefono)}</span></> : null}.</>
          ) : canal === "correo" ? (
            <>Quita te acompaña mes a mes. Los avisos te llegan a tu correo, <span className="[overflow-wrap:anywhere] text-texto">{vigente?.email}</span>.</>
          ) : (
            <>Con el acompañamiento mensual de Quita te avisamos antes de cada cuota, por correo o WhatsApp.</>
          )}
        </p>
      </div>

      {/* El ejemplo como en el teléfono: fondo hundido y el mensaje de Quita entrando. */}
      <figure className="grid grid-cols-[minmax(0,1fr)] gap-3 rounded-xl bg-hundido p-4 sm:p-5">
        <figcaption className="rotulo flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={`h-1.5 w-1.5 rounded-full ${canal === "whatsapp" ? "bg-[#25D366]" : "bg-acento"}`} aria-hidden="true" />
          Ejemplo del aviso · {canal === "whatsapp" ? "WhatsApp" : canal === "correo" ? "Correo" : "Quita"}
        </figcaption>
        {canal === "correo" ? (
          <div className="grid min-w-0 max-w-[34rem] gap-3 rounded-xl bg-panel p-4 ring-1 ring-linea">
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 border-b border-linea pb-3 text-[13px]">
              <dt className="text-suave">De</dt>
              <dd className="text-texto">Quita</dd>
              <dt className="text-suave">Para</dt>
              <dd className="truncate text-texto">{vigente?.email}</dd>
              <dt className="text-suave">Asunto</dt>
              <dd className="font-medium text-texto">
                Tu cuota {cuota.numero} de {total} vence el {fechaCorta(cuota.fecha, sale.y)}
              </dd>
            </dl>
            <p className="text-[15px] leading-relaxed [overflow-wrap:anywhere] text-texto">{texto}</p>
            <p className="text-right text-[11.5px] text-tenue">
              Llega el <time dateTime={isoDe(sale)}>{fechaCorta(sale, cuota.fecha.y)}</time>
            </p>
          </div>
        ) : (
          <div className="grid min-w-0 max-w-[34rem] gap-1.5 rounded-xl rounded-tl-[4px] bg-panel px-4 py-3 shadow-panel">
            <span className="text-[13px] font-medium text-acento">Quita</span>
            <p className="text-[15px] leading-relaxed [overflow-wrap:anywhere] text-texto">{texto}</p>
            <p className="text-right text-[11.5px] text-tenue">
              Llega el <time dateTime={isoDe(sale)}>{fechaCorta(sale, cuota.fecha.y)}</time>
            </p>
          </div>
        )}
      </figure>

      {canal === "whatsapp" ? (
        <div className="grid gap-2">
          {/* Con el número que eligió (el de prueba en la demo) se abre ese chat; sin número, la persona elige el chat. */}
          <Boton variante="whatsapp" href={enlaceWhatsApp(telefono, texto)} externo className="w-full sm:w-fit">
            <IconoWhatsApp className="h-4 w-4" />
            Probar en WhatsApp
          </Boton>
          <p className="text-[13px] leading-snug text-suave">Se abre WhatsApp con este aviso escrito. Es un ejemplo: en la demo Quita todavía no envía avisos.</p>
        </div>
      ) : canal === "correo" ? (
        <p className="text-[13px] leading-snug text-suave">Es un ejemplo: en la demo Quita todavía no envía avisos.</p>
      ) : (
        <div className="grid gap-2">
          <Boton variante="secundario" href={`/mi/${casoId}/suscripcion`} direccion="adelante" className="w-full sm:w-fit">
            Activar el acompañamiento mensual
          </Boton>
          <p className="text-[13px] leading-snug text-suave">Es un ejemplo: en la demo Quita todavía no envía avisos.</p>
        </div>
      )}
    </section>
  );
}
