"use client";

// Etapa 1 (docs/embudo.md, docs/wireframes/etapa-1.html): tipos de /api/plan, la propuesta de
// repactación y la guardia, y el estado del recorrido de la persona.
import { useCallback, useEffect, useState } from "react";
import { api, type Tono } from "@/lib/api";

export type NivelSemaforo = "verde" | "amarillo" | "rojo";
export type Accion = "no_pagar_derivar" | "reclamar_exceso" | "repactar" | "revisar_abogado" | "superir" | "no_hacer";

export interface Opcion {
  orden: number;
  accion: Accion;
  titulo: string;
  detalle: string;
  deuda_id: string;
  acreedor: string;
  ahorro_estimado_clp: number;
  reglas: string[];
  normas: { norma: string; art: string }[];
  cuota_max_clp: number | null;
}

export interface Plan {
  semaforo: { regla: string; nivel: NivelSemaforo; carga_pct: number; texto: string };
  opciones: Opcion[];
  no_hacer: Opcion[];
  resumen: string;
  explicacion: string;
  total_protegido_clp?: number;
}

export interface Respuestas {
  ingreso_mensual_clp: number;
  cuotas_mensuales_clp: number;
  lo_llaman: boolean;
}

export interface Propuesta {
  id: string;
  tipo: "propuesta_repactacion";
  deuda_id: string;
  pdf: boolean;
  propuesta: { monto_clp: number; cuotas: number; cuota_clp: number; dias_mora: number; mora_max: number };
  texto_corto: string;
}

export interface RevisionGuardia {
  posible_chanta: boolean;
  alertas: { regla: string; severidad: "alta" | "media" | "baja"; texto: string; fragmento: string }[];
  consejo: string;
}

export const ACCION: Record<Accion, { etiqueta: string; tono: Tono | "acento" }> = {
  no_pagar_derivar: { etiqueta: "No pagar · abogado", tono: "prescrita" },
  reclamar_exceso: { etiqueta: "Reclamar", tono: "ilegal" },
  repactar: { etiqueta: "Repactar", tono: "acento" },
  revisar_abogado: { etiqueta: "Revisar con abogado", tono: "alerta" },
  superir: { etiqueta: "Superir", tono: "neutro" },
  no_hacer: { etiqueta: "No hagas esto", tono: "neutro" },
};

export const SEMAFORO: Record<NivelSemaforo, { etiqueta: string; tono: Tono }> = {
  verde: { etiqueta: "Verde", tono: "defendida" },
  amarillo: { etiqueta: "Amarillo", tono: "alerta" },
  rojo: { etiqueta: "Rojo", tono: "ilegal" },
};

/** Plata en juego: total_protegido_clp si la API ya lo trae; si no, el "hasta $X" del resumen. */
export function totalProtegido(plan: Plan): number {
  if (plan.total_protegido_clp) return plan.total_protegido_clp;
  const m = plan.resumen.match(/hasta \$([\d.]+)/);
  if (m) return Number(m[1].replace(/\./g, ""));
  return plan.opciones.reduce((s, o) => s + o.ahorro_estimado_clp, 0);
}

// Las 3 respuestas no se guardan en el caso (wireframe, paso 1): viven en la sesión del navegador,
// junto con el plan calculado, para no volver a llamar al modelo en cada pantalla.
const clave = (id: string, que: string) => `quita:${id}:${que}`;

export function guardarRespuestas(casoId: string, r: Respuestas) {
  sessionStorage.setItem(clave(casoId, "respuestas"), JSON.stringify(r));
  sessionStorage.removeItem(clave(casoId, "plan"));
}

function leer<T>(casoId: string, que: string): T | null {
  try {
    const v = sessionStorage.getItem(clave(casoId, que));
    return v ? (JSON.parse(v) as T) : null;
  } catch {
    return null;
  }
}

export function usePlan(casoId: string) {
  const [plan, setPlan] = useState<Plan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [respuestas, setRespuestas] = useState<Respuestas | null>(null);

  const cargar = useCallback(async () => {
    const r = leer<Respuestas>(casoId, "respuestas");
    setRespuestas(r);
    if (!r) {
      setError("Faltan tus respuestas: vuelve al inicio y cuéntanos tu ingreso y tus cuotas.");
      return;
    }
    const guardado = leer<Plan>(casoId, "plan");
    if (guardado) {
      setPlan(guardado);
      return;
    }
    try {
      const p = await api<Plan>("/plan", { method: "POST", body: { caso_id: casoId, ...r, explicar: true } });
      sessionStorage.setItem(clave(casoId, "plan"), JSON.stringify(p));
      setPlan(p);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [casoId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    cargar();
  }, [cargar]);

  return { plan, error, respuestas, recargar: cargar };
}

/** Si el caso viene del recorrido de la persona (hay respuestas en la sesión), volver al plan; si no, al estudio. */
export function useVolver(casoId: string, porDefecto: string) {
  const [destino, setDestino] = useState(porDefecto);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (sessionStorage.getItem(clave(casoId, "respuestas"))) setDestino(`/mi/${casoId}/plan`);
  }, [casoId]);
  return destino;
}
