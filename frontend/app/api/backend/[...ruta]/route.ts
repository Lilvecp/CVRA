// Proxy hacia la API de Renato. La API key vive solo en el servidor de Next (C02, D48).
import type { NextRequest } from "next/server";
import { leerSesion } from "@/lib/sesion";

const BACKEND_URL = (process.env.BACKEND_URL ?? "http://localhost:8000").replace(/\/$/, "");
const API_KEY = process.env.BACKEND_API_KEY;

// Solo las rutas que usa el front (C29). El proxy le pone la API key a lo que pase, así que una ruta
// que no esté aquí no llega a la API: sin esta lista, cualquiera con la URL del front podía llamar
// /api/demo/reiniciar y borrar la demo, o cualquier otra ruta con la key. `:id` es un segmento.
const PERMITIDAS: Record<"GET" | "POST", string[]> = {
  GET: ["casos/:id/completo", "casos/:id/documentos", "casos/:id/documentos/:id", "estudio/casos", "voz/sesion-web", "plan/por-que", "casos/:id/alertas"],
  POST: [
    "casos/desde-ocr",
    "casos/manual",
    "casos/:id/actualizar-informes",
    "plan",
    "plan/escuchar",
    "guardia/revisar",
    "guardia/revisar-imagen",
    "casos/:id/ofertas/validar",
    "casos/:id/ofertas/comparar",
    "casos/:id/propuesta-repactacion",
    "casos/:id/derivar",
    "casos/:id/derivacion/tomar",
    "casos/:id/audio-cobrador",
    "casos/:id/documentos",
    "prevencion/simular-credito",
    "casos/:id/acuerdos",
    "casos/:id/sin-acuerdo",
    "casos/:id/pagos",
    "casos/:id/pagos/:id/verificar",
    "casos/:id/pagos/:id/simular-confirmacion",
    "casos/:id/suscripcion",
    "casos/:id/suscripcion/verificar",
    "casos/:id/suscripcion/simular-confirmacion",
    "demo/sinteticos",
  ],
};
const SEGMENTO = /^[A-Za-z0-9_-]{1,64}$/;

function permitida(metodo: string, ruta: string[]): boolean {
  const plantillas = PERMITIDAS[metodo as "GET" | "POST"] ?? [];
  return plantillas.some((p) => {
    const partes = p.split("/");
    return (
      partes.length === ruta.length &&
      partes.every((parte, i) => (parte === ":id" ? SEGMENTO.test(ruta[i]) : parte === ruta[i]))
    );
  });
}

async function reenviar(req: NextRequest, ctx: RouteContext<"/api/backend/[...ruta]">) {
  const { ruta } = await ctx.params;
  if (!permitida(req.method, ruta)) {
    return Response.json({ detail: "No existe" }, { status: 404 });
  }
  const destino = `${BACKEND_URL}/api/${ruta.map(encodeURIComponent).join("/")}${req.nextUrl.search}`;
  const headers: Record<string, string> = { Accept: "application/json" };
  if (API_KEY) headers["X-Api-Key"] = API_KEY;
  // IP de quien abrió el front, para los topes por IP del backend (C35, D73). Vercel pone estos headers
  // y no deja que el navegador los invente; el backend solo la cree si viene con la API key.
  const ip = req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (ip) headers["X-Cliente-IP"] = ip;
  const trace = req.headers.get("x-trace-id");
  if (trace) headers["X-Trace-Id"] = trace;
  // El cuerpo va tal cual, con su Content-Type: JSON o multipart (subida de informes a desde-ocr).
  let body: ArrayBuffer | string | undefined;
  if (req.method === "POST") {
    body = await req.arrayBuffer();
    headers["Content-Type"] = req.headers.get("content-type") ?? "application/json";
  }
  // "Tomar el caso" (D100) es del estudio: sin su sesión no pasa, y el nombre del estudio sale de la
  // sesión, no del cuerpo que manda el navegador.
  if (ruta.length === 4 && ruta[2] === "derivacion" && ruta[3] === "tomar") {
    const sesion = leerSesion(req.cookies);
    if (sesion?.rol !== "estudio") {
      return Response.json({ detail: "Solo un estudio puede tomar un caso." }, { status: 403 });
    }
    body = JSON.stringify({ estudio: (sesion.nombre ?? "").slice(0, 80) });
    headers["Content-Type"] = "application/json";
  }
  try {
    const r = await fetch(destino, { method: req.method, headers, body: typeof body === "string" ? body : body?.byteLength ? body : undefined, cache: "no-store" });
    // Bytes tal cual (no .text()): el MP3 de plan/escuchar y los documentos llegan sin corromperse.
    return new Response(await r.arrayBuffer(), {
      status: r.status,
      headers: { "Content-Type": r.headers.get("content-type") ?? "application/json" },
    });
  } catch {
    return Response.json({ detail: `No se pudo conectar con la API (${BACKEND_URL})` }, { status: 503 });
  }
}

export { reenviar as GET, reenviar as POST };
