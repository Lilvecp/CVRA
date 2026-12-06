"use client";

/**
 * Panel "Casos de prueba", igual en /estudio y /casos. Si la bandeja no tiene simulados, ofrece
 * generar 99 (POST /demo/sinteticos?n=99 vía useBandeja); si ya los tiene, lo explica.
 * Borde punteado: es andamiaje de la demo, no trabajo del estudio.
 */
import { IconoMas } from "@/components/iconos";
import { Boton } from "@/components/ui";

export function PanelPrueba({
  haySimulados,
  simulados,
  generando,
  generar,
}: {
  haySimulados: boolean;
  simulados: number;
  generando: boolean;
  generar: () => void;
}) {
  return (
    <section aria-labelledby="titulo-prueba" className="grid gap-3 rounded-[20px] border border-dashed border-tenue/40 p-5">
      <h2 id="titulo-prueba" className="text-[15px] font-semibold">
        Casos de prueba
      </h2>
      {haySimulados ? (
        <p className="text-sm text-suave">
          La bandeja tiene {simulados} {simulados === 1 ? "caso de prueba" : "casos de prueba"}, creados para la demo. Llevan “(prueba)” junto al nombre y no son clientes reales.
        </p>
      ) : (
        <>
          <p className="text-sm text-suave">Llena la bandeja con casos simulados para ver cómo se ordena el trabajo del estudio. No son clientes reales.</p>
          <div>
            <Boton variante="secundario" onClick={generar} cargando={generando}>
              {!generando && <IconoMas className="h-4 w-4" />}
              {generando ? "Generando casos…" : "Generar 99 casos de prueba"}
            </Boton>
          </div>
        </>
      )}
    </section>
  );
}
