"use client";

/**
 * Cuando el acreedor no acepta (D105): el estudio no queda sin salida en la columna de acción del caso.
 *
 *   <RegistrarSinAcuerdo casoId deudaId alRegistrar />
 *        bajo "Registrar acuerdo": qué pasó (rechazó, contraoferta, no responde, anuncia demanda) y, si hubo
 *        contraoferta, el monto y las cuotas. POST /casos/{id}/sin-acuerdo lo deja en la línea de tiempo.
 *   <SiguientesPasos casoId resultado telefono condiciones alOtraOferta alAceptar />
 *        qué se hace ahora, con lo que devolvió el motor: aceptar la contraoferta si cumple la ley (R07), otra
 *        oferta, reclamo al SERNAC si hay cobros de más, la renegociación en la Superir si califica (R10) y
 *        avisarle a la persona por WhatsApp.
 *   ultimoSinAcuerdo(eventos, deudaId)  el último "sin acuerdo" de esa deuda, desde la línea de tiempo.
 */
import { useState } from "react";
import { Opciones, Punto } from "@/components/estudio/piezas";
import { CodigoRegla } from "@/components/estudio/reglas";
import { IconoWhatsApp } from "@/components/iconos";
import { Revelar } from "@/components/movimiento";
import { Aviso, Boton } from "@/components/ui";
import { api, clp, ErrorApi, mensajeHumano, type Evento, type Validacion } from "@/lib/api";
import { enlaceWhatsApp } from "@/lib/whatsapp";

export type MotivoSinAcuerdo = "rechazo" | "contraoferta" | "no_responde" | "demanda";

export interface ResultadoSinAcuerdo {
  deuda_id: string;
  acreedor: string;
  motivo: MotivoSinAcuerdo;
  monto_clp: number | null;
  cuotas: number | null;
  contraoferta: Validacion | null;
  reclamo: boolean;
  superir: boolean;
}

const MOTIVOS: { id: MotivoSinAcuerdo; nombre: string }[] = [
  { id: "rechazo", nombre: "Rechazó" },
  { id: "contraoferta", nombre: "Contraoferta" },
  { id: "no_responde", nombre: "No responde" },
  { id: "demanda", nombre: "Anuncia una demanda" },
];

/** Para la línea de tiempo y la tarjeta: qué pasó, en una frase. */
/** conLey: si agrega "Cumple la ley." a la contraoferta (la tarjeta lo muestra aparte, con las reglas). */
export function textoMotivo(r: Pick<ResultadoSinAcuerdo, "motivo" | "monto_clp" | "cuotas" | "contraoferta">, conLey = true): string {
  switch (r.motivo) {
    case "rechazo":
      return "Rechazó la oferta.";
    case "no_responde":
      return "No respondió a la oferta.";
    case "demanda":
      return "Anunció que va a demandar.";
    case "contraoferta": {
      const como = r.cuotas && r.cuotas > 1 ? `en ${r.cuotas} cuotas` : "al contado";
      const ley = conLey && r.contraoferta ? (r.contraoferta.ok ? "Cumple la ley." : "No cumple la ley.") : "";
      return `Ofreció ${clp(r.monto_clp ?? 0)} ${como}. ${ley}`.trim();
    }
  }
}

export function ultimoSinAcuerdo(eventos: Evento[], deudaId: string | undefined): ResultadoSinAcuerdo | undefined {
  if (!deudaId) return undefined;
  for (let i = eventos.length - 1; i >= 0; i--) {
    const e = eventos[i];
    if (e.tipo === "negociacion_sin_acuerdo" && e.payload.deuda_id === deudaId) return e.payload as unknown as ResultadoSinAcuerdo;
  }
  return undefined;
}

