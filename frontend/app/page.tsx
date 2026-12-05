"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pestanas } from "@/components/movimiento";
import { Boton, Chip, Contador, Encabezado, Esqueleto, Estado, Girando, Pagina, PantallaError, TONO } from "@/components/ui";
import { api, clp, ESTADO_CASO, type ResumenCaso, type Tono } from "@/lib/api";

type IdFiltro = "todos" | "pres" | "interr" | "pronto" | "ileg" | "tmc" | "negociando" | "pagado";

const pronto = (c: ResumenCaso) => c.plazos_por_vencer.some((p) => p.dias_restantes <= 60);

const FILTROS: { id: IdFiltro; nombre: string; f: (c: ResumenCaso) => boolean }[] = [
  { id: "todos", nombre: "Todos", f: () => true },
  { id: "pres", nombre: "Posiblemente prescritas", f: (c) => c.posiblemente_prescritas > 0 && !c.interrupciones_r01b },
  { id: "interr", nombre: "Revisión del abogado", f: (c) => c.interrupciones_r01b > 0 },
  { id: "pronto", nombre: "Prescriben pronto", f: pronto },
  { id: "ileg", nombre: "Cobros ilegales", f: (c) => c.cobros_ilegales > 0 },
  { id: "tmc", nombre: "Interés sobre tasa máxima", f: (c) => c.intereses_sobre_tmc > 0 },
  { id: "negociando", nombre: "Negociando", f: (c) => c.estado === "negociando" || c.estado === "acordado" },
  { id: "pagado", nombre: "Cerrados", f: (c) => c.estado === "pagado" },
];

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

function Hallazgos({ c }: { c: ResumenCaso }) {
  if (!c.posiblemente_prescritas && !c.cobros_ilegales && !c.intereses_sobre_tmc)
    return <span className="text-sm text-suave">Sin hallazgos</span>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {c.posiblemente_prescritas > 0 && <Chip tono="prescrita">{plural(c.posiblemente_prescritas, "posiblemente prescrita", "posiblemente prescritas")}</Chip>}
      {c.cobros_ilegales > 0 && <Chip tono="ilegal">{plural(c.cobros_ilegales, "cobro ilegal", "cobros ilegales")}</Chip>}
      {c.intereses_sobre_tmc > 0 && <Chip tono="alerta">interés sobre tasa máxima</Chip>}
    </div>
  );
}

function Plazo({ c }: { c: ResumenCaso }) {
  const plazo = c.plazos_por_vencer[0];
  if (c.interrupciones_r01b > 0) return <span className="font-medium text-alerta">Posible interrupción</span>;
  if (c.posiblemente_prescritas > 0) return <span className="font-medium text-prescrita">Plazo cumplido</span>;
  if (plazo)
    return (
      <span className={plazo.dias_restantes <= 60 ? "font-medium" : "text-suave"}>
        Cumple en <span className="cifra">{plazo.dias_restantes}</span> días
      </span>
    );
  return <span className="text-suave">—</span>;
}

