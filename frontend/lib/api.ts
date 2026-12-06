// Tipos del contrato (docs/especificacion-tecnica.md) y llamadas a la API vía el proxy de Next.

export type EstadoCaso = "nuevo" | "analizado" | "negociando" | "acordado" | "pagado";
export type Salida =
  | "posiblemente_prescrita"
  | "requiere_revision"
  | "gastos_excesivos"
  | "gastos_improcedentes"
  | "infraccion_cobranza"
  | "intereses_excesivos";

export interface Deuda {
  id: string;
  acreedor: string;
  rut_acreedor: string;
  cobrador: string | null;
  rut_cobrador: string | null;
  tipo: "pagare" | "tarjeta" | "credito_consumo" | "otro";
  monto_capital_clp: number;
  gastos_cobranza_cobrados_clp: number;
  fecha_vencimiento: string;
  contactos: { fecha_hora: string; medio: string; fuente: string }[];
  fuente: { archivo: string; pagina: number; confianza: number } | null;
}

export interface Hallazgo {
  id: string;
  deuda_id: string;
  regla: string;
  salida: Salida;
  articulo: { norma: string; art: string; croma_id: string | null };
  severidad: "alta" | "media" | "baja";
  monto_recalculado_clp: number | null;
  exceso_clp: number | null;
  texto: string;
  requiere_revision: boolean;
}

export interface Validacion {
  ok: boolean;
  reglas: string[];
  motivos: string[];
  techo_clp: number | null;
}

export interface Acuerdo {
  id: string;
  deuda_id: string;
  monto_clp: number;
  cuotas: number;
  condiciones: string[];
  validacion: Validacion;
}

export interface Pago {
  id: string;
  acuerdo_id: string;
  payku_tx: string | null;
  estado: "pending" | "success" | "failed";
  split: { acreedor_clp: number; honorarios_estudio_clp: number; total_clp: number };
  beneficiario_verificado: boolean;
  url_pago: string | null;
  /** Confirmado con el atajo de la demo (D81), no por Payku. */
  confirmado_en_demo?: boolean;
}

export interface Evento {
  id: string;
  ts: string;
  tipo: string;
  actor: string;
  payload: Record<string, unknown>;
}

/** Payload de un evento `guardia_bloqueo` con regla R08 (pago a un RUT que no es del acreedor). Desde D93 trae
 *  de qué acuerdo/deuda era el intento y a quién sí se paga; los eventos anteriores no traen esos campos. */
export interface BloqueoR08 {
  regla?: string;
  /** RUT de destino, ya enmascarado por el backend ("***-6"). */
  beneficiario_rut?: string;
  motivos?: string[];
  acuerdo_id?: string;
  deuda_id?: string;
  acreedor?: string;
  rut_acreedor?: string;
  /** "captura": lo pedía un mensaje o una captura del cobrador, no fue un intento de pago. */
  fuente?: string;
}

export interface Suscripcion {
  payku_id: string | null;
  payku_cliente: string | null;
  estado: "pending" | "active" | "cancelled";
  monto_clp: number;
  email: string;
  url_registro: string | null;
  /** Activada con el atajo de la demo (D81), no por Payku. */
  confirmada_en_demo?: boolean;
  /** Por dónde quiere las alertas (D96); todavía no se envía nada. */
  canal_alertas?: "correo" | "whatsapp";
  whatsapp_alertas?: string | null;
}

/** El caso se derivó a un abogado con el consentimiento de la persona (D84, C-4). */
export interface Derivacion {
  fecha: string;
  /** prescripcion | demanda | no_cabe | persona */
  motivos: string[];
  pedido_por_persona: boolean;
  comentario: string | null;
  /** D100: cuándo y quién del estudio tomó el caso (null mientras espera). */
  tomada_en?: string | null;
  tomada_por?: string | null;
  /** WhatsApp que dejó la persona para que el estudio la contacte (+569…). */
  telefono_contacto?: string | null;
}

/** Documento generado para el caso: POST/GET /casos/{id}/documentos (C-2). */
export interface Documento {
  id: string;
  tipo: string;
  deuda_id: string;
  pdf: boolean;
}

export interface Caso {
  id: string;
  usuario: { rut: string; telefono: string; nombre: string | null };
  estado: EstadoCaso;
  techo_clp: number | null;
  plata_defendida_clp: number;
  /** D89: las dos partes de plata_defendida_clp; mostrarlas por separado, sin sumar. */
  cobros_de_mas_clp?: number;
  posiblemente_prescrito_clp?: number;
  simulado: boolean;
  suscripcion: Suscripcion | null;
  derivacion?: Derivacion | null;
}

export interface CasoCompleto {
  caso: Caso;
  deudas: Deuda[];
  hallazgos: Hallazgo[];
  acuerdos: Acuerdo[];
  pagos: Pago[];
  eventos: Evento[];
}

