"use client";

// Llamada: Quita negocia la repactación por voz (GET /voz/sesion-web con la cuota máxima como techo).
// Con claves de ElevenLabs es voz real por el navegador y el acuerdo se detecta consultando el caso
// cada 2 s; sin claves (demo: true) corre un guion simulado y el acuerdo se registra con POST acuerdos.
// Con el acuerdo, se crea el pago de la 1ª cuota al RUT del acreedor y se sigue a /mi/{id}/pago/{pago}.
// Lenguaje de la portada: la llamada es una tarjeta con cabecera de rótulos mono (estado en vivo y
// cronómetro), un escenario claro con grilla fina donde vive el orbe y el pie con el estado y las acciones.
// En escritorio, dos columnas a lo ancho: a la izquierda la llamada y sus límites; a la derecha el acuerdo
// (al terminar) y la transcripción en vivo, que hace scroll adentro para que todo quepa en un notebook.
// La simulación del caso demo tiene voz (components/llamada/voces.ts); las líneas sin audio van en silencio.
import { ConversationProvider, useConversation } from "@elevenlabs/react";
import { animate, motion, useMotionValue, type AnimationPlaybackControls } from "motion/react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { IconoCheck, IconoColgar, IconoFlechaDerecha, IconoTelefono } from "@/components/iconos";
import { guion, pausaAntes, type EventoLlamada, type Linea } from "@/components/llamada/guion";
import { LectorVolumen, Orbe, type EstadoOrbe } from "@/components/llamada/orbe";
import { TableroLlamada } from "@/components/llamada/tablero";
import { precargarVoces, reproducir } from "@/components/llamada/voces";
import { Transcripcion } from "@/components/llamada/transcripcion";
import { useReducirMovimiento } from "@/components/landing/reducir";
import { Revelar } from "@/components/movimiento";
import { PantallaPersona, PersonaCargando, PersonaError } from "@/components/quita";
import { Aviso, Boton, Cifra } from "@/components/ui";
import { api, clp, mensajeHumano, type Acuerdo, type CasoCompleto, type Contexto, type Pago } from "@/lib/api";
import type { Propuesta } from "@/lib/quita";

interface Sesion {
  conversation_token: string;
  signed_url: string;
  conversation_id: string;
  demo: boolean;
  dynamic_variables: Record<string, string>;
}

type Fase = "lista" | "conectando" | "en_curso" | "terminada";
type ErrorVisible = { titulo: string; motivos: string[] };

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Traduce un error de la llamada. El micrófono denegado tiene su propio mensaje. */
function errorDeVoz(e: unknown, contexto: Contexto = "voz"): ErrorVisible {
  const nombre = e instanceof DOMException ? e.name : "";
  if (nombre === "NotAllowedError" || nombre === "SecurityError" || nombre === "PermissionDeniedError")
    return { titulo: "Necesitamos tu micrófono para la llamada", motivos: ["Actívalo en el navegador y vuelve a intentar."] };
  if (nombre === "NotFoundError" || nombre === "NotReadableError")
    return { titulo: "No encontramos un micrófono", motivos: ["Conecta uno, o cierra otras apps que lo estén usando, y vuelve a intentar."] };
  return mensajeHumano(e, contexto);
}

