import type { Metadata } from "next";
import { Suspense } from "react";
import { CasoVigente } from "@/components/caso-perdido";
import { Esqueleto } from "@/components/ui";

export const metadata: Metadata = { title: "Tu diagnóstico" };

// Las páginas leen el id con useParams(): en esta versión de Next deben ir dentro de <Suspense> (C20).
// El fallback tiene la silueta de la carcasa de la persona (columna de 560 px), sin texto visible.
export default function MiLayout({ children }: LayoutProps<"/mi/[id]">) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto grid w-full max-w-[560px] gap-4 px-4 pt-4 sm:px-6 sm:pt-8 lg:pt-12" role="status">
          <span className="sr-only">Cargando…</span>
          <Esqueleto className="h-5 w-full rounded-full lg:hidden" />
          <Esqueleto className="h-9 w-3/4" />
          <Esqueleto className="h-16 w-48" />
          <Esqueleto className="h-40 rounded-[28px]" />
        </div>
      }
    >
      <CasoVigente>{children}</CasoVigente>
    </Suspense>
  );
}
