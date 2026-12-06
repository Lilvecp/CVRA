"use client";

// Etapa 1 (docs/embudo.md): tipos de /api/plan, la propuesta de repactación y la guardia, y el
// estado del recorrido de la persona en sessionStorage (prefijo "quita:"; spec 3.4).
// Lo que lee sessionStorage solo corre en efectos o handlers, nunca en render.
//
// Helpers (spec 7):
//   accionDe(a) / semaforoDe(n)        nunca devuelven undefined (acciones o niveles nuevos del backend)
//   totalProtegido(plan)               cobros de más y gastos evitables (D90)
//   nivelLocal(ingreso, cuotas)        espejo del R10 del backend, para el hero (null si ingreso <= 0)
//   proximoPaso(plan, hechas?)         primera "repactar" con cuota_max_clp; si no, la primera opción.
//                                      Salta las deudas de `hechas` (acuerdo con la 1ª cuota pagada)
//   deudasPagadas(caso)                ids de deudas con acuerdo y 1ª cuota pagada
//   guardarBorrador / leerBorrador     números de la portada, nunca en la URL
//   precargarPlan(id)                  pide y guarda el plan (rápido, sin explicación; la explicación llega después)
//   marcarCasoReciente / casoReciente  último caso, para "Volver a mi plan" desde /revisar
//   reglaHumana(codigo)                nombre en castellano de una regla (R01..R12)
import { useCallback, useEffect, useState } from "react";
import { api, type CasoCompleto, type Tono } from "@/lib/api";
import { CASO_EJEMPLO, EJEMPLO_RESPUESTAS } from "@/lib/sesion";

export type NivelSemaforo = "verde" | "amarillo" | "rojo" | "sin_datos";
export type Accion = "no_pagar_derivar" | "reclamar_exceso" | "repactar" | "revisar_abogado" | "superir" | "pagar_al_dia" | "no_hacer";

export interface Opcion {
  orden: number;
  accion: Accion;
  titulo: string;
  detalle: string;
  deuda_id: string;
  acreedor: string;
  ahorro_estimado_clp: number | null;
  monto_a_revisar_clp?: number | null;
  reglas: string[];
  normas: { norma: string; art: string }[];
  /** Solo superir: qué pasa si no hay acuerdo (liquidación) y qué protege la ley. */
  ruta?: string;
  normas_ruta?: { norma: string; art: string }[];
  cuota_max_clp: number | null;
}

/**
 * C-16: lo posiblemente prescrito nunca se cuenta como ahorro (lo decide un abogado o un juez).
 * Esa opción muestra su monto como "a revisar", no como "Evitas hasta".
 */
export function montoARevisar(o: Pick<Opcion, "accion">): boolean {
  return o.accion === "no_pagar_derivar";
}

export interface Plan {
  /** carga_pct es null cuando nivel es "sin_datos". */
  semaforo: { regla: string; nivel: NivelSemaforo; carga_pct: number | null; texto: string };
  opciones: Opcion[];
  no_hacer: Opcion[];
  resumen: string;
  explicacion: string;
  /** Quién redactó "En simple" ("inkling" | "mistral" | "equipo" | "") y quién la revisó (["reglas"] o ["reglas", "inkling"]). */
  explicacion_modelo?: string;
  revisado_por?: string[];
  total_protegido_clp?: number;
  /** Gratis si califica para la Superir: no se le cobra a quien ya no puede pagar (docs/leyes-que-ayudan.md). */
  tarifa?: { gratis: boolean; motivo: string };
  total_posiblemente_prescrito_clp?: number;
  /** Solo con semáforo verde (D85, C39): cuánto margen queda para una cuota nueva. */
  prevencion?: Prevencion | null;
}

export interface NormaRef {
  norma: string;
  art: string;
}

export interface Prevencion {
  margen_cuota_clp: number;
  texto: string;
  si_te_atrasas: string;
  fuente: string;
  normas: NormaRef[];
}

/* ---------- Alertas (GET /casos/:id/alertas, D83, C37) ---------- */

export type NivelAlerta = "urgente" | "importante" | "aviso";

