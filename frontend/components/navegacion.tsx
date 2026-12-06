"use client";

import { motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconoCasos, IconoEscudo, IconoInicio } from "@/components/iconos";

// La persona entra por "Mis deudas" (etapa 1). El estudio (etapa 3) queda como una sección más.
const DE_LA_PERSONA = /^\/casos\/[^/]+\/(pago|cerrado|suscripcion)/;

const SECCIONES = [
  { href: "/", nombre: "Mis deudas", Icono: IconoInicio, activa: (p: string) => p === "/" || p.startsWith("/mi/") || DE_LA_PERSONA.test(p) },
  { href: "/revisar", nombre: "Revisar mensaje", Icono: IconoEscudo, activa: (p: string) => p.startsWith("/revisar") },
  { href: "/estudio", nombre: "Estudio", Icono: IconoCasos, activa: (p: string) => p.startsWith("/estudio") || (p.startsWith("/casos") && !DE_LA_PERSONA.test(p)) },
];

const RESORTE = { type: "spring" as const, stiffness: 520, damping: 40, mass: 0.8 };

/** Ícono Respiro (docs/marca/quita-icono.svg): queda solo como ícono provisorio; el logo oficial es LogoQuita. */
export function Logo({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={`flex-none ${className}`} aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#3D5AFE" />
      <g transform="translate(13 13) scale(0.6)" fill="none" strokeWidth="6" strokeLinecap="round">
        <path d="M6 22 H38 a8 8 0 1 0 -8 -8" stroke="#FFFFFF" />
        <path d="M6 34 H48 a8 8 0 1 1 -8 8" stroke="#0B1020" />
        <path d="M6 48 H26" stroke="#FFFFFF" />
      </g>
    </svg>
  );
}

/** Logo oficial de Quita (docs/marca/quita-logo.png), sobre fondo claro. */
export function LogoQuita({ className = "h-9 w-auto" }: { className?: string }) {
  return <Image src="/quita-logo.png" alt="Quita" width={1110} height={447} priority className={`flex-none ${className}`} />;
}

export function DatosSimulados() {
  return <span className="rounded-md bg-alertabg px-2 py-0.5 text-xs font-medium text-alerta">Datos simulados</span>;
}

export function Navegacion() {
  const ruta = usePathname();
  return (
    <>
      <header className="sticky top-0 z-30 border-b border-linea bg-panel/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center gap-6 px-4 sm:px-8">
          <Link href="/" className="flex items-center gap-2.5 rounded-lg" aria-label="Quita, ir al inicio">
            <LogoQuita />
          </Link>

          <nav aria-label="Secciones" className="mx-auto hidden md:block">
            <ul className="flex items-center gap-1">
              {SECCIONES.map(({ href, nombre, activa }) => {
                const on = activa(ruta);
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      aria-current={on ? "page" : undefined}
                      className={`relative flex h-10 items-center rounded-full px-4 text-[15px] font-medium transition-colors duration-150 ${
                        on ? "text-texto" : "text-suave hover:text-texto"
                      }`}
                    >
                      {on && <motion.span layoutId="nav-activa" transition={RESORTE} className="absolute inset-0 rounded-full bg-hundido" aria-hidden="true" />}
                      <span className="relative">{nombre}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="ml-auto flex items-center gap-3 md:ml-0">
            <DatosSimulados />
          </div>
        </div>
      </header>

      {/* Móvil: barra inferior, como la app de Revolut */}
      <nav aria-label="Secciones" className="fixed inset-x-0 bottom-0 z-30 border-t border-linea bg-panel/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden">
        <ul className="grid grid-cols-3">
          {SECCIONES.map(({ href, nombre, Icono, activa }) => {
            const on = activa(ruta);
            return (
              <li key={href}>
                <Link href={href} aria-current={on ? "page" : undefined} className={`relative flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium ${on ? "text-texto" : "text-tenue"}`}>
                  {on && <motion.span layoutId="nav-movil" transition={RESORTE} className="absolute top-0 h-0.5 w-10 rounded-full bg-texto" aria-hidden="true" />}
                  <Icono className="h-6 w-6" />
                  {nombre}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
