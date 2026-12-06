/**
 * Los tramos de la demo guiada, en el orden del guion del pitch v6 (la demo va de 0:45 a 1:45: un minuto).
 * Renato aprieta → once veces (Camilo habla). →8, →9 y →10 se aprietan sin hablar: son instantáneos y la voz no se
 * abre en el pitch (queda en la tecla V, para las preguntas). `meta`: segundo en que el tramo debería terminar.
 * Cada → corre un tramo: sus clics son los mismos botones del flujo (texto visible), contra el backend real.
 * Un tramo termina en un foco: se oscurece todo menos lo que el juez tiene que mirar, con una etiqueta corta.
 *
 *   clic   el botón, enlace o desplegable cuyo texto es (o contiene) `clic`; `ruta` espera esa pantalla antes
 *   foco   el bloque más chico que contiene todos los textos de `foco`
 *   voz    abre /voz dentro de la página con un timer (Renato y el juez); → sigue
 */
export type Accion =
  | { clic: string; exacto?: boolean; ruta?: RegExp; salta?: Salta; /** Otros textos que sirven igual (otra variante de la pantalla). */ o?: string[] }
  | { foco: string[]; texto: string; ruta?: RegExp }
  | { voz: true };

/** Un clic que puede no hacer falta (sin Payku la inscripción queda activa sola): se salta si ya se ve esto. */
export interface Salta {
  ruta?: RegExp;
  texto?: string;
}

export interface Tramo {
  nombre: string;
  /** Segundos desde que parte la demo en que este tramo debería terminar de decirse (guion v6). */
  meta?: number;
  /** Quién habla y cómo parte su frase: solo para ensayar (se ve en /demo, no durante la demo). */
  quien: "Camilo" | "Renato";
  dice: string;
  acciones: Accion[];
}

export const VOZ_URL = "https://quita-api-7ier.onrender.com/voz";
/** La voz no va en el pitch (v6): se abre con la tecla V en las preguntas; el timer marca 18 s. */
export const META_VOZ_S = 18;
/** Guion v6: la demo dura un minuto (0:45 a 1:45). */
export const META_DEMO_S = 60;

export const TRAMOS: Tramo[] = [
  {
    nombre: "Semáforo 57,8%",
    quien: "Camilo",
    meta: 11,
    dice: "«Esto es la app real, funcionando en vivo. Carla sube su informe de deudas. Usamos un caso de ejemplo. Más de la mitad de su sueldo se va en cuotas.»",
    acciones: [
      { clic: "Entrar con la cuenta demo", ruta: /^\/entrar/ },
      { clic: "Usar un ejemplo", ruta: /^\/empezar/ },
      { clic: "Seguir", exacto: true },
      { clic: "Sí, me llaman" },
      { clic: "Analizar mis deudas" },
      { foco: ["57,8%", "de tu sueldo se va en cuotas"], texto: "57,8% de su sueldo se va en cuotas", ruta: /\/semaforo$/ },
    ],
  },
  {
    nombre: "$95.181",
    quien: "Camilo",
    meta: 15,
    dice: "«Y en verde, $95.181 que puede dejar de pagar.»",
    acciones: [{ foco: ["$95.181", "En cobros de más"], texto: "Cobros de más y gastos que puede evitar", ruta: /\/semaforo$/ }],
  },
  {
    nombre: "Tienda Rubí",
    quien: "Camilo",
    meta: 20,
    dice: "«Por ejemplo, una tienda le cobra gastos de cobranza por sobre el tope legal.»",
    acciones: [{ foco: ["te cobran", "19.496"], texto: "Gastos de cobranza sobre el tope legal", ruta: /\/semaforo$/ }],
  },
  {
    nombre: "Siete meses de Quita",
    quien: "Camilo",
    meta: 27,
    dice: "«Solo ese cobro de más paga siete meses de Quita, que cuesta $9.990 al mes.»",
    acciones: [
      { clic: "Ver mi plan", ruta: /\/semaforo$/ },
      { clic: "Que Quita negocie por mí", ruta: /\/plan$/ },
      { foco: ["Solo el cobro de más", "meses de Quita"], texto: "Lo que le cobran de más paga Quita", ruta: /\/suscripcion$/ },
    ],
  },
  {
    nombre: "Propuesta de 12 cuotas",
    quien: "Camilo",
    meta: 35,
    dice: "«Quita arma cuotas que sí puede pagar, y las revisa con la ley antes de enviarlas.»",
    acciones: [
      { clic: "Usar correo de prueba", ruta: /\/suscripcion$/ },
      { clic: "Activar por" },
      { clic: "Usar el atajo de la demo", salta: { ruta: /\/repactacion$/ } },
      { clic: "Simular la inscripción", salta: { ruta: /\/repactacion$/ } },
      { foco: ["Tu propuesta a", "Revisada con la ley"], texto: "Cuotas que puede pagar, revisadas con la ley", ruta: /\/repactacion$/ },
    ],
  },
  {
    nombre: "Pago al RUT del informe",
    quien: "Camilo",
    meta: 44,
    dice: "«El acreedor acepta. Y la plata solo puede ir al acreedor que aparece en su informe: nadie la puede desviar.»",
    acciones: [
      { clic: "ya aceptó", ruta: /\/repactacion$/ },
      { clic: "Sí, registrar el acuerdo y pagar la 1ª cuota" },
      { foco: ["Destino del pago", "de tu informe CMF"], texto: "Solo al RUT del acreedor de su informe CMF", ruta: /\/pago\// },
    ],
  },
  {
    nombre: "Pago con Payku",
    quien: "Camilo",
    meta: 53,
    dice: "«Paga la primera cuota con Payku. Es modo de prueba: la integración es real, la plata no. (pausa) Por primera vez en mucho tiempo, Carla tiene un plan.»",
    acciones: [
      { clic: "Usar el atajo de la demo", o: ["Confirmar pago de prueba"], ruta: /\/pago\//, salta: { texto: "Pago registrado en la demo" } },
      { clic: "Simular el pago", salta: { texto: "Pago registrado en la demo" } },
      { foco: ["Pago registrado en la demo", "no se movió plata"], texto: "Payku en modo de prueba: la integración es real, la plata no", ruta: /\/pago\// },
    ],
  },
  {
    nombre: "La voz",
    quien: "Renato",
    meta: 54,
    dice: "Renato aprieta → sin hablar. La voz queda para las preguntas: tecla V.",
    acciones: [],
  },
  {
    nombre: "Simulador",
    quien: "Renato",
    meta: 55,
    dice: "Renato aprieta → sin hablar. Queda para las preguntas.",
    acciones: [{ foco: ["Simular un crédito"], texto: "Antes de endeudarse: ¿le alcanza la cuota?" }],
  },
  {
    nombre: "Detector",
    quien: "Renato",
    meta: 56,
    dice: "Renato aprieta → sin hablar. Queda para las preguntas.",
    acciones: [{ foco: ["Revisar un mensaje"], texto: "El detector dice si un mensaje es estafa" }],
  },
  {
    nombre: "Abogado",
    quien: "Camilo",
    meta: 60,
    dice: "«Y si la demandan, no llega sola: un abogado recibe su caso listo.» · Volver al Canva, lámina 5.",
    acciones: [{ foco: ["Hablar con un abogado"], texto: "Si la demandan, un abogado recibe su caso listo" }],
  },
];
