"use client";

/**
 * Barra superior (spec 3.3). Dos carcasas según la ruta:
 *   - Persona (todo lo que no es /estudio ni /casos): logo, "Revisar un mensaje", "Para estudios"
 *     (desde md) y el chip "Datos simulados". Sin barra inferior en móvil.
 *   - Estudio (/estudio, /casos*): logo + "para estudios", pestañas Resumen y Casos, chip y
 *     enlace "Quita para personas".
 * La barra lleva viewTransitionName "site-header": queda quieta durante las transiciones de página.
 *
 *   <LogoQuita variante? ("color" | "blanco" | "todo-blanco") className?>  por defecto 28 px de alto
 *   <DatosSimulados />  chip ámbar
 */
import { motion, useScroll, useTransform } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { IconoMensaje } from "@/components/iconos";
import { RESORTE } from "@/components/movimiento";
import { INICIO, leerSesionCliente, NOMBRE_ROL, type Sesion } from "@/lib/sesion";

const LOGO = {
  color: "/quita-logo.png",
  blanco: "/quita-logo-blanco.png",
  "todo-blanco": "/quita-logo-todo-blanco.png",
} as const;

/**
 * Logo oficial (docs/marca). "color" sobre fondo claro; "blanco" sobre tinta (la "a" queda azul);
 * "todo-blanco" sobre paneles azules.
 */
export function LogoQuita({ variante = "color", className = "h-7 w-auto" }: { variante?: "color" | "blanco" | "todo-blanco"; className?: string }) {
  return <Image src={LOGO[variante]} alt="Quita" width={1110} height={447} preload className={`flex-none ${className}`} />;
}

export function DatosSimulados() {
  return (
    <span title="Todo lo que ves en esta demo usa datos de ejemplo" className="inline-flex items-center rounded-full bg-alertabg px-2.5 py-0.5 text-xs font-medium whitespace-nowrap text-alerta">
      Datos simulados
    </span>
  );
}

/** Sesión demo leída de la cookie; solo en el cliente y se relee al cambiar de ruta. */
function useSesion(ruta: string) {
  const [sesion, setSesion] = useState<Sesion | null>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- la cookie solo existe en el cliente
  useEffect(() => setSesion(leerSesionCliente()), [ruta]);
  return sesion;
}

const ENLACE = "flex h-10 items-center rounded-full px-3.5 text-[15px] transition-colors duration-150 hover:bg-hundido";

/** "Salir" es un <a>: /salir es un Route Handler y no debe precargarse. */
function Cuenta({ sesion }: { sesion: Sesion }) {
  return (
    <span className="flex items-center gap-1">
      {sesion.nombre && (
        <span title={NOMBRE_ROL[sesion.rol]} className="hidden max-w-40 truncate text-sm text-suave lg:inline">
          {sesion.nombre}
        </span>
      )}
      <a href={`/salir?rol=${sesion.rol}`} className={`${ENLACE} text-tenue hover:text-texto`}>
        Salir
      </a>
    </span>
  );
}

const esEstudio = (ruta: string) => ruta.startsWith("/estudio") || ruta.startsWith("/casos");

/** Fondo y borde inferior que aparecen al hacer scroll (motion values, sin re-render). */
function FondoAlScroll({ fondo }: { fondo: string }) {
  const { scrollY } = useScroll();
  const opacidad = useTransform(scrollY, [0, 12], [0, 1]);
  return (
    <>
      <motion.span aria-hidden="true" style={{ opacity: opacidad }} className={`absolute inset-0 -z-10 ${fondo}`} />
      <motion.span aria-hidden="true" style={{ opacity: opacidad }} className="absolute inset-x-0 bottom-0 h-px bg-linea" />
    </>
  );
}

