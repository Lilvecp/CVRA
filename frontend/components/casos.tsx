"use client";

/**
 * Bandeja del estudio: carga de casos (useBandeja), filtros y la lista densa de casos.
 *
 *   useBandeja()        { casos, error, generando, generar, haySimulados, simulados }
 *   FILTROS             filtros de /casos (id, nombre, f, vacio)
 *   <ListaCasos casos encabezado? />   filas con cliente, hallazgos, estado y plata protegida
 */
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { IconoChevron } from "@/components/iconos";
import { Avatar, Chip, Senal } from "@/components/ui";
import { api, clp, ESTADO_CASO, motivoDerivacion, type ResumenCaso, type Tono } from "@/lib/api";

export const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

export const pronto = (c: ResumenCaso) => c.plazos_por_vencer.some((p) => p.dias_restantes <= 60);

export type IdFiltro = "todos" | "derivados" | "pres" | "interr" | "pronto" | "ileg" | "tmc" | "negociando" | "pagado";

export const FILTROS: { id: IdFiltro; nombre: string; f: (c: ResumenCaso) => boolean; vacio: string }[] = [
  { id: "todos", nombre: "Todos", f: () => true, vacio: "Cuando llegue un caso nuevo, aparecerá aquí." },
  {
    id: "derivados",
    nombre: "Derivados",
    f: (c) => !!c.derivado,
    vacio: "Aquí aparecen los casos que una persona te derivó desde Quita, con su consentimiento y el motivo.",
  },
  {
    id: "pres",
    nombre: "Prescritas",
    f: (c) => c.posiblemente_prescritas > 0 && !c.interrupciones_r01b,
    vacio: "Aquí aparecen los casos con una deuda posiblemente prescrita, lista para alegar la prescripción.",
  },
  { id: "interr", nombre: "Revisión", f: (c) => c.interrupciones_r01b > 0, vacio: "Aquí aparecen los casos donde el deudor pudo interrumpir el plazo de prescripción." },
  { id: "pronto", nombre: "Prescriben pronto", f: pronto, vacio: "Aquí aparecen los casos con una deuda que prescribe en los próximos 60 días." },
  { id: "ileg", nombre: "Cobros ilegales", f: (c) => c.cobros_ilegales > 0, vacio: "Aquí aparecen los casos con gastos de cobranza sobre el tope o cobranza abusiva." },
  { id: "tmc", nombre: "Tasa máxima", f: (c) => c.intereses_sobre_tmc > 0, vacio: "Aquí aparecen los casos con intereses sobre la tasa máxima convencional." },
  {
    id: "negociando",
    nombre: "Negociando",
    f: (c) => c.estado === "negociando" || c.estado === "acordado",
    vacio: "Aquí aparecen los casos con una oferta en revisión o un acuerdo registrado.",
  },
  { id: "pagado", nombre: "Cerrados", f: (c) => c.estado === "pagado", vacio: "Aquí aparecen los casos con el pago confirmado por Payku." },
];

/** Bandeja del estudio: carga los casos y permite generar los 99 de prueba. */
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

  const simulados = (casos ?? []).filter((c) => c.simulado).length;
  return { casos, error, generando, generar, haySimulados: simulados > 0, simulados };
}

/** Nombre sin el sufijo "(simulado)" que pone la API: la marca "de prueba" va aparte. */
export const nombreCaso = (c: ResumenCaso) => (c.nombre ?? c.caso_id).replace(/\s*\(simulado\)\s*$/i, "");

function tonoCaso(c: ResumenCaso): Tono {
  if (c.estado === "pagado") return "defendida";
  if (c.interrupciones_r01b) return "alerta";
  if (c.posiblemente_prescritas) return "prescrita";
  if (c.cobros_ilegales || c.intereses_sobre_tmc) return "ilegal";
  return "neutro";
}

function plazo(c: ResumenCaso): string | null {
  const p = c.plazos_por_vencer[0];
  if (c.interrupciones_r01b) return "posible interrupción del plazo";
  if (c.posiblemente_prescritas) return "plazo cumplido";
  if (p) return `prescribe en ${plural(p.dias_restantes, "día", "días")}`;
  return null;
}

