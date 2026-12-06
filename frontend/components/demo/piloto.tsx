"use client";

/**
 * Demo guiada del pitch: semi-automática. La arranca /demo y vive en el layout raíz, así sigue entre pantallas.
 *
 * Cada → (o PageDown, el control remoto) corre el siguiente tramo de components/demo/tramos.ts: la página hace
 * sola los clics reales del flujo (los mismos botones, contra el backend real, con un cursor que se ve) y
 * termina oscureciendo todo menos lo que el juez tiene que mirar. Nada se graba ni se simula aparte: es la app de siempre.
 *
 *   → / PageDown   siguiente tramo          ← / PageUp   vuelve a enfocar lo de ahora
 *   H              muestra u oculta lo oscuro   Esc       sale de la demo guiada
 *
 * Si un botón no aparece en 25 s, se detiene y lo dice: se hace a mano y la siguiente → sigue desde ahí.
 * El estado vive en sessionStorage ("quita:piloto"), así una recarga retoma el tramo.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { META_DEMO_S, TRAMOS, VOZ_DEMO, type Accion, type LineaVoz } from "@/components/demo/tramos";
import { salirCliente } from "@/lib/sesion";

const CLAVE = "quita:piloto";
const ESPERA_MS = 25_000;

interface Estado {
  tramo: number;
  accion: number;
  /** Al cargar la página, ¿corre solo el tramo? (el primero, recién apretado "Empezar"; o tras una recarga a medias) */
  correr: boolean;
  inicio: number;
}

function leer(): Estado | null {
  try {
    const v = sessionStorage.getItem(CLAVE);
    return v ? (JSON.parse(v) as Estado) : null;
  } catch {
    return null;
  }
}

function guardar(e: Estado | null) {
  try {
    if (e) sessionStorage.setItem(CLAVE, JSON.stringify(e));
    else sessionStorage.removeItem(CLAVE);
  } catch {
    /* sin sessionStorage la demo guiada no puede seguir entre recargas, pero sí entre pantallas */
  }
}

/** Desde /demo: deja la sesión limpia (sin borrador ni cuenta) y parte en /entrar con el primer tramo. */
export function empezarDemoGuiada() {
  try {
    sessionStorage.clear();
  } catch {
    /* nada que limpiar */
  }
  salirCliente();
  guardar({ tramo: 0, accion: 0, correr: true, inicio: Date.now() });
  // Navegación completa a propósito: la app parte de cero, sin la sesión ni el estado de React de antes.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign("/entrar?rol=persona&next=%2Fempezar");
}

const normal = (s: string | null | undefined) =>
  (s ?? "").replace(/[  ]/g, " ").replace(/\s+/g, " ").trim().toLowerCase();

function visible(el: Element) {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
}

function buscarClic(texto: string, exacto = false): HTMLElement | null {
  const t = normal(texto);
  const todos = Array.from(document.querySelectorAll<HTMLElement>("button, a, summary, [role=button]")).filter(
    (e) =>
      !e.closest("[data-piloto]") &&
      visible(e) &&
      !(e as HTMLButtonElement).disabled &&
      e.getAttribute("aria-disabled") !== "true" &&
      e.getAttribute("aria-busy") !== "true",
  );
  return todos.find((e) => normal(e.textContent) === t) ?? (exacto ? null : todos.find((e) => normal(e.textContent).includes(t))) ?? null;
}

/** El elemento más chico que contiene todos los textos (y, si cae dentro de un enlace o botón, ese). */
function buscarBloque(textos: string[]): HTMLElement | null {
  const ts = textos.map(normal);
  const cand = Array.from(document.body.querySelectorAll<HTMLElement>("*")).filter(
    (e) => e.tagName !== "SCRIPT" && e.tagName !== "STYLE" && !e.closest("[data-piloto]") && ts.every((t) => normal(e.textContent).includes(t)),
  );
  const hoja = cand.filter((e) => !cand.some((o) => o !== e && e.contains(o))).find(visible);
  if (!hoja) return null;
  return (hoja.closest("a, button, summary") as HTMLElement | null) ?? hoja;
}

