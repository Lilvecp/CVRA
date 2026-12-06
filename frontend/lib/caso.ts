"use client";

import { useCallback, useEffect, useState } from "react";
import { api, type CasoCompleto, type Deuda, ErrorApi, type Hallazgo, type Salida, type Tono, SALIDA } from "@/lib/api";

export function useCaso(id: string) {
  const [datos, setDatos] = useState<CasoCompleto | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Código HTTP del último error (404: el caso no existe), o null. */
  const [status, setStatus] = useState<number | null>(null);
  const recargar = useCallback(async () => {
    try {
      setDatos(await api<CasoCompleto>(`/casos/${id}/completo`));
      setError(null);
      setStatus(null);
    } catch (e) {
      setError((e as Error).message);
      setStatus(e instanceof ErrorApi ? e.status : null);
    }
  }, [id]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    recargar();
  }, [recargar]);
  return { datos, error, status, recargar };
}

const ORDEN: Salida[] = [
  "posiblemente_prescrita",
  "requiere_revision",
  "gastos_improcedentes",
  "gastos_excesivos",
  "intereses_excesivos",
  "infraccion_cobranza",
];

export interface VistaDeuda {
  deuda: Deuda;
  hallazgos: Hallazgo[];
  etiqueta: string;
  tono: Tono;
  antes: number;
  despues: number;
  negociable: boolean;
}

/** Resume una deuda con sus hallazgos: estado principal, cobrado y lo que corresponde. */
export function vistaDeuda(deuda: Deuda, todos: Hallazgo[]): VistaDeuda {
  const hallazgos = todos.filter((h) => h.deuda_id === deuda.id);
  const principal = ORDEN.find((s) => hallazgos.some((h) => h.salida === s));
  const antes = deuda.monto_capital_clp + deuda.gastos_cobranza_cobrados_clp;
  const bloquea = hallazgos.some((h) => h.salida === "posiblemente_prescrita" || h.salida === "requiere_revision" || h.requiere_revision);
  const gastos = hallazgos.find((h) => h.monto_recalculado_clp !== null && h.salida.startsWith("gastos"));
  const despues = hallazgos.some((h) => h.salida === "posiblemente_prescrita")
    ? 0
    : gastos
      ? deuda.monto_capital_clp + (gastos.monto_recalculado_clp ?? 0)
      : antes;
  const { etiqueta, tono } = principal ? SALIDA[principal] : { etiqueta: "Exigible: negociar", tono: "neutro" as Tono };
  return { deuda, hallazgos, etiqueta, tono, antes, despues, negociable: !bloquea };
}