export function RegistrarSinAcuerdo({ casoId, deudaId, alRegistrar }: { casoId: string; deudaId: string; alRegistrar: () => void }) {
  const [abierto, setAbierto] = useState(false);
  const [motivo, setMotivo] = useState<MotivoSinAcuerdo>("rechazo");
  const [monto, setMonto] = useState("");
  const [cuotas, setCuotas] = useState<"1" | "3" | "6" | "12">("1");
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<{ titulo: string; motivos: string[] } | null>(null);
  const montoNum = Number(monto || 0);
  const falta = motivo === "contraoferta" && montoNum <= 0;

  async function registrar() {
    setOcupado(true);
    setFallo(null);
    try {
      await api<ResultadoSinAcuerdo>(`/casos/${encodeURIComponent(casoId)}/sin-acuerdo`, {
        method: "POST",
        body: { deuda_id: deudaId, motivo, ...(motivo === "contraoferta" ? { monto_clp: montoNum, cuotas: Number(cuotas) } : {}) },
      });
      setAbierto(false);
      alRegistrar();
    } catch (e) {
      setFallo(mensajeHumano(e, "general"));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="grid gap-4 border-t border-linea px-5 pt-4 pb-5 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <span className="text-sm text-suave">¿El acreedor no aceptó?</span>
        <Boton variante="texto" onClick={() => setAbierto((a) => !a)} aria-expanded={abierto} aria-controls="sin-acuerdo">
          {abierto ? "Cerrar" : "Registrar que no hubo acuerdo"}
        </Boton>
      </div>
      <Revelar visible={abierto} id="sin-acuerdo">
        <div id="sin-acuerdo" className="grid gap-4">
          <div className="grid gap-2">
            <span className="rotulo">Qué pasó</span>
            {/* 2 × 2: los cuatro motivos no caben en una fila de la columna de acción (400 px). */}
            <div role="group" aria-label="Qué pasó con la oferta" className="grid grid-cols-2 gap-1 rounded-[14px] bg-hundido p-1">
              {MOTIVOS.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  aria-pressed={o.id === motivo}
                  onClick={() => (setMotivo(o.id), setFallo(null))}
                  className={`h-9 rounded-[10px] px-3 text-sm font-medium transition-colors duration-150 ${
                    o.id === motivo ? "bg-panel text-acento shadow-panel ring-1 ring-acento/50" : "text-suave hover:text-texto"
                  }`}
                >
                  {o.nombre}
                </button>
              ))}
            </div>
          </div>
          {motivo === "contraoferta" && (
            <div className="grid gap-3">
              <label htmlFor="monto-contraoferta" className="rotulo">
                Lo que ofreció el acreedor
              </label>
              <div className="flex items-baseline gap-1.5 rounded-[10px] bg-hover px-4 py-2.5 ring-1 ring-linea transition-shadow duration-150 ring-inset focus-within:bg-panel focus-within:ring-2 focus-within:ring-acento">
                <span className="text-[18px] text-tenue">$</span>
                <input
                  id="monto-contraoferta"
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="0"
                  value={montoNum ? montoNum.toLocaleString("es-CL") : ""}
                  onChange={(e) => setMonto(e.target.value.replace(/\D/g, ""))}
                  className="w-full bg-transparent text-[22px] leading-none font-medium tracking-[-0.03em] tabular-nums outline-none!"
                />
              </div>
              <Opciones
                etiqueta="Cuotas de la contraoferta"
                grupo="cuotas-contraoferta"
                valor={cuotas}
                onCambio={setCuotas}
                opciones={(["1", "3", "6", "12"] as const).map((c) => ({ id: c, nombre: c === "1" ? "Contado" : c }))}
              />
            </div>
          )}
          <Boton variante="secundario" onClick={registrar} cargando={ocupado} disabled={ocupado || falta} className="w-full sm:w-fit">
            {motivo === "contraoferta" ? "Revisar la contraoferta con la ley" : "Registrar y ver qué hacer"}
          </Boton>
          {fallo && <Aviso tono="alerta" titulo={fallo.titulo} motivos={fallo.motivos} />}
        </div>
      </Revelar>
    </div>
  );
}

const SUPERIR = "https://www.superir.gob.cl";

const PARA_LA_PERSONA: Record<MotivoSinAcuerdo, string> = {
  rechazo: "no aceptó la propuesta",
  contraoferta: "respondió con otra oferta",
  no_responde: "todavía no responde",
  demanda: "dijo que podría demandar",
};

function Paso({ titulo, children, accion }: { titulo: string; children: React.ReactNode; accion?: React.ReactNode }) {
  return (
    <li className="grid gap-1.5 py-3.5">
      <p className="font-medium">{titulo}</p>
      <p className="text-sm leading-relaxed text-suave">{children}</p>
      {accion && <div className="pt-1">{accion}</div>}
    </li>
  );
}

