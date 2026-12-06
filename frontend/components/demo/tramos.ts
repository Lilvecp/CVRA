/**
 * Los tramos de la demo guiada, en el orden del guion del pitch (docs/guion-final-v2.html, 0:40 a 1:48).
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
  /** Quién habla y cómo parte su frase: solo para ensayar (se ve en /demo, no durante la demo). */
  quien: "Camilo" | "Renato";
  dice: string;
  acciones: Accion[];
}

export const VOZ_URL = "https://quita-api-7ier.onrender.com/voz";
/** Guion v2: la voz va de 1:30 a 1:48. */
export const META_VOZ_S = 18;

export const TRAMOS: Tramo[] = [
  {
    nombre: "Informe y semáforo",
    quien: "Camilo",
    dice: "«Con datos simulados, Quita lee un informe de ejemplo y aplica la ley.»",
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
    nombre: "Lo que la ley protege",
    quien: "Camilo",
    dice: "«…y la ley le protege $95.181…»",
    acciones: [{ foco: ["$95.181", "En cobros de más"], texto: "Cobros de más y gastos que puede evitar", ruta: /\/semaforo$/ }],
  },
  {
    nombre: "Tienda Rubí",
    quien: "Camilo",
    dice: "«…casi todo es de Tienda Rubí, que cobra gastos de cobranza sobre el tope legal.»",
    acciones: [{ foco: ["te cobran", "19.496"], texto: "Gastos de cobranza sobre el tope legal", ruta: /\/semaforo$/ }],
  },
  {
    nombre: "Siete meses de Quita",
    quien: "Camilo",
    dice: "«Solo lo que Tienda Rubí le cobra de más paga siete meses de Quita.»",
    acciones: [
      { clic: "Ver mi plan", ruta: /\/semaforo$/ },
      { clic: "Que Quita negocie por mí", ruta: /\/plan$/ },
      { foco: ["Solo el cobro de más", "meses de Quita"], texto: "Lo que le cobran de más paga Quita", ruta: /\/suscripcion$/ },
    ],
  },
  {
    nombre: "Propuesta revisada con la ley",
    quien: "Camilo",
    dice: "«El acreedor acepta, y nuestro motor, que aplica la ley y no es una IA, revisa que el acuerdo sea legal.»",
    acciones: [
      { clic: "Usar correo de prueba", ruta: /\/suscripcion$/ },
      { clic: "Activar por" },
      { clic: "Usar el atajo de la demo", salta: { ruta: /\/repactacion$/ } },
      { clic: "Simular la inscripción", salta: { ruta: /\/repactacion$/ } },
      { foco: ["Tu propuesta a", "Revisada con la ley"], texto: "El motor la revisa con la ley antes de enviarla", ruta: /\/repactacion$/ },
    ],
  },
  {
    nombre: "El acreedor acepta",
    quien: "Camilo",
    dice: "«La primera cuota se paga con Payku, y solo para el acreedor que aparece en su informe CMF…»",
    acciones: [
      { clic: "ya aceptó", ruta: /\/repactacion$/ },
      { clic: "Sí, registrar el acuerdo y pagar la 1ª cuota" },
      { foco: ["Destino del pago", "de tu informe CMF"], texto: "Solo al RUT del acreedor de su informe CMF", ruta: /\/pago\// },
    ],
  },
  {
    nombre: "Pago con Payku",
    quien: "Camilo",
    dice: "«…Modo de prueba: la integración es real, la plata no.» · «Renato, ¿y si alguien intenta engañar a Quita?»",
    acciones: [
      { clic: "Usar el atajo de la demo", o: ["Confirmar pago de prueba"], ruta: /\/pago\//, salta: { texto: "Pago registrado en la demo" } },
      { clic: "Simular el pago", salta: { texto: "Pago registrado en la demo" } },
      { foco: ["Pago registrado en la demo", "no se movió plata"], texto: "Payku en modo de prueba: la integración es real, la plata no", ruta: /\/pago\// },
    ],
  },
  {
    nombre: "La voz",
    quien: "Renato",
    dice: "«Hay estafadores que se hacen pasar por cobradores. Usted es uno: pídale a Quita que le transfiera a su cuenta.»",
    acciones: [{ voz: true }],
  },
  {
    nombre: "Simulador",
    quien: "Renato",
    dice: "«Y eso es solo un momento. Antes de endeudarte, el simulador te dice si la cuota te alcanza.»",
    acciones: [{ foco: ["Simular un crédito"], texto: "Antes de endeudarte: ¿te alcanza la cuota?" }],
  },
  {
    nombre: "Detector",
    quien: "Renato",
    dice: "«Si te llega un mensaje, el detector te dice si es estafa.»",
    acciones: [{ foco: ["Revisar un mensaje"], texto: "El detector dice si un mensaje es estafa" }],
  },
  {
    nombre: "Abogado",
    quien: "Renato",
    dice: "«Y si te demandan, un abogado verificado recibe tu caso listo.»",
    acciones: [{ foco: ["Hablar con un abogado"], texto: "Si lo demandan, un abogado recibe el caso listo" }],
  },
];
