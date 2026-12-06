"use client";

/**
 * "Pruebas de la demo": botones que fuerzan un bloqueo de la ley, agrupados en un <details> al final
 * de la columna de acción, cada uno con una línea de qué demuestra. El resultado (children) se ve dentro.
 * Filete punteado: es andamiaje de la demo, no trabajo del estudio.
 *
 *   <PruebasDemo pruebas={[{ id, boton, queMuestra, accion, regla? }]} ocupado>{resultado}</PruebasDemo>
 */
import { CodigoRegla } from "@/components/estudio/reglas";
import { IconoChevron } from "@/components/iconos";
import { Boton } from "@/components/ui";

export type Prueba = { id: string; boton: string; queMuestra: string; accion: () => void; regla?: string };

export function PruebasDemo({ pruebas, ocupado, children }: { pruebas: Prueba[]; ocupado: string | null; children?: React.ReactNode }) {
  return (
    <details className="group rounded-xl border border-dashed border-tenue/35">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-5 py-4 transition-colors duration-150 hover:bg-hover [&::-webkit-details-marker]:hidden">
        <span className="grid gap-1">
          <span className="flex items-center gap-2.5">
            <span className="text-[15px] font-medium tracking-[-0.01em]">Pruebas de la demo</span>
            <span className="rotulo">{pruebas.length === 1 ? "1 prueba" : `${pruebas.length} pruebas`}</span>
          </span>
          <span className="text-sm leading-snug text-suave">Fuerzan los bloqueos de la ley. No crean acuerdos ni cobros; el intento bloqueado queda en el historial.</span>
        </span>
        <IconoChevron className="h-4 w-4 flex-none text-tenue transition-transform duration-200 group-open:rotate-90" />
      </summary>
      <div className="grid gap-4 border-t border-dashed border-tenue/35 px-5 pt-4 pb-5">
        <ul className="grid divide-y divide-linea">
          {pruebas.map((p) => (
            <li key={p.id} className="grid gap-2.5 py-3 first:pt-0 last:pb-0">
              <p className="flex items-start gap-2 text-sm leading-snug text-suave">
                {p.regla && <CodigoRegla codigo={p.regla} />}
                <span>{p.queMuestra}</span>
              </p>
              <div>
                <Boton variante={p.id === "estafa" ? "peligro" : "secundario"} onClick={p.accion} cargando={ocupado === p.id} disabled={!!ocupado}>
                  {p.boton}
                </Boton>
              </div>
            </li>
          ))}
        </ul>
        {children}
      </div>
    </details>
  );
}
