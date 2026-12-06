"use client";

import Link from "next/link";
import { useMemo } from "react";
import { ListaCasos, plural, pronto, useBandeja, type IdFiltro } from "@/components/casos";
import { IconoCaso, IconoChevron, IconoLista, IconoMas } from "@/components/iconos";
import { AccionRedonda, Contador, Esqueleto, Girando, Pagina, PantallaError, Tarjeta, TituloSeccion, TONO } from "@/components/ui";
import { clp, type ResumenCaso, type Tono } from "@/lib/api";

export default function Inicio() {
  const { casos, error, generando, generar, haySimulados } = useBandeja();

  const k = useMemo(() => {
    const c = casos ?? [];
    const sum = (f: (x: ResumenCaso) => number) => c.reduce((s, x) => s + f(x), 0);
    return {
      total: c.length,
      plata: sum((x) => x.plata_defendida_clp),
      enJuego: sum((x) => x.plata_en_juego_clp),
      pres: sum((x) => (x.interrupciones_r01b ? 0 : x.posiblemente_prescritas)),
      interr: c.filter((x) => x.interrupciones_r01b > 0).length,
      ileg: sum((x) => x.cobros_ilegales + x.intereses_sobre_tmc),
      casosIleg: c.filter((x) => x.cobros_ilegales || x.intereses_sobre_tmc).length,
      pronto: c.filter(pronto).length,
    };
  }, [casos]);

  if (error && !casos) return <PantallaError mensaje={error} />;

  const pendientes: { id: IdFiltro; n: number; tono: Tono; titulo: string; detalle: string }[] = [
    { id: "pres", n: k.pres, tono: "prescrita", titulo: "Deudas posiblemente prescritas", detalle: "Listas para alegar la prescripción" },
    { id: "ileg", n: k.ileg, tono: "ilegal", titulo: "Cobros ilegales", detalle: `En ${plural(k.casosIleg, "caso", "casos")}` },
    { id: "interr", n: k.interr, tono: "alerta", titulo: "Casos para revisar", detalle: "El deudor pudo interrumpir el plazo" },
    { id: "pronto", n: k.pronto, tono: "neutro", titulo: "Prescriben en 60 días", detalle: "Avisar al cliente que no repacte" },
  ];
  const recientes = (casos ?? []).filter((c) => !c.simulado).concat((casos ?? []).filter((c) => c.simulado)).slice(0, 6);

  return (
    <Pagina>
      <section className="grid justify-items-center gap-6 pt-4 text-center sm:pt-8">
        <div className="grid justify-items-center gap-1">
          <p className="text-[15px] text-suave">{casos ? `Plata defendida · ${plural(k.total, "caso", "casos")}` : "Plata defendida"}</p>
          {casos ? (
            <Contador valor={k.plata} className="text-[44px] leading-none font-semibold sm:text-[64px]" />
          ) : (
            <Esqueleto className="h-12 w-72 sm:h-16 sm:w-96" />
          )}
          {casos && k.enJuego > 0 && (
            <p className="mt-2 text-sm text-suave">
              de <span className="cifra font-medium text-texto">{clp(k.enJuego)}</span> que les cobran
            </p>
          )}
        </div>
        <div className="flex flex-wrap justify-center gap-2 sm:gap-4">
          <AccionRedonda principal href="/casos/cas_01" icono={<IconoCaso />} etiqueta="Caso demo" />
          <AccionRedonda href="/casos" icono={<IconoLista />} etiqueta="Ver casos" />
          {casos && !haySimulados && (
            <AccionRedonda onClick={generar} disabled={generando} icono={generando ? <Girando className="h-5 w-5" /> : <IconoMas />} etiqueta={generando ? "Generando…" : "99 simulados"} />
          )}
        </div>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Tarjeta className="overflow-hidden" aria-labelledby="titulo-recientes">
          <div className="px-4 pt-5 pb-2 sm:px-6">
            <TituloSeccion
              id="titulo-recientes"
              accion={
                <Link href="/casos" className="rounded-full text-sm font-medium text-suave hover:text-texto">
                  Ver todos
                </Link>
              }
            >
              Casos
            </TituloSeccion>
          </div>
          {casos ? (
            <ListaCasos casos={recientes} />
          ) : (
            <div className="grid gap-2 p-4 sm:px-6">
              {[0, 1, 2, 3].map((i) => (
                <Esqueleto key={i} className="h-14" />
              ))}
            </div>
          )}
        </Tarjeta>

        <Tarjeta className="overflow-hidden" aria-labelledby="titulo-pendientes">
          <div className="px-5 pt-5 pb-2">
            <TituloSeccion id="titulo-pendientes">Para atender</TituloSeccion>
          </div>
          <ul className="divide-y divide-linea">
            {pendientes.map((p) => (
              <li key={p.id}>
                <Link href={`/casos?filtro=${p.id}`} className="flex items-center gap-4 px-5 py-4 transition-colors duration-150 hover:bg-hover">
                  <span className={`cifra w-12 flex-none text-[26px] leading-none font-semibold ${TONO[p.tono].texto}`}>{casos ? p.n : "–"}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{p.titulo}</span>
                    <span className="block text-sm text-suave">{p.detalle}</span>
                  </span>
                  <IconoChevron className="h-4 w-4 flex-none text-tenue" />
                </Link>
              </li>
            ))}
          </ul>
        </Tarjeta>
      </div>
      {haySimulados && <p className="text-center text-sm text-tenue">99 de los casos son simulados: los genera la API para mostrar la vista del estudio.</p>}
    </Pagina>
  );
}
