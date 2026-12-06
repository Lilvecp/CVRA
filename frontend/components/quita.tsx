"use client";

/**
 * Carcasa de las pantallas de la persona (spec 6.3).
 *
 *   <PantallaPersona paso? atras? lateral? className?>
 *       main con transición de página, a lo ancho del área (hasta 1180 px). Escritorio (lg): dos
 *       columnas [contenido | 320-360 px]; a la derecha va `lateral` (sticky) o, si no se pasa, el
 *       panel del caso (fechas que importan y ayuda); `lateral={false}` deja una sola columna.
 *       Los pasos viven en la barra lateral de la carcasa; en celular, arriba en horizontal (si hay paso).
 *       `lateral` solo se pinta en escritorio: si también debe verse en móvil, la página lo pone en
 *       su flujo con className="lg:hidden". No pinta H1: cada página pone el suyo con .titular.
 *   <TarjetaLateral titulo?>   marco de las tarjetas de la columna derecha
 *   <RutaPasos actual orientacion?>   5 estaciones; muestra el nombre de la siguiente
 *   <PersonaCargando texto forma? paso?>   esqueleto con la forma final ("semaforo" | "lista" | "propuesta" | "pago")
 *   <PersonaError titulo? mensaje accion?={{ href, texto }}>   por defecto "Volver al inicio"
 *   <Norma norma art claro?>   norma citada, chip mono como los de la portada; claro = sobre paneles azules
 *   <Antetitulo punto?>   rótulo mono sobre el H1 (".rotulo" con un punto de color antes), como "● Gratis, sin registrarte"
 *   PASOS_RUTA, PasoRuta (0 Semáforo, 1 Plan, 2 Acuerdo, 3 Pago, 4 Listo)
 *   Compatibilidad: Movil, MovilCargando, MovilError (pantallas aún no migradas).
 */
import { motion } from "motion/react";
import Link from "next/link";
import { IconoAtras, IconoCheck, IconoFlechaDerecha } from "@/components/iconos";
import { RESORTE, Transicion } from "@/components/movimiento";
import { Aviso, Boton, Esqueleto, Girando } from "@/components/ui";
import { mensajeHumano } from "@/lib/api";

export type PasoRuta = 0 | 1 | 2 | 3 | 4;
export const PASOS_RUTA = ["Semáforo", "Plan", "Acuerdo", "Pago", "Listo"] as const;

/* ---------- Ruta de pasos ---------- */

function Punto({ estado, layoutId }: { estado: "hecha" | "actual" | "pendiente"; layoutId: string }) {
  if (estado === "hecha")
    return (
      <span className="grid h-5 w-5 flex-none place-items-center rounded-full bg-tinta text-white">
        <IconoCheck className="h-3 w-3" />
      </span>
    );
  if (estado === "actual")
    return (
      <span className="relative grid h-5 w-5 flex-none place-items-center">
        <motion.span layoutId={layoutId} transition={RESORTE} className="absolute -inset-1 rounded-full bg-acentosuave" />
        <span className="relative h-3 w-3 rounded-full bg-acento" />
      </span>
    );
  return (
    <span className="grid h-5 w-5 flex-none place-items-center">
      <span className="h-3 w-3 rounded-full border-2 border-linea bg-panel" />
    </span>
  );
}

const estadoDe = (i: number, actual: number) => (i < actual ? "hecha" : i === actual ? "actual" : "pendiente");