export default function Bandeja() {
  const [casos, setCasos] = useState<ResumenCaso[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<IdFiltro>("todos");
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

  async function generarSinteticos() {
    setGenerando(true);
    try {
      await api("/demo/sinteticos?n=99", { method: "POST" });
      await cargar();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setGenerando(false);
    }
  }

  const k = useMemo(() => {
    const c = casos ?? [];
    const sum = (f: (x: ResumenCaso) => number) => c.reduce((s, x) => s + f(x), 0);
    return {
      total: c.length,
      plata: sum((x) => x.plata_defendida_clp),
      pres: sum((x) => (x.interrupciones_r01b ? 0 : x.posiblemente_prescritas)),
      interr: c.filter((x) => x.interrupciones_r01b > 0).length,
      ileg: sum((x) => x.cobros_ilegales + x.intereses_sobre_tmc),
      casosIleg: c.filter((x) => x.cobros_ilegales || x.intereses_sobre_tmc).length,
      pronto: c.filter(pronto).length,
    };
  }, [casos]);

  if (error && !casos) return <PantallaError mensaje={error} />;

  const activo = FILTROS.find((f) => f.id === filtro)!;
  const visibles = (casos ?? []).filter(activo.f);
  const haySimulados = (casos ?? []).some((c) => c.simulado);

  const atajos: { id: IdFiltro; n: number; tono: Tono; titulo: string; detalle: string }[] = [
    { id: "pres", n: k.pres, tono: "prescrita", titulo: "Deudas posiblemente prescritas", detalle: "Listas para alegar la prescripción" },
    { id: "interr", n: k.interr, tono: "alerta", titulo: "Casos para revisar", detalle: "El deudor pudo interrumpir el plazo" },
    { id: "pronto", n: k.pronto, tono: "neutro", titulo: "Prescriben en 60 días", detalle: "Avisar al cliente que no repacte" },
    { id: "ileg", n: k.ileg, tono: "ilegal", titulo: "Cobros ilegales", detalle: `En ${plural(k.casosIleg, "caso", "casos")}` },
  ];

  return (
    <>
      <Encabezado />
      <Pagina>
        <section className="grid gap-6">
          <div>
            <p className="text-sm text-suave">{casos ? `Plata defendida en ${plural(k.total, "caso", "casos")}` : "Plata defendida"}</p>
            {casos ? (
              <Contador valor={k.plata} className="mt-1 block text-5xl font-semibold sm:text-7xl" />
            ) : (
              <Esqueleto className="mt-2 h-14 w-80 max-w-full sm:h-[72px]" />
            )}
            <p className="mt-3 max-w-xl text-suave">
              Lo que tus clientes no van a pagar: deudas posiblemente prescritas y cobros que la ley no permite.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Boton href="/casos/cas_01">Abrir caso demo</Boton>
            {casos && !haySimulados && (
              <Boton variante="secundario" onClick={generarSinteticos} disabled={generando}>
                {generando && <Girando />}
                {generando ? "Generando casos…" : "Cargar 99 casos simulados"}
              </Boton>
            )}
          </div>
        </section>

        <section aria-label="Pendientes del estudio" className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl bg-linea lg:grid-cols-4">
          {atajos.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => setFiltro(a.id)}
              aria-label={`${a.n} ${a.titulo}. Filtrar la lista`}
              className="grid content-start gap-1 bg-panel p-5 text-left transition-colors duration-150 hover:bg-fondo focus-visible:relative focus-visible:z-10"
            >
              {casos ? (
                <span className={`cifra text-3xl font-semibold sm:text-4xl ${TONO[a.tono].texto}`}>{a.n}</span>
              ) : (
                <Esqueleto className="h-9 w-14" />
              )}
              <span className="font-medium">{a.titulo}</span>
              <span className="text-sm text-suave">{a.detalle}</span>
            </button>
          ))}
        </section>

        <section className="grid gap-4" aria-labelledby="titulo-casos">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="titulo-casos" className="text-xl font-semibold tracking-tight">
              Casos
            </h2>
            {error && <span className="text-sm text-ilegal">{error}</span>}
          </div>
          <Pestanas
            etiqueta="Filtrar casos"
            grupo="filtro-bandeja"
            valor={filtro}
            onCambio={setFiltro}
            opciones={FILTROS.map((f) => ({ id: f.id, nombre: f.nombre, n: casos ? casos.filter(f.f).length : undefined }))}
          />

          {!casos ? (
            <div className="grid gap-2">
              {[0, 1, 2, 3].map((i) => (
                <Esqueleto key={i} className="h-16" />
              ))}
            </div>
          ) : visibles.length === 0 ? (
            <div className="grid justify-items-start gap-3 rounded-3xl bg-panel p-8">
              <p className="font-medium">Ningún caso en «{activo.nombre}».</p>
              <Boton variante="secundario" onClick={() => setFiltro("todos")}>
                Ver todos los casos
              </Boton>
            </div>
          ) : (
            <div className="overflow-hidden rounded-3xl bg-panel">
              {/* Escritorio */}
              <table className="hidden w-full text-sm md:table">
                <thead className="text-left text-suave">
                  <tr className="border-b border-linea">
                    <th className="px-6 py-3 font-medium">Cliente</th>
                    <th className="px-3 py-3 font-medium">Hallazgos</th>
                    <th className="px-3 py-3 font-medium">Prescripción</th>
                    <th className="px-3 py-3 font-medium">Estado</th>
                    <th className="px-6 py-3 text-right font-medium">Plata defendida</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-linea">
                  {visibles.map((c) => {
                    const [txt, tono] = ESTADO_CASO[c.estado];
                    return (
                      <tr key={c.caso_id} className="transition-colors duration-150 hover:bg-fondo">
                        <td className="px-6 py-4">
                          <Link href={`/casos/${c.caso_id}`} className="rounded font-medium hover:underline">
                            {c.nombre ?? c.caso_id}
                          </Link>
                          <div className="text-xs text-suave">{plural(c.deudas, "deuda", "deudas")}</div>
                        </td>
                        <td className="px-3 py-4">
                          <Hallazgos c={c} />
                        </td>
                        <td className="px-3 py-4">
                          <Plazo c={c} />
                        </td>
                        <td className="px-3 py-4">
                          <Estado tono={tono}>{txt}</Estado>
                        </td>
                        <td className={`cifra px-6 py-4 text-right text-base font-semibold ${c.plata_defendida_clp ? "text-defendida" : "text-suave"}`}>{clp(c.plata_defendida_clp)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {/* Móvil */}
              <ul className="divide-y divide-linea md:hidden">
                {visibles.map((c) => {
                  const [txt, tono] = ESTADO_CASO[c.estado];
                  return (
                    <li key={c.caso_id}>
                      <Link href={`/casos/${c.caso_id}`} className="grid gap-2 p-4 active:bg-fondo">
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="font-medium">{c.nombre ?? c.caso_id}</span>
                          <span className={`cifra font-semibold ${c.plata_defendida_clp ? "text-defendida" : "text-suave"}`}>{clp(c.plata_defendida_clp)}</span>
                        </div>
                        <Hallazgos c={c} />
                        <div className="flex flex-wrap justify-between gap-2 text-sm">
                          <Estado tono={tono}>{txt}</Estado>
                          <Plazo c={c} />
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          {haySimulados && <p className="text-sm text-suave">Los casos marcados «(simulado)» los genera la API para mostrar la vista del estudio. No son clientes reales.</p>}
        </section>
      </Pagina>
    </>
  );
}
