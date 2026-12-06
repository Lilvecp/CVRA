"use client";

/**
 * "Pruébalo con tus números": el formulario real de la portada (antes estaba en el héroe). El semáforo
 * se recalcula con nivelLocal en cada tecla. Al enviar guarda el borrador (nunca en la URL) y sigue a /empezar.
 *   ancla ID_HERO ("prueba"); primer campo ID_PRIMER_CAMPO (los llamados de la portada vienen aquí)
 */
import { AnimatePresence, motion, useInView, useReducedMotion } from "motion/react";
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

const NOTA = "Cálculo con tus números, en tu navegador. El diagnóstico completo sale de tu informe.";

function Lectura({ pct, nivel }: { pct: number | null; nivel: "verde" | "amarillo" | "rojo" | null }) {
  return (
    <div className="grid gap-1">
      {pct == null ? (
        <span aria-hidden="true" className="cifra-hero flex items-baseline gap-[0.08em] text-tenue">
          <span className="inline-block h-[0.7em] w-[1.5em] rounded-[0.14em] bg-hundido" />%
        </span>
      ) : (
        <Cifra valor={pct} formato="pct" className="cifra-hero text-texto" />
      )}
      <p className={`text-[16px] font-medium ${pct == null ? "text-tenue" : "text-suave"}`} aria-live="polite">
        {frasePct(nivel)}
      </p>
    </div>
  );
}

export function Prueba() {
  const router = useRouter();
  const reducir = useReducedMotion();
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
    <section id={ID_HERO} aria-labelledby="prueba-titulo" className="relative scroll-mt-20 bg-white text-tinta">
      <div className="mx-auto max-w-[1180px] px-4 pb-28 sm:px-8">
        <div className="mb-10 grid justify-items-center gap-3 text-center">
          <p className="inline-flex items-center gap-2 font-mono text-[11px] tracking-[0.12em] text-tenue uppercase">
            <span className="h-1.5 w-1.5 rounded-full bg-luzverde" aria-hidden="true" /> Gratis, sin registrarte
          </p>
          <h2 id="prueba-titulo" className="font-display text-[2.2rem] leading-[1.05] font-bold tracking-[-0.03em] text-balance sm:text-[2.8rem]">
            ¿Cuánto de tu sueldo se va en deudas?
          </h2>
        </div>
        <div ref={caja}>
          <PanelSenal as="div" className="grid gap-9 px-6 pt-10 pb-9 sm:px-10 lg:grid-cols-[7fr_5fr] lg:items-center lg:gap-12 lg:px-14 lg:py-14">
            <div className="grid min-w-0 gap-7">
              <p className="max-w-[40ch] text-lg text-white/85">Escribe dos números y mira tu semáforo al tiro.</p>

              {/* Móvil: el semáforo va arriba de las placas, con el % al lado. */}
              <div className="flex items-center gap-4 rounded-[20px] bg-panel p-4 text-texto lg:hidden">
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
                  <Boton type="submit" variante="invertido" tamano="lg" cargando={enviando} className="w-full sm:w-auto">
                    Ver mi diagnóstico completo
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
              <p className="text-sm text-white/80 lg:hidden">{NOTA}</p>
            </div>

            <div className="hidden min-w-0 items-end gap-5 lg:flex">
              <SenalSemaforo nivel={nivel} tamano="lg" pruebaEncendido={probar} />
              <div className="grid min-w-0 flex-1 gap-3">
                <div className="rounded-[20px] bg-panel px-6 pt-6 pb-5 text-texto">
                  <Lectura pct={pct} nivel={nivel} />
                </div>
                <p className="max-w-[34ch] text-sm text-white/80">{NOTA}</p>
              </div>
            </div>
          </PanelSenal>
        </div>
      </div>
    </section>
  );
}