export function RutaPasos({ actual, orientacion = "vertical" }: { actual: PasoRuta; orientacion?: "vertical" | "horizontal" }) {
  const etiqueta = `Paso ${actual + 1} de ${PASOS_RUTA.length}: ${PASOS_RUTA[actual]}`;

  if (orientacion === "horizontal")
    return (
      <ol aria-label={etiqueta} className="flex w-full items-center gap-2">
        {PASOS_RUTA.map((nombre, i) => {
          const estado = estadoDe(i, actual);
          const siguiente = i === actual + 1;
          const ultimo = i === PASOS_RUTA.length - 1;
          return (
            <li key={nombre} aria-current={estado === "actual" ? "step" : undefined} className={`flex min-w-0 items-center gap-2 ${ultimo ? "flex-none" : "flex-auto"}`}>
              <Punto estado={estado} layoutId="ruta-actual-movil" />
              {estado === "actual" && <span className="text-sm font-medium tracking-[-0.01em] whitespace-nowrap text-texto">{nombre}</span>}
              {siguiente && (
                <span className="flex items-center gap-1 text-sm whitespace-nowrap text-suave">
                  {nombre}
                  <IconoFlechaDerecha className="h-3.5 w-3.5" />
                </span>
              )}
              {estado !== "actual" && !siguiente && <span className="sr-only">{nombre}</span>}
              {!ultimo && <span aria-hidden="true" className={`h-px min-w-2 flex-1 ${i < actual ? "bg-tinta" : "bg-linea"}`} />}
            </li>
          );
        })}
      </ol>
    );

  return (
    <ol aria-label={etiqueta} className="grid">
      {PASOS_RUTA.map((nombre, i) => {
        const estado = estadoDe(i, actual);
        const siguiente = i === actual + 1;
        const ultimo = i === PASOS_RUTA.length - 1;
        return (
          <li key={nombre} aria-current={estado === "actual" ? "step" : undefined} className="relative flex h-11 items-center gap-3">
            {!ultimo && <span aria-hidden="true" className={`absolute top-[32px] left-[9px] h-[24px] w-0.5 rounded-full ${i < actual ? "bg-tinta" : "bg-linea"}`} />}
            <Punto estado={estado} layoutId="ruta-actual" />
            <span
              className={`flex items-center gap-1.5 text-[15px] ${
                estado === "actual" ? "font-medium text-texto" : estado === "hecha" ? "text-texto" : siguiente ? "text-suave" : "text-tenue"
              }`}
            >
              {nombre}
              {siguiente && <IconoFlechaDerecha className="h-3.5 w-3.5" />}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/* ---------- Carcasa ---------- */

export function PantallaPersona({
  paso,
  atras,
  lateral,
  ancho = "angosto",
  children,
  className = "",
}: {
  paso?: PasoRuta;
  atras?: string;
  /** Columna derecha (lg+), solo si la pantalla la pide. Desde la mentoría (estilo QuéPlan) no hay panel por defecto:
   *  una sola columna, sin información de más al lado. Las fechas viven en Alertas y la ayuda en la barra. */
  lateral?: React.ReactNode | false;
  /** Con `lateral={false}`: "angosto" centra una columna de 760 px; "completo" usa todo el ancho (la página arma su grilla). */
  ancho?: "angosto" | "completo";
  children: React.ReactNode;
  className?: string;
}) {
  const conLateral = lateral !== false && lateral !== undefined && lateral !== null;
  return (
    <Transicion>
      <main className="mx-auto w-full max-w-[1180px] px-4 pt-5 pb-16 sm:px-6 sm:pt-8 lg:px-10 lg:pt-10">
        <div
          className={
            conLateral
              ? "grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-10 xl:grid-cols-[minmax(0,1fr)_360px] xl:gap-12"
              : ancho === "completo"
                ? ""
                : "mx-auto max-w-[760px]"
          }
        >
          <div className={`grid min-w-0 content-start gap-4 ${className}`}>
            {paso !== undefined && (
              <div className="mb-2 lg:hidden">
                <RutaPasos actual={paso} orientacion="horizontal" />
              </div>
            )}
            {atras && (
              <Link
                href={atras}
                transitionTypes={["nav-back"]}
                className="-ml-2 inline-flex h-10 w-fit items-center gap-1.5 rounded-full px-2.5 text-sm font-medium text-suave transition-colors duration-150 hover:bg-hundido hover:text-texto"
              >
                <IconoAtras className="h-[18px] w-[18px]" />
                Volver
              </Link>
            )}
            {children}
          </div>
          {conLateral && <aside className="hidden content-start gap-5 lg:sticky lg:top-10 lg:grid">{lateral}</aside>}
        </div>
      </main>
    </Transicion>
  );
}

export { TarjetaLateral } from "@/components/panel-caso";

/* ---------- Estados ---------- */

const FORMAS: Record<"semaforo" | "lista" | "propuesta" | "pago", React.ReactNode> = {
  semaforo: (
    <>
      <div className="flex items-center gap-4">
        <Esqueleto className="h-12 w-28 rounded-full" />
        <Esqueleto className="h-9 flex-1" />
      </div>
      <Esqueleto className="mt-4 h-16 w-48" />
      <Esqueleto className="h-3 rounded-full" />
      <Esqueleto className="mt-4 h-24 rounded-xl" />
      <Esqueleto className="mt-2 h-40 rounded-xl" />
    </>
  ),
  lista: (
    <>
      <Esqueleto className="h-9 w-40" />
      <Esqueleto className="h-24 rounded-xl" />
      <Esqueleto className="h-48 rounded-xl" />
      <Esqueleto className="mt-4 h-6 w-28" />
      <Esqueleto className="h-56 rounded-xl" />
    </>
  ),
  propuesta: (
    <>
      <Esqueleto className="h-9 w-3/4" />
      <Esqueleto className="mt-2 h-16 w-52" />
      <Esqueleto className="h-5 w-64" />
      <Esqueleto className="h-9 w-72" />
      <Esqueleto className="mt-4 h-28 rounded-xl" />
      <Esqueleto className="mt-2 h-14 rounded-full" />
    </>
  ),
  pago: (
    <>
      <Esqueleto className="h-9 w-56" />
      <Esqueleto className="mt-2 h-16 w-44" />
      <Esqueleto className="h-5 w-52" />
      <Esqueleto className="mt-4 h-36 rounded-xl" />
      <Esqueleto className="mt-2 h-14 rounded-full" />
    </>
  ),
};

export function PersonaCargando({ texto, forma = "lista", paso }: { texto: string; forma?: "semaforo" | "lista" | "propuesta" | "pago"; paso?: PasoRuta }) {
  return (
    <PantallaPersona paso={paso} lateral={false}>
      <p role="status" className="flex items-center gap-2 text-sm text-suave">
        <Girando className="h-3.5 w-3.5" />
        {texto}
      </p>
      {FORMAS[forma]}
    </PantallaPersona>
  );
}

export function PersonaError({ titulo, mensaje, accion }: { titulo?: string; mensaje: string; accion?: { href: string; texto: string } }) {
  const humano = mensajeHumano(mensaje);
  const salida = accion ?? { href: "/", texto: "Volver al inicio" };
  return (
    <PantallaPersona lateral={false}>
      <h1 className="titular">{titulo ?? humano.titulo}</h1>
      <Aviso tono="alerta" motivos={titulo ? [mensaje] : humano.motivos} />
      <Boton href={salida.href} direccion="atras" className="mt-2 w-full sm:w-fit">
        {salida.texto}
      </Boton>
    </PantallaPersona>
  );
}

/**
 * Norma citada (p. ej. "Ley 19.496 art. 37"), como los chips mono de la portada: radio chico y filete.
 * `claro` para usarla sobre paneles azules.
 */
export function Norma({ norma, art, claro = false }: { norma: string; art: string; claro?: boolean }) {
  return (
    <span
      className={`inline-flex items-center rounded-[4px] px-2 py-[5px] font-mono text-[11px] leading-none whitespace-nowrap ring-1 ring-inset ${
        claro ? "bg-white/10 text-white ring-white/35" : "bg-panel text-tinta/80 ring-linea"
      }`}
    >
      {norma} art. {art}
    </span>
  );
}

const PUNTO_ANTETITULO = {
  acento: "bg-acento",
  verde: "bg-luzverde",
  ambar: "bg-luzambar",
  roja: "bg-luzroja",
  tinta: "bg-tinta",
} as const;

/** Rótulo mono sobre el titular, con un punto de color antes (como "● Gratis, sin registrarte" de la portada). */
export function Antetitulo({
  children,
  punto = "acento",
  as: Tag = "p",
  id,
  className = "",
}: {
  children: React.ReactNode;
  punto?: keyof typeof PUNTO_ANTETITULO;
  /** "h2" cuando el rótulo es el título de su sección. */
  as?: "p" | "h2" | "h3" | "span";
  id?: string;
  className?: string;
}) {
  return (
    <Tag id={id} className={`flex w-fit items-center gap-2 font-mono text-[10.5px] leading-normal tracking-[0.12em] uppercase ${/\btext-(?!\[)/.test(className) ? "" : "text-suave"} ${className}`}>
      <span aria-hidden="true" className={`h-1.5 w-1.5 flex-none rounded-full ${PUNTO_ANTETITULO[punto]}`} />
      {children}
    </Tag>
  );
}

/* ---------- Compatibilidad (pantallas aún no migradas) ---------- */

/** @deprecated Usar PantallaPersona. Se mantiene para las pantallas que todavía la importan. */
export function Movil({ children, titulo, atras }: { children: React.ReactNode; titulo?: string; atras?: string }) {
  return (
    <main className="mx-auto grid w-full max-w-[560px] gap-4 px-4 pt-4 pb-16 sm:px-6 sm:pt-8">
      {(titulo || atras) && (
        <div className="flex items-center gap-2">
          {atras && (
            <Link
              href={atras}
              transitionTypes={["nav-back"]}
              aria-label="Volver"
              className="-ml-2 grid h-10 w-10 place-items-center rounded-full text-suave transition-colors duration-150 hover:bg-hundido hover:text-texto"
            >
              <IconoAtras className="h-5 w-5" />
            </Link>
          )}
          {titulo && <h1 className="subtitulo">{titulo}</h1>}
        </div>
      )}
      {children}
    </main>
  );
}

/** @deprecated Usar PersonaCargando. */
export function MovilCargando({ texto }: { texto: string }) {
  return (
    <Movil>
      <p role="status" className="flex items-center gap-2 text-sm text-suave">
        <Girando className="h-3.5 w-3.5" />
        {texto}
      </p>
      <Esqueleto className="h-8 w-40" />
      <Esqueleto className="h-56 rounded-xl" />
      <Esqueleto className="h-32 rounded-xl" />
    </Movil>
  );
}

/** @deprecated Usar PersonaError. */
export function MovilError({ mensaje }: { mensaje: string }) {
  const { titulo, motivos } = mensajeHumano(mensaje);
  return (
    <Movil>
      <Aviso tono="alerta" titulo={titulo} motivos={motivos} />
      <Boton href="/" direccion="atras">
        Volver al inicio
      </Boton>
    </Movil>
  );
}
