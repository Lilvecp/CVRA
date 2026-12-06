import { NextResponse, type NextRequest } from "next/server";
import { esRutaEstudio, leerSesion, urlEntrar } from "@/lib/sesion";

/**
 * Proxy (el antiguo middleware en Next 16): separa las dos vistas con la sesión demo.
 *   /estudio, /casos/*   piden rol "estudio" (una persona va a /entrar?rol=estudio)
 *   /mi/*, /empezar      piden sesión de cualquier rol
 * Todo lo demás es público y ni siquiera pasa por aquí (ver matcher): /, /entrar, /salir,
 * /revisar, /api/* (incluido /api/backend, del que depende la demo), _next y archivos estáticos.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const sesion = leerSesion(request.cookies);
  const volver = pathname + search;

  if (esRutaEstudio(pathname)) {
    if (sesion?.rol === "estudio") return NextResponse.next();
    return NextResponse.redirect(new URL(urlEntrar("estudio", volver), request.url));
  }

  if (!sesion) return NextResponse.redirect(new URL(urlEntrar("persona", volver), request.url));
  return NextResponse.next();
}

export const config = {
  // Solo rutas protegidas: así el proxy nunca toca /api, _next, imágenes ni la portada.
  matcher: ["/estudio/:path*", "/casos/:path*", "/mi/:path*", "/empezar"],
};
