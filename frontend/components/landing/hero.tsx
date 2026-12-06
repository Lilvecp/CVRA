"use client";

/**
 * Hero de la portada (spec 8.1.1): panel de señal azul con el formulario real y un semáforo que se
 * recalcula con nivelLocal en cada tecla. Al enviar guarda el borrador (nunca en la URL) y sigue a /empezar.
 *
 *   <HeroPortada />   ancla ID_HERO; primer campo ID_PRIMER_CAMPO (los usa el CTA del precio)
 */
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { IconoFlechaDerecha } from "@/components/iconos";
import { EJEMPLO_NUMEROS, frasePct, PlacasNumeros } from "@/components/inicio/placas";
import { ID_HERO } from "@/components/landing/estilos";
import { SALIDA } from "@/components/movimiento";
import { PanelSenal, SenalSemaforo } from "@/components/senal";
import { Boton, Chip, Cifra } from "@/components/ui";
import { guardarBorrador, nivelLocal } from "@/lib/quita";
import { entrar, leerSesionCliente } from "@/lib/sesion";

const LINEAS = ["¿Cuánto de tu sueldo", "se va en deudas?"];
const NOTA = "Cálculo con tus números. El diagnóstico completo sale de tu informe.";

function Lectura({ pct, nivel, grande }: { pct: number | null; nivel: "verde" | "amarillo" | "rojo" | null; grande?: boolean }) {
  const tamano = grande ? "cifra-hero" : "font-display text-[2.5rem] leading-none font-extrabold tracking-[-0.045em]";
  return (
    <div className="grid gap-1">
      {pct == null ? (
        // Sin números no hay cifra: una celda vacía del mismo alto (no se lee como un 0% real).
        <span aria-hidden="true" className={`${tamano} flex items-baseline gap-[0.08em] text-tenue`}>
          <span className="inline-block h-[0.7em] w-[1.5em] rounded-[0.14em] bg-hundido" />%
        </span>
      ) : (
        <Cifra valor={pct} formato="pct" className={`${tamano} text-texto`} />
      )}
      <p className={`font-medium ${grande ? "text-[17px]" : "min-h-[2.6em] text-[15px] leading-[1.3]"} ${pct == null ? "text-tenue" : "text-suave"}`} aria-live="polite">
        {frasePct(nivel)}
      </p>
    </div>
  );
}

export function HeroPortada() {
  const router = useRouter();
  const reducir = useReducedMotion();
  const [ingreso, setIngreso] = useState<number | null>(null);
  const [cuotas, setCuotas] = useState<number | null>(null);
  const [ejemplo, setEjemplo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [probar, setProbar] = useState(false);
  const refIngreso = useRef<HTMLInputElement>(null);

  // La prueba de encendido corre cuando el titular ya subió.
  useEffect(() => {
    const t = setTimeout(() => setProbar(true), reducir ? 0 : 520);
    return () => clearTimeout(t);
  }, [reducir]);

  const calculo = ingreso != null && cuotas != null ? nivelLocal(ingreso, cuotas) : null;
  const nivel = calculo?.nivel ?? null;
  const pct = calculo?.pct ?? null;

  function cambiarIngreso(n: number | null) {
    setIngreso(n);
    setEjemplo(false);
    if (n) setError(null);
  }
  function cambiarCuotas(n: number | null) {
    setCuotas(n);
    setEjemplo(false);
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

  return (
    <section id={ID_HERO} aria-labelledby="hero-titulo" className="mx-auto w-full max-w-[1280px] scroll-mt-20 px-3 pt-2 sm:px-6 lg:px-10">
      <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.4, ease: SALIDA }}>
        <PanelSenal
          as="div"
          className="grid min-h-[min(640px,calc(100dvh-112px))] content-center gap-9 px-6 pt-10 pb-9 sm:px-10 sm:pt-12 lg:grid-cols-[7fr_5fr] lg:items-center lg:gap-12 lg:px-14 lg:py-14"
        >
          <div className="grid min-w-0 gap-7 lg:gap-9">
            <div className="grid gap-4">
              <h1 id="hero-titulo" className="titular-hero text-white">
                {LINEAS.map((linea, i) => (
                  <span key={linea} className="lg:block lg:overflow-hidden lg:pb-[0.08em] lg:-mb-[0.08em]">
                    <motion.span
                      className="lg:block"
                      initial={{ y: "110%" }}
                      animate={{ y: "0%" }}
                      transition={{ duration: 0.62, ease: SALIDA, delay: 0.12 + i * 0.05 }}
                    >
                      {linea}
                    </motion.span>
                    {i === 0 && " "}
                  </span>
                ))}
              </h1>
              <p className="max-w-[40ch] text-lg text-white/85 sm:text-xl">Diagnóstico gratis en 1 minuto. La ley, de tu lado.</p>
            </div>

            {/* Móvil: el semáforo va arriba de las placas, con el % al lado. */}
            <div className="flex items-center gap-4 rounded-[20px] bg-panel p-4 lg:hidden">
              <SenalSemaforo nivel={nivel} orientacion="horizontal" tamano="md" pruebaEncendido={probar} />
              <Lectura pct={pct} nivel={nivel} />
            </div>

            <form onSubmit={enviar} noValidate className="grid gap-5">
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
                  sobreAzul
                  ingreso={ingreso}
                  cuotas={cuotas}
                  onIngreso={cambiarIngreso}
                  onCuotas={cambiarCuotas}
                  error={error}
                  refIngreso={refIngreso}
                />
              </div>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
                <Boton type="submit" variante="invertido" tamano="lg" cargando={enviando} className="w-full sm:w-auto">
                  Ver mi semáforo
                  {!enviando && <IconoFlechaDerecha className="h-5 w-5" />}
                </Boton>
                <button
                  type="button"
                  onClick={usarEjemplo}
                  className="self-center rounded-md px-1 py-1 text-[15px] font-medium text-white underline decoration-white/60 decoration-2 underline-offset-4 transition-colors duration-150 hover:decoration-white sm:self-auto"
                >
                  Usar un ejemplo
                </button>
              </div>
            </form>
            <p className="text-sm text-white/85 lg:hidden">{NOTA}</p>
          </div>

          {/* Escritorio: el semáforo grande a la derecha, con la lectura debajo. */}
          <div className="hidden min-w-0 items-end gap-5 lg:flex">
            <SenalSemaforo nivel={nivel} tamano="lg" pruebaEncendido={probar} />
            <div className="grid min-w-0 flex-1 gap-3">
              <div className="rounded-[20px] bg-panel px-6 pt-6 pb-5">
                <Lectura pct={pct} nivel={nivel} grande />
              </div>
              <p className="max-w-[34ch] text-sm text-white/85">{NOTA}</p>
            </div>
          </div>
        </PanelSenal>
      </motion.div>
    </section>
  );
}
