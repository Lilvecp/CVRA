"use client";

/**
 * Carcasas de la app, una por rol (no se mezclan vistas):
 *   <Carcasa rol="persona">  /mi/*, /empezar, /revisar   → Diagnóstico, Plan, Suscripción, Revisar mensaje
 *   <Carcasa rol="estudio">  /estudio, /casos/*           → Resumen, Casos
 * Escritorio: riel lateral de íconos (88 px) con etiqueta al pasar el mouse. Celular: barra inferior.
 * La portada y /entrar no usan carcasa (la portada trae su propia barra pública).
 */
import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import {
  IconoAlerta,
  IconoCasos,
  IconoEscudo,
  IconoInicio,
  IconoLista,
  IconoMas,
  IconoMensaje,
} from "@/components/iconos";
import { RESORTE } from "@/components/movimiento";
import { DatosSimulados, LogoQuita } from "@/components/navegacion";
import {
  CASO_EJEMPLO,
  INICIO,
  leerSesionCliente,
  NOMBRE_ROL,
  type Rol,
  type Sesion,
} from "@/lib/sesion";

type Icono = (p: { className?: string }) => React.ReactNode;
interface Item {
  href: string;
  nombre: string;
  Icono: Icono;
  activa: (ruta: string) => boolean;
  /** En celular la barra inferior muestra solo cinco: el resto queda en el escritorio. */
  soloEscritorio?: boolean;
}

const IconoSalir: Icono = ({ className }) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.8}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <path d="M14 4.5H6.5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1H14M10 12h10M16.5 8.5 20 12l-3.5 3.5" />
  </svg>
);

const IconoAbogado: Icono = ({ className }) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.8}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <circle cx="12" cy="8" r="3.5" />
    <path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5M12 14.5l-1.2 2.5L12 20l1.2-3-1.2-2.5Z" />
  </svg>
);

const IconoCalculadora: Icono = ({ className }) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.8}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <rect x="5" y="3.5" width="14" height="17" rx="2" />
    <path d="M8.5 7.5h7M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 15.5h.01M12 15.5h.01M15.5 15.5h.01" />
  </svg>
);

const CLAVE_CASO = "quita:caso";

/** Caso de la persona: el de la URL si está en /mi/[id]; si no, el último que abrió; si no, el de ejemplo. */
function useCasoPersona(ruta: string) {
  const enRuta = ruta.match(/^\/mi\/([^/]+)/)?.[1] ?? null;
  const [guardado, setGuardado] = useState<string | null>(null);
  useEffect(() => {
    if (enRuta) localStorage.setItem(CLAVE_CASO, enRuta);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage solo existe en el cliente
    else setGuardado(localStorage.getItem(CLAVE_CASO));
  }, [enRuta]);
  return enRuta ?? guardado ?? CASO_EJEMPLO;
}

function itemsPersona(caso: string): { principal: Item[]; extra: Item[] } {
  const en = (sub: string) => (r: string) => r.startsWith(`/mi/${caso}/${sub}`);
  return {
    principal: [
      {
        href: `/mi/${caso}/semaforo`,
        nombre: "Mi diagnóstico",
        Icono: IconoInicio,
        activa: en("semaforo"),
      },
      {
        href: `/mi/${caso}/plan`,
        nombre: "Mi plan",
        Icono: IconoLista,
        activa: (r) =>
          ["plan", "repactacion", "llamada", "pago", "listo"].some((s) =>
            r.startsWith(`/mi/${caso}/${s}`),
          ),
      },
      {
        href: `/mi/${caso}/alertas`,
        nombre: "Alertas",
        Icono: IconoAlerta,
        activa: en("alertas"),
      },
      {
        href: `/mi/${caso}/suscripcion`,
        nombre: "Suscripción",
        Icono: IconoEscudo,
        activa: en("suscripcion"),
        soloEscritorio: true,
      },
    ],
    extra: [
      {
        href: `/mi/${caso}/abogado`,
        nombre: "Hablar con un abogado",
        Icono: IconoAbogado,
        activa: en("abogado"),
      },
      {
        href: `/mi/${caso}/credito`,
        nombre: "Simular un crédito",
        Icono: IconoCalculadora,
        activa: en("credito"),
        soloEscritorio: true,
      },
      {
        href: "/revisar",
        nombre: "Revisar un mensaje",
        Icono: IconoMensaje,
        activa: (r) => r.startsWith("/revisar"),
      },
      {
        href: "/empezar",
        nombre: "Nuevo diagnóstico",
        Icono: IconoMas,
        activa: (r) => r.startsWith("/empezar"),
        soloEscritorio: true,
      },
    ],
  };
}