export interface ResumenCaso {
  caso_id: string;
  nombre: string | null;
  simulado: boolean;
  estado: EstadoCaso;
  deudas: number;
  posiblemente_prescritas: number;
  interrupciones_r01b: number;
  cobros_ilegales: number;
  intereses_sobre_tmc: number;
  plazos_por_vencer: { deuda_id: string; acreedor: string; fecha_posible_prescripcion: string; dias_restantes: number }[];
  plata_en_juego_clp: number;
  plata_defendida_clp: number;
  /** Derivado a un abogado (D84). */
  derivado?: boolean;
  motivos_derivacion?: string[];
  /** D100: el estudio ya tomó el caso derivado. */
  tomado?: boolean;
  /** D89: las dos partes de plata_defendida_clp; mostrarlas por separado, sin sumar. */
  cobros_de_mas_clp?: number;
  posiblemente_prescrito_clp?: number;
}

/** Motivos de derivación (D84) en palabras del estudio. */
export const MOTIVO_DERIVACION: Record<string, string> = {
  prescripcion: "Deuda posiblemente prescrita",
  demanda: "Demanda notificada",
  no_cabe: "La deuda no cabe en una repactación",
  persona: "La persona pidió un abogado",
};
export const motivoDerivacion = (m: string) => MOTIVO_DERIVACION[m] ?? "Derivado a un abogado";

/**
 * D89 / decisión de Valentin (6 dic, 01:57): la cifra grande es la plata en cobros de más, la que se defiende
 * sin "posiblemente". Lo posiblemente prescrito va aparte, como secundario, y nunca sumado.
 */
export const cobrosDeMas = (x: { cobros_de_mas_clp?: number; plata_defendida_clp: number }) => x.cobros_de_mas_clp ?? x.plata_defendida_clp;
export const prescritoDe = (x: { posiblemente_prescrito_clp?: number }) => x.posiblemente_prescrito_clp ?? 0;

const DATOS_INVALIDOS = "Revisa los datos e intenta de nuevo.";

export class ErrorApi extends Error {
  constructor(
    public status: number,
    message: string,
    public validacion?: Validacion,
  ) {
    super(message);
  }
}

/** Igual que CASO_EJEMPLO de lib/sesion (sin importarlo, para no crear un ciclo). */
const CASO_DEMO = "cas_24";

/** Evento que avisa que la API ya no tiene un caso (se reinició: cada deploy en Render la vacía, D71). */
export const EVENTO_CASO_PERDIDO = "quita:caso-perdido";

function avisarCasoPerdido(detalle: unknown) {
  if (typeof window === "undefined" || typeof detalle !== "string") return;
  const m = /^(?:No existe caso (\S+)|Caso (\S+) no existe)$/.exec(detalle);
  const id = m?.[1] ?? m?.[2];
  if (id) window.dispatchEvent(new CustomEvent(EVENTO_CASO_PERDIDO, { detail: id }));
}

export async function api<T>(ruta: string, init?: { method?: "GET" | "POST"; body?: unknown }): Promise<T> {
  const pedir = () =>
    fetch(`/api/backend${ruta}`, {
      method: init?.method ?? "GET",
      headers: init?.body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
      cache: "no-store",
    });
  let r = await pedir();
  // Render gratis se duerme y pierde los casos en memoria: si el caso demo no existe, se vuelve a sembrar
  // (mismos sintéticos, mismo cas_24) y se reintenta una vez. Así un link directo a /mi/cas_24 no queda mudo.
  if (r.status === 404 && ruta.startsWith(`/casos/${CASO_DEMO}/`)) {
    await fetch("/api/backend/demo/sinteticos?n=99", { method: "POST", cache: "no-store" }).catch(() => null);
    r = await pedir();
  }
  const datos = await r.json().catch(() => ({}));
  if (!r.ok) {
    // 400 = pediste mal · 422 = la ley no lo permite · 502 = Payku · 503 = API caída (C13, D08)
    if (r.status === 404) avisarCasoPerdido(datos.detail);
    // FastAPI manda detail como lista de objetos cuando el cuerpo no pasa la validación: sin esto se leía
    // "[object Object],[object Object]" en pantalla.
    const detalle = typeof datos.detail === "string" ? datos.detail : Array.isArray(datos.detail) ? DATOS_INVALIDOS : `Error ${r.status}`;
    throw new ErrorApi(r.status, detalle, datos.validacion);
  }
  return datos as T;
}

/* ---------- "¿Por qué?" (D76): texto vigente del artículo, GET /plan/por-que ---------- */

