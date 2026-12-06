"use client";

/**
 * "Pruébalo con tus números": el formulario real de la portada (antes estaba en el héroe). El semáforo
 * se recalcula con nivelLocal en cada tecla. Al enviar guarda el borrador (nunca en la URL) y sigue a /empezar.
 *   ancla ID_HERO ("prueba"); primer campo ID_PRIMER_CAMPO (los llamados de la portada vienen aquí)
 *
 * Lenguaje de hoja técnica (wafer.ai): una tarjeta blanca partida en dos. Izquierda, las placas y los
 * botones; derecha, sobre gris tenue con grilla fina, el semáforo (el único objeto oscuro, como la lámpara
 * de una calle) con sus umbrales en chips mono, y la lectura del % en Onest 500 tabular.
 * El semáforo se puede tocar: cada luz (y su chip) carga números de ejemplo de ese nivel, para que se
 * entienda que es un simulador. Un aviso "Toca una luz para simular" se ve hasta que hay números.
 */
import { AnimatePresence, motion, useInView } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { IconoCandado, IconoFlechaDerecha } from "@/components/iconos";
import { EJEMPLO_NUMEROS, frasePct, PlacasNumeros } from "@/components/inicio/placas";
import { ID_HERO } from "@/components/landing/estilos";
import { Hoja } from "@/components/landing/oscuro";
import { SALIDA } from "@/components/movimiento";
import { type NivelLuz, SenalSemaforo } from "@/components/senal";
import { Chip, Cifra, Girando } from "@/components/ui";
import { guardarBorrador, nivelLocal } from "@/lib/quita";
import { entrar, leerSesionCliente } from "@/lib/sesion";
import { useReducirMovimiento } from "@/components/landing/reducir";

const NOTA = "Cálculo con tus números, en tu navegador. El diagnóstico completo sale de tu informe.";

/** Umbrales de cada lámpara, en el orden real del semáforo (roja arriba), y los números de ejemplo que
 * carga cada una al tocarla (mismo ingreso; nivelLocal: rojo > 50%, ámbar 30-50%, verde < 30%). */
const UMBRALES: { nivel: NivelLuz; texto: string; nombre: string; cuotas: number }[] = [
  { nivel: "rojo", texto: "Más de 50%", nombre: "rojo", cuotas: 520_000 },
  { nivel: "amarillo", texto: "30-50%", nombre: "ámbar", cuotas: 360_000 },
  { nivel: "verde", texto: "Bajo 30%", nombre: "verde", cuotas: 180_000 },
];
const INGRESO_SIMULADO = 900_000;

/** Las placas vienen con la letra de los paneles; en la portada van livianas y con radio chico. */
const PLACAS_HOJA =
  "[&>div]:rounded-lg [&>div]:bg-white [&_input]:font-sans [&_input]:font-medium [&_input]:tracking-[-0.035em] [&_input]:text-[26px] [&_input]:outline-none! [&_span]:font-sans [&_span]:font-normal [&_span]:text-[20px] [&_label]:text-[13px]";

/** Rejilla fina del panel derecho (decorativa). */
const GRILLA =
  "bg-[linear-gradient(rgb(11_16_32/0.05)_1px,transparent_1px),linear-gradient(90deg,rgb(11_16_32/0.05)_1px,transparent_1px)] [background-size:22px_22px] [background-position:-1px_-1px]";

const ENTRADA = { opacity: 0, y: 12 };

/**
 * El semáforo con un chip mono por lámpara (el umbral). Se puede tocar: cada luz y su chip simulan ese
 * nivel con números de ejemplo. Al pasar el mouse, la luz se marca con un anillo y su chip se pone azul;
 * el chip del nivel actual va en tinta. Los chips son los botones (teclado); las luces, el blanco grande
 * para el mouse y el dedo.
 */
