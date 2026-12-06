"use client";

import Link from "next/link";
import { useMemo } from "react";
import { FILTROS, ListaCasos, plural, pronto, useBandeja, type IdFiltro } from "@/components/casos";
import { BandaMetricas } from "@/components/estudio/metricas";
import { PanelPrueba } from "@/components/estudio/panel-prueba";
import { CabeceraPanel, Entra, Kicker, Punto } from "@/components/estudio/piezas";
import { IconoChevron, IconoFlechaDerecha } from "@/components/iconos";
import { Transicion } from "@/components/movimiento";
import { Boton, Cifra, Esqueleto, Pagina, PantallaError, Tarjeta } from "@/components/ui";
import { clp, type ResumenCaso, type Tono, cobrosDeMas, prescritoDe } from "@/lib/api";

export default function Estudio() {
  const { casos, error, generando, generar, haySimulados, simulados } = useBandeja();

  const k = useMemo(() => {
    const c = casos ?? [];
    const sum = (f: (x: ResumenCaso) => number) => c.reduce((s, x) => s + f(x), 0);
    return {
      total: c.length,
      plata: sum(cobrosDeMas),
      prescrito: sum(prescritoDe),
      enJuego: sum((x) => x.plata_en_juego_clp),
      deudasPres: sum((x) => (x.interrupciones_r01b ? 0 : x.posiblemente_prescritas)),
      ileg: sum((x) => x.cobros_ilegales + x.intereses_sobre_tmc),
      casosIleg: c.filter((x) => x.cobros_ilegales || x.intereses_sobre_tmc).length,
      pronto: c.filter(pronto).length,
    };
  }, [casos]);

  if (error && !casos) return <PantallaError mensaje={error} />;

  // Cada cola cuenta casos: el número coincide con lo que muestra el filtro al hacer clic.
  const contar = (id: IdFiltro) => (casos ?? []).filter(FILTROS.find((f) => f.id === id)!.f).length;
  const colas: { id: IdFiltro; n: number; tono: Tono; titulo: string; detalle: string }[] = [
    { id: "derivados", n: contar("derivados"), tono: "defendida", titulo: "Derivados desde Quita", detalle: "Personas que aceptaron que las derivaran" },
    { id: "pronto", n: contar("pronto"), tono: "alerta", titulo: "Prescriben en 60 días", detalle: "Avisar al cliente que no repacte" },
    { id: "pres", n: contar("pres"), tono: "prescrita", titulo: "Posiblemente prescritas", detalle: casos ? `${plural(k.deudasPres, "deuda lista", "deudas listas")} para alegar la prescripción` : "Deudas listas para alegar la prescripción" },
    { id: "interr", n: contar("interr"), tono: "alerta", titulo: "Revisión del plazo", detalle: "El deudor pudo interrumpir la prescripción" },
    { id: "ileg", n: contar("ileg"), tono: "ilegal", titulo: "Cobros ilegales", detalle: "Gastos sobre el tope o cobranza abusiva" },
  ];
  // Los derivados primero, después los reales y al final los de prueba.
  const peso = (c: ResumenCaso) => (c.derivado ? 0 : c.simulado ? 2 : 1);
  const recientes = [...(casos ?? [])].sort((a, b) => peso(a) - peso(b)).slice(0, 8);
  const porcentaje = (n: number) => `${k.total ? Math.round((n / k.total) * 100) : 0}%`;
  const cargando = (ancho: string) => <Esqueleto className={`h-[40px] ${ancho}`} />;

  return (
    <Transicion>
      <Pagina>
        <Entra as="header" className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
          <div className="grid gap-3">
            <Kicker>Estudio · Bandeja de casos</Kicker>
            <div className="grid gap-1.5">
              <h1 className="titular">Casos del estudio</h1>
              <p className="text-suave">
                {casos ? (
                  <>
                    {plural(k.total, "caso", "casos")} en la bandeja
                    {haySimulados ? `, ${simulados} de prueba` : ""}.
                  </>
                ) : (
                  "Cargando la bandeja…"
                )}
              </p>
            </div>
          </div>
          <Boton href="/casos/cas_01" direccion="adelante">
            Abrir el caso de ejemplo
            <IconoFlechaDerecha className="h-4 w-4" />
          </Boton>
        </Entra>

        <BandaMetricas
          etiqueta="Resumen del estudio"
          meta={casos ? plural(k.total, "caso", "casos") : undefined}
          metricas={[
            {
              etiqueta: "Cobros de más",
              destacada: true,
              valor: casos ? <Cifra valor={k.plata} /> : cargando("w-56"),
              detalle: "Plata protegida: lo que la ley no permite cobrar.",
              filas: casos
                ? [
                    ["Les cobran", clp(k.enJuego)],
                    ["Posiblemente prescrito", clp(k.prescrito)],
                  ]
                : undefined,
            },
            {
              etiqueta: "Prescriben en 60 días",
              punto: "alerta",
              valor: casos ? <Cifra valor={k.pronto} formato="entero" /> : cargando("w-16"),
              detalle: "Casos con el plazo por cumplirse.",
              filas: casos ? [["De la bandeja", porcentaje(k.pronto)]] : undefined,
            },
            {
              etiqueta: "Cobros ilegales",
              punto: "ilegal",
              valor: casos ? <Cifra valor={k.ileg} formato="entero" /> : cargando("w-16"),
              detalle: "Gastos sobre el tope, cobranza abusiva o interés sobre la tasa máxima.",
              filas: casos
                ? [
                    ["Casos afectados", k.casosIleg.toLocaleString("es-CL")],
                    ["De la bandeja", porcentaje(k.casosIleg)],
                  ]
                : undefined,
            },
          ]}
        />

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="grid gap-4 lg:sticky lg:top-24 lg:order-2">
            <Entra retraso={0.08}>
              <Tarjeta className="overflow-hidden" aria-labelledby="titulo-atender">
                <CabeceraPanel id="titulo-atender" titulo="Para atender" meta="Por tipo de trabajo" />
                <ul className="divide-y divide-linea">
                  {colas.map((c) => (
                    <li key={c.id}>
                      <Link
                        href={`/casos?filtro=${c.id}`}
                        transitionTypes={["nav-forward"]}
                        className="group relative grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 px-5 py-3.5 transition-colors duration-150 before:absolute before:inset-y-0 before:left-0 before:w-[2px] before:scale-y-0 before:bg-acento before:transition-transform before:duration-200 hover:bg-hover hover:before:scale-y-100 focus-visible:-outline-offset-2 sm:px-6"
                      >
                        <span className="min-w-0">
                          <span className="flex items-center gap-2 font-medium transition-colors duration-150 group-hover:text-acento">
                            <Punto tono={c.tono} />
                            {c.titulo}
                          </span>
                          <span className="mt-0.5 block pl-3.5 text-sm leading-snug text-suave">{c.detalle}</span>
                        </span>
                        {casos ? (
                          <span className={`text-[26px] leading-none font-medium tracking-[-0.04em] tabular-nums ${c.n ? "text-tinta" : "text-tenue/70"}`}>{c.n}</span>
                        ) : (
                          <Esqueleto className="h-6 w-9" />
                        )}
                        <IconoChevron className="h-4 w-4 text-tenue transition-[color,transform] duration-200 group-hover:translate-x-0.5 group-hover:text-acento" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </Tarjeta>
            </Entra>
            {casos && (
              <Entra retraso={0.14}>
                <PanelPrueba haySimulados={haySimulados} simulados={simulados} generando={generando} generar={generar} />
              </Entra>
            )}
          </div>

          <Entra retraso={0.04}>
            <Tarjeta className="overflow-hidden" aria-labelledby="titulo-recientes">
              <CabeceraPanel
                id="titulo-recientes"
                titulo="Casos recientes"
                accion={
                  <Link
                    href="/casos"
                    transitionTypes={["nav-forward"]}
                    className="group inline-flex items-center gap-1 rounded-full text-sm font-medium text-acento hover:underline"
                  >
                    Ver todos los casos
                    <IconoFlechaDerecha className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                  </Link>
                }
              />
              {casos ? (
                recientes.length ? (
                  <ListaCasos casos={recientes} compacta />
                ) : (
                  <p className="px-6 py-10 text-sm text-suave">La bandeja está vacía. Genera casos de prueba para ver cómo se ordena.</p>
                )
              ) : (
                <div className="grid gap-2 p-4 sm:px-6" role="status" aria-label="Cargando casos">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <Esqueleto key={i} className="h-14" />
                  ))}
                </div>
              )}
            </Tarjeta>
          </Entra>
        </div>
      </Pagina>
    </Transicion>
  );
}
