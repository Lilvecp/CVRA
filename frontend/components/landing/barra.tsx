"use client";

/**
 * Cabecera de la portada (referencia: wafer.ai). Dos estados:
 *   Arriba      franja transparente sobre el héroe: anclas en una píldora de vidrio a la izquierda,
 *               logo blanco al centro y la entrada a la derecha.
 *   Al bajar    una sola píldora de vidrio gris claro, centrada y flotando, con logo, anclas y entrada.
 * Se cruzan con un fundido corto; la que no se ve queda inert (sin foco ni clics).
 * Sin view-transition-name: en Chrome eso vuelve al header raíz del backdrop-filter y el vidrio deja de
 * desenfocar lo que pasa por detrás. Siempre muestra "Datos simulados" (C28).
 */
import { useMotionValueEvent, useScroll } from "motion/react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { IconoFlechaDerecha } from "@/components/iconos";
import { LogoQuita } from "@/components/navegacion";
import { INICIO, leerSesionCliente, type Sesion } from "@/lib/sesion";

const ANCLAS = [
  { href: "#como-funciona", texto: "Cómo funciona" },
  { href: "#formas", texto: "Planes" },
  { href: "#la-ley", texto: "La ley" },
];

export function Anuncio() {
  return (
    <div className="relative z-50 bg-[#05070f] text-white">
      <div className="mx-auto flex h-10 max-w-[1280px] items-center justify-center gap-3 px-4 text-[13px]">
        <span className="hidden h-1.5 w-1.5 rounded-full bg-luzverde sm:inline-block" aria-hidden="true" />
        <span className="truncate text-white/80">
          Quita nace en <span className="font-medium text-white">Hack Infra Futuro 2026</span>
          <span className="hidden sm:inline"> · track Plata, con Payku</span>
        </span>
        <Link href="/entrar?rol=persona" className="group inline-flex flex-none items-center gap-1 font-medium text-white">
          Probar la demo <IconoFlechaDerecha className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
        </Link>
      </div>
    </div>
  );
}

const SUAVE = "transition-[opacity,translate,scale] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]";

export function BarraPortada() {
  const [sesion, setSesion] = useState<Sesion | null>(null);
  const [abajo, setAbajo] = useState(false);
  const { scrollY } = useScroll();
  useMotionValueEvent(scrollY, "change", (y) => setAbajo(y > 24));
  // eslint-disable-next-line react-hooks/set-state-in-effect -- la cookie solo existe en el cliente
  useEffect(() => setSesion(leerSesionCliente()), []);

  return (
    <header className="sticky top-0 z-40 h-0">
      {/* Arriba: franja transparente sobre el héroe */}
      <div inert={abajo} className={`absolute inset-x-0 top-0 ${SUAVE} ${abajo ? "pointer-events-none -translate-y-3 opacity-0" : ""}`}>
        <div className="mx-auto grid h-[72px] max-w-[1280px] grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 text-white sm:px-6 lg:px-10">
          <nav aria-label="Secciones de la portada" className="hidden w-fit items-center gap-0.5 rounded-full bg-white/10 p-1 ring-1 ring-white/20 backdrop-blur-md md:flex">
            {ANCLAS.map((a) => (
              <a key={a.href} href={a.href} className="rounded-full px-3.5 py-1.5 text-[14px] text-white/90 transition-colors duration-150 hover:bg-white/15 hover:text-white">
                {a.texto}
              </a>
            ))}
          </nav>
          <span className="md:hidden" />
          <Link href="/" aria-label="Quita, ir al inicio" className="rounded-lg p-1">
            <LogoQuita variante="todo-blanco" className="h-8 w-auto sm:h-9" />
          </Link>
          <div className="flex items-center justify-end gap-2">
            <span
              className="hidden rounded-[5px] bg-white/10 px-2 py-0.5 font-mono text-[10.5px] tracking-[0.06em] text-white/90 uppercase ring-1 ring-white/25 lg:inline-block"
              title="Todo lo que ves en esta demo usa datos de ejemplo"
            >
              Datos simulados
            </span>
            {sesion ? (
              <Link href={INICIO[sesion.rol]} className="inline-flex h-9 items-center rounded-full bg-white px-4 text-[14px] font-medium text-tinta shadow-[0_6px_20px_-10px_rgba(20,30,50,0.5)] transition-transform duration-200 hover:-translate-y-px">
                Ir a mi cuenta
              </Link>
            ) : (
              <>
                <Link href="/entrar?rol=estudio" className="hidden rounded-full px-3 py-1.5 text-[14px] text-white/90 hover:bg-white/15 hover:text-white sm:inline-flex">
                  Soy estudio
                </Link>
                <Link href="/entrar?rol=persona" className="inline-flex h-9 items-center rounded-full bg-white px-4 text-[14px] font-medium text-tinta shadow-[0_6px_20px_-10px_rgba(20,30,50,0.5)] transition-transform duration-200 hover:-translate-y-px">
                  Entrar
                </Link>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Al bajar: una píldora de vidrio centrada */}
      <div inert={!abajo} className={`absolute inset-x-0 top-0 flex justify-center px-3 pt-3 sm:pt-4 ${SUAVE} ${abajo ? "" : "pointer-events-none -translate-y-4 scale-[0.97] opacity-0"}`}>
        <div className="flex h-[52px] w-full items-center gap-0.5 rounded-full bg-[rgba(238,241,244,0.8)] p-1.5 shadow-[0_12px_32px_-14px_rgba(20,30,50,0.38)] ring-1 ring-black/[0.07] backdrop-blur-2xl backdrop-saturate-150 md:w-fit">
          <Link href="/" aria-label="Quita, ir al inicio" className="flex h-10 items-center rounded-full px-3 transition-colors duration-150 hover:bg-white/60">
            <LogoQuita variante="color" className="h-[26px] w-auto" />
          </Link>
          <nav aria-label="Secciones de la portada" className="hidden items-center md:flex">
            {ANCLAS.map((a) => (
              <a
                key={a.href}
                href={a.href}
                className="rounded-full px-3.5 py-2 text-[14.5px] font-medium tracking-[-0.01em] text-tinta/80 transition-colors duration-150 hover:bg-white/70 hover:text-tinta"
              >
                {a.texto}
              </a>
            ))}
          </nav>
          <span className="flex-1 md:hidden" />
          <span className="mx-1.5 hidden h-5 w-px bg-tinta/12 md:block" aria-hidden="true" />
          <span
            className="mr-1 hidden rounded-[5px] bg-white/70 px-2 py-0.5 font-mono text-[10px] tracking-[0.06em] text-alerta uppercase ring-1 ring-alerta/15 lg:inline-block"
            title="Todo lo que ves en esta demo usa datos de ejemplo"
          >
            Datos simulados
          </span>
          {sesion ? (
            <Link href={INICIO[sesion.rol]} className="inline-flex h-10 items-center rounded-full bg-tinta px-5 text-[14.5px] font-medium text-white transition-transform duration-200 hover:-translate-y-px">
              Ir a mi cuenta
            </Link>
          ) : (
            <>
              <Link
                href="/entrar?rol=estudio"
                className="hidden rounded-full px-3.5 py-2 text-[14.5px] font-medium tracking-[-0.01em] text-tinta/80 transition-colors duration-150 hover:bg-white/70 hover:text-tinta sm:inline-flex"
              >
                Soy estudio
              </Link>
              <Link href="/entrar?rol=persona" className="inline-flex h-10 items-center rounded-full bg-tinta px-5 text-[14.5px] font-medium text-white transition-transform duration-200 hover:-translate-y-px">
                Entrar
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
