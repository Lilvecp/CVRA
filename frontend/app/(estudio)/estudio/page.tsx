"use client";

import Link from "next/link";
import { useMemo } from "react";
import { FILTROS, ListaCasos, plural, pronto, useBandeja, type IdFiltro } from "@/components/casos";
import { BandaMetricas } from "@/components/estudio/metricas";
import { PanelPrueba } from "@/components/estudio/panel-prueba";
import { IconoChevron, IconoFlechaDerecha } from "@/components/iconos";
import { Transicion } from "@/components/movimiento";
import { Boton, Cifra, Esqueleto, Pagina, PantallaError, Tarjeta, TituloSeccion, TONO } from "@/components/ui";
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

  return (
    <Transicion>
      <Pagina>
        <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
          <div className="grid gap-1">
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
          <Boton href="/casos/cas_01" direccion="adelante">
            Abrir el caso de ejemplo
            <IconoFlechaDerecha className="h-4 w-4" />
          </Boton>
        </header>

        <BandaMetricas
          etiqueta="Resumen del estudio"
          metricas={[
            {
              etiqueta: "Plata protegida",
              valor: casos ? <Cifra valor={k.plata} /> : <Esqueleto className="h-[34px] w-52" />,
              detalle: casos ? `en cobros de más, de ${clp(k.enJuego)} que les cobran. Aparte, ${clp(k.prescrito)} posiblemente prescrito` : " ",
              clase: "text-defendida",
            },
            {
              etiqueta: "Prescriben en 60 días",
              valor: casos ? <Cifra valor={k.pronto} formato="entero" /> : <Esqueleto className="h-[34px] w-16" />,
              detalle: "casos con el plazo por cumplirse",
            },
            {
              etiqueta: "Cobros ilegales",
              valor: casos ? <Cifra valor={k.ileg} formato="entero" /> : <Esqueleto className="h-[34px] w-16" />,
              detalle: casos ? `detectados en ${plural(k.casosIleg, "caso", "casos")}` : " ",
            },
          ]}
        />

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="grid gap-4 lg:sticky lg:top-24 lg:order-2">
            <Tarjeta className="overflow-hidden" aria-labelledby="titulo-atender">
              <div className="px-5 pt-5 pb-3">
                <TituloSeccion id="titulo-atender">Para atender</TituloSeccion>
                <p className="mt-0.5 text-sm text-suave">Casos por tipo de trabajo pendiente</p>
              </div>
              <ul className="divide-y divide-linea border-t border-linea">
                {colas.map((c) => (
                  <li key={c.id}>
                    <Link
                      href={`/casos?filtro=${c.id}`}
                      transitionTypes={["nav-forward"]}
                      className="grid grid-cols-[2.75rem_minmax(0,1fr)_auto] items-center gap-3 px-5 py-3.5 transition-colors duration-150 hover:bg-hover focus-visible:relative focus-visible:-outline-offset-2"
                    >
                      {casos ? (
                        <span className={`font-display cifra text-[24px] leading-none font-extrabold tracking-[-0.03em] ${c.n ? TONO[c.tono].texto : "text-tenue"}`}>{c.n}</span>
                      ) : (
                        <Esqueleto className="h-6 w-9" />
                      )}
                      <span className="min-w-0">
                        <span className="block font-medium">{c.titulo}</span>
                        <span className="block text-sm text-suave">{c.detalle}</span>
                      </span>
                      <IconoChevron className="h-4 w-4 text-tenue" />
                    </Link>
                  </li>
                ))}
              </ul>
            </Tarjeta>
            {casos && <PanelPrueba haySimulados={haySimulados} simulados={simulados} generando={generando} generar={generar} />}
          </div>

          <Tarjeta className="overflow-hidden" aria-labelledby="titulo-recientes">
            <div className="px-4 pt-5 pb-3 sm:px-6">
              <TituloSeccion
                id="titulo-recientes"
                accion={
                  <Link href="/casos" transitionTypes={["nav-forward"]} className="rounded-full text-sm font-medium text-acento hover:underline">
                    Ver todos los casos
                  </Link>
                }
              >
                Casos recientes
              </TituloSeccion>
            </div>
            {casos ? (
              recientes.length ? (
                <ListaCasos casos={recientes} compacta />
              ) : (
                <p className="border-t border-linea px-6 py-10 text-sm text-suave">La bandeja está vacía. Genera casos de prueba para ver cómo se ordena.</p>
              )
            ) : (
              <div className="grid gap-2 border-t border-linea p-4 sm:px-6" role="status" aria-label="Cargando casos">
                {[0, 1, 2, 3, 4].map((i) => (
                  <Esqueleto key={i} className="h-14" />
                ))}
              </div>
            )}
          </Tarjeta>
        </div>
      </Pagina>
    </Transicion>
  );
}
