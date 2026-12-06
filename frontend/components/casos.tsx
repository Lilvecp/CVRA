"use client";

/**
 * Bandeja del estudio: carga de casos (useBandeja), filtros y la lista densa de casos.
 *
 *   useBandeja()        { casos, error, generando, generar, haySimulados, simulados }
 *   FILTROS             filtros de /casos (id, nombre, f, vacio)
 *   <ListaCasos casos encabezado? compacta? />   tabla de filetes: cliente, hallazgos, estado y cobros de más
 *                                    (encabezado en rótulos mono; al pasar, filete azul a la izquierda)
 */
import { motion } from "motion/react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Punto } from "@/components/estudio/piezas";
import { IconoChevron } from "@/components/iconos";
import { useReducirMovimiento } from "@/components/landing/reducir";
import { SALIDA } from "@/components/movimiento";
import { Senal } from "@/components/ui";
import { api, clp, ESTADO_CASO, motivoDerivacion, type ResumenCaso, type Tono, cobrosDeMas } from "@/lib/api";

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

function plazo(c: ResumenCaso): string | null {
  const p = c.plazos_por_vencer[0];
  if (c.interrupciones_r01b) return "posible interrupción del plazo";
  if (c.posiblemente_prescritas) return "plazo cumplido";
  if (p) return `prescribe en ${plural(p.dias_restantes, "día", "días")}`;
  return null;
}

/** Hallazgos del caso: punto de estado y texto (el color va solo en el punto y el texto). */
function Hallazgos({ c }: { c: ResumenCaso }) {
  const items: [Tono, string][] = [];
  if (c.derivado) items.push(["defendida", c.motivos_derivacion?.length ? `derivado: ${motivoDerivacion(c.motivos_derivacion[0]).toLowerCase()}` : "derivado a un abogado"]);
  if (c.derivado) items.push(c.tomado ? ["defendida", "tomado por el estudio"] : ["alerta", "sin tomar"]);
  if (c.posiblemente_prescritas) items.push(["prescrita", plural(c.posiblemente_prescritas, "posiblemente prescrita", "posiblemente prescritas")]);
  if (c.interrupciones_r01b) items.push(["alerta", "revisión del plazo"]);
  if (c.cobros_ilegales) items.push(["ilegal", plural(c.cobros_ilegales, "cobro ilegal", "cobros ilegales")]);
  if (c.intereses_sobre_tmc) items.push(["alerta", "interés sobre la tasa máxima"]);
  if (!items.length) return <span className="text-sm text-tenue">Sin hallazgos</span>;
  return (
    // Senal no corta línea (whitespace-nowrap): aquí sí, para que un hallazgo largo no se monte sobre el estado.
    <div className="flex min-w-0 flex-wrap gap-x-4 gap-y-1 [&>span]:whitespace-normal">
      {items.map(([t, txt]) => (
        <Senal key={txt} tono={t}>
          {txt}
        </Senal>
      ))}
    </div>
  );
}

/** Estado del caso: punto y texto gris. Lo que está en curso (negociando) lleva el punto azul. */
function Estado({ c, className = "" }: { c: ResumenCaso; className?: string }) {
  const [estado, tono] = ESTADO_CASO[c.estado];
  return (
    <span className={`inline-flex items-center gap-2 text-sm text-suave ${className}`}>
      <Punto tono={c.estado === "negociando" ? "acento" : tono} />
      {estado}
    </span>
  );
}

/** Marca de caso de prueba: chip mono punteado, como el panel de la demo. */
function MarcaPrueba() {
  return <span className="flex-none rounded-[4px] border border-dashed border-tenue/40 px-1 py-px font-mono text-[10px] leading-none tracking-[0.06em] text-tenue uppercase">prueba</span>;
}

const COLUMNAS = "md:grid-cols-[minmax(0,1.2fr)_minmax(0,1.4fr)_10rem_8.5rem_1rem]";
// Compacta (columna angosta del resumen): sin la columna de estado, que va bajo el monto.
const COLUMNAS_COMPACTA = "md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_8.5rem_1rem]";

