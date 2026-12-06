"use client";

/**
 * Barra pública (la usa la página de no encontrado; la portada tiene la suya en components/landing/barra.tsx):
 * logo a color, "Soy estudio" y "Entrar" en píldora tinta (o "Ir a mi cuenta" si ya hay sesión), transparente
 * arriba y con fondo y filete al bajar. Dentro de la app cada rol tiene su riel lateral: components/carcasa.tsx.
 *
 *   <LogoQuita variante? ("color" | "blanco") className?>  por defecto 36 px de alto
 */
import { motion, useScroll, useTransform } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { INICIO, leerSesionCliente, type Sesion } from "@/lib/sesion";

const LOGO = {
  color: "/quita-logo.png",
  blanco: "/quita-logo-blanco.png",
} as const;

/**
 * Logo oficial (docs/marca), siempre con el punto de la i y la "a" en azul: "color" sobre fondo claro,
 * "blanco" (letras blancas) sobre fondos oscuros o el cielo de la portada.
 */
export function LogoQuita({
  variante = "color",
  className = "h-9 w-auto",
}: {
  variante?: "color" | "blanco";
  className?: string;
}) {
  return (
    <Image
      src={LOGO[variante]}
      alt="Quita"
      width={1110}
      height={447}
      preload
      className={`flex-none ${className}`}
    />
  );
}

/** Sesión demo leída de la cookie (solo existe en el cliente). */
function useSesion() {
  const [sesion, setSesion] = useState<Sesion | null>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- la cookie solo existe en el cliente
  useEffect(() => setSesion(leerSesionCliente()), []);
  return sesion;
}

const ENLACE =
  "flex h-10 items-center rounded-full px-3.5 text-[15px] transition-colors duration-150 hover:bg-hundido";

/** Fondo y borde inferior que aparecen al hacer scroll (motion values, sin re-render). */
function FondoAlScroll() {
  const { scrollY } = useScroll();
  const opacidad = useTransform(scrollY, [0, 12], [0, 1]);
  return (
    <>
      <motion.span
        aria-hidden="true"
        style={{ opacity: opacidad }}
        className="absolute inset-0 -z-10 bg-fondo"
      />
      <motion.span
        aria-hidden="true"
        style={{ opacity: opacidad }}
        className="absolute inset-x-0 bottom-0 h-px bg-linea"
      />
    </>
  );
}

export function BarraPublica() {
  const sesion = useSesion();
  // La píldora tinta de "Entrar" de la portada (la acción azul de cada página queda para su contenido).
  const pildora =
    "inline-flex h-9 items-center rounded-full bg-tinta px-4 text-[14px] font-medium text-white transition-[background-color,transform] duration-150 hover:bg-[#1d2438] active:scale-[0.98]";
  return (
    <header
      style={{ viewTransitionName: "site-header" }}
      className="sticky top-0 z-40 isolate"
    >
      <FondoAlScroll />
      {/* Mismo ancho y márgenes que la columna de la hoja: el logo cae alineado con el contenido. */}
      <div className="mx-auto flex h-16 max-w-[1280px] items-center gap-3 px-5 sm:px-10 lg:px-[72px]">
        <Link
          href="/"
          transitionTypes={["nav-back"]}
          className="-ml-1 flex items-center rounded-lg p-1"
          aria-label="Quita, ir al inicio"
        >
          <LogoQuita className="h-8 w-auto" />
        </Link>

        <nav
          aria-label="Atajos"
          className="ml-auto flex items-center gap-1 sm:gap-2"
        >
          {sesion ? (
            <Link
              href={INICIO[sesion.rol]}
              transitionTypes={["nav-forward"]}
              className={pildora}
            >
              Ir a mi cuenta
            </Link>
          ) : (
            <>
              <Link
                href="/entrar?rol=estudio"
                transitionTypes={["nav-forward"]}
                className={`${ENLACE} hidden text-suave hover:text-texto md:flex`}
              >
                Soy estudio
              </Link>
              <Link
                href="/entrar"
                transitionTypes={["nav-forward"]}
                className={pildora}
              >
                Entrar
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
