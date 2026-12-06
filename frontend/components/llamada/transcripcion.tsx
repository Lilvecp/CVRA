"use client";

/**
 * Transcripción de la llamada.
 *
 *   <Transcripcion lineas simulada esperando finRef>
 *     Quita a la derecha en azul, cobranza a la izquierda en gris, eventos del sistema como aviso rojo.
 *     simulada: rotula una vez arriba que no hay llamada real.
 *     esperando: muestra "Esperando que contesten…" mientras no hay líneas.
 *     finRef: ancla al final, para que la página la lleve a la vista cuando entra una línea.
 *
 * Lenguaje de la portada: tarjeta con filete fino y cabecera de rótulos mono; burbujas de 12 px con
 * una esquina chica del lado de quien habla, y el nombre de cada voz en mono.
 */
import { IconoAlerta } from "@/components/iconos";
import { Aparecer } from "@/components/movimiento";
import { Girando } from "@/components/ui";
import type { Linea } from "./guion";

function Burbuja({ linea }: { linea: Linea }) {
  if (linea.de === "sistema")
    return (
      <p className="flex gap-2.5 rounded-lg bg-ilegalbg px-3.5 py-3 text-[14px] leading-snug font-medium text-ilegal">
        <IconoAlerta className="mt-px h-[18px] w-[18px] flex-none" />
        {linea.texto}
      </p>
    );
  const quita = linea.de === "quita";
  return (
    <div className={`rounded-xl px-4 py-2.5 text-[15px] leading-snug ${quita ? "rounded-br-[4px] bg-acento text-white" : "rounded-bl-[4px] bg-hundido text-texto"}`}>
      <span className={`mb-1 block font-mono text-[10px] leading-none tracking-[0.1em] uppercase ${quita ? "text-white/75" : "text-tenue"}`}>{quita ? "Quita" : "Cobranza"}</span>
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
    <section aria-labelledby="transcripcion-titulo" className="overflow-hidden rounded-xl bg-panel shadow-panel">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-b border-linea px-4 py-3 sm:px-5">
        <h2 id="transcripcion-titulo" className="rotulo">
          Transcripción
        </h2>
        {simulada && (
          <p className="flex items-center gap-2 text-[12.5px] leading-snug text-alerta">
            <span className="h-1.5 w-1.5 flex-none rounded-full bg-alerta" aria-hidden="true" />
            Negociación simulada: en esta demo no hay una llamada real.
          </p>
        )}
      </div>

      <div className="grid gap-4 p-4 sm:p-5">
        {lineas.length === 0 && esperando && (
          <p role="status" className="flex items-center gap-2 text-[14px] text-suave">
            <Girando className="h-3.5 w-3.5 text-acento" />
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
      </div>
    </section>
  );
}
