import { Suspense } from "react";

// Las páginas leen el id con useParams(): en esta versión de Next deben ir dentro de <Suspense> (C20).
export default function MiLayout({ children }: LayoutProps<"/mi/[id]">) {
  return <Suspense fallback={<div className="p-8 text-sm text-tenue">Cargando…</div>}>{children}</Suspense>;
}
