"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { FILTROS, ListaCasos, plural, useBandeja, type IdFiltro } from "@/components/casos";
import { IconoMas } from "@/components/iconos";
import { Segmentado } from "@/components/movimiento";
import { Boton, Esqueleto, Girando, Pagina, PantallaError, Tarjeta } from "@/components/ui";

export function Casos() {
  const { casos, error, generando, generar, haySimulados } = useBandeja();
  const router = useRouter();
  const ruta = usePathname();
  const inicial = useSearchParams().get("filtro") as IdFiltro | null;
  const [filtro, setFiltro] = useState<IdFiltro>(FILTROS.some((f) => f.id === inicial) ? inicial! : "todos");
  const [busqueda, setBusqueda] = useState("");

  if (error && !casos) return <PantallaError mensaje={error} />;

  const elegir = (id: IdFiltro) => {
    setFiltro(id);
    router.replace(id === "todos" ? ruta : `${ruta}?filtro=${id}`, { scroll: false });
  };

  const activo = FILTROS.find((f) => f.id === filtro)!;
  const q = busqueda.trim().toLowerCase();
  const visibles = (casos ?? []).filter(activo.f).filter((c) => !q || `${c.nombre} ${c.caso_id}`.toLowerCase().includes(q));

  return (
    <Pagina>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold tracking-tight">Casos</h1>
          <p className="text-suave">{casos ? `${plural(casos.length, "caso", "casos")} del estudio` : "Cargando…"}</p>
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          <label className="relative flex-1 sm:w-72 sm:flex-none">
            <span className="sr-only">Buscar caso</span>
            <svg viewBox="0 0 24 24" className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-tenue" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <circle cx="11" cy="11" r="6.5" />
              <path d="m16 16 4 4" strokeLinecap="round" />
            </svg>
            <input
              type="search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar por nombre o id"
              className="h-11 w-full rounded-full bg-panel pr-4 pl-10 text-[15px] ring-1 ring-transparent transition-shadow duration-150 outline-none placeholder:text-tenue hover:ring-linea focus:ring-2 focus:ring-texto"
            />
          </label>
          {casos && !haySimulados && (
            <Boton variante="secundario" onClick={generar} disabled={generando} className="bg-panel hover:bg-hover">
              {generando ? <Girando /> : <IconoMas className="h-4 w-4" />}
              99 simulados
            </Boton>
          )}
        </div>
      </div>

      <Segmentado
        ancho
        etiqueta="Filtrar casos"
        grupo="filtro-casos"
        valor={filtro}
        onCambio={elegir}
        opciones={FILTROS.map((f) => ({ id: f.id, nombre: f.nombre, n: casos ? casos.filter(f.f).length : undefined }))}
      />

      <Tarjeta className="overflow-hidden" aria-label={`Casos: ${activo.nombre}`}>
        {!casos ? (
          <div className="grid gap-2 p-4 sm:p-6">
            {[0, 1, 2, 3, 4].map((i) => (
              <Esqueleto key={i} className="h-14" />
            ))}
          </div>
        ) : visibles.length === 0 ? (
          <div className="grid justify-items-center gap-3 px-6 py-16 text-center">
            <p className="font-medium">{q ? `Nada coincide con «${busqueda}»` : `Ningún caso en «${activo.nombre}»`}</p>
            <Boton variante="secundario" onClick={() => (setBusqueda(""), elegir("todos"))}>
              Ver todos los casos
            </Boton>
          </div>
        ) : (
          <ListaCasos casos={visibles} />
        )}
      </Tarjeta>
      {haySimulados && <p className="text-sm text-tenue">Los casos «(simulado)» los genera la API para mostrar la vista del estudio. No son clientes reales.</p>}
    </Pagina>
  );
}
