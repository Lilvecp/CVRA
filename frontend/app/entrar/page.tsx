import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { Entrar } from "@/components/entrar/entrar";
import { esRol, leerSesion } from "@/lib/sesion";

export const metadata: Metadata = {
  title: "Entrar",
  description: "Entra a Quita como persona o como estudio de abogados.",
};

type Busqueda = Promise<Record<string, string | string[] | undefined>>;

export default function PaginaEntrar({ searchParams }: { searchParams: Busqueda }) {
  return (
    <Suspense fallback={<EntrarEsqueleto />}>
      <Contenido searchParams={searchParams} />
    </Suspense>
  );
}

/** Lee ?rol, ?next y la cookie de sesión en el servidor (bajo Suspense: es dato de la petición). */
async function Contenido({ searchParams }: { searchParams: Busqueda }) {
  const sp = await searchParams;
  const sesion = leerSesion(await cookies());
  const uno = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? null;
  const rolQuery = uno(sp.rol);
  const rolInicial = esRol(rolQuery) ? rolQuery : (sesion?.rol ?? "persona");
  return <Entrar rolInicial={rolInicial} next={uno(sp.next)} sesion={sesion} />;
}

/** Misma silueta que el login mientras llega la petición. */
function EntrarEsqueleto() {
  return (
    <div className="fixed inset-0 z-50 bg-panel" aria-busy="true">
      <div className="flex min-h-[100dvh] flex-col lg:grid lg:grid-cols-2">
        <div
          className="h-40 rounded-b-[28px] sm:h-48 lg:order-last lg:h-[100dvh] lg:rounded-none"
          style={{ background: "linear-gradient(160deg, #0b2a9e 0%, #0148f6 45%, #0a1a6b 100%)" }}
        />
        <div className="flex flex-1 items-center justify-center px-5">
          <div className="w-full max-w-[420px] space-y-4">
            <div className="esqueleto h-[52px] rounded-full bg-hundido" />
            <div className="esqueleto mt-9 h-10 w-3/4 rounded-xl bg-hundido" />
            <div className="esqueleto h-14 rounded-[14px] bg-hundido" />
            <div className="esqueleto h-14 rounded-[14px] bg-hundido" />
            <div className="esqueleto h-14 rounded-full bg-hundido" />
          </div>
        </div>
      </div>
      <span className="sr-only">Cargando…</span>
    </div>
  );
}