/** Duración de la llamada, escrita directo en el DOM una vez por segundo. */
function Cronometro({ inicio, corriendo, className = "" }: { inicio: number | null; corriendo: boolean; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (inicio == null) return;
    const pintar = () => {
      const s = Math.max(0, Math.floor((Date.now() - inicio) / 1000));
      if (ref.current) ref.current.textContent = `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
    };
    pintar();
    if (!corriendo) return;
    const t = setInterval(pintar, 1000);
    return () => clearInterval(t);
  }, [inicio, corriendo]);
  return (
    <span ref={ref} className={`num ${className}`}>
      00:00
    </span>
  );
}

/** Grilla fina de 22 px del escenario (la del panel del semáforo en la portada), apenas azul. */
const GRILLA =
  "bg-[linear-gradient(rgb(1_72_246/0.07)_1px,transparent_1px),linear-gradient(90deg,rgb(1_72_246/0.07)_1px,transparent_1px)] [background-size:22px_22px] [background-position:center]";

/** Punto del rótulo "En vivo": azul y titilando mientras la llamada corre; gris si no. */
function PuntoVivo({ vivo, reducir }: { vivo: boolean; reducir: boolean }) {
  return (
    <motion.span
      aria-hidden="true"
      className={`h-1.5 w-1.5 flex-none rounded-full ${vivo ? "bg-acento" : "bg-tenue/60"}`}
      animate={vivo && !reducir ? { opacity: [1, 0.25, 1] } : { opacity: 1 }}
      transition={vivo && !reducir ? { duration: 1.4, repeat: Infinity, ease: "easeInOut" } : { duration: 0.2 }}
    />
  );
}

function Negociacion() {
  const { id } = useParams<{ id: string }>();
  const busqueda = useSearchParams();
  const router = useRouter();
  const reducir = useReducirMovimiento();
  const deudaId = busqueda.get("deuda") ?? "";
  const cuotaMax = Number(busqueda.get("cuota") ?? 0);
  // ?simular=1 fuerza la negociación simulada (para presentar sin micrófono ni red confiable).
  const forzarSimulacion = busqueda.get("simular") === "1";

  const [caso, setCaso] = useState<CasoCompleto | null>(null);
  const [propuesta, setPropuesta] = useState<Propuesta | null>(null);
  const [errorCarga, setErrorCarga] = useState<unknown>(null);
  const [lineas, setLineas] = useState<Linea[]>([]);
  const [turno, setTurno] = useState<Linea["de"] | null>(null);
  const [fase, setFase] = useState<Fase>("lista");
  const [simulada, setSimulada] = useState(false);
  const [inicio, setInicio] = useState<number | null>(null);
  const [acuerdo, setAcuerdo] = useState<Acuerdo | null>(null);
  const [error, setError] = useState<ErrorVisible | null>(null);
  const [errorPago, setErrorPago] = useState<ErrorVisible | null>(null);
  const [pagando, setPagando] = useState(false);

  const finRef = useRef<HTMLDivElement>(null);
  const acuerdoRef = useRef<HTMLDivElement>(null);
  const acuerdosAntes = useRef<Set<string>>(new Set());
  const montada = useRef(true);
  const pulso = useRef<AnimationPlaybackControls | null>(null);
  const sonando = useRef<HTMLAudioElement | null>(null);
  const nivel = useMotionValue(0);

  const [acreedorVoz, setAcreedorVoz] = useState<string | null>(null);
  const deuda = caso?.deudas.find((d) => d.id === deudaId);
  // Con voz real el backend elige la deuda a negociar (sesion-web no recibe deuda_id): el acuerdo puede
  // quedar en otra deuda del caso. Se paga y se muestra la deuda del acuerdo, y el acreedor que negocia el agente.
  const deudaAcuerdo = (acuerdo && caso?.deudas.find((d) => d.id === acuerdo.deuda_id)) || deuda;
  const acreedor = deudaAcuerdo && acuerdo ? deudaAcuerdo.acreedor : (acreedorVoz ?? deuda?.acreedor ?? "tu acreedor");

  const conversacion = useConversation({
    onMessage: ({ message, source }) => setLineas((l) => [...l, { de: source === "ai" ? "quita" : "cobrador", texto: message }]),
    // El SDK entrega un texto técnico: va a la consola (para diagnosticar) y la persona ve qué hacer.
    onError: (m) => {
      console.error("[Quita voz]", m);
      setError({ titulo: "La llamada se cortó", motivos: ["Puedes volver a llamar o ver la misma negociación simulada."] });
    },
    onDisconnect: () => setFase((f) => (f === "en_curso" ? "terminada" : f)),
  });

  // La simulación corre en un bucle async: al salir de la página se corta.
  useEffect(() => {
    montada.current = true;
    return () => {
      montada.current = false;
      pulso.current?.stop();
      sonando.current?.pause();
    };
  }, []);

  // Caso (acreedor y acuerdos previos) y la propuesta guardada por la repactación.
  useEffect(() => {
    let vigente = true;
    api<CasoCompleto>(`/casos/${id}/completo`)
      .then((c) => {
        if (!vigente) return;
        acuerdosAntes.current = new Set(c.acuerdos.map((a) => a.id));
        let guardada: Propuesta | null = null;
        try {
          const v = sessionStorage.getItem(`quita:${id}:propuesta:${deudaId}`);
          guardada = v ? (JSON.parse(v) as Propuesta) : null;
        } catch {
          guardada = null;
        }
        setPropuesta(guardada);
        setCaso(c);
      })
      .catch((e) => {
        if (vigente) setErrorCarga(e);
      });
    return () => {
      vigente = false;
    };
  }, [id, deudaId]);

  // Lleva a la vista lo último que pasó: el acuerdo o la línea nueva.
  useEffect(() => {
    const destino = acuerdo ? acuerdoRef.current : lineas.length > 0 ? finRef.current : null;
    destino?.scrollIntoView({ behavior: reducir ? "auto" : "smooth", block: "nearest" });
  }, [lineas.length, acuerdo, reducir]);

  // Voz real: el agente registra el acuerdo con sus herramientas; se consulta el caso cada 2 s.
  const buscarAcuerdo = useCallback(async () => {
    const c = await api<CasoCompleto>(`/casos/${id}/completo`);
    const nuevos = c.acuerdos.filter((a) => !acuerdosAntes.current.has(a.id));
    const nuevo = nuevos.find((a) => a.deuda_id === deudaId) ?? nuevos[0];
    if (nuevo) setAcuerdo(nuevo);
  }, [id, deudaId]);

  useEffect(() => {
    if (simulada || acuerdo || (fase !== "en_curso" && fase !== "terminada")) return;
    const t = setInterval(() => buscarAcuerdo().catch(() => {}), 2000);
    return () => clearInterval(t);
  }, [simulada, acuerdo, fase, buscarAcuerdo]);

  /** En la simulación, el orbe "habla" mientras se lee cada línea: fuerte para Quita, suave para cobranza. */
  function moverOrbe(de: Linea["de"], segundos: number) {
    if (reducir || de === "sistema") return;
    pulso.current?.stop();
    const amp = de === "quita" ? 1 : 0.35;
    pulso.current = animate(nivel, [0, 0.85, 0.35, 0.75, 0.3, 0.65, 0.2, 0].map((v) => v * amp), { duration: segundos, ease: "easeInOut" });
  }

  async function simular() {
    if (!propuesta || !deuda) {
      setError({ titulo: "Falta tu propuesta", motivos: ["Vuelve a tu propuesta y toca otra vez “Que Quita negocie por voz”."] });
      setFase("lista");
      return;
    }
    setSimulada(true);
    setFase("en_curso");
    setInicio(Date.now());
    const lineasGuion = guion(propuesta.propuesta, deuda.acreedor, caso?.caso.usuario.nombre);
    // Con voz: cada línea dura lo que su audio, con un respiro corto entre una y otra. Sin audio para esa
    // línea (otro caso, o el sistema), el tiempo de leerla; más corto si el resto de la llamada habla.
    const audios = precargarVoces(lineasGuion.map((l) => l.texto));
    const conVoz = audios.size > 0;
    await esperar(conVoz ? 150 : 900);
    for (const l of lineasGuion) {
      if (!montada.current) return;
      setLineas((ls) => [...ls, l]);
      setTurno(l.de);
      const audio = audios.get(l.texto);
      let hablo = false;
      if (audio) {
        sonando.current = audio;
        moverOrbe(l.de, Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 3);
        hablo = await reproducir(audio);
        if (!montada.current) return;
      }
      if (hablo) await esperar(120);
      else {
        const ms = conVoz ? Math.min(pausaAntes(l), 800) : pausaAntes(l);
        if (!audio) moverOrbe(l.de, ms / 1000);
        await esperar(ms);
      }
    }
    sonando.current = null;
    if (!montada.current) return;
    try {
      const { monto_clp, cuotas } = propuesta.propuesta;
      const nuevo = await api<Acuerdo>(`/casos/${id}/acuerdos`, { method: "POST", body: { deuda_id: deudaId, monto_clp, cuotas } });
      if (montada.current) setAcuerdo(nuevo);
    } catch (e) {
      if (montada.current) setError(mensajeHumano(e, "acuerdo"));
    }
    if (montada.current) setFase("terminada");
  }

  /** Sin voz real (micrófono, red o claves): la misma negociación con el guion simulado. */
  function verSimulada() {
    setError(null);
    setLineas([]);
    setTurno(null);
    void simular();
  }

  async function iniciar() {
    setError(null);
    setLineas([]);
    setTurno(null);
    setFase("conectando");
    try {
      const s = await api<Sesion>(`/voz/sesion-web?caso_id=${encodeURIComponent(id)}${cuotaMax ? `&cuota_max_clp=${cuotaMax}` : ""}`);
      if (s.demo || forzarSimulacion) return simular();
      if (!navigator.mediaDevices?.getUserMedia) throw new DOMException("Sin micrófono", "NotAllowedError");
      const microfono = await navigator.mediaDevices.getUserMedia({ audio: true });
      // Solo era para pedir el permiso: la sesión de voz abre su propio micrófono.
      microfono.getTracks().forEach((t) => t.stop());
      // Recién con micrófono: si falla, la pantalla sigue mostrando la deuda que eligió la persona.
      if (s.dynamic_variables?.acreedor) setAcreedorVoz(s.dynamic_variables.acreedor);
      conversacion.startSession({ conversationToken: s.conversation_token, connectionType: "webrtc", dynamicVariables: s.dynamic_variables });
      setInicio(Date.now());
      setFase("en_curso");
    } catch (e) {
      setError(errorDeVoz(e));
      setFase("lista");
    }
  }

  async function pagar() {
    const deuda = deudaAcuerdo;
    if (!acuerdo || !deuda) return;
    setPagando(true);
    setErrorPago(null);
    try {
      const pago = await api<Pago>(`/casos/${id}/pagos`, { method: "POST", body: { acuerdo_id: acuerdo.id, beneficiario_rut: deuda.rut_acreedor } });
      router.push(`/mi/${id}/pago/${pago.id}`, { transitionTypes: ["nav-forward"] });
    } catch (e) {
      setErrorPago(mensajeHumano(e, "pago"));
      setPagando(false);
    }
  }

  const atras = `/mi/${id}/repactacion?deuda=${encodeURIComponent(deudaId)}&cuota=${cuotaMax}`;

  if (!deudaId) return <PersonaError titulo="Elige la deuda a negociar desde tu plan" mensaje="Desde tu plan, toca Repactar y luego “Que Quita negocie por voz”." accion={{ href: `/mi/${id}/plan`, texto: "Volver a mi plan" }} />;
  if (errorCarga) {
    const { titulo, motivos } = mensajeHumano(errorCarga, "voz");
    return <PersonaError titulo={titulo} mensaje={motivos[0]} accion={{ href: atras, texto: "Volver a mi propuesta" }} />;
  }
  if (!caso) return <PersonaCargando texto="Preparando la llamada…" forma="propuesta" paso={2} />;
  if (!deuda) return <PersonaError titulo="No encontramos esa deuda" mensaje="Vuelve a tu plan y elige la deuda a repactar." accion={{ href: `/mi/${id}/plan`, texto: "Volver a mi plan" }} />;

  const vozReal = !simulada && fase === "en_curso";
  const conectada = conversacion.status === "connected";
  const estado: EstadoOrbe =
    fase === "lista"
      ? error
        ? "error"
        : "lista"
      : fase === "conectando"
        ? "conectando"
        : fase === "terminada"
          ? "terminada"
          : simulada
            ? turno === "quita"
              ? "hablando"
              : "escuchando"
            : !conectada
              ? "conectando"
              : conversacion.isSpeaking
                ? "hablando"
                : "escuchando";

  const etiqueta: Record<EstadoOrbe, string> = {
    lista: "Listo para llamar",
    conectando: "Conectando…",
    escuchando: simulada && turno === "sistema" ? "Quita revisa la oferta con la ley" : `Escuchando a ${acreedor}`,
    hablando: "Quita está hablando",
    terminada: "Llamada terminada",
    error: "No pudimos llamar",
  };

  // Tope y cifras del acuerdo: del acuerdo real si ya existe, si no de la propuesta.
  const tope = cuotaMax || propuesta?.propuesta.cuota_clp || 0;
  const cuotas = acuerdo?.cuotas ?? propuesta?.propuesta.cuotas ?? 0;
  const cuota = acuerdo ? Math.ceil(acuerdo.monto_clp / acuerdo.cuotas) : (propuesta?.propuesta.cuota_clp ?? 0);
  const eventos: EventoLlamada[] = simulada ? lineas.flatMap((l) => (l.evento ? [l.evento] : [])) : acuerdo ? ["acepta_cuotas"] : [];
  const tablero = (variante: "lateral" | "bloque") => <TableroLlamada acreedor={acreedor} tope={tope} cuotas={cuotas} cuota={cuota} eventos={eventos} variante={variante} />;

  const enVivo = fase === "en_curso" && estado !== "conectando";
  const rotuloFase = fase === "lista" ? (error ? "Sin conectar" : "Sin iniciar") : fase === "conectando" || estado === "conectando" ? "Conectando" : fase === "en_curso" ? "En vivo" : "Terminada";

  return (
    <PantallaPersona paso={2} atras={atras} ancho="completo" className="gap-6">
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
        <div className="grid gap-2">
          <p className="rotulo flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-acento" aria-hidden="true" />
            Agente de voz
          </p>
          <h1 className="titular">Quita negocia por ti</h1>
        </div>
        <p className="pb-1 text-[16px] leading-snug text-suave">Tú miras. Quita habla con {acreedor}.</p>
      </header>

      {/* Dos columnas desde lg: la llamada y sus límites | el acuerdo y la transcripción en vivo. */}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-6">
        <div className="grid min-w-0 content-start gap-5">
          <section aria-label="Llamada" className="overflow-hidden rounded-xl bg-panel shadow-panel">
            {/* Cabecera: estado en vivo y cronómetro, en mono. */}
            <div className="flex items-center justify-between gap-3 border-b border-linea px-4 py-2.5 sm:px-5">
              <span className={`rotulo flex min-w-0 items-center gap-2 ${enVivo ? "!text-acento" : ""}`}>
                <PuntoVivo vivo={enVivo} reducir={reducir} />
                <span className="truncate">
                  {rotuloFase}
                  <span className="max-sm:hidden"> · {acreedor}</span>
                </span>
              </span>
              <Cronometro inicio={inicio} corriendo={fase !== "terminada" && fase !== "lista"} className={`text-[12px] ${fase === "lista" ? "text-tenue" : "text-texto"}`} />
            </div>

            {/* Escenario: el orbe sobre una grilla fina que se desvanece hacia los bordes. */}
            <div className="relative isolate grid place-items-center px-4 py-5 sm:px-6">
              <div aria-hidden="true" className={`pointer-events-none absolute inset-0 -z-10 bg-[#f8f9fc] ${GRILLA} [mask-image:radial-gradient(65%_75%_at_50%_50%,#000_30%,transparent)]`} />
              <Orbe estado={estado} nivel={nivel} acuerdo={!!acuerdo} reducir={reducir} compacto />
              {vozReal && conectada && !reducir && <LectorVolumen leer={conversacion.isSpeaking ? conversacion.getOutputVolume : conversacion.getInputVolume} nivel={nivel} />}
            </div>

            <div className="grid justify-items-center gap-4 border-t border-linea px-5 pt-4 pb-5 text-center sm:px-6">
              <div className="grid gap-1">
                <p role="status" aria-live="polite" className="text-[20px] leading-tight font-medium tracking-[-0.03em]">
                  {etiqueta[estado]}
                </p>
                {fase !== "lista" && (
                  <p className="text-[14px] text-suave sm:hidden">
                    Llamada con {acreedor}
                  </p>
                )}
              </div>

              {fase === "lista" && (
                <div className="grid w-full justify-items-center gap-3">
                  <Boton tamano="lg" onClick={iniciar} className="w-full sm:w-fit">
                    <IconoTelefono className="h-5 w-5" />
                    Iniciar la llamada
                  </Boton>
                  <p className="max-w-[44ch] text-[13px] leading-snug text-tenue">En la demo, alguien hace de ejecutivo de cobranza y habla por el micrófono de este computador.</p>
                  {!forzarSimulacion && propuesta && (
                    <button
                      type="button"
                      onClick={verSimulada}
                      className="rounded-md px-1 py-1 text-sm font-medium text-acento underline decoration-acento/30 underline-offset-4 transition-colors duration-150 hover:decoration-acento"
                    >
                      Ver la negociación simulada
                    </button>
                  )}
                </div>
              )}
              {vozReal && (
                <Boton variante="peligro" tamano="lg" onClick={() => conversacion.endSession()} className="w-full sm:w-fit">
                  <IconoColgar className="h-5 w-5" />
                  Colgar
                </Boton>
              )}
              {fase === "terminada" && !acuerdo && !simulada && (
                <Boton variante="secundario" onClick={iniciar} className="w-full sm:w-fit">
                  <IconoTelefono className="h-[18px] w-[18px]" />
                  Llamar de nuevo
                </Boton>
              )}
            </div>
          </section>
          {error && (
            <Aviso tono="alerta" titulo={error.titulo} motivos={error.motivos}>
              {(fase === "lista" || (fase === "terminada" && !acuerdo)) && propuesta && (
                <button
                  type="button"
                  onClick={verSimulada}
                  className="mt-2 rounded-md text-sm font-medium underline decoration-current/40 underline-offset-4 hover:decoration-current"
                >
                  Ver la negociación simulada
                </button>
              )}
            </Aviso>
          )}

          <div className="hidden lg:block">{tablero("lateral")}</div>
        </div>

        <div className="grid min-w-0 content-start gap-5">
          <Revelar visible={!!acuerdo} id={acuerdo?.id}>
            {acuerdo && (
              <div ref={acuerdoRef} className="grid gap-3">
                {/* El acuerdo: tarjeta con filete y lavado azul (el panel destacado de la pantalla); el verde
                    queda en el sello de estado, el azul en la acción. */}
                <section aria-labelledby="acuerdo-titulo" className="overflow-hidden rounded-xl bg-panel shadow-panel">
                  <div className="flex items-center justify-between gap-3 border-b border-linea px-5 py-2.5">
                    <p className="rotulo flex items-center gap-2 !text-defendida">
                      <span className="h-1.5 w-1.5 rounded-full bg-defendida" aria-hidden="true" />
                      Acuerdo registrado
                    </p>
                    <span className="rotulo">Con {acreedor}</span>
                  </div>
                  <div className="grid gap-4 bg-acentosuave/45 p-5 sm:p-7">
                    <h2 id="acuerdo-titulo" className="flex items-center gap-2.5 text-[20px] leading-tight font-medium tracking-[-0.025em]">
                      <span className="grid h-7 w-7 flex-none place-items-center rounded-full text-defendida ring-1 ring-defendida/40">
                        <IconoCheck className="h-4 w-4" />
                      </span>
                      Acuerdo revisado con la ley
                    </h2>
                    <Cifra valor={acuerdo.monto_clp} className="cifra-hero" />
                    <p className="text-[17px] leading-snug">
                      {acuerdo.cuotas > 1 ? (
                        <>
                          <span className="cifra font-medium text-acento">{acuerdo.cuotas}</span> cuotas de <span className="cifra font-medium text-acento">{clp(cuota)}</span> con {acreedor}
                        </>
                      ) : (
                        <>Pago único con {acreedor}</>
                      )}
                    </p>
                    <Boton tamano="lg" onClick={pagar} cargando={pagando} className="mt-1 w-full sm:w-fit">
                      {acuerdo.cuotas > 1 ? `Pagar la 1ª cuota: ${clp(cuota)}` : `Pagar ${clp(acuerdo.monto_clp)}`}
                      {!pagando && <IconoFlechaDerecha className="h-[18px] w-[18px]" />}
                    </Boton>
                  </div>
                </section>
                {errorPago && <Aviso tono="alerta" titulo={errorPago.titulo} motivos={errorPago.motivos} />}
              </div>
            )}
          </Revelar>

          <Transcripcion
            lineas={lineas}
            simulada={simulada}
            esperando={fase === "en_curso"}
            finRef={finRef}
            alto={acuerdo ? "lg:max-h-[min(360px,calc(100dvh-560px))] lg:min-h-[180px]" : "lg:h-[min(640px,calc(100dvh-232px))] lg:min-h-[360px]"}
          />
        </div>

        {/* En celular, los límites van al final: primero la llamada, el acuerdo y lo que se dijo. */}
        <div className="lg:hidden">{tablero("bloque")}</div>
      </div>
    </PantallaPersona>
  );
}

export default function LlamadaPage() {
  return (
    <ConversationProvider>
      <Negociacion />
    </ConversationProvider>
  );
}
