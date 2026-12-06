"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { FILTROS, ListaCasos, plural, useBandeja, type IdFiltro } from "@/components/casos";
import { PanelPrueba } from "@/components/estudio/panel-prueba";
import { Entra, Kicker, Pestanas } from "@/components/estudio/piezas";
import { IconoBuscar } from "@/components/iconos";
import { Transicion } from "@/components/movimiento";
import { Boton, Esqueleto, Pagina, PantallaError, Tarjeta } from "@/components/ui";

export function Casos() {
  const { casos, error, generando, generar, haySimulados, simulados } = useBandeja();
  const router = useRouter();
  const ruta = usePathname();
  const inicial = useSearchParams().get("filtro") as IdFiltro | null;
  const [filtro, setFiltro] = useState<IdFiltro>(FILTROS.some((f) => f.id === inicial) ? inicial! : "todos");
  const [busqueda, setBusqueda] = useState("");

  if (error && !casos) return <PantallaError mensaje={error} accion={{ href: "/estudio", texto: "Volver al resumen" }} />;

  const elegir = (id: IdFiltro) => {
    setFiltro(id);
    router.replace(id === "todos" ? ruta : `${ruta}?filtro=${id}`, { scroll: false });
  };

  const activo = FILTROS.find((f) => f.id === filtro)!;
  const q = busqueda.trim().toLowerCase();
  const visibles = (casos ?? []).filter(activo.f).filter((c) => !q || `${c.nombre} ${c.caso_id}`.toLowerCase().includes(q));

  return (
    <Transicion>
      <Pagina>
        <Entra as="header" className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
          <div className="grid gap-3">
            <Kicker>Estudio · Casos</Kicker>
            <div className="grid gap-1.5">
              <h1 className="titular">Casos</h1>
              <p className="text-suave">{casos ? `${plural(casos.length, "caso", "casos")} en la bandeja.` : "Cargando la bandeja…"}</p>
            </div>
          </div>
          <div className="grid w-full gap-1.5 sm:w-80">
            <label htmlFor="buscar-caso" className="rotulo">
              Buscar un caso
            </label>
            <div className="relative">
              <IconoBuscar className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-tenue" />
              <input
                id="buscar-caso"
                type="search"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Nombre o número de caso"
                autoComplete="off"
                className="h-11 w-full rounded-[10px] bg-panel pr-4 pl-10 text-[15px] ring-1 ring-linea transition-shadow duration-150 outline-none! ring-inset placeholder:text-tenue hover:ring-tenue/40 focus:ring-2 focus:ring-acento"
              />
            </div>
          </div>
        </Entra>

        <Entra retraso={0.06} className="min-w-0">
          <Tarjeta className="overflow-hidden" aria-label={`Casos: ${activo.nombre}`}>
            <Pestanas
              className="border-b border-linea"
              etiqueta="Filtrar casos"
              grupo="filtro-casos"
              valor={filtro}
              onCambio={elegir}
              opciones={FILTROS.map((f) => ({ id: f.id, nombre: f.nombre, n: casos ? casos.filter(f.f).length : undefined }))}
            />
            {!casos ? (
              <div className="grid gap-2 p-4 sm:p-6" role="status" aria-label="Cargando casos">
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <Esqueleto key={i} className="h-14" />
                ))}
              </div>
            ) : visibles.length === 0 ? (
              <div className="grid justify-items-start gap-3 px-6 pt-8 pb-10">
                <p className="subtitulo">{q ? `Nada coincide con “${busqueda.trim()}”` : `Ningún caso en “${activo.nombre}”`}</p>
                <p className="max-w-[60ch] text-sm text-suave">{q ? "Busca por el nombre del cliente o por el número del caso, por ejemplo cas_01." : activo.vacio}</p>
                {(q || filtro !== "todos") && (
                  <Boton variante="secundario" onClick={() => (setBusqueda(""), elegir("todos"))}>
                    Ver todos los casos
                  </Boton>
                )}
              </div>
            ) : (
              <ListaCasos casos={visibles} />
            )}
          </Tarjeta>
        </Entra>

        {casos && <PanelPrueba haySimulados={haySimulados} simulados={simulados} generando={generando} generar={generar} />}
      </Pagina>
    </Transicion>
  );
}
