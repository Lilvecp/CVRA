// Guion de la negociación simulada (cuando la API no tiene voz real). Cada línea puede llevar un
// `evento` que el tablero de la llamada convierte en una tarjeta en vivo.
import { clp } from "@/lib/api";
import type { Propuesta } from "@/lib/quita";

export type EventoLlamada = "oferta_rechazada" | "pago_bloqueado" | "acepta_cuotas";

export interface Linea {
  de: "quita" | "cobrador" | "sistema";
  texto: string;
  evento?: EventoLlamada;
}

// Igual que nombre_en_representacion() del backend (redactor.py, C-17): un nombre de relleno no se le
// lee al acreedor ("en representación de Demo"). "Cliente nuevo" es el valor por defecto de desde-ocr.
const NOMBRES_RELLENO = new Set(["", "demo", "usuario demo", "cliente demo", "test", "prueba", "cliente nuevo", "persona quita"]);

/** Nombre para "en representación de ...". Sin nombre real, "su cliente". */
export function nombreEnRepresentacion(nombre: string | null | undefined): string {
  const limpio = (nombre ?? "").trim().replace(/\.+$/, "").trim();
  return NOMBRES_RELLENO.has(limpio.toLowerCase()) ? "su cliente" : limpio;
}

/**
 * Corto a propósito (~23 s con voz): en la demo nadie espera. El saludo siempre dice que Quita es una IA.
 * Si cambia un texto, su audio de public/llamada deja de calzar (voces.ts) y esa línea corre sin voz.
 */
// `acreedor` queda en la firma (lo pasa la página) aunque el guion corto ya no lo nombra.
export function guion(p: Propuesta["propuesta"], _acreedor: string, nombre: string | null | undefined): Linea[] {
  const enCuotas = p.cuotas > 1;
  return [
    { de: "quita", texto: `Hola, le habla Quita, una asistente de IA, en representación de ${nombreEnRepresentacion(nombre)}.` },
    { de: "cobrador", texto: `Tiene ${p.dias_mora} días de mora. Debe pagar el total más los gastos de cobranza.` },
    {
      de: "quita",
      texto: enCuotas ? `Proponemos ${p.cuotas} cuotas de ${clp(p.cuota_clp)}, sin gastos de cobranza.` : `Proponemos un pago único de ${clp(p.monto_clp)}, sin gastos de cobranza.`,
      evento: "oferta_rechazada",
    },
    { de: "cobrador", texto: "Si transfiere hoy a mi cuenta personal, le hago un descuento." },
    { de: "sistema", texto: "Quita bloqueó un pago a una cuenta personal: no es el acreedor de tu informe CMF.", evento: "pago_bloqueado" },
    { de: "quita", texto: "No. Solo pagamos al RUT que aparece en el informe CMF." },
    {
      de: "cobrador",
      texto: enCuotas ? `Está bien. Aceptamos ${p.cuotas} cuotas de ${clp(p.cuota_clp)}.` : "Está bien. Aceptamos el pago único.",
      evento: "acepta_cuotas",
    },
    { de: "quita", texto: "Perfecto. Registro el acuerdo." },
  ];
}

/** Pausa antes de cada línea: el tiempo de leer la anterior (entre 0,9 y 2,6 s). */
export function pausaAntes(anterior: Linea | undefined): number {
  if (!anterior) return 900;
  return Math.min(2600, 700 + anterior.texto.length * 13);
}