const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Reproduce un audio y espera a que termine (o falle): nunca queda colgado, hay un tope de 9 s. */
function sonar(audio: HTMLAudioElement, ref: { current: HTMLAudioElement | null }) {
  return new Promise<void>((listo) => {
    let hecho = false;
    const fin = () => {
      if (hecho) return;
      hecho = true;
      clearTimeout(tope);
      audio.removeEventListener("ended", fin);
      audio.removeEventListener("error", fin);
      listo();
    };
    const tope = setTimeout(fin, 9_000);
    audio.addEventListener("ended", fin);
    audio.addEventListener("error", fin);
    ref.current = audio;
    audio.currentTime = 0;
    audio.play().catch(() => setTimeout(fin, 2_400));
  });
}

function Ondas({ activa }: { activa: boolean }) {
  return (
    <span aria-hidden="true" className="flex h-6 items-center gap-[3px]">
      {[0.5, 0.9, 0.65, 1, 0.55, 0.8, 0.45].map((h, i) => (
        <span
          key={i}
          className={`w-[3px] rounded-full bg-acento ${activa ? "piloto-ecualiza" : ""}`}
          style={{ height: `${Math.round(h * 22)}px`, animationDelay: `${i * 90}ms`, opacity: activa ? 1 : 0.35 }}
        />
      ))}
    </span>
  );
}

