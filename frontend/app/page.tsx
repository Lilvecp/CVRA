"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Aviso, Cargando, Contador, Encabezado, TONO } from "@/components/ui";
import { api, clp, ESTADO_CASO, type ResumenCaso, type Tono } from "@/lib/api";

type Filtro = [string, string, (c: ResumenCaso) => boolean];

const pronto = (c: ResumenCaso) => c.plazos_por_vencer.some((p) => p.dias_restantes <= 60);

const FILTROS: Filtro[] = [
  ["todos", "Todos", () => true],
  ["pres", "Posiblemente prescritas", (c) => c.posiblemente_prescritas > 0 && !c.interrupciones_r01b],
  ["interr", "Revisión del abogado", (c) => c.interrupciones_r01b > 0],
  ["pronto", "Prescriben pronto", pronto],
  ["ileg", "Cobros ilegales", (c) => c.cobros_ilegales > 0],
  ["tmc", "Interés sobre tasa máxima", (c) => c.intereses_sobre_tmc > 0],
  ["negociando", "Negociando", (c) => c.estado === "negociando" || c.estado === "acordado"],
  ["pagado", "Cerrados", (c) => c.estado === "pagado"],
];

function Chip({ tono, children }: { tono: Tono; children: React.ReactNode }) {
  return <span className={`rounded-marca px-2 py-0.5 text-xs font-semibold ${TONO[tono].suave}`}>{children}</span>;
}

