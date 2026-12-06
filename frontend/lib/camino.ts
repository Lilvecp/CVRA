// El camino de la persona (Semáforo → Plan → Acuerdo → Pago → Listo): hasta qué paso llegó y la
// última pantalla que vio de cada uno, para que la barra lateral la lleve de vuelta donde lo dejó.
// Vive en localStorage, por caso. Es solo navegación: lo que vale (pagos, acuerdos) está en el backend.

export interface Camino {
  /** Paso más avanzado al que llegó (0 Semáforo … 4 Listo). */
  max: number;
  /** Última URL de cada paso. */
  hrefs: Partial<Record<number, string>>;
}

const clave = (caso: string) => `quita:${caso}:camino`;

/** Paso del camino de una ruta de la persona, o null si es una herramienta (alertas, abogado…). */
export function pasoDeRuta(ruta: string, caso: string): number | null {
  const sub = ruta.startsWith(`/mi/${caso}/`) ? ruta.slice(`/mi/${caso}/`.length).split("/")[0] : null;
  switch (sub) {
    case "semaforo":
      return 0;
    case "plan":
      return 1;
    case "repactacion":
    case "llamada":
      return 2;
    case "pago":
      return 3;
    case "listo":
      return 4;
    default:
      return null;
  }
}

export function leerCamino(caso: string): Camino {
  const base: Camino = { max: 0, hrefs: { 0: `/mi/${caso}/semaforo`, 1: `/mi/${caso}/plan` } };
  try {
    const guardado = JSON.parse(localStorage.getItem(clave(caso)) ?? "null") as Camino | null;
    if (!guardado) return base;
    return { max: guardado.max, hrefs: { ...base.hrefs, ...guardado.hrefs } };
  } catch {
    return base;
  }
}

export function recordarPaso(caso: string, paso: number, href: string) {
  const actual = leerCamino(caso);
  const nuevo: Camino = { max: Math.max(actual.max, paso), hrefs: { ...actual.hrefs, [paso]: href } };
  try {
    localStorage.setItem(clave(caso), JSON.stringify(nuevo));
  } catch {
    /* sin almacenamiento: la barra muestra solo el paso actual */
  }
}
