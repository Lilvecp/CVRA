"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { IconoChevron } from "@/components/iconos";
import { Avatar, Senal } from "@/components/ui";
import { api, clp, ESTADO_CASO, type ResumenCaso, type Tono } from "@/lib/api";

export const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

export const pronto = (c: ResumenCaso) => c.plazos_por_vencer.some((p) => p.dias_restantes <= 60);

export type IdFiltro = "todos" | "pres" | "interr" | "pronto" | "ileg" | "tmc" | "negociando" | "pagado";

export const FILTROS: { id: IdFiltro; nombre: string; f: (c: ResumenCaso) => boolean }[] = [
  { id: "todos", nombre: "Todos", f: () => true },
  { id: "pres", nombre: "Prescritas", f: (c) => c.posiblemente_prescritas > 0 && !c.interrupciones_r01b },
  { id: "interr", nombre: "Revisión", f: (c) => c.interrupciones_r01b > 0 },
  { id: "pronto", nombre: "Prescriben pronto", f: pronto },
  { id: "ileg", nombre: "Cobros ilegales", f: (c) => c.cobros_ilegales > 0 },
  { id: "tmc", nombre: "Tasa máxima", f: (c) => c.intereses_sobre_tmc > 0 },
  { id: "negociando", nombre: "Negociando", f: (c) => c.estado === "negociando" || c.estado === "acordado" },
  { id: "pagado", nombre: "Cerrados", f: (c) => c.estado === "pagado" },
];

/** Bandeja del estudio: carga los casos y permite generar los 99 simulados. */
export function useBandeja() {
  const [casos, setCasos] = useState<ResumenCaso[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [generando, setGenerando] = useState(false);

  const cargar = useCallback(async () => {
    try {
      setCasos(await api<ResumenCaso[]>("/estudio/casos?dias_alerta=90"));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    cargar();
  }, [cargar]);

  const generar = useCallback(async () => {
    setGenerando(true);
    try {
      await api("/demo/sinteticos?n=99", { method: "POST" });
      await cargar();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setGenerando(false);
    }
  }, [cargar]);

  return { casos, error, generando, generar, haySimulados: (casos ?? []).some((c) => c.simulado) };
}

function tonoCaso(c: ResumenCaso): Tono {
  if (c.estado === "pagado") return "defendida";
  if (c.interrupciones_r01b) return "alerta";
  if (c.posiblemente_prescritas) return "prescrita";
  if (c.cobros_ilegales || c.intereses_sobre_tmc) return "ilegal";
  return "neutro";
}

function plazo(c: ResumenCaso): string | null {
  const p = c.plazos_por_vencer[0];
  if (c.interrupciones_r01b) return "posible interrupción";
  if (c.posiblemente_prescritas) return "plazo cumplido";
  if (p) return `prescribe en ${p.dias_restantes} días`;
  return null;
}

function Hallazgos({ c }: { c: ResumenCaso }) {
  const items: [Tono, string][] = [];
  if (c.posiblemente_prescritas) items.push(["prescrita", plural(c.posiblemente_prescritas, "posiblemente prescrita", "posiblemente prescritas")]);
  if (c.cobros_ilegales) items.push(["ilegal", plural(c.cobros_ilegales, "cobro ilegal", "cobros ilegales")]);
  if (c.intereses_sobre_tmc) items.push(["alerta", "interés sobre la tasa máxima"]);
  if (!items.length) return <span className="text-sm text-tenue">Sin hallazgos</span>;
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1">
      {items.map(([t, txt]) => (
        <Senal key={txt} tono={t}>
          {txt}
        </Senal>
      ))}
    </div>
  );
}

/** Fila de caso al estilo de un movimiento en Revolut: avatar, nombre, detalle y monto a la derecha. */
export function FilaCaso({ c }: { c: ResumenCaso }) {
  const [estado] = ESTADO_CASO[c.estado];
  const p = plazo(c);
  return (
    <li>
      <Link
        href={`/casos/${c.caso_id}`}
        className="grid grid-cols-[auto_1fr_auto] items-center gap-x-4 gap-y-1 px-4 py-3.5 transition-colors duration-150 hover:bg-hover focus-visible:relative sm:px-6 md:grid-cols-[auto_minmax(0,1.1fr)_minmax(0,1.4fr)_auto_auto]"
      >
        <Avatar texto={c.nombre ?? c.caso_id} tono={tonoCaso(c)} />
        <div className="min-w-0">
          <div className="truncate font-medium">{c.nombre ?? c.caso_id}</div>
          <div className="truncate text-sm text-suave">
            {plural(c.deudas, "deuda", "deudas")}
            {p ? ` · ${p}` : ""}
          </div>
        </div>
        <div className="col-span-2 col-start-2 row-start-2 md:col-span-1 md:col-start-auto md:row-start-auto">
          <Hallazgos c={c} />
        </div>
        <div className="text-right">
          <div className={`cifra font-semibold ${c.plata_defendida_clp ? "text-defendida" : "text-tenue"}`}>{clp(c.plata_defendida_clp)}</div>
          <div className="text-[13px] text-suave">{estado}</div>
        </div>
        <IconoChevron className="hidden h-4 w-4 text-tenue md:block" />
      </Link>
    </li>
  );
}

export function ListaCasos({ casos }: { casos: ResumenCaso[] }) {
  return <ul className="divide-y divide-linea">{casos.map((c) => <FilaCaso key={c.caso_id} c={c} />)}</ul>;
}