export function SiguientesPasos({
  casoId,
  resultado: r,
  telefono,
  condiciones,
  alOtraOferta,
  alAceptar,
}: {
  casoId: string;
  resultado: ResultadoSinAcuerdo;
  telefono?: string | null;
  condiciones: string[];
  alOtraOferta: () => void;
  alAceptar: () => void;
}) {
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<{ titulo: string; motivos: string[] } | null>(null);
  const v = r.contraoferta;

  async function aceptar() {
    setOcupado(true);
    setFallo(null);
    try {
      await api(`/casos/${encodeURIComponent(casoId)}/acuerdos`, {
        method: "POST",
        body: { deuda_id: r.deuda_id, monto_clp: r.monto_clp, cuotas: r.cuotas ?? 1, condiciones },
      });
      alAceptar();
    } catch (e) {
      setFallo(mensajeHumano(e, "acuerdo"));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section aria-labelledby="titulo-sin-acuerdo" className="grid">
      <div className="grid gap-2 border-b border-linea px-5 pt-5 pb-4 sm:px-6">
        <span className="inline-flex items-center gap-2 text-sm font-medium">
          <Punto tono="alerta" />
          Sin acuerdo por ahora
        </span>
        <h2 id="titulo-sin-acuerdo" className="subtitulo">
          {r.acreedor}
        </h2>
        <p className="text-sm text-suave">{textoMotivo(r, false)}</p>
      </div>

      {r.motivo === "contraoferta" && v && (
        <div className="grid gap-3 border-b border-linea px-5 py-4 sm:px-6">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="inline-flex items-center gap-2 text-sm font-medium">
              <Punto tono={v.ok ? "defendida" : "ilegal"} />
              {v.ok ? "La contraoferta cumple la ley" : "La contraoferta no cumple la ley: que no la firme"}
            </span>
            <span className="flex flex-wrap gap-1.5">
              {v.reglas.map((c) => (
                <CodigoRegla key={c} codigo={c} tono={v.ok ? "defendida" : "ilegal"} />
              ))}
            </span>
          </div>
          {!v.ok && (
            <ul className="grid gap-1 text-sm leading-relaxed text-suave">
              {mensajeHumano(new ErrorApi(422, "", v), "acuerdo").motivos.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          )}
          {v.ok && (
            <Boton onClick={aceptar} cargando={ocupado} disabled={ocupado} className="w-full sm:w-fit">
              Aceptar {clp(r.monto_clp ?? 0)}
              {r.cuotas && r.cuotas > 1 ? ` en ${r.cuotas} cuotas` : " al contado"}
            </Boton>
          )}
          {fallo && <Aviso tono="alerta" titulo={fallo.titulo} motivos={fallo.motivos} />}
        </div>
      )}

      <div className="px-5 pt-3 pb-5 sm:px-6">
        <p className="rotulo pt-1">Qué hacer ahora</p>
        <ol className="grid divide-y divide-linea">
          <Paso
            titulo="Proponer otra oferta"
            accion={
              <Boton variante="secundario" onClick={alOtraOferta} className="w-full sm:w-fit">
                Nueva oferta
              </Boton>
            }
          >
            {r.motivo === "no_responde"
              ? "Cuando el acreedor responda, o con otro monto. Toda oferta se revisa con la ley antes de registrarse."
              : "Con otro monto o más cuotas. Toda oferta se revisa con la ley antes de registrarse."}
          </Paso>
          {r.reclamo && (
            <Paso
              titulo="Reclamo al SERNAC por los cobros de más"
              accion={
                <Boton variante="texto" href="#titulo-documentos">
                  Ir a Documentos del caso
                </Boton>
              }
            >
              Esta deuda tiene cobros que la ley no permite. El reclamo se arma con el diagnóstico y no depende de que el acreedor acepte.
            </Paso>
          )}
          {r.superir && (
            <Paso
              titulo="Renegociación en la Superir"
              accion={
                <Boton variante="texto" href={SUPERIR} externo>
                  Ver la renegociación en la Superir
                </Boton>
              }
            >
              La persona tiene 2 o más deudas con más de 90 días de mora por sobre 80 UF: la Superintendencia de Insolvencia puede citar a
              todos sus acreedores a un acuerdo conjunto, gratis (Ley 20.720, art. 260).
            </Paso>
          )}
          {r.motivo === "demanda" && (
            <Paso titulo="Si llega la demanda">
              Pídanle a la persona que les mande la notificación apenas la reciba: los plazos para defenderse son cortos.
            </Paso>
          )}
          {telefono && (
            <Paso
              titulo="Avisarle a la persona"
              accion={
                <Boton
                  variante="whatsapp"
                  href={enlaceWhatsApp(telefono, `Hola, te escribimos del estudio por tu deuda con ${r.acreedor}: ${PARA_LA_PERSONA[r.motivo]}. Te contamos cómo seguimos.`)}
                  externo
                >
                  <IconoWhatsApp className="h-4 w-4" />
                  Escribirle por WhatsApp
                </Boton>
              }
            >
              Que sepa qué pasó y cómo siguen.
            </Paso>
          )}
        </ol>
        <p className="pt-2 text-[13px] text-tenue">El caso sigue abierto. Todo queda en la línea de tiempo.</p>
      </div>
    </section>
  );
}
