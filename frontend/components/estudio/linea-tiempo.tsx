"use client";

/**
 * Para el estudio (C-4): la marca de caso derivado con consentimiento y la línea de tiempo del caso,
 * hecha con los `eventos` de GET /casos/{id}/completo.
 *
 *   <CasoDerivado derivacion accion? casoId? alTomar? />
 *                                   de dónde viene el caso y por qué (D84); `accion`, p. ej. abrir la demanda.
 *                                   Con casoId: "Tomar el caso" (POST /casos/{id}/derivacion/tomar, D100) o
 *                                   "Tomado por … el …"; la persona lo ve en /mi/{id}/abogado.
 *                                   Si la persona dejó su WhatsApp, "Escribirle por WhatsApp" abre el chat (wa.me).
 *   <LineaDeTiempo eventos />       lo que pasó, del más nuevo al más antiguo; las reglas, citas y
 *                                   documentos seguidos se agrupan en una sola fila
 */
import { useState } from "react";
import { TIPO_DOCUMENTO } from "@/components/estudio/documentos";
import { textoMotivo, type ResultadoSinAcuerdo } from "@/components/estudio/sin-acuerdo";
import { CabeceraPanel, Mono, Punto } from "@/components/estudio/piezas";
import { CodigoRegla } from "@/components/estudio/reglas";
import { IconoCheck, IconoEscudo, IconoWhatsApp } from "@/components/iconos";
import { Aviso, Boton, Tarjeta, TONO } from "@/components/ui";
import { api, clp, mensajeHumano, motivoDerivacion, type Derivacion, type Evento, type Tono } from "@/lib/api";
import { reglaHumana } from "@/lib/quita";
import { enlaceWhatsApp, telefonoLegible } from "@/lib/whatsapp";

const SALUDO_DEL_ESTUDIO = "Hola, te escribimos del estudio de abogados que recibió tu caso desde Quita. ¿Podemos conversar sobre tu deuda?";