/** Respuesta de GET /api/plan/por-que (backend/app/plan/por_que.py). */
export interface PorQue {
  norma: string;
  articulo: string;
  texto: string;
  /** "LeyChile vía Croma, versión AAAA-MM-DD", "Referencia (sin texto en Croma)" o "... (demo)". */
  fuente: string;
  url: string;
  /** DD-MM-AAAA */
  fecha_consulta: string;
  /** false: Croma no tiene el texto; se muestra solo la referencia. */
  disponible: boolean;
  /** Texto de ejemplo (backend sin clave de Croma), no el artículo real. */
  demo?: boolean;
}

/** Plan B sin red (C-10): con `?api=off` en la URL no se llama a la API para lo opcional. */
export function apiApagada(): boolean {
  return typeof window !== "undefined" && new URLSearchParams(window.location.search).get("api") === "off";
}

const PORQUE_CACHE = new Map<string, PorQue>();

/**
 * Texto vigente de un artículo citado. Solo se llama cuando la persona toca la norma (no suma esperas).
 * Con `?api=off` no pide nada: responde `disponible: false` y la pantalla muestra el aviso con la referencia.
 * Lanza ErrorApi si la API falla (404 si el artículo no está entre los que cita Quita, 502 si Croma no responde).
 */
export async function porQue(norma: string, art: string): Promise<PorQue> {
  const k = `${norma}|${art}`;
  const guardado = PORQUE_CACHE.get(k);
  if (guardado) return guardado;
  if (apiApagada()) {
    return { norma, articulo: art, texto: "", fuente: "Sin conexión", url: "", fecha_consulta: "", disponible: false };
  }
  const r = await api<PorQue>(`/plan/por-que?norma=${encodeURIComponent(norma)}&art=${encodeURIComponent(art)}`);
  if (r.disponible && !r.demo) PORQUE_CACHE.set(k, r);
  return r;
}

export const clp = (n: number) => "$" + Math.round(n).toLocaleString("es-CL");

export const TIPO_DEUDA: Record<Deuda["tipo"], string> = {
  pagare: "Pagaré",
  tarjeta: "Tarjeta de crédito",
  credito_consumo: "Crédito de consumo",
  otro: "Otra deuda",
};

export type Tono = "prescrita" | "ilegal" | "alerta" | "neutro" | "defendida";

export const SALIDA: Record<Salida, { etiqueta: string; tono: Tono }> = {
  posiblemente_prescrita: { etiqueta: "Posiblemente prescrita", tono: "prescrita" },
  requiere_revision: { etiqueta: "Revisión del abogado", tono: "alerta" },
  gastos_excesivos: { etiqueta: "Gastos sobre el tope", tono: "ilegal" },
  gastos_improcedentes: { etiqueta: "Gastos improcedentes", tono: "ilegal" },
  infraccion_cobranza: { etiqueta: "Cobranza abusiva", tono: "ilegal" },
  intereses_excesivos: { etiqueta: "Interés sobre tasa máxima", tono: "alerta" },
};

export const ESTADO_CASO: Record<EstadoCaso, [string, Tono]> = {
  nuevo: ["Nuevo", "neutro"],
  analizado: ["Diagnóstico listo", "neutro"],
  negociando: ["Negociando", "neutro"],
  acordado: ["Acuerdo registrado", "alerta"],
  pagado: ["Pagado y cerrado", "defendida"],
};

export const fecha = (iso: string) => iso.slice(0, 10).split("-").reverse().join("-");
export const hora = (iso: string) => iso.slice(11, 19);

/* ---------- Errores en castellano (spec 9.5) ---------- */

/** Dónde ocurrió el error: cambia el copy de 422, 409 y 502. */
export type Contexto = "informe" | "plan" | "propuesta" | "acuerdo" | "pago" | "suscripcion" | "voz" | "guardia" | "general";

// Mismos textos que reglaHumana() en lib/quita.ts (spec 9.4). Se repiten aquí para que api.ts
// no importe de un módulo "use client" (api.ts también puede usarse desde el servidor).
const REGLA_LEGIBLE: Record<string, string> = {
  R01: "Posible prescripción del pagaré",
  R01b: "El plazo de prescripción pudo interrumpirse",
  R02: "Gastos de cobranza sobre el tope legal",
  R03: "Gastos cobrados antes de los 20 días de atraso",
  R04: "Llamadas de cobranza sobre lo permitido",
  R05: "Cobranza fuera del horario permitido",
  R06: "Prescripción según el Código Civil",
  R07: "Revisada con la ley antes de cerrar el acuerdo",
  R08: "Pago solo al acreedor del informe CMF",
  R09: "Interés sobre la tasa máxima",
  R10: "Carga de cuotas sobre tu sueldo",
  R11: "Cuota dentro de lo que te cabe",
  R12: "Promesas que la ley no permite",
};

