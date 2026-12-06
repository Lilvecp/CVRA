"use client";

/**
 * Login demo que separa las dos vistas (persona / estudio de abogados), con el lenguaje de la portada
 *. Dos partes, como el héroe:
 *   cielo  el mosaico de la portada (CieloMosaico "color", el único canvas de la pantalla) con el logo blanco,
 *          un rótulo de vidrio, un titular liviano y los mensajes de valor del rol (Carrusel). En móvil queda
 *          como una franja corta arriba, solo con el logo y el rótulo.
 *   hoja   un solo fondo claro y limpio (#f8f9fb), sin canaletas ni columna (en media pantalla competían):
 *          selector de rol, formulario y salidas.
 *
 * Es modo demo: cualquier correo y contraseña no vacíos entran; solo se guarda el rol (cookie).
 */
import { motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { IconoCandado, IconoFlechaDerecha } from "@/components/iconos";
import { CieloMosaico } from "@/components/landing/mosaico";
import { useReducirMovimiento } from "@/components/landing/reducir";
import { RESORTE } from "@/components/movimiento";
import { LogoQuita } from "@/components/navegacion";
import { Boton } from "@/components/ui";
import { Campo } from "@/components/entrar/campo";
import { Cruce } from "@/components/entrar/cruce";
import { Carrusel } from "@/components/entrar/carrusel";
import {
  IconoOjo,
  IconoOjoCerrado,
  IconoSobre,
} from "@/components/entrar/iconos";
import { guardarRespuestas, olvidarCasoGuardado } from "@/lib/quita";
import {
  CASO_EJEMPLO,
  DEMO_PERSONA,
  destinoSeguro,
  EJEMPLO_RESPUESTAS,
  entrar,
  INICIO,
  NOMBRE_ROL,
  urlEntrar,
  type Rol,
  type Sesion,
} from "@/lib/sesion";

/**
 * El caso de ejemplo (CASO_EJEMPLO) sale de los casos sintéticos, que el backend no siembra al arrancar.
 * Si un reinicio lo borró, se generan aquí para que la cuenta demo no caiga en "no encontramos".
 */
async function asegurarCasoEjemplo() {
  try {
    const r = await fetch(`/api/backend/casos/${CASO_EJEMPLO}/completo`, {
      cache: "no-store",
    });
    if (r.status !== 404) return;
    // La API se reinició (deploy en Render): el caso vuelve con otros ids de deuda.
    olvidarCasoGuardado(CASO_EJEMPLO);
    await fetch("/api/backend/demo/sinteticos?n=99", { method: "POST" });
  } catch {
    /* sin backend: el semáforo muestra su propio error */
  }
}

const COPY: Record<
  Rol,
  {
    kicker: string;
    cielo: string;
    titulo: string;
    bajada: string;
    boton: string;
  }
> = {
  persona: {
    kicker: "Empieza tu camino",
    cielo: "Tus deudas, con la ley de tu lado",
    titulo: "Entra y sigue tu plan",
    bajada: "Tu semáforo, tu plan y tus acuerdos, donde los dejaste.",
    boton: "Entrar",
  },
  estudio: {
    kicker: "Para estudios de abogados",
    cielo: "Casos que llegan leídos y con la ley citada",
    titulo: "Entra a la bandeja de tu estudio",
    bajada: "Casos con el informe ya leído y cada deuda revisada con la ley.",
    boton: "Entrar al estudio",
  },
};

const DEMO: Record<Rol, { correo: string; clave: string; nombre: string }> = {
  persona: {
    correo: "camila.soto@demo.quita.cl",
    clave: "demo-quita",
    nombre: "Camila",
  },
  estudio: {
    correo: "bandeja@estudio-demo.cl",
    clave: "demo-quita",
    nombre: "Estudio demo",
  },
};

const OPCIONES: { id: Rol; nombre: string }[] = [
  { id: "persona", nombre: "Soy persona" },
  { id: "estudio", nombre: "Soy estudio de abogados" },
];

/** Rótulo de vidrio sobre el cielo (el de "4.011.868 personas morosas" del héroe). */
const CHIP_VIDRIO =
  "inline-flex items-center gap-2 rounded-[5px] bg-white/10 px-2.5 py-1 font-mono text-[10.5px] tracking-[0.1em] text-white uppercase ring-1 ring-white/25 backdrop-blur-md [@media(prefers-reduced-transparency:reduce)]:bg-[#4d6478]";

/** "camila.soto@..." → "Camila" (solo para saludar en la barra). */
function nombreDesdeCorreo(correo: string): string | null {
  const base = correo.split("@")[0]?.split(/[._-]/)[0]?.trim();
  if (!base) return null;
  return base.charAt(0).toUpperCase() + base.slice(1).toLowerCase();
}

export function Entrar({
  rolInicial,
  next,
  sesion,
}: {
  rolInicial: Rol;
  next: string | null;
  sesion: Sesion | null;
}) {
  const router = useRouter();
  const quieto = useReducirMovimiento();
  const [rol, setRol] = useState<Rol>(rolInicial);
  const [correo, setCorreo] = useState("");
  const [clave, setClave] = useState("");
  const [ver, setVer] = useState(false);
  const [errores, setErrores] = useState<{ correo?: string; clave?: string }>(
    {},
  );
  const [escribiendo, setEscribiendo] = useState(false);
  const [pendiente, iniciar] = useTransition();
  const refCorreo = useRef<HTMLInputElement>(null);
  const refClave = useRef<HTMLInputElement>(null);
  const temporizadores = useRef<number[]>([]);

  useEffect(
    () => () => temporizadores.current.forEach((t) => window.clearTimeout(t)),
    [],
  );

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
        if (!sessionStorage.getItem(`quita:${CASO_EJEMPLO}:respuestas`))
          guardarRespuestas(CASO_EJEMPLO, { ...EJEMPLO_RESPUESTAS });
      } catch {
        /* sin sessionStorage: el semáforo pedirá los números */
      }
    }
    iniciar(async () => {
      if (destino.startsWith(`/mi/${CASO_EJEMPLO}/`))
        await asegurarCasoEjemplo();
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
    const pedido = r === rol ? next : null;
    // Persona sin ruta de vuelta: al ejemplo del guion. Con ruta (p. ej. /empezar del guion) se respeta.
    const destino = r === "persona" && !pedido ? DEMO_PERSONA : destinoSeguro(r, pedido);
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
      const t = window.setTimeout(
        () => {
          if (n <= demo.correo.length) setCorreo(demo.correo.slice(0, n));
          else setClave(demo.clave.slice(0, n - demo.correo.length));
        },
        120 + n * paso,
      );
      temporizadores.current.push(t);
    }
    const fin = window.setTimeout(
      () => {
        setEscribiendo(false);
        irA(r, demo.nombre, destino);
      },
      120 + total * paso + 260,
    );
    temporizadores.current.push(fin);
  }

  function crearCuenta() {
    if (ocupado) return;
    irA("persona", null, "/empezar");
  }

  const otro: Rol = rol === "persona" ? "estudio" : "persona";

  return (
    // Capa propia a pantalla completa (el login no lleva la barra del sitio).
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[#f8f9fb]">
      <div className="flex min-h-[100dvh] flex-col lg:grid lg:grid-cols-2">
        <Cielo rol={rol} kicker={copy.kicker} titular={copy.cielo} />

        {/* Hoja: un solo fondo claro, limpio. */}
        <div className="flex flex-1 bg-[#f8f9fb] lg:min-h-[100dvh]">
          <main className="relative mx-auto flex w-full flex-col">
            <div className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center px-5 pt-14 pb-10 sm:px-0 lg:py-20">
              {sesion && <SesionActiva sesion={sesion} next={next} />}

              <SelectorRol valor={rol} onCambio={cambiarRol} />

              <Cruce clave={rol} className="mt-9">
                <header>
                  <h1 className="text-[2.1rem] leading-[1.04] font-medium tracking-[-0.04em] text-balance text-texto sm:text-[2.4rem]">
                    {copy.titulo}
                  </h1>
                  <p className="mt-3 text-[15.5px] leading-relaxed text-pretty text-suave">
                    {copy.bajada}
                  </p>
                </header>
              </Cruce>

              <form
                onSubmit={enviar}
                noValidate
                className="mt-8 flex flex-col gap-3.5"
                aria-busy={ocupado || undefined}
              >
                <Campo
                  ref={refCorreo}
                  id="correo"
                  etiqueta="Correo"
                  tipo="email"
                  inputMode="email"
                  autoComplete="username"
                  placeholder="nombre@correo.cl"
                  valor={correo}
                  onCambio={(v) => {
                    setCorreo(v);
                    if (errores.correo)
                      setErrores((e) => ({ ...e, correo: undefined }));
                  }}
                  error={errores.correo}
                  icono={<IconoSobre className="h-[18px] w-[18px]" />}
                />
                <Campo
                  ref={refClave}
                  id="clave"
                  etiqueta="Contraseña"
                  tipo={ver ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  valor={clave}
                  onCambio={(v) => {
                    setClave(v);
                    if (errores.clave)
                      setErrores((e) => ({ ...e, clave: undefined }));
                  }}
                  error={errores.clave}
                  accion={
                    <button
                      type="button"
                      onClick={() => setVer((v) => !v)}
                      aria-label={
                        ver ? "Ocultar contraseña" : "Mostrar contraseña"
                      }
                      aria-pressed={ver}
                      className="grid h-11 w-11 place-items-center rounded-full text-tenue transition-colors duration-150 hover:bg-hundido hover:text-texto"
                    >
                      {ver ? (
                        <IconoOjoCerrado className="h-[18px] w-[18px]" />
                      ) : (
                        <IconoOjo className="h-[18px] w-[18px]" />
                      )}
                    </button>
                  }
                />

                <Boton
                  type="submit"
                  cargando={pendiente}
                  disabled={escribiendo}
                  className="group mt-2 !h-12 w-full"
                >
                  <Cruce clave={copy.boton} como="span" duracion={0.4}>
                    {copy.boton}
                  </Cruce>
                  {!pendiente && (
                    <IconoFlechaDerecha className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                  )}
                </Boton>

                <p className="flex items-center justify-center gap-1.5 text-[13px] text-tenue">
                  <IconoCandado className="h-3.5 w-3.5" />
                  Demo: no se guarda tu contraseña.
                </p>
              </form>

              <div className="my-6 flex items-center gap-4" aria-hidden="true">
                <span className="h-px flex-1 bg-linea" />
                <span className="text-[13px] text-tenue">o</span>
                <span className="h-px flex-1 bg-linea" />
              </div>

              <div className="flex flex-col items-center gap-2">
                <Boton
                  variante="secundario"
                  className="!h-12 w-full"
                  onClick={() => entrarDemo(rol)}
                  disabled={ocupado}
                >
                  {escribiendo
                    ? "Entrando con la cuenta demo…"
                    : "Entrar con la cuenta demo"}
                </Boton>
                <button
                  type="button"
                  onClick={() => entrarDemo(otro)}
                  disabled={ocupado}
                  className="group inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-[14px] font-medium text-suave transition-colors duration-150 hover:text-acento disabled:opacity-50"
                >
                  <Cruce clave={otro} como="span" duracion={0.4}>
                    {otro === "estudio"
                      ? "Ver la demo del estudio de abogados"
                      : "Ver la demo como persona"}
                  </Cruce>
                  <IconoFlechaDerecha className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
                </button>
              </div>
            </div>

            <Cruce
              clave={rol}
              duracion={0.4}
              className="border-t border-linea px-5 py-5 text-[14px] text-suave sm:px-8"
            >
              {rol === "persona" ? (
                <p>
                  ¿No tienes cuenta?{" "}
                  <button
                    type="button"
                    onClick={crearCuenta}
                    disabled={ocupado}
                    className="font-medium text-acento hover:underline disabled:opacity-50"
                  >
                    Crear cuenta
                  </button>
                </p>
              ) : (
                <p>
                  ¿Buscas ayuda con tus deudas?{" "}
                  <button
                    type="button"
                    onClick={() => cambiarRol("persona")}
                    disabled={ocupado}
                    className="font-medium text-acento hover:underline disabled:opacity-50"
                  >
                    Entra como persona
                  </button>
                </p>
              )}
            </Cruce>
          </main>
        </div>
      </div>
    </div>
  );
}

/**
 * El cielo de la portada: mitad izquierda a sangre (fija al hacer scroll) en escritorio, franja corta arriba
 * en móvil. El mouse ilumina las nubes en todo el panel (el canvas escucha a su padre, este aside).
 */
function Cielo({
  rol,
  kicker,
  titular,
}: {
  rol: Rol;
  kicker: string;
  titular: string;
}) {
  const chip = (
    <span className={CHIP_VIDRIO}>
      <span
        className="h-1.5 w-1.5 rounded-full bg-[#a9c2ff] shadow-[0_0_8px_1px_rgba(169,194,255,0.9)]"
        aria-hidden="true"
      />
      {kicker}
    </span>
  );
  return (
    <aside className="relative isolate h-40 flex-none overflow-hidden border-b border-linea bg-[#7f98a3] text-white sm:h-48 lg:sticky lg:top-0 lg:h-[100dvh] lg:border-b-0">
      <CieloMosaico
        tono="color"
        celda={4}
        posicion={[0.7, 0.62]}
        zoom={1.08}
        zoomMovil={1}
        className="-z-20"
      />
      {/* Velo azul apenas más oscuro arriba, para leer el logo y el titular (como en el héroe) */}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgba(16,36,96,0.34)_0%,rgba(16,36,96,0.12)_36%,transparent_58%)]"
      />

      <div className="flex h-full flex-col p-5 sm:p-8 lg:p-10 xl:p-14">
        <div className="flex items-start justify-between gap-4">
          <Link
            href="/"
            aria-label="Quita, ir al inicio"
            className="foco-claro -m-1 rounded-lg p-1"
          >
            <LogoQuita
              variante="blanco"
              className="h-10 w-auto drop-shadow-[0_1px_12px_rgba(10,25,60,0.35)] sm:h-12 lg:h-14"
            />
          </Link>
          <span className="pt-1 lg:hidden">{chip}</span>
        </div>

        <div className="mt-[12vh] hidden lg:block">
          <Cruce clave={rol} duracion={0.6}>
            <div>
              {chip}
              <p className="mt-6 max-w-[13ch] text-[clamp(2.6rem,4.1vw,3.75rem)] leading-[1.02] font-medium tracking-[-0.045em] text-balance text-white [text-shadow:0_1px_24px_rgba(20,36,80,0.22)]">
                {titular}
              </p>
            </div>
          </Cruce>
        </div>

        <div className="mt-auto hidden pt-10 lg:block">
          <Carrusel rol={rol} />
        </div>
      </div>
    </aside>
  );
}

