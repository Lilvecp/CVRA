import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_NOMBRE, COOKIE_ROL, esRol, urlEntrar } from "@/lib/sesion";

/** Cierra la sesión demo y vuelve a /entrar (conserva ?rol= para dejar elegida la vista). */
export function GET(request: NextRequest) {
  const rol = request.nextUrl.searchParams.get("rol");
  const res = NextResponse.redirect(new URL(urlEntrar(esRol(rol) ? rol : null), request.url));
  res.cookies.delete(COOKIE_ROL);
  res.cookies.delete(COOKIE_NOMBRE);
  return res;
}
