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
}

export interface Evento {
  id: string;
  ts: string;
  tipo: string;
  actor: string;
  payload: Record<string, unknown>;
}

export interface Suscripcion {
  payku_id: string | null;
  payku_cliente: string | null;
  estado: "pending" | "active" | "cancelled";
  monto_clp: number;
  email: string;
  url_registro: string | null;
}

export interface Caso {
  id: string;
  usuario: { rut: string; telefono: string; nombre: string | null };
  estado: EstadoCaso;
  techo_clp: number | null;
  plata_defendida_clp: number;
  simulado: boolean;
  suscripcion: Suscripcion | null;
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
}

export class ErrorApi extends Error {
  constructor(
    public status: number,
    message: string,
    public validacion?: Validacion,
  ) {
    super(message);
  }
}

export async function api<T>(ruta: string, init?: { method?: "GET" | "POST"; body?: unknown }): Promise<T> {
  const r = await fetch(`/api/backend${ruta}`, {
    method: init?.method ?? "GET",
    headers: init?.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  const datos = await r.json().catch(() => ({}));
  if (!r.ok) {
    // 400 = pediste mal · 422 = la ley no lo permite · 502 = Payku · 503 = API caída (C13, D08)
    throw new ErrorApi(r.status, datos.detail ?? `Error ${r.status}`, datos.validacion);
  }
  return datos as T;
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
