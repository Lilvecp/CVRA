"use client";

/**
 * Cabecera de la portada: franja de anuncio (de dónde nace Quita) y barra con el logo al centro,
 * anclas a la izquierda y la entrada a la derecha. Flota sobre el héroe azul; al bajar se vuelve
 * vidrio blanco con texto oscuro (las secciones siguientes son blancas). Siempre muestra "Datos simulados" (C28).
 */
import { motion, useMotionValueEvent, useScroll } from "motion/react";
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

export function BarraPortada() {
  const [sesion, setSesion] = useState<Sesion | null>(null);
  const [abajo, setAbajo] = useState(false);
  const { scrollY } = useScroll();
  useMotionValueEvent(scrollY, "change", (y) => setAbajo(y > 24));
  // eslint-disable-next-line react-hooks/set-state-in-effect -- la cookie solo existe en el cliente
  useEffect(() => setSesion(leerSesionCliente()), []);

  return (
    <header style={{ viewTransitionName: "site-header" }} className="sticky top-0 z-40 h-0">
      <motion.div
        initial={false}
        animate={{ backgroundColor: abajo ? "rgba(255,255,255,0.82)" : "rgba(255,255,255,0)", borderColor: abajo ? "rgba(11,16,32,0.08)" : "rgba(11,16,32,0)" }}
        transition={{ duration: 0.25 }}
        className="border-b backdrop-blur-[14px]"
        style={{ WebkitBackdropFilter: abajo ? "blur(14px)" : "none", backdropFilter: abajo ? "blur(14px)" : "none" }}
      >
        <div className={`mx-auto grid h-[72px] max-w-[1280px] grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 transition-colors duration-300 sm:px-6 lg:px-10 ${abajo ? "text-tinta" : "text-white"}`}>
          <nav
            aria-label="Secciones de la portada"
            className={`hidden w-fit items-center gap-0.5 rounded-full p-1 ring-1 backdrop-blur-md transition-colors duration-300 md:flex ${abajo ? "bg-tinta/[0.03] ring-linea" : "bg-white/10 ring-white/20"}`}
          >
            {ANCLAS.map((a) => (
              <a
                key={a.href}
                href={a.href}
                className={`rounded-full px-3.5 py-1.5 text-[14px] transition-colors duration-150 ${abajo ? "text-suave hover:bg-white hover:text-tinta" : "text-white/90 hover:bg-white/15 hover:text-white"}`}
              >
                {a.texto}
              </a>
            ))}
          </nav>
          <span className="md:hidden" />
          <Link href="/" aria-label="Quita, ir al inicio" className="rounded-lg p-1">
            <LogoQuita variante={abajo ? "color" : "todo-blanco"} className="h-8 w-auto sm:h-9" />
          </Link>
          <div className="flex items-center justify-end gap-2">
            <span
              className={`hidden rounded-[5px] px-2 py-0.5 font-mono text-[10.5px] tracking-[0.06em] uppercase ring-1 lg:inline-block ${abajo ? "bg-alertabg text-alerta ring-alerta/15" : "bg-white/10 text-white/90 ring-white/25"}`}
              title="Todo lo que ves en esta demo usa datos de ejemplo"
            >
              Datos simulados
            </span>
            {sesion ? (
              <Link href={INICIO[sesion.rol]} className={`inline-flex h-9 items-center rounded-full px-4 text-[14px] font-medium transition-[transform,background-color] duration-200 hover:-translate-y-px ${abajo ? "bg-tinta text-white" : "bg-white text-tinta shadow-[0_6px_20px_-10px_rgba(20,30,50,0.5)]"}`}>
                Ir a mi cuenta
              </Link>
            ) : (
              <>
                <Link href="/entrar?rol=estudio" className={`hidden rounded-full px-3 py-1.5 text-[14px] sm:inline-flex ${abajo ? "text-suave hover:bg-hundido hover:text-tinta" : "text-white/90 hover:bg-white/15 hover:text-white"}`}>
                  Soy estudio
                </Link>
                <Link href="/entrar?rol=persona" className={`inline-flex h-9 items-center rounded-full px-4 text-[14px] font-medium transition-[transform,background-color] duration-200 hover:-translate-y-px ${abajo ? "bg-tinta text-white" : "bg-white text-tinta shadow-[0_6px_20px_-10px_rgba(20,30,50,0.5)]"}`}>
                  Entrar
                </Link>
              </>
            )}
          </div>
        </div>
      </motion.div>
    </header>
  );
}
