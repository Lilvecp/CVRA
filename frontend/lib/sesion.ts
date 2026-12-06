/**
 * Sesión demo de Quita (sin contraseñas ni servidor de cuentas).
 *
 * Dos cookies, legibles por el cliente y por el servidor:
 *   quita_rol     "persona" | "estudio"   (la que mira proxy.ts)
 *   quita_nombre  opcional, solo para saludar
 *
 * Este archivo no importa next/headers: así sirve en Client Components, en proxy.ts y en
 * Server Components. En el servidor se le pasa cualquier almacén con get():
 *   leerSesion(await cookies())     // Server Component / Route Handler
 *   leerSesion(request.cookies)     // proxy.ts
 * En el cliente: leerSesionCliente(), entrar(), salirCliente().
 */

export type Rol = "persona" | "estudio";

export const COOKIE_ROL = "quita_rol";
export const COOKIE_NOMBRE = "quita_nombre";
/** Una semana: suficiente para la demo; se renueva cada vez que alguien entra. */
export const DURACION_SESION_S = 60 * 60 * 24 * 7;

export const ROLES: readonly Rol[] = ["persona", "estudio"];

export function esRol(v: unknown): v is Rol {
  return v === "persona" || v === "estudio";
}

export interface Sesion {
  rol: Rol;
  nombre: string | null;
}

/**
 * Caso de ejemplo de la persona (Camila I., sintético con semilla fija). A diferencia de cas_01, su
 * plan trae una repactación (Caja Ejemplo Sur), así que el recorrido completo funciona: plan,
 * suscripción, propuesta, llamada, pago y cierre. Lo usan la cuenta demo de /entrar y el respaldo de
 * /empezar cuando no se puede leer el informe de ejemplo. Sus respuestas demo: EJEMPLO_RESPUESTAS.
 */
export const CASO_EJEMPLO = "cas_24";
export const EJEMPLO_RESPUESTAS = { ingreso_mensual_clp: 900_000, cuotas_mensuales_clp: 520_000, lo_llaman: true } as const;

/**
 * Adónde lleva "Entrar con la cuenta demo" de persona cuando no hay ruta de vuelta: el ejemplo del guion.
 * /empezar arma el caso con los números y los informes de ejemplo ("Sí, me llaman") y lo analiza solo,
 * así la cuenta demo muestra las mismas cifras que la demo en vivo y no el caso de Camila.
 */
export const DEMO_PERSONA = "/empezar?ejemplo=1";

/** Destino por defecto al entrar. La persona cae en el semáforo del caso de ejemplo. */
export const INICIO: Record<Rol, string> = {
  persona: `/mi/${CASO_EJEMPLO}/semaforo`,
  estudio: "/estudio",
};

export const NOMBRE_ROL: Record<Rol, string> = {
  persona: "persona",
  estudio: "estudio de abogados",
};

/** ¿Esta ruta es del estudio? (/estudio, /casos y todo lo que cuelga de ellas) */
export function esRutaEstudio(ruta: string): boolean {
  return /^\/(estudio|casos)(\/|$)/.test(ruta);
}

/** ¿Esta ruta es de la persona? (/mi/*, /empezar y /revisar) */
export function esRutaPersona(ruta: string): boolean {
  return /^\/(mi|empezar|revisar)(\/|$)/.test(ruta);
}

/**
 * Valida el ?next=: solo rutas internas (evita redirecciones abiertas como //otro.sitio o
 * https://...) y que el rol pueda abrir. Si no sirve, devuelve el inicio del rol.
 */
export function destinoSeguro(rol: Rol, next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return INICIO[rol];
  if (next.startsWith("/entrar") || next.startsWith("/salir")) return INICIO[rol];
  // Cada rol vuelve solo a sus pantallas: las vistas no se mezclan.
  if (rol === "persona" && esRutaEstudio(next)) return INICIO.persona;
  if (rol === "estudio" && esRutaPersona(next)) return INICIO.estudio;
  return next;
}

/** URL de /entrar con rol y ruta de vuelta. */
export function urlEntrar(rol?: Rol | null, next?: string | null): string {
  const q = new URLSearchParams();
  if (rol) q.set("rol", rol);
  if (next) q.set("next", next);
  const s = q.toString();
  return s ? `/entrar?${s}` : "/entrar";
}

/* ---------- Servidor (Server Components, Route Handlers, proxy) ---------- */

type AlmacenCookies = { get(nombre: string): { value: string } | undefined };

export function leerSesion(cookies: AlmacenCookies): Sesion | null {
  const rol = cookies.get(COOKIE_ROL)?.value;
  if (!esRol(rol)) return null;
  const nombre = cookies.get(COOKIE_NOMBRE)?.value;
  return { rol, nombre: nombre ? decodificar(nombre) : null };
}

/** Opciones para response.cookies.set() / (await cookies()).set(). */
export const OPCIONES_COOKIE = {
  path: "/",
  maxAge: DURACION_SESION_S,
  sameSite: "lax" as const,
};

/* ---------- Cliente ---------- */

function decodificar(v: string): string {
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
}

function leerCookie(nombre: string): string | undefined {
  if (typeof document === "undefined") return undefined;
  const par = document.cookie.split("; ").find((c) => c.startsWith(`${nombre}=`));
  return par ? par.slice(nombre.length + 1) : undefined;
}

function escribirCookie(nombre: string, valor: string, maxAge: number) {
  const seguro = typeof location !== "undefined" && location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${nombre}=${encodeURIComponent(valor)}; Path=/; Max-Age=${maxAge}; SameSite=Lax${seguro}`;
}

/** Solo en efectos o handlers (document no existe en el render del servidor). */
export function leerSesionCliente(): Sesion | null {
  return leerSesion({
    get: (n) => {
      const v = leerCookie(n);
      return v === undefined ? undefined : { value: v };
    },
  });
}

/** Abre la sesión demo. No guarda la contraseña en ninguna parte. */
export function entrar(rol: Rol, nombre?: string | null) {
  escribirCookie(COOKIE_ROL, rol, DURACION_SESION_S);
  if (nombre) escribirCookie(COOKIE_NOMBRE, nombre.slice(0, 60), DURACION_SESION_S);
  else escribirCookie(COOKIE_NOMBRE, "", 0);
}

/** Cierra la sesión en el cliente (la ruta /salir hace lo mismo en el servidor). */
export function salirCliente() {
  escribirCookie(COOKIE_ROL, "", 0);
  escribirCookie(COOKIE_NOMBRE, "", 0);
}
