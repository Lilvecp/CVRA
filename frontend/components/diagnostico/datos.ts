"use client";

/**
 * Datos y tiempos del diagnóstico (semáforo y plan).
 *
 *   useDiagnostico(id)   plan + respuestas + estado. Arranca con lo que ya está en la sesión
 *                        (quita:{id}:plan y quita:{id}:respuestas) para que la pantalla llegue
 *                        pintada en la misma navegación (así el morph "proximo-paso" encuentra su
 *                        pareja), y usePlan hace el resto (pedir el plan si falta, errores).
 *   usePrimeraVista(id)  true solo la primera vez que se abre el semáforo de ese caso en esta pestaña
 *                        y sin reduced motion: el revelado en orden se ve una vez; al volver del
 *                        plan todo está quieto y el panel puede transformarse.
 *   useTras(ms)          false hasta que pasan ms (true de inmediato si ms <= 0).
 *   pctConComa(texto)    "57.8%" → "57,8%" en textos del backend.
 */
import { useReducedMotion } from "motion/react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { type Plan, type Respuestas, usePlan } from "@/lib/quita";

/* ---------- Lectura de la sesión sin desajuste de hidratación ---------- */

// useSyncExternalStore exige que el snapshot sea estable: se reutiliza el objeto mientras el texto
// guardado no cambie.
const memo = new Map<string, { crudo: string | null; valor: unknown }>();

function leerSesion<T>(clave: string): T | null {
  let crudo: string | null = null;
  try {
    crudo = sessionStorage.getItem(clave);
  } catch {
    crudo = null;
  }
  const previo = memo.get(clave);
  if (previo && previo.crudo === crudo) return previo.valor as T | null;
  let valor: T | null = null;
  try {
    valor = crudo ? (JSON.parse(crudo) as T) : null;
  } catch {
    valor = null;
  }
  memo.set(clave, { crudo, valor });
  return valor;
}

const sinSuscripcion = () => () => {};

/** Valor guardado en sessionStorage. En el servidor y al hidratar es null; en navegación del cliente, el real. */
function useSesion<T>(clave: string): T | null {
  return useSyncExternalStore(
    sinSuscripcion,
    () => leerSesion<T>(clave),
    () => null,
  );
}

export function useDiagnostico(id: string) {
  const vivo = usePlan(id);
  const planGuardado = useSesion<Plan>(`quita:${id}:plan`);
  const respuestasGuardadas = useSesion<Respuestas>(`quita:${id}:respuestas`);
  const plan = vivo.plan ?? planGuardado;
  return {
    plan,
    respuestas: vivo.respuestas ?? respuestasGuardadas,
    cargando: !plan && !vivo.error,
    sinRespuestas: !plan && vivo.sinRespuestas,
    fallo: plan ? null : (vivo.fallo ?? vivo.error),
    recargar: vivo.recargar,
  };
}

/* ---------- Tiempos del revelado ---------- */

const vistos = new Set<string>();

export function usePrimeraVista(id: string): boolean {
  const reducir = useReducedMotion();
  const [primera] = useState(() => !vistos.has(id));
  useEffect(() => {
    vistos.add(id);
  }, [id]);
  return primera && !reducir;
}

export function useTras(ms: number): boolean {
  const [listo, setListo] = useState(ms <= 0);
  useEffect(() => {
    if (ms <= 0) return;
    const t = setTimeout(() => setListo(true), ms);
    return () => clearTimeout(t);
  }, [ms]);
  return listo || ms <= 0;
}

/** El backend escribe "57.8%": en pantalla va con coma decimal, como el resto de las cifras. */
export function pctConComa(texto: string): string {
  return texto.replace(/(\d)\.(\d+)\s?%/g, "$1,$2%");
}
