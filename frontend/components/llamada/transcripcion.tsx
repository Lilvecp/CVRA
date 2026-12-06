"use client";

/**
 * Transcripción de la llamada.
 *
 *   <Transcripcion lineas simulada esperando finRef>
 *     Quita a la derecha en azul, cobranza a la izquierda en gris, eventos del sistema como fila roja.
 *     simulada: rotula una vez arriba que no hay llamada real.
 *     esperando: muestra "Esperando que contesten…" mientras no hay líneas.
 *     finRef: ancla al final, para que la página la lleve a la vista cuando entra una línea.
 */
import { IconoAlerta, IconoInfo } from "@/components/iconos";
import { Aparecer } from "@/components/movimiento";
import { Girando } from "@/components/ui";
import type { Linea } from "./guion";

function Burbuja({ linea }: { linea: Linea }) {
  if (linea.de === "sistema")
    return (
      <p className="flex gap-2.5 rounded-2xl bg-ilegalbg px-3.5 py-3 text-[14px] leading-snug font-medium text-ilegal">
        <IconoAlerta className="mt-px h-[18px] w-[18px] flex-none" />
        {linea.texto}
      </p>
    );
  const quita = linea.de === "quita";
  return (
    <div
      className={`rounded-[20px] px-4 py-2.5 text-[15px] leading-snug ${quita ? "rounded-br-md bg-acento text-white" : "rounded-bl-md bg-hundido text-texto"}`}
    >
      <span className={`mb-0.5 block text-[12px] font-semibold ${quita ? "text-white/80" : "text-suave"}`}>{quita ? "Quita" : "Cobranza"}</span>
      {linea.texto}
    </div>
  );
}

export function Transcripcion({
  lineas,
  simulada,
  esperando,
  finRef,
}: {
  lineas: Linea[];
  simulada: boolean;
  esperando: boolean;
  finRef: React.RefObject<HTMLDivElement | null>;
}) {
  return (
    <section aria-labelledby="transcripcion-titulo" className="grid gap-4 rounded-[20px] bg-panel p-4 shadow-panel sm:p-5">
      <div className="grid gap-2">
        <h2 id="transcripcion-titulo" className="font-display text-[17px] leading-tight font-bold tracking-[-0.015em]">
          Transcripción
        </h2>
        {simulada && (
          <p className="flex w-fit items-start gap-2 rounded-2xl bg-alertabg px-3 py-2 text-[13px] leading-snug font-medium text-alerta">
            <IconoInfo className="mt-px h-4 w-4 flex-none" />
            Negociación simulada: en esta demo no hay una llamada real.
          </p>
        )}
      </div>

      {lineas.length === 0 && esperando && (
        <p role="status" className="flex items-center gap-2 text-[14px] text-suave">
          <Girando className="h-3.5 w-3.5" />
          Esperando que contesten…
        </p>
      )}

      <ol role="log" aria-live="polite" aria-label="Lo que se dice en la llamada" className="grid gap-2.5">
        {lineas.map((l, i) => (
          <Aparecer
            key={i}
            as="li"
            className={l.de === "sistema" ? "" : l.de === "quita" ? "max-w-[86%] justify-self-end" : "max-w-[86%] justify-self-start"}
          >
            <Burbuja linea={l} />
          </Aparecer>
        ))}
      </ol>
      <div ref={finRef} className="scroll-mb-6" />
    </section>
  );
}