export default function Bandeja() {
  const [casos, setCasos] = useState<ResumenCaso[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filtro, setFiltro] = useState("todos");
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
      reales: c.filter((x) => !x.simulado).length,
      plata: sum((x) => x.plata_defendida_clp),
      pres: sum((x) => (x.interrupciones_r01b ? 0 : x.posiblemente_prescritas)),
      interr: sum((x) => x.interrupciones_r01b),
      casosInterr: c.filter((x) => x.interrupciones_r01b > 0).length,
      ileg: sum((x) => x.cobros_ilegales + x.intereses_sobre_tmc),
      casosIleg: c.filter((x) => x.cobros_ilegales || x.intereses_sobre_tmc).length,
      pronto: c.filter(pronto).length,
    };
  }, [casos]);

  const visibles = (casos ?? []).filter(FILTROS.find((f) => f[0] === filtro)![2]);
  const haySimulados = (casos ?? []).some((c) => c.simulado);

  return (
    <>
      <Encabezado />
      <main className="mx-auto grid max-w-7xl gap-6 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="titulo text-2xl">Bandeja del estudio</h1>
            <p className="max-w-3xl text-sm text-suave">
              Detecta en todos los casos qué deudas están posiblemente prescritas, cuáles tienen cobros ilegales y qué hay que
              revisar. No evalúa la capacidad de pago del deudor.
            </p>
          </div>
          <div className="flex gap-2">
            {!haySimulados && casos && (
              <button
                type="button"
                onClick={generarSinteticos}
                disabled={generando}
                className="rounded-marca border border-linea bg-panel px-4 py-2.5 text-sm font-semibold hover:border-acento disabled:opacity-60"
              >
                {generando ? "Generando…" : "Cargar 99 casos simulados"}
              </button>
            )}
            <Link href="/casos/cas_01" className="rounded-marca bg-acento px-4 py-2.5 text-sm font-semibold text-acentotexto">
              Abrir caso demo →
            </Link>
          </div>
        </div>

        {error && (
          <Aviso>
            {error}. ¿Está corriendo la API? (<span className="num">make api</span>)
          </Aviso>
        )}
        {!casos && !error && <Cargando texto="Cargando la bandeja…" />}

        {casos && (
          <>
            <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-marca border border-linea bg-panel p-4">
                <div className="text-xs font-semibold uppercase tracking-wider text-suave">Casos activos</div>
                <div className="num mt-1 text-3xl font-bold">{k.total}</div>
                <div className="text-xs text-suave">
                  {k.reales} real{k.reales === 1 ? "" : "es"} · {k.total - k.reales} simulados
                </div>
              </div>
              <div className="rounded-marca bg-defendidabg p-4 text-defendida">
                <div className="text-xs font-semibold uppercase tracking-wider">Plata defendida</div>
                <Contador valor={k.plata} className="mt-1 block text-3xl font-bold" />
                <div className="text-xs">Deudas posiblemente prescritas y cobros ilegales</div>
              </div>
              <div className="rounded-marca border border-linea bg-panel p-4">
                <div className="text-xs font-semibold uppercase tracking-wider text-suave">Deudas posiblemente prescritas</div>
                <div className="num mt-1 text-3xl font-bold text-prescrita">{k.pres}</div>
                <div className="text-xs text-suave">No se negocian: van a demanda. Otras {k.interr} en revisión por posible interrupción</div>
              </div>
              <div className="rounded-marca border border-linea bg-panel p-4">
                <div className="text-xs font-semibold uppercase tracking-wider text-suave">Cobros ilegales detectados</div>
                <div className="num mt-1 text-3xl font-bold text-ilegal">{k.ileg}</div>
                <div className="text-xs text-suave">
                  En {k.casosIleg} casos: gastos sobre el tope, cobranza abusiva o interés sobre la tasa máxima
                </div>
              </div>
            </section>

            <section className="grid gap-3 lg:grid-cols-3" aria-label="Para hoy">
              {(
                [
                  ["prescrita", k.pres, "deudas posiblemente prescritas sin reconocimiento", "Plazo cumplido y sin demanda notificada. Listas para que el abogado alegue la prescripción."],
                  ["alerta", k.casosInterr, "casos con posible interrupción", "El deudor escribió o pidió repactar después del vencimiento (R01b). Lo decide el abogado."],
                  ["neutro", k.pronto, "casos con deudas que cumplen el plazo en menos de 60 días", "Avisar al cliente que no reconozca ni repacte la deuda hasta que se cumpla el plazo."],
                ] as [Tono, number, string, string][]
              ).map(([tono, n, titulo, texto]) => (
                <div key={titulo} className="grid content-start gap-2 rounded-marca border border-linea bg-panel p-4" style={{ borderLeft: `5px solid var(--c-${tono})` }}>
                  <div className="flex items-baseline gap-2">
                    <span className={`num text-3xl font-bold ${TONO[tono].texto}`}>{n}</span>
                    <span className="titulo text-sm">{titulo}</span>
                  </div>
                  <p className="text-xs text-suave">{texto}</p>
                </div>
              ))}
            </section>

            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filtrar casos">
              <span className="text-xs font-semibold uppercase tracking-wider text-suave">Casos</span>
              {FILTROS.map(([id, nombre, f]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={filtro === id}
                  onClick={() => setFiltro(id)}
                  className={`rounded-marca border px-3 py-1.5 text-sm font-semibold ${
                    filtro === id ? "border-acento bg-acento text-acentotexto" : "border-linea bg-panel hover:border-acento"
                  }`}
                >
                  {nombre} <span className="num opacity-70">{casos.filter(f).length}</span>
                </button>
              ))}
            </div>

            <section className="overflow-x-auto rounded-marca border border-linea bg-panel">
              <table className="w-full min-w-[860px] text-sm">
                <thead className="border-b border-linea text-left text-xs uppercase tracking-wider text-suave">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Cliente</th>
                    <th className="px-4 py-3 font-semibold">Deudas</th>
                    <th className="px-4 py-3 font-semibold">Hallazgos</th>
                    <th className="px-4 py-3 font-semibold">Prescripción</th>
                    <th className="px-4 py-3 font-semibold">Estado</th>
                    <th className="px-4 py-3 text-right font-semibold">Plata defendida</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-linea">
                  {visibles.map((c) => {
                    const [txt, tono] = ESTADO_CASO[c.estado];
                    const plazo = c.plazos_por_vencer[0];
                    return (
                      <tr key={c.caso_id} className={`${c.simulado ? "" : "bg-defendidabg"} hover:bg-fondo`}>
                        <td className="px-4 py-3">
                          <Link href={`/casos/${c.caso_id}`} className="font-semibold hover:underline">
                            {c.nombre ?? c.caso_id}
                          </Link>
                          {!c.simulado && (
                            <span className="ml-2 rounded-marca bg-acento px-1.5 py-0.5 text-[10px] font-bold text-acentotexto">DEMO</span>
                          )}
                          <div className="num text-xs text-suave">{c.caso_id}</div>
                        </td>
                        <td className="num px-4 py-3">{c.deudas}</td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1">
                            {c.posiblemente_prescritas > 0 && (
                              <Chip tono="prescrita">
                                {c.posiblemente_prescritas} posiblemente prescrita{c.posiblemente_prescritas > 1 ? "s" : ""}
                              </Chip>
                            )}
                            {c.cobros_ilegales > 0 && (
                              <Chip tono="ilegal">
                                {c.cobros_ilegales} cobro{c.cobros_ilegales > 1 ? "s" : ""} ilegal{c.cobros_ilegales > 1 ? "es" : ""}
                              </Chip>
                            )}
                            {c.intereses_sobre_tmc > 0 && <Chip tono="alerta">interés sobre tasa máxima</Chip>}
                            {!c.posiblemente_prescritas && !c.cobros_ilegales && !c.intereses_sobre_tmc && (
                              <span className="text-xs text-suave">Sin hallazgos</span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          {c.interrupciones_r01b > 0 ? (
                            <span className="font-semibold text-alerta">Posible interrupción</span>
                          ) : c.posiblemente_prescritas > 0 ? (
                            <span className="font-semibold text-prescrita">Plazo cumplido</span>
                          ) : plazo ? (
                            <span className={plazo.dias_restantes <= 60 ? "font-semibold" : "text-suave"}>
                              Cumple en <span className="num">{plazo.dias_restantes}</span> días
                            </span>
                          ) : (
                            <span className="text-suave">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center gap-1.5 text-sm font-medium">
                            <span className={`h-2 w-2 rounded-full ${TONO[tono].punto}`} />
                            {txt}
                          </span>
                        </td>
                        <td className="num px-4 py-3 text-right font-bold text-defendida">{clp(c.plata_defendida_clp)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
            {haySimulados && (
              <p className="text-xs text-suave">
                Los casos marcados como simulados son casos sintéticos generados por la API para mostrar la vista del estudio. No son
                clientes reales.
              </p>
            )}
          </>
        )}
      </main>
    </>
  );
}
