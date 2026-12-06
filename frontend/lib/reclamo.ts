// Reclamo al SERNAC de la persona ("Armar mi reclamo", acción reclamar_exceso del plan).
// El texto se arma aquí con lo que ya calculó el motor (hallazgos R02, R03, R04, R05, R09 de la deuda):
// no espera a ningún modelo y siempre cita la norma y el monto. El documento formal (plantilla con citas)
// lo arma el backend con POST /casos/{id}/documentos (tipo reclamo_sernac).
//
//   hallazgosReclamables(deuda, hallazgos)   los hallazgos que van al reclamo
//   excesoTotal(hallazgos)                   suma de exceso_clp (lo cobrado de más)
//   textoReclamo({...})                      el texto listo para pegar en el Portal del Consumidor
import { clp, type Deuda, type Hallazgo } from "@/lib/api";

/** Portal del Consumidor del SERNAC: ahí se ingresa el reclamo con ClaveÚnica. */
export const URL_SERNAC = "https://www.sernac.cl/app/consumidor/";

const RECLAMABLES = new Set(["gastos_excesivos", "gastos_improcedentes", "infraccion_cobranza", "intereses_excesivos"]);

const TIPO: Record<Deuda["tipo"], string> = {
  pagare: "pagaré",
  tarjeta: "tarjeta de crédito",
  credito_consumo: "crédito de consumo",
  otro: "crédito",
};

export function hallazgosReclamables(deudaId: string, hallazgos: Hallazgo[]): Hallazgo[] {
  return hallazgos.filter((h) => h.deuda_id === deudaId && RECLAMABLES.has(h.salida));
}

export function excesoTotal(hallazgos: Hallazgo[]): number {
  return hallazgos.reduce((s, h) => s + (h.exceso_clp ?? 0), 0);
}

/** "Ley 19496" → "Ley 19.496"; "37 (Ley 21320)" → "37 (Ley 21.320)". */
const conPuntos = (t: string) => t.replace(/\b(\d{2})(\d{3})\b/g, "$1.$2");

/** Normas citadas, sin repetir: "artículo 37 de la Ley 19.496". */
export function normasCitadas(hallazgos: Hallazgo[]): string[] {
  const vistas = new Set<string>();
  for (const h of hallazgos) {
    const art = conPuntos(h.articulo.art).replace(/\s*\(([^)]+)\)/, ", modificado por la $1");
    const plural = /\d+\s*(y|,)\s*\d+/.test(art) ? "artículos" : "artículo";
    vistas.add(`${plural} ${art} de la ${conPuntos(h.articulo.norma)}`);
  }
  return [...vistas];
}

export function textoReclamo({
  deuda,
  hallazgos,
  nombre,
  rut,
}: {
  deuda: Deuda;
  hallazgos: Hallazgo[];
  nombre: string | null;
  rut: string;
}): string {
  const exceso = excesoTotal(hallazgos);
  const hechos = hallazgos.map((h) => `- ${h.texto}`).join("\n");
  const normas = normasCitadas(hallazgos);
  const pide = [
    exceso > 0 ? `que corrija el monto que me cobra y me descuente los ${clp(exceso)} cobrados de más` : null,
    hallazgos.some((h) => h.salida === "infraccion_cobranza") ? "que deje de contactarme fuera de los días, horarios y frecuencia que permite la ley" : null,
    hallazgos.some((h) => h.salida === "intereses_excesivos") ? "que recalcule los intereses dentro de la tasa máxima convencional" : null,
  ].filter(Boolean);

  return [
    `Reclamo contra ${deuda.acreedor} (RUT ${deuda.rut_acreedor})${deuda.cobrador && deuda.cobrador !== deuda.acreedor ? ` y su empresa de cobranza ${deuda.cobrador}` : ""}.`,
    `Tengo una deuda de ${TIPO[deuda.tipo]} con un capital de ${clp(deuda.monto_capital_clp)}. En la cobranza encontré lo siguiente:`,
    hechos,
    normas.length ? `Esto infringe ${normas.map((n) => (n.startsWith("artículos") ? `los ${n}` : `el ${n}`)).join(" y ")}.` : "",
    pide.length ? `Pido a ${deuda.acreedor} ${pide.join("; ")}.` : "",
    "Adjunto mi informe Conoce tu Deuda de la CMF.",
    [nombre, `RUT ${rut}`].filter(Boolean).join(", "),
  ]
    .filter(Boolean)
    .join("\n\n");
}
