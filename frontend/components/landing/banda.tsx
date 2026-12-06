// Banda de tipo grande (spec 8.1.5): una sola afirmación, a todo el ancho, mismo fondo.
import { AlEntrar } from "@/components/movimiento";
import { CONTENEDOR, SECCION } from "@/components/landing/estilos";

export function BandaSoloParaTi() {
  return (
    <section aria-label="Para quién trabaja Quita" className={CONTENEDOR}>
      <AlEntrar className={`${SECCION} border-y border-linea`}>
        <p className="max-w-[26ch] font-display leading-[1.06] font-extrabold tracking-[-0.035em] text-balance" style={{ fontSize: "clamp(2rem, 4vw, 3.25rem)" }}>
          Quita trabaja <span className="text-acento">solo para ti</span>. <span className="text-suave">No vendemos créditos ni cobramos a los acreedores.</span>
        </p>
      </AlEntrar>
    </section>
  );
}
