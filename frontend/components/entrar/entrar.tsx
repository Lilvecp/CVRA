"use client";

/**
 * Login demo que separa las dos vistas (persona / estudio de abogados).
 * Izquierda: logo, selector de rol, formulario y salidas. Derecha: fluido WebGL con los mensajes
 * de valor del rol. En móvil el fluido queda como una franja arriba (sin los mensajes).
 *
 * Es modo demo: cualquier correo y contraseña no vacíos entran; solo se guarda el rol (cookie).
 */
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { IconoCandado, IconoFlechaDerecha } from "@/components/iconos";
import { RESORTE, SALIDA } from "@/components/movimiento";
import { DatosSimulados, LogoQuita } from "@/components/navegacion";
import { Boton } from "@/components/ui";
import { Campo } from "@/components/entrar/campo";
import { Carrusel } from "@/components/entrar/carrusel";
import { Fluido } from "@/components/entrar/fluido";
import { IconoOjo, IconoOjoCerrado, IconoSobre } from "@/components/entrar/iconos";
import { guardarRespuestas, olvidarCasoGuardado } from "@/lib/quita";

/**
 * El caso de ejemplo (CASO_EJEMPLO) sale de los casos sintéticos, que el backend no siembra al arrancar.
 * Si un reinicio lo borró, se generan aquí para que la cuenta demo no caiga en "no encontramos".
 */
async function asegurarCasoEjemplo() {
  try {
    const r = await fetch(`/api/backend/casos/${CASO_EJEMPLO}/completo`, { cache: "no-store" });
    if (r.status !== 404) return;
    // La API se reinició (deploy en Render): el caso vuelve con otros ids de deuda.
    olvidarCasoGuardado(CASO_EJEMPLO);
    await fetch("/api/backend/demo/sinteticos?n=99", { method: "POST" });
  } catch {
    /* sin backend: el semáforo muestra su propio error */
  }
}
import { CASO_EJEMPLO, destinoSeguro, EJEMPLO_RESPUESTAS, entrar, INICIO, NOMBRE_ROL, urlEntrar, type Rol, type Sesion } from "@/lib/sesion";

const COPY: Record<Rol, { kicker: string; titulo: string; bajada: string; boton: string }> = {
  persona: {
    kicker: "Empieza tu camino",
    titulo: "Entra y sigue tu plan",
    bajada: "Tu semáforo, tu plan y tus acuerdos, donde los dejaste.",
    boton: "Entrar",
  },
  estudio: {
    kicker: "Para estudios de abogados",
    titulo: "Entra a la bandeja de tu estudio",
    bajada: "Casos con el informe ya leído y cada deuda revisada con la ley.",
    boton: "Entrar al estudio",
  },
};

const DEMO: Record<Rol, { correo: string; clave: string; nombre: string }> = {
  persona: { correo: "camila.soto@demo.quita.cl", clave: "demo-quita", nombre: "Camila" },
  estudio: { correo: "bandeja@estudio-demo.cl", clave: "demo-quita", nombre: "Estudio demo" },
};

const OPCIONES: { id: Rol; nombre: string }[] = [
  { id: "persona", nombre: "Soy persona" },
  { id: "estudio", nombre: "Soy estudio de abogados" },
];

/** "camila.soto@..." → "Camila" (solo para saludar en la barra). */
function nombreDesdeCorreo(correo: string): string | null {
  const base = correo.split("@")[0]?.split(/[._-]/)[0]?.trim();
  if (!base) return null;
  return base.charAt(0).toUpperCase() + base.slice(1).toLowerCase();
}