function Torre({
  nivel,
  probar,
  tamano,
  onSimular,
}: {
  nivel: NivelLuz | null;
  probar: boolean;
  tamano: "md" | "lg";
  onSimular: (u: (typeof UMBRALES)[number]) => void;
}) {
  const [encima, setEncima] = useState<NivelLuz | null>(null);
  const m =
    tamano === "lg"
      ? { fila: "h-16", gap: "gap-3.5", pad: "py-4", guia: "w-5", luz: "p-4 gap-3.5", aro: "h-16 w-16" }
      : { fila: "h-7", gap: "gap-2", pad: "py-2.5", guia: "w-2.5", luz: "p-2.5 gap-2", aro: "h-7 w-7" };
  return (
    <div className="relative flex flex-none items-start" onPointerLeave={() => setEncima(null)}>
      {/* Sombra gris bajo el objeto, como en las ilustraciones de la portada */}
      <span aria-hidden="true" className="pointer-events-none absolute -bottom-4 left-1/2 h-7 w-[130%] -translate-x-1/2 bg-[radial-gradient(closest-side,rgb(11_16_32/0.12),transparent)]" />
      <div className="relative">
        <SenalSemaforo nivel={nivel} tamano={tamano} pruebaEncendido={probar} className="relative" />
        {/* Blancos de mouse/dedo sobre cada luz (el teclado usa los chips) */}
        <div aria-hidden="true" className={`absolute inset-0 flex flex-col ${m.luz}`}>
          {UMBRALES.map((u) => (
            <button
              key={u.nivel}
              type="button"
              tabIndex={-1}
              onClick={() => onSimular(u)}
              onPointerEnter={() => setEncima(u.nivel)}
              className={`grid ${m.aro} cursor-pointer place-items-center rounded-full transition-[box-shadow,transform] duration-200 active:scale-95 ${
                encima === u.nivel ? "shadow-[0_0_0_3px_rgba(255,255,255,0.55),0_0_22px_4px_rgba(169,194,255,0.45)]" : ""
              }`}
            />
          ))}
        </div>
      </div>
      <ul className={`relative flex flex-col ${m.gap} ${m.pad}`}>
        {UMBRALES.map((u) => {
          const activo = u.nivel === nivel;
          const sobre = encima === u.nivel;
          return (
            <li key={u.nivel} className={`flex ${m.fila} items-center`}>
              <span aria-hidden="true" className={`h-px ${m.guia} border-t border-dashed transition-colors duration-200 ${activo || sobre ? "border-tinta/60" : "border-tinta/25"}`} />
              <button
                type="button"
                onClick={() => onSimular(u)}
                onPointerEnter={() => setEncima(u.nivel)}
                onFocus={() => setEncima(u.nivel)}
                onBlur={() => setEncima(null)}
                aria-label={`Simular semáforo en ${u.nombre}: ${u.texto.toLowerCase()} del sueldo en cuotas`}
                className={`cursor-pointer rounded-[4px] px-1.5 py-[3px] font-mono text-[10px] leading-none tracking-[0.04em] whitespace-nowrap uppercase ring-1 transition-[color,background-color,box-shadow,transform] duration-200 active:scale-95 ${
                  activo
                    ? "bg-tinta text-white ring-tinta"
                    : sobre
                      ? "bg-acentosuave text-acento ring-acento/40"
                      : "bg-white text-suave ring-linea"
                }`}
              >
                {u.texto}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Aviso de que el semáforo se toca: punto azul que late, en mono. Se va cuando ya hay números. */
function AvisoSimular({ visible }: { visible: boolean }) {
  const reducir = useReducirMovimiento();
  return (
    <AnimatePresence>
      {visible && (
        <motion.p
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.35, ease: SALIDA }}
          className="absolute top-4 left-1/2 z-10 inline-flex -translate-x-1/2 items-center gap-2 rounded-full bg-white/90 px-3 py-1.5 font-mono text-[10.5px] tracking-[0.08em] whitespace-nowrap text-acento uppercase shadow-[0_6px_18px_-10px_rgba(1,72,246,0.45)] ring-1 ring-acento/20 backdrop-blur sm:top-5"
        >
          <span className="relative flex h-1.5 w-1.5" aria-hidden="true">
            {!reducir && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-acento opacity-60" />}
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-acento" />
          </span>
          Toca una luz para simular
        </motion.p>
      )}
    </AnimatePresence>
  );
}

function Lectura({ pct, nivel }: { pct: number | null; nivel: NivelLuz | null }) {
  return (
    <div className="grid min-w-0 content-center gap-2.5">
      <p className="portada-mono text-tenue">Parte de tu sueldo en cuotas</p>
      {pct == null ? (
        <span aria-hidden="true" className="flex items-baseline gap-1 font-sans text-[3rem] leading-none font-medium tracking-[-0.05em] text-tenue/70 lg:text-[4.25rem]">
          <span className="inline-block h-[0.66em] w-[1.55em] rounded-md border border-dashed border-tinta/25 bg-white/70" />%
        </span>
      ) : (
        <Cifra valor={pct} formato="pct" className="font-sans text-[3rem] leading-none font-medium tracking-[-0.05em]! text-tinta tabular-nums lg:text-[4.25rem]" />
      )}
      <p className={`text-[14px] leading-snug ${pct == null ? "text-tenue" : "text-suave"}`} aria-live="polite">
        {frasePct(nivel)}
      </p>
    </div>
  );
}

export function Prueba() {
  const router = useRouter();
  const reducir = useReducirMovimiento();
  const caja = useRef<HTMLDivElement>(null);
  const enVista = useInView(caja, { once: true, amount: 0.4 });
  const [ingreso, setIngreso] = useState<number | null>(null);
  const [cuotas, setCuotas] = useState<number | null>(null);
  const [ejemplo, setEjemplo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [probar, setProbar] = useState(false);
  const refIngreso = useRef<HTMLInputElement>(null);

  // La prueba de encendido del semáforo corre cuando la sección entra en pantalla.
  useEffect(() => {
    if (!enVista) return;
    const t = setTimeout(() => setProbar(true), reducir ? 0 : 300);
    return () => clearTimeout(t);
  }, [enVista, reducir]);

  const calculo = ingreso != null && cuotas != null ? nivelLocal(ingreso, cuotas) : null;
  const nivel = calculo?.nivel ?? null;
  const pct = calculo?.pct ?? null;

  function simular(u: (typeof UMBRALES)[number]) {
    setIngreso(INGRESO_SIMULADO);
    setCuotas(u.cuotas);
    setEjemplo(true);
    setError(null);
  }

  function usarEjemplo() {
    setIngreso(EJEMPLO_NUMEROS.ingreso);
    setCuotas(EJEMPLO_NUMEROS.cuotas);
    setEjemplo(true);
    setError(null);
  }

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!ingreso) {
      setError("Escribe cuánto ganas al mes.");
      refIngreso.current?.focus();
      return;
    }
    setEnviando(true);
    // /empezar pide sesión (proxy.ts): quien llega desde la portada entra como persona sin pasar por el login.
    if (!leerSesionCliente()) entrar("persona");
    guardarBorrador({ ingreso_mensual_clp: ingreso, cuotas_mensuales_clp: cuotas ?? 0, ejemplo });
    router.push("/empezar", { transitionTypes: ["nav-forward"] });
  }

  const aparecer = (retraso = 0) => ({
    initial: reducir ? false : ENTRADA,
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, amount: 0.3 },
    transition: { duration: 0.6, ease: SALIDA, delay: retraso },
  });

  return (
    <Hoja id={ID_HERO} rotulo="Tu semáforo" etiqueta="prueba-titulo">
      <motion.div {...aparecer()} className="grid max-w-[620px] gap-4">
        <p className="portada-mono inline-flex items-center gap-2 text-suave">
          <span className="h-1.5 w-1.5 rounded-full bg-acento" aria-hidden="true" />
          Gratis, sin registrarte
        </p>
        <h2 id="prueba-titulo" className="portada-h2 text-tinta">
          ¿Cuánto de tu sueldo se va en deudas?
        </h2>
        <p className="max-w-[46ch] text-[15px] leading-relaxed text-suave">Escribe dos números y mira tu semáforo al tiro.</p>
      </motion.div>

      <motion.div
        ref={caja}
        {...aparecer(0.08)}
        className="mt-12 grid overflow-hidden rounded-lg border border-linea bg-white lg:mt-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
      >
        {/* Lectura: arriba en móvil (se ve mientras escribes), a la derecha en escritorio. */}
        <div className="relative isolate flex items-center justify-center border-b border-linea bg-[#f6f7f9] px-5 py-8 sm:px-10 lg:order-last lg:border-b-0 lg:border-l lg:py-10">
          <div aria-hidden="true" className={`pointer-events-none absolute inset-0 -z-10 ${GRILLA} [mask-image:radial-gradient(75%_75%_at_50%_50%,#000_35%,transparent)]`} />
          <AvisoSimular visible={pct == null} />
          <div className="flex w-full max-w-[440px] items-center gap-6 pt-6 sm:gap-9 lg:pt-4">
            <div className="lg:hidden">
              <Torre nivel={nivel} probar={probar} tamano="md" onSimular={simular} />
            </div>
            <div className="hidden lg:block">
              <Torre nivel={nivel} probar={probar} tamano="lg" onSimular={simular} />
            </div>
            <Lectura pct={pct} nivel={nivel} />
          </div>
        </div>

        <form onSubmit={enviar} noValidate className="flex min-w-0 flex-col gap-6 p-5 sm:p-10 lg:gap-7">
          <div className="relative">
            <AnimatePresence>
              {ejemplo && (
                <motion.span
                  key="ejemplo"
                  className="absolute -top-3 right-3 z-10"
                  initial={{ opacity: 0, scale: 0.9, y: 4 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ duration: 0.2, ease: SALIDA }}
                >
                  <Chip tono="alerta" className="shadow-panel">
                    Ejemplo simulado
                  </Chip>
                </motion.span>
              )}
            </AnimatePresence>
            <PlacasNumeros
              idBase="hero"
              className={PLACAS_HOJA}
              ingreso={ingreso}
              cuotas={cuotas}
              onIngreso={(n) => {
                setIngreso(n);
                setEjemplo(false);
                if (n) setError(null);
              }}
              onCuotas={(n) => {
                setCuotas(n);
                setEjemplo(false);
              }}
              error={error}
              refIngreso={refIngreso}
            />
          </div>

          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
            <button
              type="submit"
              disabled={enviando}
              aria-busy={enviando || undefined}
              className="group inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-acento px-5 text-[14px] font-medium whitespace-nowrap text-white transition-[background-color,transform,opacity] duration-150 hover:bg-acentohondo active:scale-[0.98] disabled:opacity-70 aria-busy:cursor-progress sm:h-11 sm:w-auto"
            >
              {enviando && <Girando />}
              Ver mi diagnóstico completo
              {!enviando && <IconoFlechaDerecha className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />}
            </button>
            <button
              type="button"
              onClick={usarEjemplo}
              className="self-center rounded-md px-1 py-1 text-[14px] font-medium text-tinta underline decoration-tinta/30 underline-offset-4 transition-colors duration-150 hover:decoration-tinta sm:self-auto"
            >
              Usar un ejemplo
            </button>
          </div>

          <p className="mt-auto flex items-start gap-2 border-t border-linea pt-5 text-[12.5px] leading-relaxed text-tenue">
            <IconoCandado className="mt-px h-4 w-4 flex-none" />
            {NOTA}
          </p>
        </form>
      </motion.div>
    </Hoja>
  );
}