function Hallazgos({ c }: { c: ResumenCaso }) {
  const items: [Tono, string][] = [];
  if (c.derivado) items.push(["defendida", c.motivos_derivacion?.length ? `derivado: ${motivoDerivacion(c.motivos_derivacion[0]).toLowerCase()}` : "derivado a un abogado"]);
  if (c.posiblemente_prescritas) items.push(["prescrita", plural(c.posiblemente_prescritas, "posiblemente prescrita", "posiblemente prescritas")]);
  if (c.interrupciones_r01b) items.push(["alerta", "revisión del plazo"]);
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

const COLUMNAS = "md:grid-cols-[minmax(0,1.25fr)_minmax(0,1.4fr)_9.5rem_8.5rem_1rem]";
// Compacta (columna angosta del resumen): sin la columna de estado, que va bajo el monto.
const COLUMNAS_COMPACTA = "md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_8rem_1rem]";

export function FilaCaso({ c, compacta = false }: { c: ResumenCaso; compacta?: boolean }) {
  const [estado, tonoEstado] = ESTADO_CASO[c.estado];
  const p = plazo(c);
  const urgente = c.plazos_por_vencer.some((x) => x.dias_restantes <= 60);
  return (
    <li>
      <Link
        href={`/casos/${c.caso_id}`}
        transitionTypes={["nav-forward"]}
        className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-4 py-3.5 transition-colors duration-150 hover:bg-hover focus-visible:relative focus-visible:-outline-offset-2 sm:px-6 ${compacta ? COLUMNAS_COMPACTA : COLUMNAS}`}
      >
        <div className="flex min-w-0 items-center gap-3">
          <Avatar texto={nombreCaso(c)} tono={tonoCaso(c)} />
          <div className="min-w-0">
            <div className="truncate font-medium">
              {nombreCaso(c)}
              {c.simulado && <span className="font-normal text-tenue"> (prueba)</span>}
            </div>
            <div className="truncate text-sm text-suave">
              {plural(c.deudas, "deuda", "deudas")}
              {p && (
                <>
                  {", "}
                  <span className={urgente ? "font-medium text-alerta" : ""}>{p}</span>
                </>
              )}
            </div>
          </div>
        </div>
        <div className="col-span-2 row-start-2 pl-[52px] md:col-span-1 md:row-start-auto md:pl-0">
          <Hallazgos c={c} />
        </div>
        {!compacta && (
          <div className="hidden md:block">
            <Chip tono={tonoEstado}>{estado}</Chip>
          </div>
        )}
        <div className="col-start-2 row-start-1 text-right md:col-start-auto md:row-start-auto">
          <div className={`cifra font-semibold ${c.plata_defendida_clp ? "text-defendida" : "text-tenue"}`}>{clp(c.plata_defendida_clp)}</div>
          <div className={`text-[13px] text-suave ${compacta ? "" : "md:hidden"}`}>{estado}</div>
        </div>
        <IconoChevron className="hidden h-4 w-4 text-tenue md:block" />
      </Link>
    </li>
  );
}

export function ListaCasos({ casos, encabezado = true, compacta = false }: { casos: ResumenCaso[]; encabezado?: boolean; compacta?: boolean }) {
  return (
    <div>
      {encabezado && (
        <div aria-hidden="true" className={`hidden gap-x-4 border-b border-linea px-6 pb-2.5 text-xs font-medium text-tenue md:grid ${compacta ? COLUMNAS_COMPACTA : COLUMNAS}`}>
          <span>Cliente</span>
          <span>Hallazgos</span>
          {!compacta && <span>Estado</span>}
          <span className="text-right">Plata protegida</span>
          <span />
        </div>
      )}
      <ul className="divide-y divide-linea">
        {casos.map((c) => (
          <FilaCaso key={c.caso_id} c={c} compacta={compacta} />
        ))}
      </ul>
    </div>
  );
}