export function Entrar({ rolInicial, next, sesion }: { rolInicial: Rol; next: string | null; sesion: Sesion | null }) {
  const router = useRouter();
  const quieto = useReducedMotion();
  const [rol, setRol] = useState<Rol>(rolInicial);
  const [correo, setCorreo] = useState("");
  const [clave, setClave] = useState("");
  const [ver, setVer] = useState(false);
  const [errores, setErrores] = useState<{ correo?: string; clave?: string }>({});
  const [escribiendo, setEscribiendo] = useState(false);
  const [pendiente, iniciar] = useTransition();
  const refCorreo = useRef<HTMLInputElement>(null);
  const refClave = useRef<HTMLInputElement>(null);
  const temporizadores = useRef<number[]>([]);

  useEffect(() => () => temporizadores.current.forEach((t) => window.clearTimeout(t)), []);

  const ocupado = pendiente || escribiendo;
  const copy = COPY[rol];

  function cambiarRol(nuevo: Rol) {
    if (nuevo === rol || ocupado) return;
    setRol(nuevo);
    setErrores({});
    // La URL refleja la vista elegida (se puede compartir), sin pedir nada al servidor.
    window.history.replaceState(null, "", urlEntrar(nuevo, next));
  }

  function irA(r: Rol, nombre: string | null, destino: string) {
    entrar(r, nombre);
    // El caso de ejemplo necesita las respuestas de la persona para pintar su semáforo.
    if (destino.startsWith(`/mi/${CASO_EJEMPLO}/`)) {
      try {
        if (!sessionStorage.getItem(`quita:${CASO_EJEMPLO}:respuestas`)) guardarRespuestas(CASO_EJEMPLO, { ...EJEMPLO_RESPUESTAS });
      } catch {
        /* sin sessionStorage: el semáforo pedirá los números */
      }
    }
    iniciar(async () => {
      if (destino.startsWith(`/mi/${CASO_EJEMPLO}/`)) await asegurarCasoEjemplo();
      router.push(destino, { transitionTypes: ["nav-forward"] });
    });
  }

  function enviar(e?: React.FormEvent) {
    e?.preventDefault();
    const nuevos: typeof errores = {};
    if (!correo.trim()) nuevos.correo = "Escribe tu correo.";
    if (!clave) nuevos.clave = "Escribe tu contraseña.";
    setErrores(nuevos);
    if (nuevos.correo) return refCorreo.current?.focus();
    if (nuevos.clave) return refClave.current?.focus();
    irA(rol, nombreDesdeCorreo(correo), destinoSeguro(rol, next));
  }

  /** Rellena la cuenta demo del rol (tecleada, salvo con menos movimiento) y entra. */
  function entrarDemo(r: Rol) {
    if (ocupado) return;
    if (r !== rol) cambiarRol(r);
    const demo = DEMO[r];
    setErrores({});
    setVer(false);
    const destino = destinoSeguro(r, r === rol ? next : null);
    if (quieto) {
      setCorreo(demo.correo);
      setClave(demo.clave);
      irA(r, demo.nombre, destino);
      return;
    }
    setEscribiendo(true);
    setCorreo("");
    setClave("");
    const paso = 22;
    const total = demo.correo.length + demo.clave.length;
    for (let n = 1; n <= total; n++) {
      const t = window.setTimeout(() => {
        if (n <= demo.correo.length) setCorreo(demo.correo.slice(0, n));
        else setClave(demo.clave.slice(0, n - demo.correo.length));
      }, 120 + n * paso);
      temporizadores.current.push(t);
    }
    const fin = window.setTimeout(() => {
      setEscribiendo(false);
      irA(r, demo.nombre, destino);
    }, 120 + total * paso + 260);
    temporizadores.current.push(fin);
  }

  function crearCuenta() {
    if (ocupado) return;
    irA("persona", null, "/empezar");
  }

  const otro: Rol = rol === "persona" ? "estudio" : "persona";

  return (
    // Capa propia sobre la barra del sitio: el login es pantalla completa.
    <div className="fixed inset-0 z-50 overflow-y-auto bg-panel">
      <div className="flex min-h-[100dvh] flex-col lg:grid lg:grid-cols-2">
        {/* Panel visual: franja arriba en móvil, mitad derecha a sangre en escritorio. */}
        <aside className="relative isolate h-40 flex-none overflow-hidden rounded-b-[28px] sm:h-48 lg:sticky lg:top-0 lg:order-last lg:h-[100dvh] lg:rounded-none">
          <motion.div
            className="absolute inset-0"
            initial={{ scale: 1.08 }}
            animate={{ scale: 1 }}
            transition={{ duration: 1.4, ease: SALIDA }}
          >
            <Fluido rol={rol} />
          </motion.div>
          <div className="relative flex h-full items-start justify-between gap-4 p-5 lg:hidden">
            <Link href="/" aria-label="Quita, ir al inicio" className="foco-claro rounded-lg p-1">
              <LogoQuita variante="todo-blanco" className="h-10 w-auto" />
            </Link>
            <span className="pt-1.5">
              <DatosSimulados />
            </span>
          </div>
          <div className="pointer-events-none absolute inset-0 hidden items-end p-10 lg:flex xl:p-14">
            <div className="pointer-events-auto w-full">
              <Carrusel rol={rol} />
            </div>
          </div>
        </aside>

        {/* Columna del formulario */}
        <main className="flex flex-1 flex-col px-5 pt-2 pb-8 sm:px-10 lg:min-h-[100dvh] lg:px-14 lg:pt-10 xl:px-20">
          <div className="hidden items-center justify-between gap-4 lg:flex">
            <Link href="/" aria-label="Quita, ir al inicio" className="-ml-1 rounded-lg p-1">
              <LogoQuita className="h-11 w-auto" />
            </Link>
            <DatosSimulados />
          </div>

          <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center py-8 lg:py-12">
            {sesion && <SesionActiva sesion={sesion} next={next} />}

            <SelectorRol valor={rol} onCambio={cambiarRol} />

            <AnimatePresence mode="wait" initial={false}>
              <motion.header
                key={rol}
                initial={{ opacity: 0, y: 8, filter: "blur(4px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                exit={{ opacity: 0, y: -4, filter: "blur(2px)" }}
                transition={{ duration: 0.24, ease: SALIDA }}
                className="mt-9"
              >
                <h1 className="font-display text-[2.25rem] leading-[1.04] font-extrabold tracking-[-0.035em] text-balance text-texto sm:text-[2.6rem]">
                  {copy.titulo}
                </h1>
                <p className="mt-3 text-[16px] leading-relaxed text-suave">{copy.bajada}</p>
              </motion.header>
            </AnimatePresence>

            <form onSubmit={enviar} noValidate className="mt-8 flex flex-col gap-5" aria-busy={ocupado || undefined}>
              <Campo
                ref={refCorreo}
                id="correo"
                etiqueta="Correo"
                tipo="email"
                inputMode="email"
                autoComplete="username"
                valor={correo}
                onCambio={(v) => {
                  setCorreo(v);
                  if (errores.correo) setErrores((e) => ({ ...e, correo: undefined }));
                }}
                error={errores.correo}
                icono={<IconoSobre className="h-5 w-5" />}
              />
              <Campo
                ref={refClave}
                id="clave"
                etiqueta="Contraseña"
                tipo={ver ? "text" : "password"}
                autoComplete="current-password"
                valor={clave}
                onCambio={(v) => {
                  setClave(v);
                  if (errores.clave) setErrores((e) => ({ ...e, clave: undefined }));
                }}
                error={errores.clave}
                accion={
                  <button
                    type="button"
                    onClick={() => setVer((v) => !v)}
                    aria-label={ver ? "Ocultar contraseña" : "Mostrar contraseña"}
                    aria-pressed={ver}
                    className="grid h-11 w-11 place-items-center rounded-full text-tenue transition-colors duration-150 hover:bg-hundido hover:text-texto"
                  >
                    {ver ? <IconoOjoCerrado className="h-5 w-5" /> : <IconoOjo className="h-5 w-5" />}
                  </button>
                }
              />

              <Boton type="submit" tamano="lg" cargando={pendiente} disabled={escribiendo} className="mt-1 w-full">
                {copy.boton}
              </Boton>

              <p className="-mt-1 flex items-center justify-center gap-1.5 text-[13px] text-tenue">
                <IconoCandado className="h-4 w-4" />
                Demo: no se guarda tu contraseña.
              </p>
            </form>

            <div className="my-6 flex items-center gap-4 text-[13px] text-tenue" aria-hidden="true">
              <span className="h-px flex-1 bg-linea" />o<span className="h-px flex-1 bg-linea" />
            </div>

            <div className="flex flex-col items-center gap-3">
              <Boton variante="secundario" tamano="lg" className="w-full" onClick={() => entrarDemo(rol)} disabled={ocupado}>
                {escribiendo ? "Entrando con la cuenta demo…" : "Entrar con la cuenta demo"}
              </Boton>
              <button
                type="button"
                onClick={() => entrarDemo(otro)}
                disabled={ocupado}
                className="group inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-[14px] font-medium text-suave transition-colors duration-150 hover:text-acento disabled:opacity-50"
              >
                {otro === "estudio" ? "Ver la demo del estudio de abogados" : "Ver la demo como persona"}
                <IconoFlechaDerecha className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
              </button>
            </div>
          </div>

          <p className="text-[15px] text-suave">
            {rol === "persona" ? (
              <>
                ¿No tienes cuenta?{" "}
                <button type="button" onClick={crearCuenta} disabled={ocupado} className="font-semibold text-acento hover:underline disabled:opacity-50">
                  Crear cuenta
                </button>
              </>
            ) : (
              <>
                ¿Buscas ayuda con tus deudas?{" "}
                <button type="button" onClick={() => cambiarRol("persona")} disabled={ocupado} className="font-semibold text-acento hover:underline disabled:opacity-50">
                  Entra como persona
                </button>
              </>
            )}
          </p>
        </main>
      </div>
    </div>
  );
}

/** Control segmentado de rol con pastilla que se desliza (layoutId). */
function SelectorRol({ valor, onCambio }: { valor: Rol; onCambio: (r: Rol) => void }) {
  return (
    <div role="radiogroup" aria-label="¿Cómo quieres entrar?" className="grid grid-cols-[auto_1fr] gap-1 rounded-full bg-hundido p-1">
      {OPCIONES.map((o) => {
        const activa = o.id === valor;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={activa}
            tabIndex={activa ? 0 : -1}
            onClick={() => onCambio(o.id)}
            onKeyDown={(e) => {
              if (["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp"].includes(e.key)) {
                e.preventDefault();
                const sig = o.id === "persona" ? "estudio" : "persona";
                onCambio(sig);
                (e.currentTarget.parentElement?.querySelector(`[data-rol="${sig}"]`) as HTMLButtonElement | null)?.focus();
              }
            }}
            data-rol={o.id}
            className={`relative flex h-11 items-center justify-center rounded-full px-4 text-[15px] font-semibold whitespace-nowrap transition-colors duration-150 sm:px-5 ${
              activa ? "text-texto" : "text-suave hover:text-texto"
            }`}
          >
            {activa && <motion.span layoutId="rol-entrar" transition={RESORTE} className="absolute inset-0 rounded-full bg-panel shadow-panel" aria-hidden="true" />}
            <span className="relative">{o.nombre}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Aviso cuando ya hay sesión: seguir donde iba o salir. */
function SesionActiva({ sesion, next }: { sesion: Sesion; next: string | null }) {
  const destino = destinoSeguro(sesion.rol, next) || INICIO[sesion.rol];
  return (
    <div role="status" className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl bg-acentosuave px-4 py-3 text-[14px] text-texto">
      <span className="min-w-0 flex-1">
        Ya entraste como <strong className="font-semibold">{sesion.nombre ? `${sesion.nombre} (${NOMBRE_ROL[sesion.rol]})` : NOMBRE_ROL[sesion.rol]}</strong>.
      </span>
      <span className="flex items-center gap-1">
        <Link href={destino} transitionTypes={["nav-forward"]} className="rounded-full px-3 py-1.5 font-semibold text-acento hover:bg-panel">
          Continuar
        </Link>
        {/* <a>, no <Link>: /salir es un Route Handler y no debe precargarse. */}
        <a href={`/salir?rol=${sesion.rol}`} className="rounded-full px-3 py-1.5 font-medium text-suave hover:bg-panel hover:text-texto">
          Salir
        </a>
      </span>
    </div>
  );
}