const ITEMS_ESTUDIO: { principal: Item[]; extra: Item[] } = {
  principal: [
    {
      href: "/estudio",
      nombre: "Resumen",
      Icono: IconoInicio,
      activa: (r) => r.startsWith("/estudio"),
    },
    {
      href: "/casos",
      nombre: "Casos",
      Icono: IconoCasos,
      activa: (r) => r.startsWith("/casos"),
    },
  ],
  extra: [],
};

function useSesion(ruta: string) {
  const [sesion, setSesion] = useState<Sesion | null>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- la cookie solo existe en el cliente
  useEffect(() => setSesion(leerSesionCliente()), [ruta]);
  return sesion;
}

/** Botón del riel: ícono de 24 px en una pastilla de 56 px; la etiqueta aparece a la derecha al pasar el mouse o con foco. */
function BotonRiel({
  item,
  on,
  grupo,
}: {
  item: Item;
  on: boolean;
  grupo: string;
}) {
  const { href, nombre, Icono } = item;
  return (
    <li className="group relative">
      <Link
        href={href}
        aria-label={nombre}
        aria-current={on ? "page" : undefined}
        className={`relative grid h-12 w-12 place-items-center rounded-xl outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-acento ${
          on ? "text-texto" : "text-suave hover:bg-hundido/60 hover:text-texto"
        }`}
      >
        {on && (
          <motion.span
            layoutId={`riel-${grupo}`}
            transition={RESORTE}
            className="absolute inset-0 rounded-xl bg-hundido"
            aria-hidden="true"
          />
        )}
        <Icono className="relative h-6 w-6" />
      </Link>
      <span
        role="tooltip"
        className="pointer-events-none absolute top-1/2 left-[60px] z-50 -translate-y-1/2 translate-x-[-4px] rounded-lg bg-texto px-2.5 py-1.5 text-[13px] font-medium whitespace-nowrap text-white opacity-0 shadow-lg transition duration-150 group-hover:translate-x-0 group-hover:opacity-100 group-focus-within:translate-x-0 group-focus-within:opacity-100"
      >
        {nombre}
      </span>
    </li>
  );
}

function Seccion({
  titulo,
  items,
  ruta,
  grupo,
}: {
  titulo: string;
  items: Item[];
  ruta: string;
  grupo: string;
}) {
  if (!items.length) return null;
  return (
    <div className="grid justify-items-center gap-2">
      <p className="text-[11px] font-semibold tracking-[0.08em] text-tenue uppercase">
        {titulo}
      </p>
      <ul className="grid gap-1.5">
        {items.map((it) => (
          <BotonRiel
            key={it.href}
            item={it}
            on={it.activa(ruta)}
            grupo={grupo}
          />
        ))}
      </ul>
    </div>
  );
}

/** Riel lateral (md+). Lee la ruta: va dentro de <Suspense> (cacheComponents). */
function Riel({ rol }: { rol: Rol }) {
  const ruta = usePathname();
  const sesion = useSesion(ruta);
  const caso = useCasoPersona(ruta);
  const { principal, extra } =
    rol === "persona" ? itemsPersona(caso) : ITEMS_ESTUDIO;
  return (
    <>
      <nav className="grid gap-5">
        <Seccion titulo="Principal" items={principal} ruta={ruta} grupo={rol} />
        <Seccion titulo="Ayuda" items={extra} ruta={ruta} grupo={rol} />
      </nav>
      <div className="mt-auto grid justify-items-center gap-3">
        {sesion && (
          <span
            title={`${sesion.nombre ?? "Sesión demo"} · ${NOMBRE_ROL[sesion.rol]}`}
            className="grid h-10 w-10 place-items-center rounded-full bg-acento/10 text-sm font-semibold text-acento"
          >
            {(sesion.nombre ?? (rol === "persona" ? "P" : "E"))
              .slice(0, 1)
              .toUpperCase()}
          </span>
        )}
      </div>
    </>
  );
}