/** Control segmentado de rol con pastilla que se desliza (layoutId); el activo lleva el punto azul. */
function SelectorRol({
  valor,
  onCambio,
}: {
  valor: Rol;
  onCambio: (r: Rol) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label="¿Cómo quieres entrar?"
      className="grid grid-cols-[auto_1fr] gap-1 rounded-full bg-hundido p-1 ring-1 ring-linea ring-inset"
    >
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
              if (
                ["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp"].includes(
                  e.key,
                )
              ) {
                e.preventDefault();
                const sig = o.id === "persona" ? "estudio" : "persona";
                onCambio(sig);
                (
                  e.currentTarget.parentElement?.querySelector(
                    `[data-rol="${sig}"]`,
                  ) as HTMLButtonElement | null
                )?.focus();
              }
            }}
            data-rol={o.id}
            className={`relative flex h-10 items-center justify-center rounded-full px-3 text-[14px] font-medium tracking-[-0.01em] whitespace-nowrap transition-colors duration-150 sm:px-5 sm:text-[14.5px] ${
              activa ? "text-texto" : "text-suave hover:text-texto"
            }`}
          >
            {activa && (
              <motion.span
                layoutId="rol-entrar"
                transition={RESORTE}
                className="absolute inset-0 rounded-full bg-panel shadow-panel"
                aria-hidden="true"
              />
            )}
            <span className="relative inline-flex items-center gap-2">
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rounded-full transition-colors duration-150 ${activa ? "bg-acento" : "bg-tenue/35"}`}
              />
              {o.nombre}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Aviso cuando ya hay sesión: seguir donde iba o salir. Es el panel azul lavado de la pantalla. */
function SesionActiva({
  sesion,
  next,
}: {
  sesion: Sesion;
  next: string | null;
}) {
  const destino = destinoSeguro(sesion.rol, next) || INICIO[sesion.rol];
  return (
    <div
      role="status"
      className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-acentosuave px-4 py-3 text-[14px] text-texto ring-1 ring-acento/15 ring-inset"
    >
      <span className="min-w-0 flex-1">
        Ya entraste como{" "}
        <strong className="font-medium">
          {sesion.nombre
            ? `${sesion.nombre} (${NOMBRE_ROL[sesion.rol]})`
            : NOMBRE_ROL[sesion.rol]}
        </strong>
        .
      </span>
      <span className="flex items-center gap-1">
        <Link
          href={destino}
          transitionTypes={["nav-forward"]}
          className="rounded-full px-3 py-1.5 font-medium text-acento hover:bg-panel"
        >
          Continuar
        </Link>
        {/* <a>, no <Link>: /salir es un Route Handler y no debe precargarse. */}
        <a
          href={`/salir?rol=${sesion.rol}`}
          className="rounded-full px-3 py-1.5 font-medium text-suave hover:bg-panel hover:text-texto"
        >
          Salir
        </a>
      </span>
    </div>
  );
}
