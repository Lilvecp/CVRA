"use client";

/**
 * "Escuchar mi plan" (A-6): lee en voz alta, con la voz de Quita (ElevenLabs), la explicación "En simple"
 * que ya aprobó el revisor. Para quien lee poco.
 *
 *   <EscucharPlan casoId />   va dentro de la caja "En simple" (lavado azul suave). Pide el audio recién al
 *                             primer toque (POST /api/backend/plan/escuchar, mismo cuerpo que /plan) y
 *                             lo guarda para volver a oírlo sin otra llamada.
 *
 * Estados: listo → cargando → reproduciendo ⇄ pausa → listo (al terminar). Si la API responde 409 (no hay
 * explicación revisada) el botón desaparece; otro error deja un aviso corto y se puede reintentar.
 * Si el navegador bloquea el play tras la espera (Safari), queda en pausa y el siguiente toque reproduce.
 */
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Girando } from "@/components/ui";
import { leerRespuestas } from "@/lib/quita";

type Estado = "listo" | "cargando" | "reproduciendo" | "pausa" | "error" | "oculto";

const TEXTO: Record<Exclude<Estado, "oculto">, { boton: string; aria: string; anuncio: string }> = {
  listo: { boton: "Escuchar", aria: "Escuchar tu plan en voz alta", anuncio: "" },
  error: { boton: "Escuchar", aria: "Escuchar tu plan en voz alta", anuncio: "No pudimos cargar el audio. Prueba de nuevo." },
  cargando: { boton: "Preparando el audio…", aria: "Preparando el audio de tu plan", anuncio: "Preparando el audio de tu plan" },
  reproduciendo: { boton: "Pausar", aria: "Pausar la lectura de tu plan", anuncio: "Leyendo tu plan en voz alta" },
  pausa: { boton: "Seguir escuchando", aria: "Seguir escuchando tu plan", anuncio: "Lectura en pausa" },
};

export function EscucharPlan({ casoId }: { casoId: string }) {
  const [estado, setEstado] = useState<Estado>("listo");
  const [avance, setAvance] = useState(0);
  const audio = useRef<HTMLAudioElement | null>(null);
  const url = useRef<string | null>(null);
  const pedido = useRef<AbortController | null>(null);
  // Precarga al acercar el puntero o el foco: el audio del caso demo ya está en caché en el servidor, y así el
  // toque no espera la descarga (~3 s medidos en producción el 6 dic).
  const precarga = useRef<Promise<HTMLAudioElement | null> | null>(null);

  useEffect(
    () => () => {
      pedido.current?.abort();
      audio.current?.pause();
      if (url.current) URL.revokeObjectURL(url.current);
    },
    [],
  );

  async function reproducir(a: HTMLAudioElement) {
    try {
      await a.play();
      setEstado("reproduciendo");
    } catch {
      setEstado("pausa"); // autoplay bloqueado: el próximo toque es un gesto y sí suena
    }
  }

  async function cargar(): Promise<HTMLAudioElement | null> {
    const control = new AbortController();
    pedido.current = control;
    const r = await fetch("/api/backend/plan/escuchar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ caso_id: casoId, ...(leerRespuestas(casoId) ?? {}), explicar: true }),
      cache: "no-store",
      signal: control.signal,
    });
    if (r.status === 409) {
      setEstado("oculto");
      return null;
    }
    if (!r.ok || !(r.headers.get("content-type") ?? "").includes("audio")) throw new Error(`Error ${r.status}`);
    url.current = URL.createObjectURL(await r.blob());
    const a = new Audio(url.current);
    a.addEventListener("timeupdate", () => setAvance(a.duration ? a.currentTime / a.duration : 0));
    a.addEventListener("ended", () => {
      setEstado("listo");
      setAvance(0);
    });
    // Pausa o play desde fuera (controles del sistema, audífonos): el botón sigue al audio.
    a.addEventListener("pause", () => setEstado((e) => (e === "reproduciendo" && !a.ended ? "pausa" : e)));
    a.addEventListener("play", () => setEstado("reproduciendo"));
    audio.current = a;
    return a;
  }

  function precargar() {
    if (audio.current || precarga.current || estado !== "listo") return;
    precarga.current = cargar().catch(() => {
      precarga.current = null; // si falla, el toque lo vuelve a pedir y muestra el error
      return null;
    });
  }

  async function alTocar() {
    if (estado === "cargando") return;
    if (estado === "reproduciendo") {
      audio.current?.pause();
      setEstado("pausa");
      return;
    }
    if (audio.current) return reproducir(audio.current);
    setEstado("cargando");
    try {
      const a = (precarga.current && (await precarga.current)) || audio.current || (await cargar());
      if (a) await reproducir(a);
    } catch (e) {
      if ((e as Error).name !== "AbortError") setEstado("error");
    }
  }

  if (estado === "oculto") return null;
  const t = TEXTO[estado];

  return (
    <div className="grid justify-items-start gap-2 pt-2">
      <button
        type="button"
        onClick={alTocar}
        onPointerEnter={precargar}
        onFocus={precargar}
        aria-label={t.aria}
        aria-busy={estado === "cargando" || undefined}
        className="relative inline-flex h-10 items-center gap-2 overflow-hidden rounded-full bg-panel pr-4 pl-3 text-sm font-medium text-acento shadow-panel ring-1 ring-acento/15 transition-[background-color,box-shadow,transform] duration-150 ring-inset hover:ring-acento/40 active:scale-[0.98] aria-busy:cursor-progress"
      >
        {estado === "cargando" ? <Girando /> : estado === "reproduciendo" ? <Ondas /> : <IconoParlante />}
        <span>{t.boton}</span>
        {(estado === "reproduciendo" || estado === "pausa") && (
          <span aria-hidden="true" className="absolute inset-x-3 bottom-1 h-[2px] overflow-hidden rounded-full bg-acentosuave">
            <span className="block h-full origin-left rounded-full bg-acento" style={{ transform: `scaleX(${avance})` }} />
          </span>
        )}
      </button>
      <p role="status" aria-live="polite" className={estado === "error" ? "text-sm text-suave" : "sr-only"}>
        {t.anuncio}
      </p>
    </div>
  );
}

/** Tres barras que suben y bajan mientras suena (quietas con reduced motion). */
function Ondas() {
  const reducir = useReducedMotion();
  return (
    <span aria-hidden="true" className="flex h-4 w-4 items-center justify-center gap-[3px]">
      {[0, 0.18, 0.36].map((retraso) => (
        <motion.span
          key={retraso}
          className="block h-4 w-[3px] origin-center rounded-full bg-acento"
          initial={{ scaleY: 0.45 }}
          animate={reducir ? { scaleY: 0.7 } : { scaleY: [0.35, 1, 0.5, 0.85, 0.35] }}
          transition={reducir ? { duration: 0 } : { duration: 1.1, repeat: Infinity, ease: "easeInOut", delay: retraso }}
        />
      ))}
    </span>
  );
}

/** Parlante con ondas, mismo trazo que components/iconos.tsx. */
function IconoParlante() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4Z" />
      <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
    </svg>
  );
}
