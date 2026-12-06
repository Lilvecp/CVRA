"use client";

/**
 * Carcasas de la app, una por rol (no se mezclan vistas):
 *   <Carcasa rol="persona">  /mi/*, /empezar, /revisar
 *   <Carcasa rol="estudio">  /estudio, /casos/*
 *
 * Escritorio (lg+): barra lateral de 256 px con nombres, no solo íconos.
 *   Persona: "Tu camino" (los 5 pasos en orden, con hechos / dónde vas / pendientes; cada paso ya
 *   alcanzado es un enlace a donde lo dejaste) y "Herramientas" (alertas con contador, abogado,
 *   audio del cobrador, crédito, revisar un mensaje). Abajo, el perfil: abre un menú con una sola acción, cerrar
 *   sesión (en rojo y con un paso de confirmación).
 * Celular: barra superior (logo y menú de perfil) y barra inferior de 5.
 * Estilo de la portada: rótulos en mono, filetes finos y el azul Quita en lo que está activo.
 * Los pasos ya no se repiten en una columna de cada pantalla: viven aquí (en celular, arriba de la pantalla).
 */
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useId, useRef, useState } from "react";
import { IconoAlerta, IconoCasos, IconoCheck, IconoChevron, IconoInicio, IconoMensaje, IconoMicrofono } from "@/components/iconos";
import { RESORTE, SUAVE } from "@/components/movimiento";
import { LogoQuita } from "@/components/navegacion";
import { PASOS_RUTA } from "@/components/quita";
import { cuantasImportan, useAlertas } from "@/lib/alertas";
import { leerCamino, pasoDeRuta, recordarPaso, type Camino } from "@/lib/camino";
import { CASO_EJEMPLO, INICIO, leerSesionCliente, NOMBRE_ROL, type Rol, type Sesion } from "@/lib/sesion";

type Icono = (p: { className?: string }) => React.ReactNode;
interface Item {
  href: string;
  nombre: string;
  corto?: string;
  Icono: Icono;
  activa: (ruta: string) => boolean;
  contador?: number;
}

const svg = (d: React.ReactNode): Icono =>
  function IconoSvg({ className }) {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {d}
      </svg>
    );
  };

const IconoSalir = svg(<path d="M14 4.5H6.5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1H14M10 12h10M16.5 8.5 20 12l-3.5 3.5" />);
const IconoAbogado = svg(
  <>
    <circle cx="12" cy="8" r="3.5" />
    <path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5M12 14.5l-1.2 2.5L12 20l1.2-3-1.2-2.5Z" />
  </>,
);
const IconoCalculadora = svg(
  <>
    <rect x="5" y="3.5" width="14" height="17" rx="2" />
    <path d="M8.5 7.5h7M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 15.5h.01M12 15.5h.01M15.5 15.5h.01" />
  </>,
);
const IconoCamino = svg(<path d="M6 20V9a3 3 0 0 1 3-3h9M15 3l3 3-3 3M6 20h.01" />);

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

/** De qué caso contar alertas: de ninguno sin caso propio (en /empezar o con el caso de ejemplo por defecto). */
function casoDeAlertas(rol: Rol, ruta: string, caso: string): string | null {
  if (rol !== "persona" || ruta.startsWith("/empezar")) return null;
  return ruta.startsWith("/mi/") || caso !== CASO_EJEMPLO ? caso : null;
}

/** Hasta dónde llegó la persona en su camino (se guarda en el navegador al pasar por cada paso). */
function useCamino(caso: string, ruta: string): Camino {
  const [camino, setCamino] = useState<Camino>({ max: 0, hrefs: {} });
  useEffect(() => {
    const paso = pasoDeRuta(ruta, caso);
    if (paso !== null) recordarPaso(caso, paso, ruta + window.location.search);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage solo existe en el cliente
    setCamino(leerCamino(caso));
  }, [caso, ruta]);
  return camino;
}

