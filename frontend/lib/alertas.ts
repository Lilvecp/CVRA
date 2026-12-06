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

const oyentes = new Set<(casoId: string) => void>();

/** Olvida la consulta guardada y vuelve a pedir en todos los useAlertas del caso (p. ej. tras subir el audio de un cobrador). */
export function refrescarAlertas(casoId: string) {
  cache.delete(casoId);
  oyentes.forEach((f) => f(casoId));
}

export function useAlertas(casoId: string | null) {
  const [datos, setDatos] = useState<AlertasCaso | null>(null);
  const [fallo, setFallo] = useState<unknown>(null);
  const [vuelta, setVuelta] = useState(0);
  useEffect(() => {
    const oir = (id: string) => id === casoId && setVuelta((v) => v + 1);
    oyentes.add(oir);
    return () => {
      oyentes.delete(oir);
    };
  }, [casoId]);
  useEffect(() => {
    if (!casoId) return;
    let vivo = true;
    pedirAlertas(casoId)
      .then((d) => vivo && setDatos(d))
      .catch((e) => vivo && setFallo(e));
    return () => {
      vivo = false;
    };
  }, [casoId, vuelta]);
  return { datos, fallo };
}

/** Las que piden atención (urgente o importante): el número que muestra la barra lateral. */
export function cuantasImportan(d: AlertasCaso | null): number {
  return d ? d.alertas.filter((a) => a.nivel !== "aviso").length : 0;
}