/** Barra inferior (celular). También lee la ruta. */
function BarraInferior({ rol }: { rol: Rol }) {
  const ruta = usePathname();
  const caso = useCasoPersona(ruta);
  const { principal, extra } =
    rol === "persona" ? itemsPersona(caso) : ITEMS_ESTUDIO;
  return (
    <ul className="mx-auto flex max-w-[560px] justify-around px-2">
      {[...principal, ...extra]
        .filter((it) => !it.soloEscritorio)
        .map(({ href, nombre, Icono, activa }) => {
          const on = activa(ruta);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={on ? "page" : undefined}
                className={`flex w-[72px] flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${on ? "text-acento" : "text-suave"}`}
              >
                <Icono className="h-6 w-6" />
                <span className="truncate">
                  {nombre
                    .replace("Revisar un mensaje", "Revisar")
                    .replace("Nuevo diagnóstico", "Nuevo")
                    .replace("Hablar con un abogado", "Abogado")}
                </span>
              </Link>
            </li>
          );
        })}
    </ul>
  );
}

/** Inicio de cada cuenta (sin leer la ruta): la persona, su diagnóstico; el estudio, su resumen. */
const INICIO_CUENTA: Record<Rol, string> = {
  persona: INICIO.persona,
  estudio: INICIO.estudio,
};

export function Carcasa({
  rol,
  children,
}: {
  rol: Rol;
  children: React.ReactNode;
}) {
  const inicio = INICIO_CUENTA[rol];
  return (
    <div className="min-h-dvh bg-fondo">
      <aside
        style={{ viewTransitionName: "site-header" }}
        aria-label={rol === "persona" ? "Tu cuenta" : "Secciones del estudio"}
        className="fixed inset-y-0 left-0 z-40 hidden w-[88px] flex-col items-center border-r border-linea bg-panel py-5 md:flex"
      >
        <Link
          href={inicio}
          aria-label="Quita, ir al inicio de tu cuenta"
          className="mb-5 rounded-lg p-1"
        >
          <LogoQuita className="h-5 w-auto" />
        </Link>
        <Suspense fallback={<div className="flex-1" />}>
          <Riel rol={rol} />
        </Suspense>
        <ul className="mt-3">
          <li className="group relative">
            {/* /salir es un Route Handler: <a> para que no se precargue. */}
            <a
              href={`/salir?rol=${rol}`}
              aria-label="Salir"
              className="grid h-12 w-12 place-items-center rounded-2xl text-suave transition-colors duration-150 hover:bg-hundido/60 hover:text-texto"
            >
              <IconoSalir className="h-6 w-6" />
            </a>
            <span className="pointer-events-none absolute top-1/2 left-[60px] z-50 -translate-y-1/2 rounded-lg bg-texto px-2.5 py-1.5 text-[13px] font-medium whitespace-nowrap text-white opacity-0 shadow-lg transition duration-150 group-hover:opacity-100">
              Salir
            </span>
          </li>
        </ul>
      </aside>

      <div className="md:pl-[88px]">
        {/* Franja superior: de quién es la vista y el aviso de datos simulados (fijo, C28) */}
        <div className="mx-auto flex h-14 max-w-[1280px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-10">
          <Link
            href={inicio}
            className="rounded-lg p-1 md:hidden"
            aria-label="Quita, ir al inicio de tu cuenta"
          >
            <LogoQuita className="h-6 w-auto" />
          </Link>
          <p className="hidden text-sm text-suave md:block">
            {rol === "persona" ? "Tu cuenta" : "Quita para estudios"}
          </p>
          <div className="flex items-center gap-2">
            <DatosSimulados />
            <a
              href={`/salir?rol=${rol}`}
              className="rounded-full px-3 py-1.5 text-sm text-tenue hover:bg-hundido hover:text-texto md:hidden"
            >
              Salir
            </a>
          </div>
        </div>
        {children}
      </div>

      <nav
        aria-label="Secciones"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-linea bg-panel/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      >
        <Suspense fallback={<div className="h-14" />}>
          <BarraInferior rol={rol} />
        </Suspense>
      </nav>
    </div>
  );
}
