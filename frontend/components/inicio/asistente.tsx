"use client";

/**
 * Asistente /empezar (spec 8.2). Una pregunta por pantalla, en una sola URL (AnimatePresence
 * mode="wait"). Lee el borrador de la portada en un efecto; si no hay números, empieza por "Tus números".
 * Crea el caso con POST /casos/desde-ocr (mismo contrato de siempre) o, sin informe, con POST /casos/manual
 * y las deudas que escribió la persona (D100); guarda las respuestas, precarga el plan y pasa al semáforo.
 */
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { IconoAtras, IconoCandado, IconoCerrar, IconoChevron, IconoColgar, IconoFlechaDerecha, IconoTelefono } from "@/components/iconos";
import { FilasAnalisis, type EstadoFila } from "@/components/inicio/analisis";
import { Desplegable, FilaArchivo, ZonaInforme } from "@/components/inicio/informe";
import { cuerpoManual, deudaVacia, DeudasAMano, problemas, type DeudaEscrita } from "@/components/inicio/manual";
import { EJEMPLO_NUMEROS, frasePct, PlacasNumeros } from "@/components/inicio/placas";
import { SALIDA, Transicion } from "@/components/movimiento";
import { Antetitulo } from "@/components/quita";
import { SenalSemaforo } from "@/components/senal";
import { Aviso, Boton, Chip, Esqueleto } from "@/components/ui";
import { api, ErrorApi, mensajeHumano, type Caso } from "@/lib/api";
import { guardarBorrador, guardarRespuestas, leerBorrador, marcarCasoReciente, nivelLocal, olvidarBorrador, precargarPlan } from "@/lib/quita";
import { CASO_EJEMPLO, leerSesionCliente } from "@/lib/sesion";

// Informe de ejemplo: sin clave de Mistral el backend devuelve el caso simulado (Comercial Valle Sur,
// que se puede repactar). Con clave, la lectura del PDF de ejemplo falla (spec D10): entonces se ofrece
// seguir con CASO_EJEMPLO, un caso ya leído que también tiene repactación.
/** Nombre de la persona del ejemplo (Camila, como la cuenta demo de /entrar). */
const NOMBRE_EJEMPLO = "Camila";
const PDF_EJEMPLO = () => new Blob(["%PDF-1.4\n% ejemplo Quita\n"], { type: "application/pdf" });

// "chequeo": la puerta "Solo quiero saber cómo estoy" (prevención, sin informe); no es parte del flujo.
type Paso = "numeros" | "cobradores" | "informe" | "analisis" | "chequeo";

const esperar = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Espera la promesa y, además, un mínimo de tiempo: también cuando falla (la fila no parpadea). */
async function conMinimo<T>(p: Promise<T>, ms: number): Promise<T> {
  const [r] = await Promise.allSettled([p, esperar(ms)]);
  if (r.status === "rejected") throw r.reason;
  return r.value;
}

/** Error al leer el informe, con el status HTTP (0 si fue la red). */
class ErrorInforme extends Error {
  constructor(public status: number) {
    super(`informe ${status}`);
  }
}

type Fallo = { etapa: "informe" | "plan"; titulo: string; motivos: string[] };

function falloDeInforme(e: unknown): Fallo {
  // Deudas escritas a mano: el backend dice en castellano qué corregir (RUT, fecha futura).
  if (e instanceof ErrorApi && e.status === 400) return { etapa: "informe", titulo: "Revisa tus deudas", motivos: [e.message] };
  if (e instanceof ErrorApi && e.status === 422) return { etapa: "informe", titulo: "Revisa tus deudas", motivos: ["Algún dato no se pudo leer. Revisa montos y fechas."] };
  if (e instanceof ErrorApi) return { etapa: "informe", ...mensajeHumano(e, "general") };
  const status = e instanceof ErrorInforme ? e.status : 0;
  if (status === 422) return { etapa: "informe", titulo: "No encontramos deudas en ese archivo", motivos: ["¿Es el informe Conoce tu Deuda de la CMF? Prueba con otro PDF."] };
  if (status === 429) return { etapa: "informe", ...mensajeHumano(new ErrorApi(429, ""), "informe") };
  return { etapa: "informe", titulo: "No pudimos leer tu informe ahora", motivos: ["Intenta de nuevo en unos segundos."] };
}

// Duración mínima de cada fila (ms). Suman 3,3 s; con reduced motion se escalan a ~1,2 s.
const MINIMO = { leer: 950, contar: 450, calcular: 800, revisar: 450, buscar: 450, cierre: 200 };
const ESCALA_REDUCIDA = 1.2 / 3.3;

