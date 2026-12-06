"use client";

// Alertas del caso (GET /casos/:id/alertas, C37), compartidas entre la barra lateral (cuántas hay)
// y el panel de alertas de cada pantalla: una sola consulta por caso cada minuto.
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { AlertasCaso } from "@/lib/quita";

const VIGENCIA_MS = 60_000;
const cache = new Map<string, { cuando: number; promesa: Promise<AlertasCaso> }>();

export function pedirAlertas(casoId: string): Promise<AlertasCaso> {
  const hit = cache.get(casoId);
  if (hit && Date.now() - hit.cuando < VIGENCIA_MS) return hit.promesa;
  const promesa = api<AlertasCaso>(`/casos/${encodeURIComponent(casoId)}/alertas`);
  cache.set(casoId, { cuando: Date.now(), promesa });
  promesa.catch(() => cache.delete(casoId));
  return promesa;
}

export function useAlertas(casoId: string | null) {
  const [datos, setDatos] = useState<AlertasCaso | null>(null);
  const [fallo, setFallo] = useState<unknown>(null);
  useEffect(() => {
    if (!casoId) return;
    let vivo = true;
    pedirAlertas(casoId)
      .then((d) => vivo && setDatos(d))
      .catch((e) => vivo && setFallo(e));
    return () => {
      vivo = false;
    };
  }, [casoId]);
  return { datos, fallo };
}

/** Las que piden atención (urgente o importante): el número que muestra la barra lateral. */
export function cuantasImportan(d: AlertasCaso | null): number {
  return d ? d.alertas.filter((a) => a.nivel !== "aviso").length : 0;
}
