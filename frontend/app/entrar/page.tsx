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

/** Misma silueta que el login mientras llega la petición: el cielo (su color de fondo) y la hoja clara. */
function EntrarEsqueleto() {
  return (
    <div className="fixed inset-0 z-50 bg-[#f8f9fb]" aria-busy="true">
      <div className="flex min-h-[100dvh] flex-col lg:grid lg:grid-cols-2">
        <div
          className="h-40 border-b border-linea sm:h-48 lg:h-[100dvh] lg:border-b-0"
          style={{ background: "linear-gradient(180deg, #4f6c9a 0%, #7f98a3 55%, #b9b8a4 100%)" }}
        />
        <div className="portada-hoja flex flex-1 lg:min-h-[100dvh]">
          <div className="mx-auto flex w-full max-w-[560px] items-center justify-center bg-[#f8f9fb] px-5 sm:border-x sm:border-linea sm:px-0">
            <div className="w-full max-w-[400px] space-y-3.5">
              <div className="esqueleto h-12 rounded-full bg-hundido" />
              <div className="esqueleto !mt-9 h-10 w-3/4 rounded-lg bg-hundido" />
              <div className="esqueleto !mt-8 h-[60px] rounded-[10px] bg-hundido" />
              <div className="esqueleto h-[60px] rounded-[10px] bg-hundido" />
              <div className="esqueleto !mt-5 h-12 rounded-full bg-hundido" />
            </div>
          </div>
        </div>
      </div>
      <span className="sr-only">Cargando…</span>
    </div>
  );
}
