// Proxy hacia la API de Renato. La API key vive solo en el servidor de Next (C02, D48).
import type { NextRequest } from "next/server";

const BACKEND_URL = (process.env.BACKEND_URL ?? "http://localhost:8000").replace(/\/$/, "");
const API_KEY = process.env.BACKEND_API_KEY;

async function reenviar(req: NextRequest, ctx: RouteContext<"/api/backend/[...ruta]">) {
  const { ruta } = await ctx.params;
  const destino = `${BACKEND_URL}/api/${ruta.map(encodeURIComponent).join("/")}${req.nextUrl.search}`;
  const headers: Record<string, string> = { Accept: "application/json" };
  if (API_KEY) headers["X-Api-Key"] = API_KEY;
  const trace = req.headers.get("x-trace-id");
  if (trace) headers["X-Trace-Id"] = trace;
  // El cuerpo va tal cual, con su Content-Type: JSON o multipart (subida de informes a desde-ocr).
  let body: ArrayBuffer | undefined;
  if (req.method === "POST") {
    body = await req.arrayBuffer();
    headers["Content-Type"] = req.headers.get("content-type") ?? "application/json";
  }
  try {
    const r = await fetch(destino, { method: req.method, headers, body: body?.byteLength ? body : undefined, cache: "no-store" });
    return new Response(await r.text(), {
      status: r.status,
      headers: { "Content-Type": r.headers.get("content-type") ?? "application/json" },
    });
  } catch {
    return Response.json({ detail: `No se pudo conectar con la API (${BACKEND_URL})` }, { status: 503 });
  }
}

export { reenviar as GET, reenviar as POST };
