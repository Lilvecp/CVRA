"use client";

/**
 * Ficha técnica de métricas (lenguaje de la portada, referencia wafer.ai): un panel blanco con filete,
 * un rótulo mono pegado a la esquina y las cifras en celdas separadas por filetes. Cada celda lleva su
 * número de orden y su etiqueta en mono, la cifra en Onest 500 tabular, el detalle y, si hay, filas
 * de dato (clave mono, valor tabular). Una sola celda destacada por pantalla: lavado acentosuave, una
 * grilla fina azul y la cifra en azul Quita. El color de estado va solo en el punto de la etiqueta.
 * Hasta md, la celda destacada va arriba a lo ancho y las otras dos lado a lado.
 *
 *   <BandaMetricas etiqueta rotulo? meta? metricas={[{ etiqueta, valor, detalle?, filas?, destacada?, punto? }]} />
 */
import { Entra, Punto, ROTULO, type TonoPunto } from "@/components/estudio/piezas";

export type Metrica = {
  etiqueta: string;
  valor: React.ReactNode;
  detalle?: React.ReactNode;
  /** Filas de dato bajo la cifra: [clave, valor]. */
  filas?: [string, React.ReactNode][];
  /** La celda protagonista de la pantalla (lavado azul). Una por pantalla. */
  destacada?: boolean;
  /** Punto de estado junto a la etiqueta. */
  punto?: TonoPunto;
};

/**
 * Hasta md, la destacada (o la primera) va arriba a lo ancho y las otras dos lado a lado; desde md, tres
 * columnas en su orden. Los filetes se ponen según dónde cae cada celda.
 */
function posicion(i: number, principal: number): string {
  const resto = [0, 1, 2].filter((x) => x !== principal);
  // La primera fila deja aire arriba para los rótulos de las esquinas; la segunda (solo hasta md), no.
  const angosta = i === principal ? "order-first col-span-2 pt-12" : `border-t border-linea pt-6 ${resto.indexOf(i) === 1 ? "border-l" : ""}`;
  return `${angosta} border-linea md:order-none md:col-span-1 md:border-t-0 ${i > 0 ? "md:border-l" : "md:border-l-0"}`;
}

/** Grilla fina azul del panel destacado (decorativa), desvanecida hacia la izquierda. */
const GRILLA =
  "bg-[linear-gradient(rgb(1_72_246/0.07)_1px,transparent_1px),linear-gradient(90deg,rgb(1_72_246/0.07)_1px,transparent_1px)] [background-size:22px_22px] [background-position:-1px_-1px] [mask-image:radial-gradient(70%_90%_at_100%_100%,#000_20%,transparent)]";

export function BandaMetricas({ metricas, etiqueta, rotulo, meta }: { metricas: Metrica[]; etiqueta: string; rotulo?: string; meta?: React.ReactNode }) {
  const principal = Math.max(0, metricas.findIndex((m) => m.destacada));
  return (
    <Entra as="section" aria-label={etiqueta} className="relative overflow-hidden rounded-xl bg-panel shadow-panel">
      <span className={`${ROTULO} absolute top-0 left-0 z-10 border-r border-b border-linea bg-panel px-2.5 py-1 text-suave`}>{rotulo ?? etiqueta}</span>
      {meta && <span className="rotulo absolute top-0 right-0 z-10 border-b border-l border-linea bg-panel px-2.5 py-1 tabular-nums">{meta}</span>}
      <dl
        className="grid grid-cols-2 md:[grid-template-columns:var(--columnas)]"
        // La celda destacada va un poco más ancha: su cifra es la protagonista.
        style={{ "--columnas": metricas.slice(0, 3).map((m) => (m.destacada ? "minmax(0,1.3fr)" : "minmax(0,1fr)")).join(" ") } as React.CSSProperties}
      >
        {metricas.map((m, i) => (
          <div
            key={m.etiqueta}
            className={`@container relative isolate grid content-start gap-3 px-5 pb-6 md:px-7 md:pt-14 md:pb-7 ${m.destacada ? "bg-acentosuave" : ""} ${posicion(i, principal)}`}
          >
            {m.destacada && <span aria-hidden="true" className={`pointer-events-none absolute inset-0 -z-10 ${GRILLA}`} />}
            <dt className={`${ROTULO} flex items-start gap-2 leading-[1.45] ${m.destacada ? "text-acento" : "text-tenue"}`}>
              {/* El número de orden solo cuando las celdas van en su orden (desde md). */}
              <span className={`hidden flex-none tabular-nums md:inline ${m.destacada ? "text-acento/60" : "text-tenue/70"}`}>{String(i + 1).padStart(2, "0")}</span>
              {m.punto && <Punto tono={m.punto} className="mt-[5px]" />}
              <span className="min-w-0">{m.etiqueta}</span>
            </dt>
            {/* La cifra se mide con el ancho de su celda (cqi): un monto de 12 caracteres siempre cabe. */}
            <dd className={`text-[length:clamp(22px,14.5cqi,46px)] leading-none font-medium tracking-[-0.045em] tabular-nums [&_.cifra]:tracking-[-0.045em]! ${m.destacada ? "text-acento" : "text-tinta"}`}>{m.valor}</dd>
            {m.detalle && <dd className="max-w-[38ch] text-sm leading-snug text-suave">{m.detalle}</dd>}
            {m.filas && m.filas.length > 0 && (
              <dd className={`mt-1 grid border-t ${m.destacada ? "border-acento/15" : "border-linea"}`}>
                {m.filas.map(([k, v]) => (
                  <div key={k} className={`flex items-baseline justify-between gap-3 border-b py-2 ${m.destacada ? "border-acento/15" : "border-linea"}`}>
                    <span className={`${ROTULO} min-w-0 ${m.destacada ? "text-acento/75" : "text-tenue"}`}>{k}</span>
                    <span className="cifra text-sm font-medium tabular-nums">{v}</span>
                  </div>
                ))}
              </dd>
            )}
          </div>
        ))}
      </dl>
    </Entra>
  );
}