function useSesion(ruta: string) {
  const [sesion, setSesion] = useState<Sesion | null>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- la cookie solo existe en el cliente
  useEffect(() => setSesion(leerSesionCliente()), [ruta]);
  return sesion;
}

function herramientasPersona(caso: string, alertas: number): Item[] {
  const en = (sub: string) => (r: string) => r.startsWith(`/mi/${caso}/${sub}`);
  return [
    { href: `/mi/${caso}/alertas`, nombre: "Alertas", Icono: IconoAlerta, activa: en("alertas"), contador: alertas },
    { href: `/mi/${caso}/abogado`, nombre: "Hablar con un abogado", corto: "Abogado", Icono: IconoAbogado, activa: en("abogado") },
    { href: `/mi/${caso}/audio`, nombre: "Audio del cobrador", corto: "Audio", Icono: IconoMicrofono, activa: en("audio") },
    { href: `/mi/${caso}/credito`, nombre: "Simular un crédito", corto: "Crédito", Icono: IconoCalculadora, activa: en("credito") },
    { href: "/revisar", nombre: "Revisar un mensaje", corto: "Revisar", Icono: IconoMensaje, activa: (r) => r.startsWith("/revisar") },
  ];
}

const ITEMS_ESTUDIO: Item[] = [
  { href: "/estudio", nombre: "Resumen", Icono: IconoInicio, activa: (r) => r.startsWith("/estudio") },
  { href: "/casos", nombre: "Casos", Icono: IconoCasos, activa: (r) => r.startsWith("/casos") },
];

/* ---------- Escritorio ---------- */

function Titulo({ children }: { children: React.ReactNode }) {
  return <p className="px-3 pb-2.5 font-mono text-[10.5px] tracking-[0.12em] text-tenue uppercase">{children}</p>;
}

function FilaNav({ item, on, grupo }: { item: Item; on: boolean; grupo: string }) {
  const { href, nombre, Icono, contador } = item;
  return (
    <li>
      <Link
        href={href}
        aria-current={on ? "page" : undefined}
        className={`relative flex h-11 items-center gap-3 rounded-lg px-3 text-[15px] tracking-[-0.01em] outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-acento ${
          on ? "font-medium text-texto" : "text-suave hover:bg-hundido/70 hover:text-texto"
        }`}
      >
        {on && <motion.span layoutId={`nav-${grupo}`} transition={RESORTE} className="absolute inset-0 rounded-lg bg-acentosuave/70 ring-1 ring-acento/10" aria-hidden="true" />}
        <Icono className={`relative h-5 w-5 flex-none ${on ? "text-acento" : ""}`} />
        <span className="relative min-w-0 flex-1 truncate">{nombre}</span>
        {!!contador && (
          <span className="cifra relative grid h-5 min-w-5 place-items-center rounded-full bg-ilegal px-1.5 text-[11px] font-medium text-white" aria-label={`${contador} por revisar`}>
            {contador}
          </span>
        )}
      </Link>
    </li>
  );
}

