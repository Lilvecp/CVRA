import { Suspense } from "react";

// Las páginas del caso leen el id con useParams(): en esta versión de Next deben ir dentro de <Suspense>.
export default function CasoLayout({ children }: LayoutProps<"/casos/[id]">) {
  return <Suspense fallback={<div className="p-8 text-sm text-tenue">Cargando el caso…</div>}>{children}</Suspense>;
}