function BarraPersona({ sesion }: { sesion: Sesion | null }) {
  return (
    <header style={{ viewTransitionName: "site-header" }} className="sticky top-0 z-40 isolate">
      <FondoAlScroll fondo="bg-fondo" />
      <div className="mx-auto flex h-16 max-w-[1280px] items-center gap-3 px-4 sm:px-6 lg:px-10">
        <Link href="/" transitionTypes={["nav-back"]} className="-ml-1 flex items-center rounded-lg p-1" aria-label="Quita, ir al inicio">
          <LogoQuita />
        </Link>

        <nav aria-label="Atajos" className="ml-auto flex items-center gap-1 sm:gap-2">
          <Link
            href="/revisar"
            transitionTypes={["nav-forward"]}
            aria-label="Revisar un mensaje"
            className="grid h-10 w-10 place-items-center rounded-full text-texto transition-colors duration-150 hover:bg-hundido sm:flex sm:w-auto sm:gap-2 sm:px-3.5"
          >
            <IconoMensaje className="h-5 w-5" />
            <span className="hidden text-[15px] font-medium sm:inline">Revisar un mensaje</span>
          </Link>
          {sesion?.rol === "persona" && (
            <Link href={INICIO.persona} transitionTypes={["nav-forward"]} className={`${ENLACE} hidden font-medium text-texto sm:flex`}>
              Mi caso
            </Link>
          )}
          {sesion?.rol !== "persona" && (
            <Link
              href={sesion?.rol === "estudio" ? "/estudio" : "/entrar?rol=estudio"}
              transitionTypes={["nav-forward"]}
              className={`${ENLACE} hidden text-tenue hover:text-texto md:flex`}
            >
              {sesion?.rol === "estudio" ? "Ir al estudio" : "Soy estudio"}
            </Link>
          )}
          {sesion ? (
            <Cuenta sesion={sesion} />
          ) : (
            <Link href="/entrar?rol=persona" transitionTypes={["nav-forward"]} className={`${ENLACE} font-medium text-texto`}>
              Entrar
            </Link>
          )}
          <span className="ml-1">
            <DatosSimulados />
          </span>
        </nav>
      </div>
    </header>
  );
}

const PESTANAS = [
  { href: "/estudio", nombre: "Resumen", activa: (p: string) => p.startsWith("/estudio") },
  { href: "/casos", nombre: "Casos", activa: (p: string) => p.startsWith("/casos") },
];

function BarraEstudio({ ruta, sesion }: { ruta: string; sesion: Sesion | null }) {
  return (
    <header style={{ viewTransitionName: "site-header" }} className="sticky top-0 z-40 isolate bg-panel">
      <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-px bg-linea" />
      <div className="mx-auto flex h-16 max-w-[1280px] items-center gap-2 px-4 sm:gap-6 sm:px-6 lg:px-10">
        <Link href="/estudio" className="-ml-1 flex flex-none items-center gap-2 rounded-lg p-1" aria-label="Quita para estudios, ir al resumen">
          <LogoQuita className="h-6 w-auto sm:h-7" />
          <span className="hidden text-sm font-medium text-suave sm:inline">para estudios</span>
        </Link>

        <nav aria-label="Secciones del estudio">
          <ul className="flex items-center gap-0.5">
            {PESTANAS.map(({ href, nombre, activa }) => {
              const on = activa(ruta);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={on ? "page" : undefined}
                    className={`relative flex h-10 items-center rounded-full px-3 text-[15px] font-medium sm:px-3.5 transition-colors duration-150 ${on ? "text-texto" : "text-suave hover:text-texto"}`}
                  >
                    {on && <motion.span layoutId="nav-estudio" transition={RESORTE} className="absolute inset-0 rounded-full bg-hundido" aria-hidden="true" />}
                    <span className="relative">{nombre}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          <DatosSimulados />
          {sesion && <Cuenta sesion={sesion} />}
          <Link
            href="/"
            transitionTypes={["nav-back"]}
            className="hidden h-10 items-center rounded-full px-3.5 text-[15px] text-tenue transition-colors duration-150 hover:bg-hundido hover:text-texto lg:flex"
          >
            Quita para personas
          </Link>
        </div>
      </div>
    </header>
  );
}

export function Navegacion() {
  const ruta = usePathname();
  const sesion = useSesion(ruta);
  if (ruta.startsWith("/entrar")) return null; // el login es pantalla completa
  return esEstudio(ruta) ? <BarraEstudio ruta={ruta} sesion={sesion} /> : <BarraPersona sesion={sesion} />;
}