/** Los 5 pasos en orden, como una línea de tiempo: hecho (check), dónde vas (azul), pendiente (gris). */
function TuCamino({ caso, ruta, camino }: { caso: string; ruta: string; camino: Camino }) {
  const enPantalla = pasoDeRuta(ruta, caso);
  return (
    <ol aria-label={`Tu camino: paso ${camino.max + 1} de ${PASOS_RUTA.length}, ${PASOS_RUTA[camino.max]}`} className="grid">
      {PASOS_RUTA.map((nombre, i) => {
        const estado = i < camino.max ? "hecha" : i === camino.max ? "actual" : "pendiente";
        const href = camino.hrefs[i];
        const on = enPantalla === i;
        const ultimo = i === PASOS_RUTA.length - 1;
        const contenido = (
          <>
            {on && <motion.span layoutId="nav-camino" transition={RESORTE} className="absolute inset-0 rounded-lg bg-acentosuave/70 ring-1 ring-acento/10" aria-hidden="true" />}
            <span
              className={`relative grid h-6 w-6 flex-none place-items-center rounded-full font-mono text-[11px] ${
                estado === "hecha" ? "bg-tinta text-white" : estado === "actual" ? "bg-acento text-white ring-4 ring-acentosuave" : "border-2 border-linea bg-panel text-tenue"
              }`}
            >
              {estado === "hecha" ? <IconoCheck className="h-3.5 w-3.5" /> : i + 1}
            </span>
            <span className={`relative flex-1 text-[15px] tracking-[-0.01em] ${on || estado === "actual" ? "font-medium text-texto" : estado === "hecha" ? "text-texto" : "text-tenue"}`}>{nombre}</span>
            {estado === "actual" && !on && <span className="relative text-[12px] font-medium text-acento">Sigue aquí</span>}
          </>
        );
        return (
          <li key={nombre} aria-current={on ? "step" : undefined} className="relative">
            {!ultimo && <span aria-hidden="true" className={`absolute top-[34px] left-[23px] h-[22px] w-0.5 rounded-full ${i < camino.max ? "bg-tinta" : "bg-linea"}`} />}
            {href && estado !== "pendiente" ? (
              <Link
                href={href}
                className={`relative flex h-11 items-center gap-3 rounded-lg px-3 outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-acento ${on ? "" : "hover:bg-hundido/70"}`}
              >
                {contenido}
              </Link>
            ) : (
              <span className="relative flex h-11 items-center gap-3 px-3" title={estado === "pendiente" ? "Llegas aquí siguiendo tu plan" : undefined}>
                {contenido}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/* ---------- Perfil: menú de la cuenta ---------- */

/** Menú de la cuenta: una sola acción, cerrar sesión, en rojo y con un paso de confirmación. */
function MenuCuenta({ rol, sesion, hacia }: { rol: Rol; sesion: Sesion | null; hacia: "arriba" | "abajo" }) {
  const [abierto, setAbierto] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  const cancelar = useRef<HTMLButtonElement>(null);
  const salir = useRef<HTMLButtonElement>(null);
  const idMenu = useId();
  const ruta = usePathname();
  const nombre = sesion?.nombre ?? (rol === "persona" ? "Tu cuenta" : "Estudio");

  const cerrar = () => {
    setAbierto(false);
    setConfirmar(false);
  };

  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: PointerEvent) => !caja.current?.contains(e.target as Node) && cerrar();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && cerrar();
    document.addEventListener("pointerdown", fuera);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", fuera);
      document.removeEventListener("keydown", esc);
    };
  }, [abierto]);

  // Foco: al abrir, en "Cerrar sesión"; al pedir confirmación, en "Cancelar" (lo seguro).
  useEffect(() => {
    if (!abierto) return;
    (confirmar ? cancelar : salir).current?.focus();
  }, [abierto, confirmar]);

  // Al navegar, se cierra.
  const [rutaAbierta, setRutaAbierta] = useState(ruta);
  if (rutaAbierta !== ruta) {
    setRutaAbierta(ruta);
    setAbierto(false);
    setConfirmar(false);
  }

  return (
    <div ref={caja} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={abierto}
        aria-controls={idMenu}
        onClick={() => (abierto ? cerrar() : setAbierto(true))}
        className={
          hacia === "arriba"
            ? `flex w-full items-center gap-3 rounded-lg p-2 text-left transition-colors duration-150 hover:bg-hundido ${abierto ? "bg-hundido" : ""}`
            : "grid h-10 w-10 place-items-center rounded-full"
        }
      >
        <span className="grid h-9 w-9 flex-none place-items-center rounded-full bg-acento text-sm font-medium text-white">{nombre.slice(0, 1).toUpperCase()}</span>
        {hacia === "arriba" && (
          <>
            <span className="grid min-w-0 flex-1 leading-tight">
              <span className="truncate text-[15px] font-medium tracking-[-0.01em]">{nombre}</span>
              <span className="truncate text-[13px] text-tenue">{NOMBRE_ROL[rol]}</span>
            </span>
            <IconoChevron className={`h-4 w-4 flex-none text-tenue transition-transform duration-200 ${abierto ? "rotate-90" : "-rotate-90"}`} />
          </>
        )}
      </button>
      <AnimatePresence>
        {abierto && (
          <motion.div
            id={idMenu}
            role="menu"
            aria-label="Tu cuenta"
            initial={{ opacity: 0, y: hacia === "arriba" ? 6 : -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: hacia === "arriba" ? 6 : -6, scale: 0.98 }}
            transition={SUAVE}
            className={`absolute z-50 grid w-64 gap-0.5 rounded-xl bg-panel p-1.5 shadow-[0_16px_40px_-16px_rgba(15,23,42,0.35)] ring-1 ring-linea ${
              hacia === "arriba" ? "bottom-full left-0 mb-2 origin-bottom-left" : "top-full right-0 mt-2 origin-top-right"
            }`}
          >
            <div className="px-3 pt-2 pb-2.5">
              <p className="truncate text-[15px] font-medium tracking-[-0.01em]">{nombre}</p>
              <p className="font-mono text-[10.5px] tracking-[0.08em] text-tenue uppercase">Sesión demo · {NOMBRE_ROL[rol]}</p>
            </div>
            <div className="h-px bg-linea" />
            {confirmar ? (
              <div role="group" aria-label="Confirmar cierre de sesión" className="grid gap-1 px-2.5 pt-2.5 pb-1.5">
                <p className="text-[15px] font-medium tracking-[-0.01em]">¿Cerrar sesión?</p>
                <p className="text-[13px] leading-snug text-tenue">Vuelves a la portada. Para seguir, entras de nuevo con la cuenta demo.</p>
                <div className="mt-2 flex gap-2">
                  <button
                    ref={cancelar}
                    type="button"
                    role="menuitem"
                    onClick={() => setConfirmar(false)}
                    className="h-9 flex-1 rounded-full text-[14px] font-medium text-texto ring-1 ring-linea transition-colors duration-150 ring-inset hover:bg-hundido"
                  >
                    Cancelar
                  </button>
                  {/* /salir es un Route Handler: <a> para que no se precargue. */}
                  <a
                    role="menuitem"
                    href={`/salir?rol=${rol}`}
                    className="grid h-9 flex-1 place-items-center rounded-full bg-ilegal text-[14px] font-medium text-white transition-colors duration-150 hover:bg-[#a72323]"
                  >
                    Sí, cerrar
                  </a>
                </div>
              </div>
            ) : (
              <button
                ref={salir}
                type="button"
                role="menuitem"
                onClick={() => setConfirmar(true)}
                className="flex h-11 w-full items-center gap-3 rounded-lg px-3 text-[15px] font-medium text-ilegal transition-colors duration-150 hover:bg-ilegalbg"
              >
                <IconoSalir className="h-5 w-5" />
                Cerrar sesión
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Barra lateral (lg+). Lee la ruta: va dentro de <Suspense> (cacheComponents). */
function Lateral({ rol }: { rol: Rol }) {
  const ruta = usePathname();
  const sesion = useSesion(ruta);
  const caso = useCasoPersona(ruta);
  const camino = useCamino(caso, ruta);
  const alertasDe = casoDeAlertas(rol, ruta, caso);
  const { datos } = useAlertas(alertasDe);

  return (
    <>
      <nav aria-label={rol === "persona" ? "Tu cuenta" : "Secciones del estudio"} className="grid content-start gap-7 overflow-y-auto px-3">
        {rol === "persona" ? (
          <>
            <div>
              <Titulo>Tu camino</Titulo>
              <TuCamino caso={caso} ruta={ruta} camino={camino} />
            </div>
            <div>
              <Titulo>Herramientas</Titulo>
              <ul className="grid gap-0.5">
                {herramientasPersona(caso, alertasDe ? cuantasImportan(datos) : 0).map((it) => (
                  <FilaNav key={it.href} item={it} on={it.activa(ruta)} grupo="persona" />
                ))}
              </ul>
            </div>
          </>
        ) : (
          <div>
            <Titulo>Estudio</Titulo>
            <ul className="grid gap-0.5">
              {ITEMS_ESTUDIO.map((it) => (
                <FilaNav key={it.href} item={it} on={it.activa(ruta)} grupo="estudio" />
              ))}
            </ul>
          </div>
        )}
      </nav>
      <div className="mt-auto border-t border-linea px-3 pt-3">
        <MenuCuenta rol={rol} sesion={sesion} hacia="arriba" />
      </div>
    </>
  );
}

/* ---------- Celular ---------- */

function MenuMovil({ rol }: { rol: Rol }) {
  const ruta = usePathname();
  const sesion = useSesion(ruta);
  return <MenuCuenta rol={rol} sesion={sesion} hacia="abajo" />;
}

function BarraInferior({ rol }: { rol: Rol }) {
  const ruta = usePathname();
  const caso = useCasoPersona(ruta);
  const camino = useCamino(caso, ruta);
  const alertasDe = casoDeAlertas(rol, ruta, caso);
  const { datos } = useAlertas(alertasDe);
  const items: Item[] =
    rol === "persona"
      ? [
          {
            href: camino.hrefs[camino.max] ?? `/mi/${caso}/semaforo`,
            nombre: "Mi camino",
            Icono: IconoCamino,
            activa: (r) => pasoDeRuta(r, caso) !== null,
          },
          ...herramientasPersona(caso, alertasDe ? cuantasImportan(datos) : 0),
        ]
      : ITEMS_ESTUDIO;
  return (
    <ul className="mx-auto flex max-w-[560px] justify-around px-1">
      {items.map(({ href, nombre, corto, Icono, activa, contador }) => {
        const on = activa(ruta);
        return (
          <li key={nombre} className="min-w-0 max-w-[68px] flex-1">
            <Link
              href={href}
              aria-current={on ? "page" : undefined}
              className={`relative flex w-full flex-col items-center gap-0.5 py-2 text-[11px] font-medium tracking-[-0.01em] ${on ? "text-acento" : "text-suave"}`}
            >
              <Icono className="h-6 w-6" />
              {!!contador && <span className="cifra absolute top-1 right-3 grid h-4 min-w-4 place-items-center rounded-full bg-ilegal px-1 text-[10px] font-medium text-white">{contador}</span>}
              <span className="truncate">{corto ?? nombre}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function Carcasa({ rol, children }: { rol: Rol; children: React.ReactNode }) {
  const inicio = INICIO[rol];
  return (
    <div className="min-h-dvh bg-fondo">
      <aside
        style={{ viewTransitionName: "site-header" }}
        className="fixed inset-y-0 left-0 z-40 hidden w-[256px] flex-col border-r border-linea bg-panel pt-6 pb-4 lg:flex"
      >
        <div className="mb-7 flex items-center px-5">
          <Link href={inicio} aria-label="Quita, ir al inicio de tu cuenta" className="-ml-1 rounded-lg p-1">
            <LogoQuita className="h-12 w-auto" />
          </Link>
        </div>
        <Suspense fallback={<div className="flex-1" />}>
          <Lateral rol={rol} />
        </Suspense>
      </aside>

      <div className="pb-20 lg:pb-0 lg:pl-[256px]">
        {/* Celular y tablet: barra superior con logo y menú de la cuenta */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-linea bg-fondo/90 px-4 backdrop-blur sm:px-6 lg:hidden">
          <Link href={inicio} className="rounded-lg p-1" aria-label="Quita, ir al inicio de tu cuenta">
            <LogoQuita className="h-8 w-auto" />
          </Link>
          <Suspense fallback={<span className="h-10 w-10" />}>
            <MenuMovil rol={rol} />
          </Suspense>
        </header>
        {children}
      </div>

      <nav aria-label="Secciones" className="fixed inset-x-0 bottom-0 z-40 border-t border-linea bg-panel/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        <Suspense fallback={<div className="h-14" />}>
          <BarraInferior rol={rol} />
        </Suspense>
      </nav>
    </div>
  );
}
