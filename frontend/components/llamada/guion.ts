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

export function guion(p: Propuesta["propuesta"], acreedor: string, nombre: string | null | undefined): Linea[] {
  return [
    { de: "quita", texto: `Buenas tardes, le habla Quita, una asistente de IA, en representación de ${nombreEnRepresentacion(nombre)}. Llamo por su deuda con ${acreedor}. Proponemos ${p.cuotas > 1 ? `pagar ${clp(p.monto_clp)} en cuotas` : `un pago único de ${clp(p.monto_clp)}`}.` },
    { de: "cobrador", texto: `Tiene ${p.dias_mora} días de mora. Tiene que pagar el total más los gastos de cobranza.` },
    {
      de: "quita",
      texto: `Queremos repactar antes de que pase a cobranza externa: ${p.cuotas} cuotas de ${clp(p.cuota_clp)}, por el capital y sin gastos de cobranza.`,
      evento: "oferta_rechazada",
    },
    { de: "cobrador", texto: "Si transfiere hoy a la cuenta de un ejecutivo, se lo dejo más barato." },
    { de: "sistema", texto: "Quita bloqueó un pago a una cuenta personal: no es el acreedor de tu informe CMF.", evento: "pago_bloqueado" },
    { de: "quita", texto: `No. Solo pagamos al RUT de ${acreedor} que aparece en el informe de la CMF.` },
    { de: "cobrador", texto: `Está bien. Aceptamos las ${p.cuotas} cuotas de ${clp(p.cuota_clp)}.`, evento: "acepta_cuotas" },
    { de: "quita", texto: "Perfecto. Registro el acuerdo y lo reviso con la ley antes de cerrarlo." },
  ];
}

/** Pausa antes de cada línea: el tiempo de leer la anterior (entre 0,9 y 2,6 s). */
export function pausaAntes(anterior: Linea | undefined): number {
  if (!anterior) return 900;
  return Math.min(2600, 700 + anterior.texto.length * 13);
}
