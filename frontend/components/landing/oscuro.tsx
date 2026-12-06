// Piezas de las secciones de la portada, con el lenguaje de "hoja técnica" (referencia: wafer.ai):
// canaletas grises con trama de puntos (.portada-hoja, en el contenedor de page.tsx), una columna clara
// de 1280 px entre dos filetes verticales, y un rótulo mono pegado a la esquina de cada sección.

/** Color de la columna: un gris casi blanco; las tarjetas encima van en blanco puro. */
export const COLUMNA = "bg-[#f8f9fb]";

/**
 * Sección dentro de la columna.
 *   <Hoja id? rotulo? etiqueta? borde? className?>  borde: filete arriba (por defecto sí)
 * `className` va al contenido interno (padding de la sección).
 */
export function Hoja({
  id,
  rotulo,
  etiqueta,
  borde = true,
  className = "px-5 py-24 sm:px-10 lg:px-[72px] lg:py-28",
  children,
}: {
  id?: string;
  rotulo?: string;
  /** id del título, para aria-labelledby. */
  etiqueta?: string;
  borde?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={etiqueta} className="relative scroll-mt-20 text-tinta">
      <div className={`relative mx-auto max-w-[1280px] border-x border-linea ${COLUMNA} ${borde ? "border-t" : ""}`}>
        {rotulo && <Rotulo>{rotulo}</Rotulo>}
        <div className={className}>{children}</div>
      </div>
    </section>
  );
}

/** Rótulo de sección: mono, en mayúsculas, en la esquina superior izquierda de la columna. */
export function Rotulo({ children }: { children: React.ReactNode }) {
  return (
    <span className="absolute top-0 left-0 z-10 flex items-center gap-2 border-r border-b border-linea bg-white px-2.5 py-1 font-mono text-[10.5px] tracking-[0.12em] text-suave uppercase">
      <span className="h-1.5 w-1.5 bg-acento" aria-hidden="true" />
      {children}
    </span>
  );
}

/** @deprecated usar <Hoja>. Rieles verticales a los lados del contenido. */
export const RIELES =
  "before:pointer-events-none before:absolute before:inset-y-0 before:left-[max(16px,calc(50%-640px))] before:w-px before:bg-linea after:pointer-events-none after:absolute after:inset-y-0 after:right-[max(16px,calc(50%-640px))] after:w-px after:bg-linea";
