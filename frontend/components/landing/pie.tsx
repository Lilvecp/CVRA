// Pie de la portada (spec 8.1.8).
import Link from "next/link";
import { LogoQuita } from "@/components/navegacion";
import { CONTENEDOR } from "@/components/landing/estilos";

export function Pie() {
  return (
    <footer className="border-t border-linea">
      <div className={`${CONTENEDOR} flex flex-col gap-6 py-10 sm:flex-row sm:items-center sm:justify-between`}>
        <div className="grid gap-3">
          <LogoQuita className="h-7 w-auto" />
          <p className="text-sm text-suave">Esta demo usa datos simulados. Hecho para Hack Infra Futuro 2026.</p>
        </div>
        <Link
          href="/estudio"
          transitionTypes={["nav-forward"]}
          className="w-fit rounded-md text-[15px] font-medium text-texto underline decoration-linea decoration-2 underline-offset-4 transition-colors duration-150 hover:decoration-acento"
        >
          Para estudios de abogados
        </Link>
      </div>
    </footer>
  );
}