export interface Alerta {
  id: string;
  tipo: "demanda_notificada" | "no_reconocer" | "mora_90" | "tasa_maxima" | "cobranza_abusiva" | "informe_mensual";
  nivel: NivelAlerta;
  deuda_id: string | null;
  acreedor: string | null;
  titulo: string;
  texto: string;
  /** Fecha límite o del recordatorio (AAAA-MM-DD). */
  fecha: string | null;
  norma: { norma: string; art: string; cita: string | null; fuente: string | null; disponible: boolean } | null;
}

export interface AlertasCaso {
  caso_id: string;
  hoy: string;
  alertas: Alerta[];
}

/* ---------- Derivar a un abogado (POST /casos/:id/derivar, D84, C38) ---------- */

export interface Derivacion {
  caso_id: string;
  /** Hace falta un abogado (hay motivos o la persona lo pidió). */
  derivado: boolean;
  /** La persona aceptó o pidió: el caso quedó derivado y aparece en /estudio. */
  registrado: boolean;
  /** El WhatsApp que dejó la persona al derivarse (+569…), si dejó uno. */
  telefono_contacto: string | null;
  motivos: { tipo: string; deuda_id: string | null; acreedor: string | null; texto: string; norma: string | null }[];
  resumen: string;
  opciones: {
    red_quita: { id: string; nombre: string; region: string; servicio: string; precio_fijo_clp: number; cobro: string; incluye: string; whatsapp: string | null; simulado: boolean }[];
    red_quita_nota: string;
    asistencia_judicial: { nombre: string; zona: string; url: string }[];
    asistencia_judicial_nota: string;
  } | null;
}

/* ---------- Simulador de crédito (POST /prevencion/simular-credito, D85, C39) ---------- */

export interface SimulacionCredito {
  valor_cuota_clp: number;
  costo_total_clp: number;
  intereses_y_costos_clp: number;
  tasa_anual_pct: number;
  tasa_maxima: { tmc_anual_pct: number; corriente_anual_pct: number; certificado: string | null; tramo: string | null } | null;
  supera_tmc: boolean | null;
  // Promedio del Banco Central para créditos de consumo en cuotas: referencia, no un techo legal.
  promedio_mercado?: { pct: number; mes: string; mes_texto: string; serie: string; fuente: string } | null;
  semaforo_antes: Plan["semaforo"] | null;
  semaforo_despues: Plan["semaforo"] | null;
  texto: string;
  normas: NormaRef[];
  /** Tabla de desarrollo (D97): cuota por cuota. */
  tabla?: FilaTabla[];
}

/* ---------- Transparencia del crédito (D97): tabla de desarrollo, CAE y contraoferta ---------- */

export interface FilaTabla {
  numero: number;
  /** ISO (aaaa-mm-dd), o null si no hay fecha de inicio. */
  fecha: string | null;
  saldo_inicial_clp: number;
  interes_clp: number;
  capital_clp: number;
  costos_clp: number;
  cuota_clp: number;
  saldo_final_clp: number;
}

export interface FichaCredito {
  capital_clp: number;
  cuotas: number;
  valor_cuota_clp: number;
  costos_mensuales_clp: number;
  costo_total_clp: number;
  sobre_capital_clp: number;
  intereses_clp: number;
  costos_clp: number;
  tasa_mensual_pct: number;
  tasa_anual_pct: number;
  cae_pct: number;
  tasa_maxima: SimulacionCredito["tasa_maxima"];
  supera_tmc: boolean | null;
  tabla: FilaTabla[];
}

/** POST /casos/{id}/ofertas/comparar: la contraoferta del acreedor contra lo que se debe y la propuesta de Quita. */
export interface Comparacion {
  veredicto: "no_negocies" | "no_firmes" | "revisa" | "conviene";
  titulo: string;
  motivos: string[];
  debes_clp: number;
  oferta: FichaCredito;
  propuesta: FichaCredito | null;
  pagas_de_mas_vs_propuesta_clp: number | null;
}

export interface Respuestas {
  ingreso_mensual_clp: number;
  cuotas_mensuales_clp: number;
  lo_llaman: boolean;
}