function Titulo({ children, enfocar }: { children: React.ReactNode; enfocar: boolean }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (enfocar) ref.current?.focus();
  }, [enfocar]);
  return (
    <h1 ref={ref} tabIndex={-1} className="titular outline-none">
      {children}
    </h1>
  );
}

/** Avance del asistente: tramos finos (el actual en azul) y el contador en mono, como la portada. */
function Puntos({ total, actual }: { total: number; actual: number }) {
  return (
    <div className="flex items-center gap-3">
      <span className="sr-only">
        Paso {actual + 1} de {total}
      </span>
      <span aria-hidden="true" className="flex items-center gap-1">
        {Array.from({ length: total }, (_, i) => (
          <span
            key={i}
            className={`h-1 rounded-full transition-[background-color,width] duration-300 ease-[var(--ease-salida)] ${
              i === actual ? "w-7 bg-acento" : i < actual ? "w-3.5 bg-tinta" : "w-3.5 bg-tinta/15"
            }`}
          />
        ))}
      </span>
      <span aria-hidden="true" className="font-mono text-[11px] tracking-[0.08em] text-suave tabular-nums">
        {String(actual + 1).padStart(2, "0")}/{String(total).padStart(2, "0")}
      </span>
    </div>
  );
}

/** Rótulo de cada paso, sobre el titular. */
const ROTULO: Record<Paso, string> = {
  numeros: "Tu semáforo",
  cobradores: "Cobranza",
  informe: "Tu informe",
  analisis: "Diagnóstico",
  chequeo: "Cómo estás",
};

/** Ficha de "Conoce tu Deuda" (CMF, gratis con ClaveÚnica) en ChileAtiende. */
const URL_CONOCE_TU_DEUDA = "https://www.chileatiende.gob.cl/fichas/2614-informe-de-deudas";

/** Cuota nueva más grande que deja la carga bajo el 30% (verde), o 0 si no queda espacio. */
const margenVerde = (ingreso: number, cuotas: number) => Math.max(0, Math.floor(ingreso * 0.3 - cuotas - 1));

