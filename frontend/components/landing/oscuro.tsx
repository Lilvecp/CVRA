// Piezas de las secciones de la portada (fondo blanco): rótulo mono en la esquina y rieles verticales a los costados.

/** Rieles verticales finos a los lados del contenido (escritorio), como una hoja técnica. */
export const RIELES =
  "before:pointer-events-none before:absolute before:inset-y-0 before:left-[max(16px,calc(50%-640px))] before:w-px before:bg-linea after:pointer-events-none after:absolute after:inset-y-0 after:right-[max(16px,calc(50%-640px))] after:w-px after:bg-linea";

/** Rótulo de sección: mono, en mayúsculas, pegado al riel izquierdo. */
export function Rotulo({ children }: { children: React.ReactNode }) {
  return (
    <span className="absolute top-0 left-[max(16px,calc(50%-640px))] z-10 border border-t-0 border-linea bg-white px-2 py-1 font-mono text-[10px] tracking-[0.14em] text-suave uppercase">
      {children}
    </span>
  );
}