export function FilaCaso({ c, compacta = false, indice = 0 }: { c: ResumenCaso; compacta?: boolean; indice?: number }) {
  const reducir = useReducirMovimiento();
  const p = plazo(c);
  const urgente = c.plazos_por_vencer.some((x) => x.dias_restantes <= 60);
  const plata = cobrosDeMas(c);
  // Caso derivado desde la web: la API oculta montos y fechas en la bandeja (llegan en 0); se ven en la ficha.
  const oculto = !!c.derivado && c.deudas > 0 && c.plata_en_juego_clp === 0;
  return (
    <motion.li
      initial={reducir ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: SALIDA, delay: Math.min(indice, 12) * 0.03 }}
    >
      <Link
        href={`/casos/${c.caso_id}`}
        transitionTypes={["nav-forward"]}
        className={`group relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-4 py-3.5 transition-colors duration-150 before:absolute before:inset-y-0 before:left-0 before:w-[2px] before:origin-center before:scale-y-0 before:bg-acento before:transition-transform before:duration-200 hover:bg-hover hover:before:scale-y-100 focus-visible:-outline-offset-2 sm:px-6 ${compacta ? COLUMNAS_COMPACTA : COLUMNAS}`}
      >
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate font-medium transition-colors duration-150 group-hover:text-acento">{nombreCaso(c)}</span>
            {c.simulado && <MarcaPrueba />}
          </div>
          <div className="mt-0.5 truncate text-sm text-suave">
            <span className="num text-xs text-tenue">{c.caso_id}</span>
            <span className="text-tenue"> · </span>
            {plural(c.deudas, "deuda", "deudas")}
            {p && (
              <>
                {", "}
                <span className={urgente ? "font-medium text-alerta" : ""}>{p}</span>
              </>
            )}
          </div>
        </div>
        <div className="col-span-2 row-start-2 min-w-0 md:col-span-1 md:row-start-auto">
          <Hallazgos c={c} />
        </div>
        {!compacta && (
          <div className="hidden md:flex">
            <Estado c={c} />
          </div>
        )}
        <div className="col-start-2 row-start-1 text-right md:col-start-auto md:row-start-auto">
          {oculto ? (
            <div className="text-[13px] leading-[22px] text-tenue" title="Por privacidad, el monto se ve al abrir la ficha del caso">
              Monto oculto
            </div>
          ) : (
            <div className={`cifra text-[15px] font-medium tabular-nums ${plata ? "text-tinta" : "text-tenue"}`}>{plata ? clp(plata) : "—"}</div>
          )}
          <Estado c={c} className={`mt-0.5 justify-end text-[13px] ${compacta ? "" : "md:hidden"}`} />
        </div>
        <IconoChevron className="hidden h-4 w-4 text-tenue transition-[color,transform] duration-200 group-hover:translate-x-0.5 group-hover:text-acento md:block" />
      </Link>
    </motion.li>
  );
}

export function ListaCasos({ casos, encabezado = true, compacta = false }: { casos: ResumenCaso[]; encabezado?: boolean; compacta?: boolean }) {
  return (
    <div>
      {encabezado && (
        <div aria-hidden="true" className={`rotulo hidden gap-x-4 border-b border-linea bg-hover px-6 py-2.5 md:grid ${compacta ? COLUMNAS_COMPACTA : COLUMNAS}`}>
          <span>Cliente</span>
          <span>Hallazgos</span>
          {!compacta && <span>Estado</span>}
          <span className="text-right">Cobros de más</span>
          <span />
        </div>
      )}
      <ul className="divide-y divide-linea">
        {casos.map((c, i) => (
          <FilaCaso key={c.caso_id} c={c} compacta={compacta} indice={i} />
        ))}
      </ul>
    </div>
  );
}