export function Asistente() {
  const router = useRouter();
  const reducir = useReducedMotion() ?? false;

  const [listo, setListo] = useState(false);
  const [flujo, setFlujo] = useState<Paso[]>(["cobradores", "informe", "analisis"]);
  const [paso, setPaso] = useState<Paso>("cobradores");
  const [navegado, setNavegado] = useState(false);

  const [ingreso, setIngreso] = useState<number | null>(null);
  const [cuotas, setCuotas] = useState<number | null>(null);
  const [numerosEjemplo, setNumerosEjemplo] = useState(false);
  const [errorNumeros, setErrorNumeros] = useState<string | null>(null);
  const [loLlaman, setLoLlaman] = useState<boolean | null>(null);

  const [informe, setInforme] = useState<File | null>(null);
  const [dicom, setDicom] = useState<File | null>(null);
  const [capturas, setCapturas] = useState<File[]>([]);
  const [ejemplo, setEjemplo] = useState(false);
  const [manual, setManual] = useState(false);
  const [deudas, setDeudas] = useState<DeudaEscrita[]>(() => [deudaVacia()]);

  const [filas, setFilas] = useState<EstadoFila[]>(["pendiente", "pendiente", "pendiente", "pendiente", "pendiente"]);
  const [nDeudas, setNDeudas] = useState<number | null>(null);
  const [fallo, setFallo] = useState<Fallo | null>(null);
  const [corriendo, setCorriendo] = useState(false);
  const casoId = useRef<string | null>(null);
  const vivo = useRef(true);
  /** /empezar?ejemplo=1 (la cuenta demo): el ejemplo del guion se analiza solo apenas el asistente está listo. */
  const autoEjemplo = useRef(false);

  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
    };
  }, []);

  // El borrador vive en sessionStorage: se lee después de montar, nunca en render.
  useEffect(() => {
    const b = leerBorrador();
    /* eslint-disable react-hooks/set-state-in-effect */
    if (new URLSearchParams(window.location.search).get("ejemplo") === "1") {
      // Lo mismo que tocar "Usar un ejemplo" → "Seguir" → "Sí, me llaman" con los informes de ejemplo.
      setIngreso(EJEMPLO_NUMEROS.ingreso);
      setCuotas(EJEMPLO_NUMEROS.cuotas);
      setNumerosEjemplo(true);
      setEjemplo(true);
      setLoLlaman(true);
      setFlujo(["numeros", "cobradores", "informe", "analisis"]);
      setPaso("analisis");
      autoEjemplo.current = true;
    } else if (b && b.ingreso_mensual_clp > 0) {
      setIngreso(b.ingreso_mensual_clp);
      setCuotas(b.cuotas_mensuales_clp);
      setNumerosEjemplo(!!b.ejemplo);
      setEjemplo(!!b.ejemplo);
      if (typeof b.lo_llaman === "boolean") setLoLlaman(b.lo_llaman);
      // Con números ya escritos se parte en "cobradores", pero "Volver" lleva a "Tus números" (con "Usar un ejemplo").
      setFlujo(["numeros", "cobradores", "informe", "analisis"]);
      setPaso("cobradores");
    } else {
      setFlujo(["numeros", "cobradores", "informe", "analisis"]);
      setPaso("numeros");
    }
    setListo(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  // Con el estado del ejemplo ya puesto (mismo render que `listo`), arranca el análisis una sola vez.
  useEffect(() => {
    if (!listo || !autoEjemplo.current) return;
    autoEjemplo.current = false;
    window.history.replaceState(null, "", "/empezar");
    empezarAnalisis();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listo]);

  const indice = flujo.indexOf(paso);

  function ir(p: Paso) {
    setNavegado(true);
    setPaso(p);
  }

  function guardar(extra?: { lo_llaman?: boolean }) {
    guardarBorrador({
      ingreso_mensual_clp: ingreso ?? 0,
      cuotas_mensuales_clp: cuotas ?? 0,
      lo_llaman: extra?.lo_llaman ?? loLlaman ?? undefined,
      ejemplo: ejemplo || numerosEjemplo,
    });
  }

  /* ---------- Paso 0: números ---------- */

  function seguirNumeros(e: React.FormEvent) {
    e.preventDefault();
    if (!ingreso) {
      setErrorNumeros("Escribe cuánto ganas al mes.");
      document.getElementById("empezar-ingreso")?.focus();
      return;
    }
    guardar();
    ir("cobradores");
  }

  /* ---------- Puertas de prevención (sin informe) ---------- */

  function soloVerComoEstoy() {
    if (!ingreso) {
      setErrorNumeros("Escribe cuánto ganas al mes para ver cómo estás.");
      document.getElementById("empezar-ingreso")?.focus();
      return;
    }
    guardar();
    ir("chequeo");
  }

  function simularCredito() {
    if (ingreso) guardar(); // el simulador usa estos números para el semáforo antes y después
    router.push("/credito", { transitionTypes: ["nav-forward"] });
  }

  /* ---------- Paso 1: cobradores ---------- */

  function responderCobradores(si: boolean) {
    setLoLlaman(si);
    guardar({ lo_llaman: si });
    ir("informe");
  }

  /* ---------- Paso 3: análisis ---------- */

  const marcar = (i: number, estado: EstadoFila) => setFilas((f) => f.map((x, j) => (j === i ? estado : x)));

  async function crearCaso(): Promise<Caso & { deudas?: unknown }> {
    if (manual) return api<Caso & { deudas?: unknown }>("/casos/manual", { method: "POST", body: cuerpoManual(deudas, leerSesionCliente()?.nombre?.trim() ?? "") });
    const datos = new FormData();
    const usarEjemplo = ejemplo && !informe;
    datos.append("informe", informe ?? PDF_EJEMPLO(), informe?.name ?? "informe_cmf.pdf");
    if (dicom || usarEjemplo) datos.append("dicom", dicom ?? PDF_EJEMPLO(), dicom?.name ?? "dicom.pdf");
    capturas.forEach((c) => datos.append("capturas", c, c.name));
    // La propuesta dice "les escribe Quita en representación de <nombre>": va el nombre de la sesión.
    // Con los informes de ejemplo y sin nombre en la sesión, el de la persona del ejemplo; sin ninguno de
    // los dos no se manda y el backend usa una fórmula neutra ("su cliente"), nunca "Demo".
    const nombre = leerSesionCliente()?.nombre?.trim() || (usarEjemplo ? NOMBRE_EJEMPLO : "");
    if (nombre) datos.append("nombre", nombre);
    let r: Response;
    try {
      r = await fetch("/api/backend/casos/desde-ocr", { method: "POST", body: datos });
    } catch {
      throw new ErrorInforme(0);
    }
    const cuerpo = await r.json().catch(() => null);
    if (!r.ok || !cuerpo || typeof cuerpo.id !== "string") throw new ErrorInforme(r.ok ? 500 : r.status);
    return cuerpo as Caso & { deudas?: unknown };
  }

  async function analizar() {
    const escala = reducir ? ESCALA_REDUCIDA : 1;
    const t = (ms: number) => esperar(ms * escala);
    setFallo(null);
    setCorriendo(true);
    let etapa: "informe" | "plan" = "informe";
    try {
      let id = casoId.current;
      if (!id) {
        setFilas(["curso", "pendiente", "pendiente", "pendiente", "pendiente"]);
        const caso = await conMinimo(crearCaso(), MINIMO.leer * escala);
        if (!vivo.current) return;
        id = caso.id;
        casoId.current = id;
        setNDeudas(Array.isArray(caso.deudas) ? caso.deudas.length : null);
        marcar(0, "lista");
        marcar(1, "curso");
        await t(MINIMO.contar);
        marcar(1, "lista");
      }
      etapa = "plan";
      marcar(2, "curso");
      guardarRespuestas(id, { ingreso_mensual_clp: ingreso ?? 0, cuotas_mensuales_clp: cuotas ?? 0, lo_llaman: !!loLlaman });
      await conMinimo(precargarPlan(id), MINIMO.calcular * escala);
      if (!vivo.current) return;
      marcar(2, "lista");
      marcar(3, "curso");
      await t(MINIMO.revisar);
      marcar(3, "lista");
      marcar(4, "curso");
      await t(MINIMO.buscar);
      marcar(4, "lista");
      await t(MINIMO.cierre);
      if (!vivo.current) return;
      marcarCasoReciente(id);
      // El caso ya tiene sus números: la próxima visita a /empezar parte de cero.
      olvidarBorrador();
      router.replace(`/mi/${id}/semaforo`, { transitionTypes: ["nav-forward"] });
    } catch (e) {
      if (!vivo.current) return;
      setCorriendo(false);
      if (etapa === "informe") {
        marcar(0, "error");
        setFallo(falloDeInforme(e));
      } else {
        marcar(2, "error");
        setFallo({ etapa: "plan", ...mensajeHumano(e, "plan") });
      }
    }
  }

  function empezarAnalisis() {
    guardar();
    ir("analisis");
    void analizar();
  }

  /** Respaldo de la demo: si no se pudo leer el informe de ejemplo, sigue con un caso ya leído. */
  function seguirConEjemplo() {
    casoId.current = CASO_EJEMPLO;
    setNDeudas(null);
    setFilas(["lista", "lista", "pendiente", "pendiente", "pendiente"]);
    void analizar();
  }

  function cambiarArchivo() {
    casoId.current = null;
    setFallo(null);
    setNDeudas(null);
    setFilas(["pendiente", "pendiente", "pendiente", "pendiente", "pendiente"]);
    ir("informe");
  }

  function elegirInforme(f: File) {
    setInforme(f);
    setEjemplo(false);
    casoId.current = null;
  }

  const faltan = manual ? problemas(deudas) : [];

  const textosAnalisis = [
    manual ? "Ordenando las deudas que escribiste" : "Leyendo tu informe de la CMF",
    filas[1] === "lista" ? (nDeudas ? `Encontramos ${nDeudas} ${nDeudas === 1 ? "deuda" : "deudas"}` : "Ordenamos tus deudas") : "Contando tus deudas",
    "Calculando cuánto de tu sueldo se va en cuotas",
    "Revisando cobros contra lo que permite la ley",
    "Buscando señales de cobranza abusiva",
  ];
  const filaEnCurso = filas.findIndex((f) => f === "curso");

  // El plan puede tardar (lo redacta el modelo): si pasa de 6 s, lo decimos.
  const [demora, setDemora] = useState(false);
  const calculando = filas[2] === "curso";
  useEffect(() => {
    if (!calculando) return;
    const t = setTimeout(() => setDemora(true), 6000);
    return () => {
      clearTimeout(t);
      setDemora(false);
    };
  }, [calculando]);

  /* ---------- Cabecera ---------- */

  const atras = () => {
    if (paso === "analisis") return cambiarArchivo();
    if (paso === "chequeo") return ir("numeros");
    const anterior = flujo[indice - 1];
    if (anterior) ir(anterior);
  };
  const mostrarAtras = !(paso === "analisis" && corriendo);
  const totalPuntos = flujo.length;

  const calculo = ingreso != null && cuotas != null ? nivelLocal(ingreso, cuotas) : null;

  return (
    <Transicion>
      <main className="mx-auto grid w-full max-w-[600px] content-start gap-8 px-4 pt-4 pb-20 sm:px-6 sm:pt-10">
        <div className="flex h-10 items-center justify-between gap-4">
          {!listo ? (
            <Esqueleto className="h-8 w-24 rounded-full" />
          ) : indice <= 0 && paso !== "analisis" && paso !== "chequeo" ? (
            <Link
              href="/"
              transitionTypes={["nav-back"]}
              className="-ml-2 inline-flex h-10 items-center gap-1.5 rounded-full pr-3.5 pl-2 text-sm font-medium text-suave transition-colors duration-150 hover:bg-hundido hover:text-texto"
            >
              <IconoAtras className="h-[18px] w-[18px]" />
              Volver
            </Link>
          ) : mostrarAtras ? (
            <button
              type="button"
              onClick={atras}
              className="-ml-2 inline-flex h-10 items-center gap-1.5 rounded-full pr-3.5 pl-2 text-sm font-medium text-suave transition-colors duration-150 hover:bg-hundido hover:text-texto"
            >
              <IconoAtras className="h-[18px] w-[18px]" />
              Volver
            </button>
          ) : (
            <span />
          )}
          {listo && paso !== "chequeo" && <Puntos total={totalPuntos} actual={Math.max(0, indice)} />}
        </div>

        {!listo ? (
          <div className="grid gap-4" aria-hidden="true">
            <Esqueleto className="h-9 w-3/4" />
            <Esqueleto className="h-5 w-2/3" />
            <Esqueleto className="mt-4 h-20" />
            <Esqueleto className="h-16" />
          </div>
        ) : (
          <AnimatePresence mode="wait" initial={false}>
            <motion.section
              key={paso}
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={{ duration: 0.26, ease: SALIDA }}
              className="grid gap-7"
            >
              {paso === "numeros" && (
                <form onSubmit={seguirNumeros} noValidate className="grid gap-7">
                  <div className="grid gap-3">
                    <Antetitulo>{ROTULO.numeros}</Antetitulo>
                    <Titulo enfocar={navegado}>Tus números</Titulo>
                    <p className="text-[15px] leading-relaxed text-suave">Con esto calculamos cuánto de tu sueldo se va en cuotas.</p>
                  </div>
                  <div className="relative grid gap-4">
                    {numerosEjemplo && (
                      <Chip tono="alerta" className="absolute -top-3 right-3 z-10 shadow-panel">
                        Ejemplo simulado
                      </Chip>
                    )}
                    <PlacasNumeros
                      idBase="empezar"
                      ingreso={ingreso}
                      cuotas={cuotas}
                      onIngreso={(n) => {
                        setIngreso(n);
                        setNumerosEjemplo(false);
                        if (n) setErrorNumeros(null);
                      }}
                      onCuotas={(n) => {
                        setCuotas(n);
                        setNumerosEjemplo(false);
                      }}
                      error={errorNumeros}
                    />
                    {/* Lectura en vivo: el panel destacado (lavado azul), con el semáforo de la portada en chico. */}
                    <div className="flex items-center gap-5 rounded-xl bg-acentosuave px-5 py-4 ring-1 ring-acento/10 ring-inset" aria-live="polite">
                      <SenalSemaforo nivel={calculo?.nivel ?? null} orientacion="vertical" tamano="sm" />
                      <div className="grid min-w-0 gap-1">
                        <span className="font-mono text-[10.5px] tracking-[0.12em] text-acento uppercase">Parte de tu sueldo en cuotas</span>
                        <span className="flex flex-wrap items-baseline gap-x-2.5">
                          <span className={`cifra text-[1.75rem] leading-none font-medium tracking-[-0.045em]! ${calculo ? "text-texto" : "text-tenue/60"}`}>
                            {calculo ? `${calculo.pct.toLocaleString("es-CL", { maximumFractionDigits: 1 })}%` : "—%"}
                          </span>
                          <span className={`text-sm ${calculo ? "text-suave" : "text-tenue"}`}>{frasePct(calculo?.nivel ?? null)}</span>
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="grid gap-4 sm:flex sm:items-center sm:gap-6">
                    <Boton type="submit" tamano="lg" className="group w-full sm:w-auto">
                      Seguir
                      <IconoFlechaDerecha className="h-[18px] w-[18px] transition-transform duration-200 group-hover:translate-x-0.5" />
                    </Boton>
                    <button
                      type="button"
                      onClick={() => {
                        setIngreso(EJEMPLO_NUMEROS.ingreso);
                        setCuotas(EJEMPLO_NUMEROS.cuotas);
                        setNumerosEjemplo(true);
                        setEjemplo(true);
                        setErrorNumeros(null);
                      }}
                      className="justify-self-center rounded-md px-1 py-1 text-[15px] font-medium text-acento underline decoration-acento/30 underline-offset-4 transition-colors duration-150 hover:decoration-acento"
                    >
                      Usar un ejemplo
                    </button>
                  </div>
                  {/* Puertas de prevención: para quien no tiene problemas con una deuda (todavía). */}
                  <div className="grid gap-2.5 border-t border-linea pt-6">
                    <p className="font-mono text-[10.5px] tracking-[0.12em] text-suave uppercase">¿No tienes problemas con una deuda?</p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {[
                        { titulo: "Solo quiero saber cómo estoy", texto: "Tu semáforo y qué hacer, sin subir nada", accion: soloVerComoEstoy },
                        { titulo: "Voy a pedir un crédito o avance", texto: "Simúlalo antes de firmar", accion: simularCredito },
                      ].map((d) => (
                        <button
                          key={d.titulo}
                          type="button"
                          onClick={d.accion}
                          className="group flex items-center justify-between gap-3 rounded-xl bg-panel px-4 py-3.5 text-left shadow-panel transition-[background-color,transform] duration-150 hover:bg-hover active:scale-[0.99]"
                        >
                          <span className="grid gap-0.5">
                            <span className="text-[15px] font-medium tracking-[-0.01em]">{d.titulo}</span>
                            <span className="text-[13px] text-suave">{d.texto}</span>
                          </span>
                          <IconoChevron className="h-4 w-4 flex-none text-tenue transition-colors duration-150 group-hover:text-acento" />
                        </button>
                      ))}
                    </div>
                  </div>
                </form>
              )}

              {paso === "chequeo" && calculo && (
                <div className="grid gap-7">
                  <div className="grid gap-3">
                    <Antetitulo>{ROTULO.chequeo}</Antetitulo>
                    <Titulo enfocar={navegado}>
                      {calculo.nivel === "verde" ? "Vas bien" : calculo.nivel === "amarillo" ? "Ojo con tu carga" : "Estás al límite"}
                    </Titulo>
                    <p className="text-[15px] leading-relaxed text-suave">
                      {calculo.pct.toLocaleString("es-CL", { maximumFractionDigits: 1 })}% de tu sueldo se va en cuotas. Lo calculamos con tus números, sin subir nada.
                    </p>
                  </div>
                  <div className="flex items-center gap-5 rounded-xl bg-acentosuave px-5 py-4 ring-1 ring-acento/10 ring-inset">
                    <SenalSemaforo nivel={calculo.nivel} orientacion="vertical" tamano="sm" />
                    <p className="text-[15px] leading-relaxed">
                      {calculo.nivel === "verde" && ingreso != null && cuotas != null && margenVerde(ingreso, cuotas) > 0
                        ? `Puedes sumar una cuota de hasta ${margenVerde(ingreso, cuotas).toLocaleString("es-CL", { style: "currency", currency: "CLP", maximumFractionDigits: 0 })} al mes y seguir en verde (bajo el 30%). Si te atrasas, desde los 20 días te pueden cobrar gastos de cobranza.`
                        : "Con más de un 30% del sueldo en cuotas, conviene revisar tu informe: puede haber cobros de más o deudas que ya no se deben pagar."}
                    </p>
                  </div>
                  <ul className="grid divide-y divide-linea overflow-hidden rounded-xl bg-panel shadow-panel">
                    <li>
                      <a href={URL_CONOCE_TU_DEUDA} target="_blank" rel="noreferrer" className="flex items-center justify-between gap-3 px-5 py-4 transition-colors duration-150 hover:bg-hover">
                        <span className="grid gap-0.5">
                          <span className="text-[15px] font-medium">Revisa gratis tu informe de deudas</span>
                          <span className="text-[13px] text-suave">Conoce tu Deuda de la CMF, con tu ClaveÚnica (se abre en otra pestaña)</span>
                        </span>
                        <IconoChevron className="h-4 w-4 flex-none text-tenue" />
                      </a>
                    </li>
                    <li>
                      <button type="button" onClick={simularCredito} className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition-colors duration-150 hover:bg-hover">
                        <span className="grid gap-0.5">
                          <span className="text-[15px] font-medium">¿Te ofrecen un crédito? Simúlalo</span>
                          <span className="text-[13px] text-suave">Cuánto pagas en total, la tasa máxima legal y tu semáforo después</span>
                        </span>
                        <IconoChevron className="h-4 w-4 flex-none text-tenue" />
                      </button>
                    </li>
                    <li>
                      <Link href="/revisar" className="flex items-center justify-between gap-3 px-5 py-4 transition-colors duration-150 hover:bg-hover">
                        <span className="grid gap-0.5">
                          <span className="text-[15px] font-medium">¿Te llegó un mensaje de cobranza raro?</span>
                          <span className="text-[13px] text-suave">Te decimos si huele a estafa</span>
                        </span>
                        <IconoChevron className="h-4 w-4 flex-none text-tenue" />
                      </Link>
                    </li>
                  </ul>
                  <div className="grid gap-2">
                    <Boton tamano="lg" className="group w-full sm:w-fit" onClick={() => ir("cobradores")}>
                      Analizar mi informe de deudas
                      <IconoFlechaDerecha className="h-[18px] w-[18px] transition-transform duration-200 group-hover:translate-x-0.5" />
                    </Boton>
                    <p className="text-[13px] text-suave">Si ya lo tienes, te decimos qué te cobran de más y qué hacer primero.</p>
                  </div>
                </div>
              )}

              {paso === "cobradores" && (
                <>
                  <div className="grid gap-3">
                    <Antetitulo>{ROTULO.cobradores}</Antetitulo>
                    <Titulo enfocar={navegado}>¿Te están llamando cobradores?</Titulo>
                    <p className="text-[15px] leading-relaxed text-suave">Si te llaman, revisamos que respeten los horarios y la frecuencia que permite la ley.</p>
                  </div>
                  <div className="grid gap-2.5" role="group" aria-label="¿Te están llamando cobradores?">
                    {[
                      { si: true, texto: "Sí, me llaman" },
                      { si: false, texto: "No me llaman" },
                    ].map((o) => (
                      <button
                        key={o.texto}
                        type="button"
                        aria-pressed={loLlaman === o.si}
                        onClick={() => responderCobradores(o.si)}
                        className={`group flex h-[68px] w-full items-center gap-4 rounded-xl pr-5 pl-4 text-left text-[17px] font-medium tracking-[-0.015em] transition-[background-color,box-shadow,transform] duration-150 active:scale-[0.99] ${
                          loLlaman === o.si ? "bg-acentosuave text-texto shadow-[inset_0_0_0_2px_var(--c-acento)]" : "bg-panel shadow-panel hover:bg-hover hover:shadow-[inset_0_0_0_1px_rgb(1_72_246/0.35)]"
                        }`}
                      >
                        <span
                          className={`grid h-10 w-10 flex-none place-items-center rounded-full ${o.si ? "bg-acentosuave text-acento" : "bg-hundido text-suave"}`}
                          aria-hidden="true"
                        >
                          {o.si ? <IconoTelefono className="h-5 w-5" /> : <IconoColgar className="h-5 w-5" />}
                        </span>
                        <span className="flex-1">{o.texto}</span>
                        <IconoChevron className="h-5 w-5 text-tenue transition-[transform,color] duration-150 group-hover:translate-x-0.5 group-hover:text-acento" />
                      </button>
                    ))}
                  </div>
                </>
              )}

              {paso === "informe" && (
                <>
                  <div className="grid gap-3">
                    <Antetitulo>{ROTULO.informe}</Antetitulo>
                    <Titulo enfocar={navegado}>{manual ? "Tus deudas" : "Tu informe de deudas"}</Titulo>
                    <p className="text-[15px] leading-relaxed text-suave">
                      {manual
                        ? "Escribe lo que sepas de cada una. Con eso vemos qué te protege la ley; después puedes subir el informe para afinar."
                        : "Con él vemos a quién le debes, cuánto y qué te protege la ley."}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setManual((m) => !m);
                        casoId.current = null;
                      }}
                      className="w-fit rounded-md py-1 text-[15px] font-medium text-acento underline decoration-acento/30 underline-offset-4 transition-colors duration-150 hover:decoration-acento"
                    >
                      {manual ? "Mejor subo el informe de la CMF" : "No tengo el informe: escribo mis deudas"}
                    </button>
                  </div>

                  {manual ? (
                    <DeudasAMano
                      lista={deudas}
                      onChange={(l) => {
                        setDeudas(l);
                        casoId.current = null;
                      }}
                    />
                  ) : (
                    <>
                  <div className="grid gap-3">
                    <ZonaInforme archivo={informe} onElegir={elegirInforme} />

                    <AnimatePresence initial={false}>
                      {ejemplo && !informe && (
                        <motion.div
                          key="ejemplo"
                          initial={{ opacity: 0, y: -4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.2, ease: SALIDA }}
                          className="flex flex-wrap items-center gap-2"
                        >
                          <Chip tono="alerta" className="py-1 pr-1 text-[13px]">
                            Informes de ejemplo (simulados)
                            <button
                              type="button"
                              onClick={() => setEjemplo(false)}
                              aria-label="Quitar informes de ejemplo"
                              className="grid h-5 w-5 place-items-center rounded-full transition-colors duration-150 hover:bg-white/70"
                            >
                              <IconoCerrar className="h-3.5 w-3.5" />
                            </button>
                          </Chip>
                          <span className="text-sm text-suave">Analizamos con datos de ejemplo.</span>
                        </motion.div>
                      )}
                    </AnimatePresence>
                    {!ejemplo && !informe && (
                      <button
                        type="button"
                        onClick={() => setEjemplo(true)}
                        className="w-fit rounded-md py-1 text-[15px] font-medium text-acento underline decoration-acento/30 underline-offset-4 transition-colors duration-150 hover:decoration-acento"
                      >
                        Usar informes de ejemplo
                      </button>
                    )}
                  </div>

                  <div className="grid gap-2">
                    <Desplegable titulo="¿Cómo lo consigo?">
                      <p className="max-w-[52ch] text-[15px] text-suave">
                        Entra al sitio de la CMF, sección Conoce tu Deuda, con tu Clave Única y descarga el PDF. Es gratis.
                      </p>
                    </Desplegable>
                    <Desplegable titulo="Agregar más (opcional)">
                      <div className="grid divide-y divide-linea">
                        <FilaArchivo
                          titulo="Informe DICOM"
                          detalle={dicom?.name ?? null}
                          acepta="application/pdf,.pdf"
                          onElegir={(f) => setDicom(f[0] ?? null)}
                          onQuitar={() => setDicom(null)}
                        />
                        <FilaArchivo
                          titulo="Capturas de cobranza"
                          detalle={capturas.length ? `${capturas.length} ${capturas.length === 1 ? "captura" : "capturas"}` : null}
                          acepta="image/*"
                          multiple
                          onElegir={setCapturas}
                          onQuitar={() => setCapturas([])}
                        />
                      </div>
                    </Desplegable>
                  </div>
                    </>
                  )}

                  <p className="flex items-start gap-2.5 border-t border-linea pt-5 text-[13px] leading-relaxed text-tenue">
                    <IconoCandado className="mt-px h-4 w-4 flex-none" />
                    Solo usamos lo que subes, para tu diagnóstico. Quita no consulta DICOM por su cuenta.
                  </p>

                  {manual && faltan.length > 0 && deudas.some((d) => d.acreedor || d.capital || d.desde) && (
                    <ul className="grid gap-0.5 text-sm text-suave">
                      {faltan.slice(0, 3).map((f) => (
                        <li key={f}>{f}</li>
                      ))}
                    </ul>
                  )}
                  <Boton tamano="lg" onClick={empezarAnalisis} disabled={manual ? faltan.length > 0 : !informe && !ejemplo} className="group w-full">
                    Analizar mis deudas
                    <IconoFlechaDerecha className="h-[18px] w-[18px] transition-transform duration-200 group-hover:translate-x-0.5" />
                  </Boton>
                </>
              )}

              {paso === "analisis" && (
                <>
                  <div className="grid gap-3">
                    <Antetitulo punto={fallo ? "roja" : "acento"}>{ROTULO.analisis}</Antetitulo>
                    <Titulo enfocar={navegado}>{fallo ? "Algo no salió bien" : "Estamos revisando tus deudas"}</Titulo>
                    <p className="text-[15px] leading-relaxed text-suave">
                      {fallo
                        ? "No perdiste nada de lo que elegiste."
                        : demora
                          ? "Estamos escribiendo tu plan en simple. Falta poco."
                          : "Toma unos segundos. No cierres esta página."}
                    </p>
                  </div>
                  <span className="sr-only" role="status">
                    {fallo ? fallo.titulo : filaEnCurso >= 0 ? textosAnalisis[filaEnCurso] : ""}
                  </span>
                  <FilasAnalisis filas={filas} textos={textosAnalisis} />
                  {fallo && (
                    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.26, ease: SALIDA }} className="grid gap-4">
                      <Aviso titulo={fallo.titulo} motivos={fallo.motivos} />
                      {fallo.etapa === "informe" && ejemplo && !informe ? (
                        <div className="grid gap-3">
                          <div className="flex flex-wrap gap-3">
                            <Boton onClick={seguirConEjemplo}>Seguir con el caso de ejemplo</Boton>
                            <Boton variante="secundario" onClick={() => void analizar()}>
                              Reintentar
                            </Boton>
                          </div>
                          <p className="max-w-[52ch] text-sm text-suave">El caso de ejemplo ya está leído y usa datos simulados, con tus mismos números.</p>
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-3">
                          <Boton onClick={() => void analizar()}>Reintentar</Boton>
                          {fallo.etapa === "informe" && (
                            <Boton variante="secundario" onClick={cambiarArchivo}>
                              {manual ? "Corregir mis deudas" : "Cambiar archivo"}
                            </Boton>
                          )}
                        </div>
                      )}
                    </motion.div>
                  )}
                </>
              )}
            </motion.section>
          </AnimatePresence>
        )}
      </main>
    </Transicion>
  );
}