const CODIGO_REGLA = /\bR\d{2}b?\b/;
const ID_INTERNO = /\b(cas|deu|acu|pag|hal|sus|evt|doc|mock)_[\w-]+/i;
const CRUDO = /(https?:|\/[a-z]|Error \d{3}|\b\d{3}\b.*\b(error|status)\b|\b(the|not found|failed|invalid|internal|server|request|unauthorized|forbidden|exception|traceback|undefined|null)\b)/i;

/** Un texto del backend se muestra solo si ya es castellano limpio: sin rutas, ids, códigos ni inglés. */
function esLegible(t: string): boolean {
  return t.trim().length > 0 && t.length <= 220 && !CODIGO_REGLA.test(t) && !ID_INTERNO.test(t) && !CRUDO.test(t);
}

/** Traduce un motivo de validación: el bloqueo por deuda marcada pasa a una frase; un código suelto, a su nombre. */
export function motivoLegible(m: string): string {
  const solo = m.trim();
  if (REGLA_LEGIBLE[solo]) return REGLA_LEGIBLE[solo];
  if (/marcada por/i.test(solo)) return "Esta deuda es posiblemente prescrita o está en revisión. No se negocia ni se reconoce.";
  const techo = solo.match(/oferta de (\$[\d.]+) supera el techo de (\$[\d.]+)/i);
  // R07: el techo es un TOTAL (capital + gastos de cobranza permitidos, o el techo del caso), no la cuota del sueldo.
  if (techo) return `La oferta de ${techo[1]} en total supera lo que corresponde pagar por esta deuda (${techo[2]}).`;
  const limpio = solo
    .replace(new RegExp(ID_INTERNO.source, "gi"), "")
    .replace(/\bR\d{2}b?\b:?/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  return esLegible(limpio) ? limpio : "La ley no permite este acuerdo.";
}

function esErrorDeRed(e: unknown): boolean {
  if (e instanceof ErrorApi) return false;
  const texto = e instanceof Error ? e.message : typeof e === "string" ? e : "";
  return e instanceof TypeError || /failed to fetch|networkerror|load failed|network request|fetch failed|Error 50[34]/i.test(texto);
}

/**
 * Traduce cualquier error (ErrorApi, error de red o un texto) a copy humano.
 * Nunca muestra ids, rutas, inglés ni nombres de reglas.
 * Uso: const { titulo, motivos } = mensajeHumano(e, "plan"); <Aviso titulo={titulo} motivos={motivos} />
 */
export function mensajeHumano(e: unknown, contexto: Contexto = "general"): { titulo: string; motivos: string[] } {
  const status = e instanceof ErrorApi ? e.status : esErrorDeRed(e) ? 0 : undefined;
  const texto = e instanceof Error ? e.message : typeof e === "string" ? e : "";

  if (status === 0 || status === 503 || status === 504) return { titulo: "Quita no está respondiendo", motivos: ["Intenta de nuevo en unos segundos."] };

  if (status === 502) {
    if (contexto === "pago" || contexto === "suscripcion" || contexto === "acuerdo") return { titulo: "Payku no respondió", motivos: ["No se te cobró nada. Intenta otra vez."] };
    return { titulo: "Quita no está respondiendo", motivos: ["Intenta de nuevo en unos segundos."] };
  }

  if (status === 422) {
    if (contexto === "informe") return { titulo: "No encontramos deudas en ese archivo", motivos: ["¿Es el informe Conoce tu Deuda de la CMF?"] };
    const motivos = e instanceof ErrorApi ? (e.validacion?.motivos ?? []) : [];
    if (motivos.length > 0) return { titulo: "La ley no permite esto", motivos: Array.from(new Set(motivos.map(motivoLegible))) };
    if (contexto === "suscripcion") return { titulo: "Revisa tu correo", motivos: ["Escríbelo completo, por ejemplo nombre@correo.cl."] };
    if (texto === DATOS_INVALIDOS) return { titulo: "Revisa los datos", motivos: [DATOS_INVALIDOS] };
    return { titulo: "La ley no permite esto", motivos: [esLegible(texto) ? texto : "Revisa los datos e intenta de nuevo."] };
  }

  if (status === 409 && contexto === "propuesta") return { titulo: "Esta deuda no se puede repactar ahora", motivos: ["Vuelve a tu plan para ver otras opciones."] };

  if (status === 429) return { titulo: "Hiciste muchas solicitudes seguidas", motivos: ["Espera un minuto y vuelve a intentar."] };

  if (status === 404) return { titulo: "No encontramos lo que buscas", motivos: ["Puede que el enlace esté incompleto. Vuelve al inicio."] };

  return { titulo: "No pudimos completar esto", motivos: [esLegible(texto) ? texto : "Intenta de nuevo. Si sigue pasando, vuelve al inicio."] };
}
