"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconoCaso, IconoCasos, IconoInicio } from "@/components/iconos";

const DEMO = "/casos/cas_01";

const SECCIONES = [
  { href: "/", nombre: "Inicio", Icono: IconoInicio, activa: (p: string) => p === "/" },
  { href: "/casos", nombre: "Casos", Icono: IconoCasos, activa: (p: string) => p.startsWith("/casos") && !p.startsWith(DEMO) },
  { href: DEMO, nombre: "Caso demo", Icono: IconoCaso, activa: (p: string) => p.startsWith(DEMO) },
];

const RESORTE = { type: "spring" as const, stiffness: 520, damping: 40, mass: 0.8 };

export function Logo({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={`flex-none ${className}`} aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="var(--c-texto)" />
      <path d="M16 6.5 9 9v5.2c0 4.4 3 8.1 7 9.3 4-1.2 7-4.9 7-9.3V9l-7-2.5Z" fill="#fff" />
      <path d="m12.6 15.2 2.4 2.4 4.6-4.8" fill="none" stroke="var(--c-defendida)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Navegacion() {
  const ruta = usePathname();
  return (
    <>
      <header className="sticky top-0 z-30 border-b border-linea bg-panel/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center gap-6 px-4 sm:px-8">
          <Link href="/" className="flex items-center gap-2.5 rounded-lg" aria-label="Defensor, ir al inicio">
            <Logo />
            <span className="text-[17px] font-semibold tracking-tight">Defensor</span>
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
            <span className="hidden text-sm font-medium lg:block">Estudio demo</span>
            <span className="grid h-9 w-9 place-items-center rounded-full bg-neutrobg text-sm font-semibold text-neutro" aria-label="Estudio demo">
              ED
            </span>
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
