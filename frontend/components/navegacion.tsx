"use client";

/**
 * Barra pública (solo portada y no encontrado): logo, "Revisar un mensaje", "Soy estudio" y "Entrar"
 * (o "Ir a mi cuenta" si ya hay sesión). Dentro de la app cada rol tiene su riel lateral: components/carcasa.tsx.
 *
 *   <LogoQuita variante? ("color" | "blanco" | "todo-blanco") className?>  por defecto 28 px de alto
 *   <DatosSimulados />  chip ámbar
 */
import { motion, useScroll, useTransform } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { IconoMensaje } from "@/components/iconos";
import { INICIO, leerSesionCliente, type Sesion } from "@/lib/sesion";

const LOGO = {
  color: "/quita-logo.png",
  blanco: "/quita-logo-blanco.png",
  "todo-blanco": "/quita-logo-todo-blanco.png",
} as const;

/**
 * Logo oficial (docs/marca). "color" sobre fondo claro; "blanco" sobre tinta (la "a" queda azul);
 * "todo-blanco" sobre paneles azules.
 */
export function LogoQuita({
  variante = "color",
  className = "h-7 w-auto",
}: {
  variante?: "color" | "blanco" | "todo-blanco";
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

export function DatosSimulados() {
  return (
    <span
      title="Todo lo que ves en esta demo usa datos de ejemplo"
      className="inline-flex items-center rounded-full bg-alertabg px-2.5 py-0.5 text-xs font-medium whitespace-nowrap text-alerta"
    >
      Datos simulados
    </span>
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
  return (
    <header
      style={{ viewTransitionName: "site-header" }}
      className="sticky top-0 z-40 isolate"
    >
      <FondoAlScroll />
      <div className="mx-auto flex h-16 max-w-[1280px] items-center gap-3 px-4 sm:px-6 lg:px-10">
        <Link
          href="/"
          transitionTypes={["nav-back"]}
          className="-ml-1 flex items-center rounded-lg p-1"
          aria-label="Quita, ir al inicio"
        >
          <LogoQuita />
        </Link>

        <nav
          aria-label="Atajos"
          className="ml-auto flex items-center gap-1 sm:gap-2"
        >
          <Link
            href="/revisar"
            transitionTypes={["nav-forward"]}
            aria-label="Revisar un mensaje"
            className="grid h-10 w-10 place-items-center rounded-full text-texto transition-colors duration-150 hover:bg-hundido sm:flex sm:w-auto sm:gap-2 sm:px-3.5"
          >
            <IconoMensaje className="h-5 w-5" />
            <span className="hidden text-[15px] font-medium sm:inline">
              Revisar un mensaje
            </span>
          </Link>
          {sesion ? (
            <Link
              href={INICIO[sesion.rol]}
              transitionTypes={["nav-forward"]}
              className={`${ENLACE} font-medium text-texto`}
            >
              Ir a mi cuenta
            </Link>
          ) : (
            <>
              <Link
                href="/entrar?rol=estudio"
                transitionTypes={["nav-forward"]}
                className={`${ENLACE} hidden text-tenue hover:text-texto md:flex`}
              >
                Soy estudio
              </Link>
              <Link
                href="/entrar"
                transitionTypes={["nav-forward"]}
                className={`${ENLACE} font-medium text-texto`}
              >
                Entrar
              </Link>
            </>
          )}
          <span className="ml-1">
            <DatosSimulados />
          </span>
        </nav>
      </div>
    </header>
  );
}