// 24 horas: con "a. m." el punto final de la abreviatura chocaba con el de la frase ("04:06 a. m..").
const FORMATO = new Intl.DateTimeFormat("es-CL", { timeZone: "America/Santiago", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const cuando = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso.slice(0, 16).replace("T", " ") : FORMATO.format(d);
};

/** "Banco Austral", "Banco Austral y Tienda Rubí", "A, B y C". */
const enLista = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}` : (xs[0] ?? ""));

/**
 * Los motivos llegan uno por deuda (el mismo tipo se repite): se muestra cada tipo una vez, con sus acreedores
 * si se conocen (`acreedores[tipo]`) o, si no, cuántas deudas tiene.
 */
/** "6 dic, 08:20" en hora de Chile. */
function horaChile(iso: string): string {
  const f = new Date(iso);
  const z = { timeZone: "America/Santiago" } as const;
  return `${f.toLocaleDateString("es-CL", { ...z, day: "numeric", month: "short" }).replace(".", "")}, ${f.toLocaleTimeString("es-CL", { ...z, hour: "2-digit", minute: "2-digit", hour12: false })}`;
}

/** "Tomar el caso" (D100): la persona deja de ver "esperando" y ve qué estudio lo tomó. Idempotente en la API. */
function TomarCaso({ casoId, derivacion, alTomar }: { casoId: string; derivacion: Derivacion; alTomar?: () => void }) {
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<{ titulo: string; motivos: string[] } | null>(null);
  if (derivacion.tomada_en) {
    // Un solo bloque de texto junto al ícono: con el texto suelto en un flex, a 390 px se partía en columnas.
    return (
      <p className="flex items-start gap-2 text-sm leading-relaxed font-medium text-defendida" role="status">
        <IconoCheck className="mt-[3px] h-4 w-4 flex-none" />
        <span className="min-w-0">
          Tomado por {derivacion.tomada_por ?? "el estudio"} ·{" "}
          <span className="num text-[13px] whitespace-nowrap">{horaChile(derivacion.tomada_en)}</span>. La persona ya lo ve en su cuenta.
        </span>
      </p>
    );
  }
  async function tomar() {
    setOcupado(true);
    setFallo(null);
    try {
      // El proxy pone el nombre del estudio desde su sesión (y rechaza a quien no sea estudio).
      await api(`/casos/${encodeURIComponent(casoId)}/derivacion/tomar`, { method: "POST" });
      alTomar?.();
    } catch (e) {
      setFallo(mensajeHumano(e, "general"));
    } finally {
      setOcupado(false);
    }
  }
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Boton variante="secundario" onClick={tomar} cargando={ocupado}>
          Tomar el caso
        </Boton>
        <span className="text-sm text-suave">La persona ve en su cuenta que tomaste su caso.</span>
      </div>
      {fallo && <Aviso tono="alerta" titulo={fallo.titulo} motivos={fallo.motivos} />}
    </div>
  );
}

export function CasoDerivado({
  derivacion,
  accion,
  acreedores = {},
  casoId,
  alTomar,
}: {
  derivacion: Derivacion;
  accion?: React.ReactNode;
  acreedores?: Partial<Record<string, string[]>>;
  casoId?: string;
  alTomar?: () => void;
}) {
  const tipos = derivacion.motivos.reduce((m, t) => m.set(t, (m.get(t) ?? 0) + 1), new Map<string, number>());
  return (
    <Tarjeta as="section" className="relative grid gap-3 overflow-hidden p-5 pl-6 sm:p-6 sm:pl-7" aria-labelledby="titulo-derivado">
      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-[2px] bg-acento" />
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex items-center gap-2.5">
          <IconoEscudo className="h-5 w-5 text-acento" />
          <h2 id="titulo-derivado" className="subtitulo">
            Caso derivado desde Quita
          </h2>
        </div>
        <span className="inline-flex items-center gap-2 text-sm text-suave">
          <Punto tono="defendida" />
          Con consentimiento
        </span>
      </div>
      <p className="text-[15px] leading-relaxed text-suave">
        {derivacion.pedido_por_persona ? "La persona pidió hablar con un abogado" : "La persona aceptó que la derivaran"} el <span className="num text-[14px]">{cuando(derivacion.fecha)}</span>. Llega
        con su informe CMF leído y el diagnóstico con cada norma.
      </p>
      <ul className="flex flex-wrap gap-x-4 gap-y-1.5" aria-label="Motivos de la derivación">
        {[...tipos].map(([m, n]) => {
          const quienes = acreedores[m] ?? [];
          return (
            <li key={m} className="inline-flex min-w-0 items-center gap-2 text-sm font-medium">
              <Punto tono={m === "prescripcion" ? "prescrita" : m === "demanda" ? "ilegal" : "alerta"} />
              <span className="min-w-0">
                {motivoDerivacion(m)}
                {quienes.length > 0 ? (
                  <span className="font-normal text-suave"> · {enLista(quienes)}</span>
                ) : (
                  n > 1 && <span className="font-normal text-suave"> · {n} deudas</span>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      {derivacion.comentario && <blockquote className="border-l border-linea pl-4 text-[15px] leading-relaxed italic">“{derivacion.comentario}”</blockquote>}
      {casoId && <TomarCaso casoId={casoId} derivacion={derivacion} alTomar={alTomar} />}
      {derivacion.telefono_contacto ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Boton variante="whatsapp" href={enlaceWhatsApp(derivacion.telefono_contacto, SALUDO_DEL_ESTUDIO)} externo>
            <IconoWhatsApp className="h-4 w-4" />
            Escribirle por WhatsApp
          </Boton>
          <span className="text-sm text-suave">
            Dejó su WhatsApp para que la contacten: <span className="num">{telefonoLegible(derivacion.telefono_contacto)}</span>
          </span>
        </div>
      ) : (
        <p className="text-sm text-suave">No dejó un WhatsApp: puede escribirle ella al estudio.</p>
      )}
      {accion}
    </Tarjeta>
  );
}

/* ---------- Línea de tiempo ---------- */

type Fila = { id: string; ts: string; tipo: string; titulo: string; detalle?: string; chips?: string[]; tono: Tono | "acento"; n: number };

const AGRUPABLES = new Set(["regla_disparada", "cita_obtenida", "carta_generada", "alerta_emitida", "tool_call"]);

const ALERTA: Record<string, string> = {
  demanda_notificada: "Demanda notificada",
  no_reconocer: "No reconocer la deuda",
  mora_90: "90 días de mora",
  tasa_maxima: "Tasa máxima",
  cobranza_abusiva: "Cobranza abusiva",
  informe_mensual: "Revisar el informe",
};

const ACTOR: Record<string, string> = { sistema: "Quita", agente_llm: "Agente", agente_voz: "Agente de voz", usuario: "Persona" };

function texto(e: Evento): Omit<Fila, "id" | "ts" | "n"> {
  const p = e.payload as Record<string, unknown>;
  const s = (k: string) => (typeof p[k] === "string" ? (p[k] as string) : undefined);
  switch (e.tipo) {
    case "caso_creado":
      return { tipo: e.tipo, titulo: "Caso creado", detalle: p.simulado ? "Caso de prueba" : undefined, tono: "neutro" };
    case "ocr_ok": {
      const n = Array.isArray(p.deudas) ? p.deudas.length : 0;
      return { tipo: e.tipo, titulo: "Informe CMF leído", detalle: n ? `${n} ${n === 1 ? "deuda encontrada" : "deudas encontradas"}` : undefined, tono: "neutro" };
    }
    case "regla_disparada":
      return { tipo: e.tipo, titulo: "La ley encontró algo", chips: s("regla") ? [s("regla")!] : [], tono: "alerta" };
    case "cita_obtenida":
      return { tipo: e.tipo, titulo: "Normas citadas", chips: Array.isArray(p.normas) ? (p.normas as string[]) : [], tono: "neutro" };
    case "carta_generada":
      return { tipo: e.tipo, titulo: "Documentos preparados", chips: s("tipo") ? [TIPO_DOCUMENTO[s("tipo")!] ?? "Documento"] : [], tono: "acento" };
    case "llamada_iniciada":
      return { tipo: e.tipo, titulo: "Llamada al acreedor", tono: "acento" };
    case "tool_call":
      return { tipo: e.tipo, titulo: "El agente consultó la ley", tono: "neutro" };
    case "oferta_validada":
      return { tipo: e.tipo, titulo: p.ok === false ? "Oferta rechazada por la ley" : "Oferta revisada con la ley", tono: p.ok === false ? "ilegal" : "defendida" };
    case "acuerdo_registrado":
      return {
        tipo: e.tipo,
        titulo: "Acuerdo registrado",
        detalle: typeof p.monto_clp === "number" ? `${clp(p.monto_clp)}${typeof p.cuotas === "number" && p.cuotas > 1 ? ` en ${p.cuotas} cuotas` : ""}` : undefined,
        tono: "defendida",
      };
    case "negociacion_sin_acuerdo": {
      const r = p as unknown as ResultadoSinAcuerdo;
      const contra = r.motivo === "contraoferta" && r.contraoferta;
      return {
        tipo: e.tipo,
        titulo: `Sin acuerdo con ${r.acreedor ?? "el acreedor"}`,
        detalle: textoMotivo(r),
        chips: contra ? r.contraoferta!.reglas : [],
        tono: contra ? (r.contraoferta!.ok ? "defendida" : "ilegal") : "alerta",
      };
    }
    case "guardia_bloqueo": {
      const regla = s("regla");
      if (regla === "R08") {
        const rut = s("beneficiario_rut");
        const donde = s("fuente") === "captura" ? "Lo pedía una captura del cobrador" : "Se intentó pagar";
        return { tipo: e.tipo, titulo: "Pago bloqueado: la cuenta no es del acreedor", detalle: `${donde}${rut ? ` a ${rut}` : ""}. Solo se paga al RUT del informe CMF.`, chips: ["R08"], tono: "ilegal" };
      }
      if (regla === "R07") return { tipo: e.tipo, titulo: "Acuerdo bloqueado por la ley", detalle: reglaHumana("R07"), chips: ["R07"], tono: "ilegal" };
      return { tipo: e.tipo, titulo: "La guardia bloqueó una acción", detalle: regla ? reglaHumana(regla) : undefined, chips: regla ? [regla] : [], tono: "ilegal" };
    }
    case "texto_revisado": {
      const por = Array.isArray(p.revisado_por) ? (p.revisado_por as string[]) : [];
      const inkling = por.includes("inkling");
      return {
        tipo: e.tipo,
        titulo: inkling ? "Revisado por Inkling" : "Revisado con las reglas",
        detalle: `La explicación del plan se mostró solo después de que ${inkling ? "las reglas e Inkling confirmaran" : "las reglas confirmaran"} cada cifra y cada norma.`,
        chips: por.map((r) => (r === "inkling" ? "Inkling" : r === "reglas" ? "Reglas del motor" : r)),
        tono: "defendida",
      };
    }
    case "informes_actualizados": {
      const n = (k: string) => (typeof p[k] === "number" ? (p[k] as number) : 0);
      const partes = [n("agregadas") && `${n("agregadas")} deuda(s) nueva(s)`, n("actualizadas") && `${n("actualizadas")} actualizada(s)`, n("ya_no_aparecen") && `${n("ya_no_aparecen")} ya no aparece(n)`].filter(Boolean);
      return { tipo: e.tipo, titulo: "La persona subió un informe nuevo", detalle: partes.length ? `${partes.join(", ")}. Se volvió a diagnosticar el caso.` : undefined, tono: "neutro" };
    }
    case "pago_creado":
      return { tipo: e.tipo, titulo: "Cobro creado en Payku", tono: "neutro" };
    case "pago_confirmado":
      if (p.estado === "failed") return { tipo: e.tipo, titulo: "El pago no se completó", tono: "ilegal" };
      return { tipo: e.tipo, titulo: "Pago confirmado", detalle: p.confirmado_en_demo ? "Simulado en la demo: no se movió plata" : "Confirmado consultando a Payku", tono: "defendida" };
    case "pago_error":
      return { tipo: e.tipo, titulo: "El pago no se completó", tono: "ilegal" };
    case "webhook_recibido":
      return { tipo: e.tipo, titulo: "Aviso de Payku recibido", tono: "neutro" };
    case "suscripcion_creada":
      return { tipo: e.tipo, titulo: "Suscripción iniciada", tono: "neutro" };
    case "suscripcion_confirmada":
      return { tipo: e.tipo, titulo: "Suscripción activa", tono: "defendida" };
    case "suscripcion_error":
      return { tipo: e.tipo, titulo: "La suscripción no se completó", tono: "ilegal" };
    case "audio_transcrito":
      return { tipo: e.tipo, titulo: "Audio del cobrador transcrito", tono: "neutro" };
    case "alerta_emitida":
      return { tipo: e.tipo, titulo: "Alertas a la persona", chips: s("tipo") ? [ALERTA[s("tipo")!] ?? "Alerta"] : [], tono: "alerta" };
    case "caso_derivado": {
      const motivos = Array.isArray(p.motivos) ? (p.motivos as string[]).map(motivoDerivacion) : [];
      return { tipo: e.tipo, titulo: "Caso derivado a un abogado", chips: motivos, tono: "acento" };
    }
    case "caso_tomado":
      // El evento llega con actor "usuario" (se mostraba "Persona"): quien lo toma es el estudio.
      return { tipo: e.tipo, titulo: "Un estudio tomó el caso", detalle: "Estudio", chips: s("estudio") ? [s("estudio")!] : [], tono: "defendida" };
    default:
      return { tipo: e.tipo, titulo: "Movimiento del caso", tono: "neutro" };
  }
}

function agrupar(eventos: Evento[]): Fila[] {
  const filas: Fila[] = [];
  for (const e of eventos) {
    const t = texto(e);
    const previa = filas[filas.length - 1];
    if (previa && previa.tipo === t.tipo && AGRUPABLES.has(t.tipo)) {
      previa.n += 1;
      previa.chips = Array.from(new Set([...(previa.chips ?? []), ...(t.chips ?? [])]));
      continue;
    }
    filas.push({ ...t, id: e.id, ts: e.ts, n: 1, detalle: t.detalle ?? (e.actor !== "sistema" ? ACTOR[e.actor] : undefined) });
  }
  return filas.reverse();
}

const VISIBLES = 6;

export function LineaDeTiempo({ eventos }: { eventos: Evento[] }) {
  const [todas, setTodas] = useState(false);
  const filas = agrupar(eventos);
  if (!filas.length) return null;
  const mostradas = todas ? filas : filas.slice(0, VISIBLES);
  return (
    <Tarjeta as="section" className="overflow-hidden" aria-labelledby="titulo-linea">
      <CabeceraPanel id="titulo-linea" titulo="Línea de tiempo" meta="Lo más nuevo arriba" />
      <div className="grid gap-4 px-5 pt-5 pb-5 sm:px-6">
        <ol className="relative grid gap-5 pl-6 before:absolute before:top-1.5 before:bottom-1.5 before:left-[5px] before:w-px before:bg-linea">
          {mostradas.map((f) => (
            <li key={f.id} className="relative grid min-w-0 grid-cols-1 gap-1.5">
              <span
                aria-hidden="true"
                className={`absolute top-1.5 -left-6 h-[11px] w-[11px] rounded-full ring-4 ring-panel ${f.tono === "acento" ? "bg-acento" : TONO[f.tono].punto}`}
              />
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <span className="leading-snug font-medium">
                  {f.titulo}
                  {f.n > 1 && <span className="num ml-1.5 text-xs font-normal text-tenue">×{f.n}</span>}
                </span>
                <time dateTime={f.ts} className="num text-xs text-tenue tabular-nums">
                  {cuando(f.ts)}
                </time>
              </div>
              {f.detalle && <p className="text-sm leading-snug text-suave">{f.detalle}</p>}
              {f.chips && f.chips.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {f.chips.map((c) => (/^R\d{2}b?$/.test(c) ? <CodigoRegla key={c} codigo={c} tono="alerta" /> : <Mono key={c} title={c} className="max-w-full"><span className="truncate">{c}</span></Mono>))}
                </div>
              )}
            </li>
          ))}
        </ol>
        {filas.length > VISIBLES && (
          <button type="button" onClick={() => setTodas((v) => !v)} className="w-fit rounded-full text-sm font-medium text-acento hover:underline">
            {todas ? "Ver menos" : `Ver los ${filas.length} movimientos`}
          </button>
        )}
      </div>
    </Tarjeta>
  );
}
