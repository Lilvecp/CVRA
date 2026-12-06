"use client";

/**
 * Banda de métricas del estudio: tres cifras en fila, separadas por filetes, sin tarjetas.
 * En móvil, la primera va a lo ancho y las otras dos lado a lado.
 *
 *   <BandaMetricas etiqueta metricas={[{ etiqueta, valor, detalle?, clase? }]} />
 */
export type Metrica = { etiqueta: string; valor: React.ReactNode; detalle?: React.ReactNode; clase?: string };

// Móvil: la primera ocupa el ancho y las otras dos van lado a lado. Desde sm: tres columnas.
const POSICION = [
  "col-span-2 sm:col-span-1 sm:pr-6",
  "border-t border-linea pr-4 sm:border-t-0 sm:border-l sm:pl-6 sm:pr-6",
  "border-t border-l border-linea pl-4 sm:border-t-0 sm:pl-6",
];

export function BandaMetricas({ metricas, etiqueta }: { metricas: Metrica[]; etiqueta: string }) {
  return (
    <dl aria-label={etiqueta} className="grid grid-cols-2 border-y border-linea sm:grid-cols-3">
      {metricas.map((m, i) => (
        <div key={m.etiqueta} className={`grid content-start gap-1.5 py-5 sm:py-6 ${POSICION[Math.min(i, 2)]}`}>
          <dt className="text-sm text-suave">{m.etiqueta}</dt>
          <dd className={`font-display text-[26px] leading-none font-extrabold tracking-[-0.035em] sm:text-[34px] ${m.clase ?? ""}`}>{m.valor}</dd>
          {m.detalle && <dd className="text-sm text-tenue">{m.detalle}</dd>}
        </div>
      ))}
    </dl>
  );
}