/** Números que la persona escribe en la portada o en /empezar (sessionStorage "quita:borrador"). */
export interface Borrador {
  ingreso_mensual_clp: number;
  cuotas_mensuales_clp: number;
  lo_llaman?: boolean;
  ejemplo?: boolean;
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

type InfoAccion = { etiqueta: string; tono: Tono | "acento"; queHace: string };

export const ACCION: Record<Accion, InfoAccion> = {
  no_pagar_derivar: {
    etiqueta: "No pagues todavía",
    tono: "prescrita",
    queHace: "Te conectamos con un abogado verificado, con el borrador de la demanda listo. No reconozcas esta deuda por escrito.",
  },
  reclamar_exceso: { etiqueta: "Reclamar el cobro de más", tono: "ilegal", queHace: "Reclamamos el exceso con el cálculo de la ley. Si no lo corrigen, va al SERNAC." },
  repactar: { etiqueta: "Repactar", tono: "acento", queHace: "Proponemos cuotas que te caben en el sueldo, sin gastos de cobranza, y podemos negociar por ti." },
  revisar_abogado: { etiqueta: "Revisión con abogado", tono: "alerta", queHace: "Un abogado verificado revisa si el plazo volvió a correr. No pagues ni negocies todavía." },
  superir: {
    etiqueta: "Renegociación en la Superir",
    tono: "neutro",
    queHace: "La Superintendencia de Insolvencia cita a todos tus acreedores a un acuerdo conjunto. Es gratis, en línea con ClaveÚnica y sin abogado.",
  },
  pagar_al_dia: { etiqueta: "Sigue al día", tono: "defendida", queHace: "Mantén tus pagos y revisa tu informe cada mes." },
  no_hacer: { etiqueta: "No hagas esto", tono: "neutro", queHace: "" },
};

const ACCION_DESCONOCIDA: InfoAccion = { etiqueta: "Revisar", tono: "neutro", queHace: "" };

/** Etiqueta, tono y explicación de una acción del plan. Nunca undefined, aunque el backend agregue acciones. */
export function accionDe(a: string): InfoAccion {
  return (ACCION as Record<string, InfoAccion>)[a] ?? ACCION_DESCONOCIDA;
}

type InfoSemaforo = { etiqueta: string; titular: string; tono: Tono; luz: "verde" | "amarillo" | "rojo" | null };

export const SEMAFORO: Record<NivelSemaforo, InfoSemaforo> = {
  rojo: { etiqueta: "Al límite", titular: "Estás al límite, pero a tiempo.", tono: "ilegal", luz: "rojo" },
  amarillo: { etiqueta: "Justo", titular: "Vas justo. Mejor actuar ahora.", tono: "alerta", luz: "amarillo" },
  verde: { etiqueta: "Sana", titular: "Tu carga está sana.", tono: "defendida", luz: "verde" },
  sin_datos: { etiqueta: "Sin datos", titular: "Nos faltan tus números.", tono: "neutro", luz: null },
};

/** Textos del nivel del semáforo. Nunca undefined: un nivel desconocido cae en "sin_datos". */
export function semaforoDe(n: string): InfoSemaforo {
  return (SEMAFORO as Record<string, InfoSemaforo>)[n] ?? SEMAFORO.sin_datos;
}

/** Los planes antiguos guardaban el capital posiblemente prescrito en el campo de ahorro. */
export function ahorroEstimado(opcion: Opcion): number {
  if (opcion.accion === "no_pagar_derivar" || opcion.accion === "revisar_abogado") return 0;
  return opcion.ahorro_estimado_clp ?? 0;
}

/** La cifra que muestra cada opción: lo que la persona evita o, si va a un abogado, el monto a revisar.
 *  El monto a revisar se muestra aparte y nunca entra en totalProtegido. */
export function cifraOpcion(opcion: Opcion): number {
  return montoARevisar(opcion) ? (opcion.monto_a_revisar_clp ?? opcion.ahorro_estimado_clp ?? 0) : ahorroEstimado(opcion);
}

export function totalProtegido(plan: Plan): number {
  return plan.total_protegido_clp ?? plan.opciones.reduce((total, opcion) => total + ahorroEstimado(opcion), 0);
}

/** Espejo del R10 del backend: > 50% rojo, >= 30% amarillo, si no verde; 1 decimal. Null si no hay ingreso. */
export function nivelLocal(ingreso: number, cuotas: number): { pct: number; nivel: "verde" | "amarillo" | "rojo" } | null {
  if (!Number.isFinite(ingreso) || !Number.isFinite(cuotas) || ingreso <= 0 || cuotas < 0) return null;
  const pct = Math.round((cuotas / ingreso) * 1000) / 10;
  return { pct, nivel: pct > 50 ? "rojo" : pct >= 30 ? "amarillo" : "verde" };
}

/**
 * El paso que va primero: la primera repactación con cuota máxima; si no hay, la primera opción.
 * Las opciones de deudas ya resueltas (`hechas`: acuerdo con la 1ª cuota pagada) se saltan, para que el
 * plan avance a lo que sigue. Si todo está hecho, vuelve el paso de siempre (el plan lo muestra cumplido).
 */
export function proximoPaso(plan: Plan, hechas?: ReadonlySet<string>): Opcion | null {
  const elegir = (ops: Opcion[]) => ops.find((o) => o.accion === "repactar" && o.cuota_max_clp != null) ?? ops[0] ?? null;
  const pendientes = hechas?.size ? plan.opciones.filter((o) => !(o.deuda_id && hechas.has(o.deuda_id))) : plan.opciones;
  return elegir(pendientes) ?? elegir(plan.opciones);
}

/** Deudas con acuerdo cuya 1ª cuota ya se pagó (pago confirmado). */
export function deudasPagadas(caso: Pick<CasoCompleto, "acuerdos" | "pagos">): Set<string> {
  const pagados = new Set(caso.pagos.filter((p) => p.estado === "success").map((p) => p.acuerdo_id));
  return new Set(caso.acuerdos.filter((a) => pagados.has(a.id)).map((a) => a.deuda_id));
}

const REGLA: Record<string, string> = {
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

/** Nombre en castellano de una regla ("R08" → "Pago solo al acreedor del informe CMF"). */
export function reglaHumana(codigo: string): string {
  return REGLA[codigo.trim()] ?? "Regla de protección";
}

// Las respuestas no se guardan en el caso: viven en la sesión del navegador, junto con el plan
// calculado, para no volver a llamar al modelo en cada pantalla.
const clave = (id: string, que: string) => `quita:${id}:${que}`;
const CLAVE_BORRADOR = "quita:borrador";
const CLAVE_ULTIMO = "quita:ultimo";

export function guardarRespuestas(casoId: string, r: Respuestas) {
  sessionStorage.setItem(clave(casoId, "respuestas"), JSON.stringify(r));
  sessionStorage.removeItem(clave(casoId, "plan"));
}

/** D98: después de subir un informe nuevo, el plan y las propuestas guardados ya no sirven (otros montos). */
export function olvidarPlanGuardado(casoId: string): void {
  try {
    for (const k of Object.keys(sessionStorage))
      if (k === clave(casoId, "plan") || k.startsWith(clave(casoId, "propuesta"))) sessionStorage.removeItem(k);
  } catch {
    // sin almacenamiento: no hay nada guardado que olvidar.
  }
}

/**
 * Olvida lo guardado en el navegador para un caso (plan, propuestas, camino), menos los números de la
 * persona. Se usa cuando la API volvió a crear el caso (Render reinicia los casos en cada deploy, D71):
 * los ids de deuda cambian y el plan guardado apuntaría a deudas que ya no existen (C-9).
 */
export function olvidarCasoGuardado(casoId: string): void {
  try {
    const prefijo = `quita:${casoId}:`;
    for (const k of Object.keys(sessionStorage)) if (k.startsWith(prefijo) && k !== clave(casoId, "respuestas")) sessionStorage.removeItem(k);
    localStorage.removeItem(clave(casoId, "camino"));
  } catch {
    // sin almacenamiento: no hay nada guardado que olvidar.
  }
}

function leerJson<T>(k: string): T | null {
  try {
    const v = sessionStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : null;
  } catch {
    return null;
  }
}

function leer<T>(casoId: string, que: string): T | null {
  return leerJson<T>(clave(casoId, que));
}

/**
 * Respuestas de la persona para este caso (ingreso, cuotas), si las dio en esta sesión. El caso de ejemplo
 * (cas_24) siempre tiene las suyas: si se abre su link directo sin pasar por "Entrar con la cuenta demo"
 * (que es quien las carga), se dejan las de ejemplo en la sesión y la demo no cae en "Nos faltan tus números".
 */
export function leerRespuestas(casoId: string): Respuestas | null {
  const r = leer<Respuestas>(casoId, "respuestas");
  if (r || casoId !== CASO_EJEMPLO) return r;
  const ejemplo: Respuestas = { ...EJEMPLO_RESPUESTAS };
  try {
    sessionStorage.setItem(clave(casoId, "respuestas"), JSON.stringify(ejemplo));
  } catch {
    // sin almacenamiento: igual se usan las de ejemplo en esta carga.
  }
  return ejemplo;
}

export function guardarBorrador(b: Borrador): void {
  try {
    sessionStorage.setItem(CLAVE_BORRADOR, JSON.stringify(b));
  } catch {
    // sessionStorage lleno o bloqueado: el recorrido sigue, solo se pierde el borrador.
  }
}

/**
 * Olvida el borrador cuando ya sirvió (el caso quedó creado con esos números). Sin esto, la pestaña
 * guardaba el último borrador para siempre y /empezar arrancaba en "cobradores" con los informes de
 * ejemplo cargados, sin el paso "Tus números" ni el botón "Usar un ejemplo".
 */
export function olvidarBorrador(): void {
  try {
    sessionStorage.removeItem(CLAVE_BORRADOR);
  } catch {
    // sin sesión disponible: no hay nada que olvidar.
  }
}

export function leerBorrador(): Borrador | null {
  const b = leerJson<Borrador>(CLAVE_BORRADOR);
  return b && typeof b.ingreso_mensual_clp === "number" ? b : null;
}

export function marcarCasoReciente(id: string): void {
  try {
    sessionStorage.setItem(CLAVE_ULTIMO, id);
  } catch {
    // sin sesión disponible: "Volver a mi plan" no aparece, nada más.
  }
}

export function casoReciente(): string | null {
  try {
    return sessionStorage.getItem(CLAVE_ULTIMO);
  } catch {
    return null;
  }
}

/** Pedidos en curso por caso, para que precargarPlan y usePlan no llamen dos veces al modelo. */
const enCurso = new Map<string, Promise<Plan>>();
/** Casos cuya explicación "En simple" ya se pidió en esta pestaña (se pide una sola vez). */
const explicando = new Set<string>();
/** Evento que avisa que el plan guardado de un caso cambió (llegó la explicación). */
const EVENTO_PLAN = "quita:plan";
/** Evento que avisa que el plan guardado era de un caso anterior y hay que pedirlo de nuevo. */
const EVENTO_PLAN_VIEJO = "quita:plan-viejo";

/**
 * Pide la versión explicada del plan (explicar: true, la redacta el modelo y tarda varios segundos)
 * en segundo plano. Si las respuestas no cambiaron mientras tanto, la guarda y avisa a usePlan.
 */
function explicarEnSegundoPlano(casoId: string, r: Respuestas) {
  if (explicando.has(casoId)) return;
  explicando.add(casoId);
  const firma = JSON.stringify(r);
  api<Plan>("/plan", { method: "POST", body: { caso_id: casoId, ...r, explicar: true } })
    .then((p) => {
      if (!p.explicacion) return;
      if (JSON.stringify(leer<Respuestas>(casoId, "respuestas")) !== firma) return;
      sessionStorage.setItem(clave(casoId, "plan"), JSON.stringify(p));
      window.dispatchEvent(new CustomEvent(EVENTO_PLAN, { detail: casoId }));
    })
    .catch(() => {
      // Sin explicación el plan sigue completo: la caja "En simple" simplemente no aparece.
    });
}

/** Casos cuyo plan guardado ya se comparó con la API en esta pestaña. */
const verificados = new Set<string>();

/**
 * C-9/C-13: el plan guardado puede ser de antes de un reinicio de la API (deploy en Render): el caso no
 * existe (api() avisa EVENTO_CASO_PERDIDO) o volvió con otros ids de deuda. En ese caso se olvida y
 * usePlan lo pide de nuevo. Una vez por caso y pestaña, en segundo plano.
 */
function verificarGuardado(casoId: string, plan: Plan) {
  if (verificados.has(casoId)) return;
  verificados.add(casoId);
  api<{ deudas: { id: string }[] }>(`/casos/${casoId}/completo`)
    .then((c) => {
      const ids = new Set(c.deudas.map((d) => d.id));
      if ([...plan.opciones, ...plan.no_hacer].every((o) => !o.deuda_id || ids.has(o.deuda_id))) return;
      olvidarCasoGuardado(casoId);
      window.dispatchEvent(new CustomEvent(EVENTO_PLAN_VIEJO, { detail: casoId }));
    })
    .catch(() => {
      // 404: CasoVigente muestra la pantalla de caso reiniciado. Otro error: el plan guardado sigue.
    });
}

/**
 * Devuelve el plan del caso: el guardado en la sesión o lo pide a la API y lo guarda. Falla si no hay
 * respuestas en la sesión. Primero pide el plan sin explicación (es inmediato: reglas, no modelo) para
 * que el semáforo llegue rápido; la explicación en simple llega después, en segundo plano.
 */
export function precargarPlan(casoId: string): Promise<Plan> {
  const guardado = leer<Plan>(casoId, "plan");
  const r = leer<Respuestas>(casoId, "respuestas");
  if (guardado) {
    verificarGuardado(casoId, guardado);
    if (!guardado.explicacion && r) explicarEnSegundoPlano(casoId, r);
    return Promise.resolve(guardado);
  }
  if (!r) return Promise.reject(new Error("Faltan tus respuestas: vuelve al inicio y cuéntanos tu ingreso y tus cuotas."));
  const previo = enCurso.get(casoId);
  if (previo) return previo;
  const pedido = api<Plan>("/plan", { method: "POST", body: { caso_id: casoId, ...r, explicar: false } })
    .then((p) => {
      sessionStorage.setItem(clave(casoId, "plan"), JSON.stringify(p));
      explicando.delete(casoId);
      explicarEnSegundoPlano(casoId, r);
      return p;
    })
    .finally(() => enCurso.delete(casoId));
  enCurso.set(casoId, pedido);
  return pedido;
}

/**
 * Plan del caso para las pantallas de la persona. `error` es el texto de siempre; `fallo` es el error
 * original (ErrorApi con status) para pasarlo a mensajeHumano(fallo, "plan"). `sinRespuestas` indica
 * que faltan los números en la sesión (pantalla "Nos faltan tus números").
 */
export function usePlan(casoId: string) {
  const [plan, setPlan] = useState<Plan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fallo, setFallo] = useState<unknown>(null);
  const [sinRespuestas, setSinRespuestas] = useState(false);
  const [respuestas, setRespuestas] = useState<Respuestas | null>(null);

  const cargar = useCallback(async () => {
    const r = leerRespuestas(casoId);
    setRespuestas(r);
    setSinRespuestas(!r);
    if (!r) {
      setError("Faltan tus respuestas: vuelve al inicio y cuéntanos tu ingreso y tus cuotas.");
      return;
    }
    try {
      const p = await precargarPlan(casoId);
      setPlan(p);
      setError(null);
      setFallo(null);
    } catch (e) {
      setError((e as Error).message);
      setFallo(e);
    }
  }, [casoId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    cargar();
  }, [cargar]);

  // La explicación "En simple" llega en segundo plano: al guardarse, se toma el plan nuevo.
  useEffect(() => {
    const alCambiar = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== casoId) return;
      const p = leer<Plan>(casoId, "plan");
      if (p) setPlan(p);
    };
    window.addEventListener(EVENTO_PLAN, alCambiar);
    return () => window.removeEventListener(EVENTO_PLAN, alCambiar);
  }, [casoId]);

  useEffect(() => {
    const alQuedarViejo = (e: Event) => {
      if ((e as CustomEvent<string>).detail === casoId) cargar();
    };
    window.addEventListener(EVENTO_PLAN_VIEJO, alQuedarViejo);
    return () => window.removeEventListener(EVENTO_PLAN_VIEJO, alQuedarViejo);
  }, [casoId, cargar]);

  return { plan, error, respuestas, recargar: cargar, fallo, sinRespuestas };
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