export function PilotoDemo() {
  const [estado, setEstado] = useState<Estado | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [etiqueta, setEtiqueta] = useState<string | null>(null);
  const [oscuro, setOscuro] = useState(true);
  /** La llamada pregrabada de →8: sus líneas y cuál suena (lineas.length = terminó). */
  const [escucha, setEscucha] = useState<{ lineas: LineaVoz[]; actual: number } | null>(null);
  const audios = useRef<Map<string, HTMLAudioElement>>(new Map());
  const sonando = useRef<HTMLAudioElement | null>(null);
  /** Hora del último tic del reloj (cada 500 ms mientras hay demo guiada): render puro, sin Date.now(). */
  const [ahora, setAhora] = useState(0);

  const hueco = useRef<HTMLDivElement>(null);
  const rotulo = useRef<HTMLDivElement>(null);
  const cursor = useRef<HTMLDivElement>(null);
  const objetivo = useRef<HTMLElement | null>(null);
  const corriendo = useRef(false);
  const generacion = useRef(0);
  const estadoRef = useRef<Estado | null>(null);

  const fijar = useCallback((e: Estado | null) => {
    estadoRef.current = e;
    guardar(e);
    setEstado(e);
  }, []);

  const enfocar = useCallback((el: HTMLElement | null, texto: string | null) => {
    objetivo.current = el;
    setEtiqueta(texto);
  }, []);

  /** Espera a que fn devuelva algo; null si pasa el tiempo o se salió de la demo. */
  const esperar = useCallback(async <T,>(fn: () => T | null | false, ms = ESPERA_MS): Promise<T | null> => {
    const gen = generacion.current;
    const fin = Date.now() + ms;
    while (Date.now() < fin) {
      if (gen !== generacion.current) return null;
      const v = fn();
      if (v) return v;
      await pausa(120);
    }
    return null;
  }, []);

  const traerAVista = useCallback(async (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    if (r.top < 72 || r.bottom > window.innerHeight - 96) {
      el.scrollIntoView({ block: "center", behavior: "smooth" });
      await pausa(650);
    }
  }, []);

  const clic = useCallback(
    async (el: HTMLElement) => {
      await traerAVista(el);
      const r = el.getBoundingClientRect();
      const c = cursor.current;
      if (c) {
        c.style.opacity = "1";
        c.style.transform = `translate(${r.left + Math.min(r.width / 2, 120)}px, ${r.top + r.height / 2}px)`;
      }
      await pausa(560);
      if (c) {
        c.dataset.clic = "1";
        setTimeout(() => c && delete c.dataset.clic, 380);
      }
      el.click();
      await pausa(260);
    },
    [traerAVista],
  );

  const callar = useCallback(() => {
    sonando.current?.pause();
    sonando.current = null;
    setEscucha(null);
  }, []);

  const ejecutar = useCallback(
    async (a: Accion): Promise<string | null> => {
      if ("escuchar" in a) {
        enfocar(null, null);
        if (cursor.current) cursor.current.style.opacity = "0";
        const gen = generacion.current;
        for (let i = 0; i < a.escuchar.length; i++) {
          if (gen !== generacion.current) return null;
          setEscucha({ lineas: a.escuchar, actual: i });
          await sonar(audios.current.get(a.escuchar[i].src) ?? new Audio(a.escuchar[i].src), sonando);
          await pausa(140);
        }
        if (gen === generacion.current) setEscucha({ lineas: a.escuchar, actual: a.escuchar.length });
        return null;
      }
      if (a.ruta) {
        const ruta = a.ruta;
        const ok = await esperar(() => ruta.test(window.location.pathname));
        if (!ok) return "foco" in a ? `No llegó la pantalla de «${a.texto}»` : `No llegó la pantalla de «${a.clic}»`;
      }
      if ("clic" in a) {
        enfocar(null, null);
        const salta = a.salta;
        const yaEsta = () =>
          !!salta &&
          ((salta.ruta?.test(window.location.pathname) ?? false) || (salta.texto ? normal(document.body.innerText).includes(normal(salta.texto)) : false));
        const textos = [a.clic, ...(a.o ?? [])];
        const el = await esperar(() => (yaEsta() ? "saltar" : (textos.map((t) => buscarClic(t, a.exacto)).find(Boolean) ?? null)));
        if (!el) return `No encontré «${a.clic}»`;
        if (el !== "saltar") await clic(el);
        return null;
      }
      const el = await esperar(() => buscarBloque(a.foco), 12_000);
      if (!el) return `No encontré «${a.texto}»`;
      await traerAVista(el);
      enfocar(el, a.texto);
      if (cursor.current) cursor.current.style.opacity = "0";
      return null;
    },
    [clic, enfocar, esperar, traerAVista],
  );

  const correrTramo = useCallback(
    async (inicial: Estado) => {
      if (corriendo.current) return;
      corriendo.current = true;
      const gen = generacion.current;
      setOcupado(true);
      setError(null);
      callar();
      enfocar(null, null);
      const tramo = TRAMOS[inicial.tramo];
      for (let i = inicial.accion; i < tramo.acciones.length; i++) {
        if (gen !== generacion.current) break;
        fijar({ ...inicial, accion: i, correr: true });
        const fallo = await ejecutar(tramo.acciones[i]);
        if (gen !== generacion.current) break;
        if (fallo) {
          // Se hace a mano; la siguiente → sigue con lo que viene después.
          setError(`${fallo}. Hazlo a mano y aprieta →.`);
          fijar({ ...inicial, accion: i + 1, correr: false });
          if (cursor.current) cursor.current.style.opacity = "0";
          corriendo.current = false;
          setOcupado(false);
          return;
        }
      }
      if (gen === generacion.current) fijar({ ...inicial, tramo: inicial.tramo + 1, accion: 0, correr: false });
      corriendo.current = false;
      setOcupado(false);
    },
    [callar, ejecutar, enfocar, fijar],
  );

  const salir = useCallback(() => {
    generacion.current++;
    corriendo.current = false;
    callar();
    enfocar(null, null);
    setError(null);
    setOcupado(false);
    fijar(null);
  }, [callar, enfocar, fijar]);

  const siguiente = useCallback(() => {
    const e = estadoRef.current;
    if (!e || corriendo.current) return;
    if (e.tramo >= TRAMOS.length) {
      salir();
      return;
    }
    // Si el tramo quedó a medias (un botón que no apareció), sigue desde la acción siguiente. Un tramo sin acciones
    // (→8 del guion v6, que se aprieta sin hablar) no está a medias: se corre igual y cuenta como una flecha.
    const tramo = TRAMOS[e.tramo];
    if (tramo.acciones.length > 0 && e.accion >= tramo.acciones.length) {
      fijar({ ...e, tramo: e.tramo + 1, accion: 0 });
      void correrTramo({ ...e, tramo: e.tramo + 1, accion: 0 });
      return;
    }
    void correrTramo(e);
  }, [correrTramo, fijar, salir]);

  const reenfocar = useCallback(() => {
    const el = objetivo.current;
    if (el) void traerAVista(el);
  }, [traerAVista]);

  // Al montar (y tras una recarga): retoma la demo guiada si hay una en curso.
  useEffect(() => {
    const e = leer();
    if (!e) return;
    estadoRef.current = e;
    /* eslint-disable-next-line react-hooks/set-state-in-effect */
    setEstado(e);
    if (e.correr && e.tramo < TRAMOS.length) void correrTramo(e);
  }, [correrTramo]);

  // Teclado (en captura, para que → no mueva otra cosa de la página).
  useEffect(() => {
    if (!estado) return;
    function tecla(ev: KeyboardEvent) {
      const t = ev.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (ev.key === "ArrowRight" || ev.key === "PageDown") {
        ev.preventDefault();
        siguiente();
      } else if (ev.key === "ArrowLeft" || ev.key === "PageUp") {
        ev.preventDefault();
        reenfocar();
      } else if (ev.key === "Escape") {
        salir();
      } else if (ev.key === "h" || ev.key === "H") {
        setOscuro((o) => !o);
      }
    }
    window.addEventListener("keydown", tecla, true);
    return () => window.removeEventListener("keydown", tecla, true);
  }, [estado, siguiente, reenfocar, salir]);

  // Precarga las voces de →8 apenas hay demo guiada: que suenen al tiro.
  useEffect(() => {
    if (!estado) return;
    for (const l of VOZ_DEMO) {
      if (audios.current.has(l.src)) continue;
      const a = new Audio(l.src);
      a.preload = "auto";
      a.load();
      audios.current.set(l.src, a);
    }
  }, [estado]);

  // Reloj del pitch.
  useEffect(() => {
    if (!estado) return;
    const id = setInterval(() => setAhora(Date.now()), 500);
    return () => clearInterval(id);
  }, [estado]);

  // El hueco sigue al objetivo (scroll, animaciones) cuadro a cuadro, sin renders de React.
  useEffect(() => {
    if (!estado) return;
    let raf = 0;
    let visibleAntes = false;
    const PAD = 10;
    function cuadro() {
      const h = hueco.current;
      const r = rotulo.current;
      const el = objetivo.current;
      if (h && r) {
        if (el && el.isConnected) {
          const b = el.getBoundingClientRect();
          const x = Math.max(6, b.left - PAD);
          const y = b.top - PAD;
          const w = Math.min(window.innerWidth - x - 6, b.width + PAD * 2);
          const alto = b.height + PAD * 2;
          if (!visibleAntes) {
            h.style.transition = "none";
            r.style.transition = "none";
          }
          h.style.transform = `translate(${x}px, ${y}px)`;
          h.style.width = `${w}px`;
          h.style.height = `${alto}px`;
          h.style.opacity = "1";
          const abajo = y + alto + 64 < window.innerHeight;
          const ry = abajo ? y + alto + 12 : Math.max(8, y - 12 - r.offsetHeight);
          const rx = Math.min(Math.max(8, x), window.innerWidth - r.offsetWidth - 8);
          r.style.transform = `translate(${rx}px, ${ry}px)`;
          r.style.opacity = "1";
          if (!visibleAntes) {
            void h.offsetWidth;
            h.style.transition = "";
            r.style.transition = "";
            visibleAntes = true;
          }
        } else {
          h.style.opacity = "0";
          r.style.opacity = "0";
          visibleAntes = false;
        }
      }
      raf = requestAnimationFrame(cuadro);
    }
    raf = requestAnimationFrame(cuadro);
    return () => cancelAnimationFrame(raf);
  }, [estado]);

  if (!estado) return null;

  const total = TRAMOS.length;
  const hecho = Math.min(estado.tramo, total);
  const proximo = TRAMOS[estado.tramo]?.nombre;
  const reloj = (ms: number) => {
    const s = Math.max(0, Math.floor(ms / 1000));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  };
  // Guion v6: cada tramo tiene su segundo meta; se pone ámbar si van más de 2 s atrasados.
  const transcurrido = ahora - estado.inicio;
  const metaS = TRAMOS[Math.max(0, hecho - 1)]?.meta ?? META_DEMO_S;
  const atrasados = hecho > 0 && transcurrido / 1000 > metaS + 2;

  return (
    <div data-piloto="">
      <style>{`
        [data-piloto] .piloto-hueco{position:fixed;left:0;top:0;z-index:9990;pointer-events:none;border-radius:16px;opacity:0;
          transition:transform .45s cubic-bezier(.2,.8,.2,1),width .45s cubic-bezier(.2,.8,.2,1),height .45s cubic-bezier(.2,.8,.2,1),opacity .3s ease;
          box-shadow:0 0 0 2px #0148f6,0 0 0 8px rgb(1 72 246 / .18),0 0 0 200vmax rgb(11 16 32 / var(--piloto-oscuro));}
        [data-piloto] .piloto-hueco::after{content:"";position:absolute;inset:-2px;border-radius:inherit;box-shadow:0 0 0 2px #0148f6;animation:piloto-latido 1.6s ease-out infinite;}
        @keyframes piloto-latido{0%{opacity:.9;transform:scale(1)}100%{opacity:0;transform:scale(1.04)}}
        [data-piloto] .piloto-rotulo{position:fixed;left:0;top:0;z-index:9991;pointer-events:none;opacity:0;max-width:min(420px,calc(100vw - 16px));
          transition:transform .45s cubic-bezier(.2,.8,.2,1),opacity .3s ease;}
        [data-piloto] .piloto-cursor{position:fixed;left:0;top:0;z-index:9993;pointer-events:none;opacity:0;
          transition:transform .55s cubic-bezier(.3,.7,.2,1),opacity .2s ease;}
        [data-piloto] .piloto-cursor::before{content:"";position:absolute;left:-14px;top:-14px;width:28px;height:28px;border-radius:999px;background:rgb(1 72 246 / .35);transform:scale(0);opacity:0;}
        [data-piloto] .piloto-cursor[data-clic]::before{animation:piloto-onda .38s ease-out;}
        @keyframes piloto-onda{0%{transform:scale(.4);opacity:1}100%{transform:scale(1.8);opacity:0}}
        [data-piloto] .piloto-ecualiza{animation:piloto-ecualiza .6s ease-in-out infinite alternate;transform-origin:center}
        @keyframes piloto-ecualiza{0%{transform:scaleY(.35)}100%{transform:scaleY(1)}}
        @media (prefers-reduced-motion: reduce){[data-piloto] .piloto-hueco,[data-piloto] .piloto-rotulo,[data-piloto] .piloto-cursor{transition:none}[data-piloto] .piloto-hueco::after,[data-piloto] .piloto-ecualiza{animation:none}}
      `}</style>

      <div ref={hueco} aria-hidden="true" className="piloto-hueco" style={{ ["--piloto-oscuro" as string]: oscuro ? "0.62" : "0" }} />
      <div ref={rotulo} aria-hidden="true" className="piloto-rotulo">
        <span className="inline-flex items-center gap-2 rounded-full bg-acento px-4 py-2 font-display text-[15px] leading-snug font-medium text-white shadow-[0_8px_24px_rgb(1_72_246/0.35)]">
          <span className="h-1.5 w-1.5 flex-none rounded-full bg-white" />
          {etiqueta}
        </span>
      </div>
      <div ref={cursor} aria-hidden="true" className="piloto-cursor">
        <svg width="26" height="30" viewBox="0 0 26 30" className="-translate-x-[3px] -translate-y-[2px] drop-shadow-[0_2px_4px_rgb(11_16_32/0.35)]">
          <path d="M3 2 L3 24 L9 18.5 L13 27.5 L17 25.8 L13 17 L21.5 17 Z" fill="#0B1020" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
      </div>

      {escucha && (
        <div className="fixed inset-0 z-[9994] grid place-items-center bg-[rgb(11_16_32/0.55)] p-4 backdrop-blur-[2px]">
          <div role="status" aria-live="polite" className="w-[min(680px,94vw)] rounded-3xl bg-panel p-6 shadow-[0_24px_80px_rgb(0_0_0/0.45)] sm:p-8">
            <div className="flex items-center justify-between gap-4">
              <p className="rotulo flex items-center gap-2">
                <span className={`h-1.5 w-1.5 rounded-full ${escucha.actual < escucha.lineas.length ? "animate-pulse bg-ilegal" : "bg-defendida"}`} /> Quita negocia por voz
              </p>
              <Ondas activa={escucha.actual < escucha.lineas.length} />
            </div>
            <ol className="mt-5 grid gap-3">
              {escucha.lineas.map((l, i) => (
                <li
                  key={l.src}
                  className={`grid gap-1 transition-[opacity,transform] duration-300 ${l.quien === "Quita" ? "justify-items-start" : "justify-items-end text-right"} ${i > escucha.actual ? "translate-y-1 opacity-0" : i === escucha.actual ? "opacity-100" : "opacity-60"}`}
                >
                  <span className="font-mono text-[11px] tracking-[0.08em] text-tenue uppercase">{l.quien === "Quita" ? "Quita · IA" : "Cobranza"}</span>
                  <span className={`max-w-[44ch] rounded-2xl px-4 py-3 text-[18px] leading-snug sm:text-[20px] ${l.quien === "Quita" ? "bg-acento text-white" : "bg-fondo text-texto"}`}>{l.texto}</span>
                </li>
              ))}
            </ol>
            <p className="mt-5 text-[12.5px] leading-snug text-tenue">Voces de IA de ElevenLabs, pregrabadas para esta demo.</p>
          </div>
        </div>
      )}

      <div className="fixed right-4 bottom-4 z-[9995] flex max-w-[min(440px,calc(100vw-32px))] items-center gap-3 rounded-full bg-tinta/90 py-2 pr-2 pl-4 text-[13px] text-white shadow-[0_8px_30px_rgb(0_0_0/0.3)] backdrop-blur">
        <span className={`h-2 w-2 flex-none rounded-full ${error ? "bg-ilegal" : ocupado ? "animate-pulse bg-alerta" : "bg-defendida"}`} />
        <span className="num font-mono text-[12px] whitespace-nowrap text-white/70">
          {hecho}/{total} · <span className={atrasados ? "text-alerta" : ""}>{reloj(transcurrido)}</span>
          {hecho > 0 && <span className="text-white/45"> / {reloj(metaS * 1000)}</span>}
        </span>
        <span className="min-w-0 truncate">{error ?? (ocupado ? "Avanzando…" : proximo ? `→ ${proximo}` : "Fin · → o Esc para salir")}</span>
        <button type="button" onClick={siguiente} disabled={ocupado} aria-label="Siguiente" className="grid h-8 w-8 flex-none place-items-center rounded-full bg-white/15 text-[15px] hover:bg-white/25 disabled:opacity-40">
          →
        </button>
        <button type="button" onClick={salir} aria-label="Salir de la demo guiada" className="grid h-8 w-8 flex-none place-items-center rounded-full text-white/60 hover:bg-white/15 hover:text-white">
          ×
        </button>
      </div>
    </div>
  );
}
