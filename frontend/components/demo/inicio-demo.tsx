"use client";

/**
 * /demo: la pantalla que queda abierta antes de la mesa. Despierta el backend (Render duerme), muestra el
 * guion de los tramos para ensayar y parte la demo guiada con el botón o con →.
 */
import { useEffect, useState } from "react";
import { empezarDemoGuiada } from "@/components/demo/piloto";
import { TRAMOS, VOZ_URL } from "@/components/demo/tramos";
import { LogoQuita } from "@/components/navegacion";

type Servidor = { estado: "despertando" } | { estado: "listo"; ms: number } | { estado: "caido" };

export function InicioDemo() {
  const [servidor, setServidor] = useState<Servidor>({ estado: "despertando" });

  // Despierta Vercel y Render antes de la demo (la primera llamada a Render dormido tarda hasta un minuto).
  useEffect(() => {
    let vivo = true;
    const t0 = performance.now();
    const ctl = new AbortController();
    const corte = setTimeout(() => ctl.abort(), 70_000);
    fetch("/api/backend/estudio/casos", { cache: "no-store", signal: ctl.signal })
      .then((r) => vivo && setServidor(r.ok ? { estado: "listo", ms: performance.now() - t0 } : { estado: "caido" }))
      .catch(() => vivo && setServidor({ estado: "caido" }))
      .finally(() => clearTimeout(corte));
    // /voz vive en el mismo backend: con esto su página también queda en caché.
    fetch(VOZ_URL, { mode: "no-cors", cache: "no-store" }).catch(() => {});
    return () => {
      vivo = false;
      clearTimeout(corte);
      ctl.abort();
    };
  }, []);

  useEffect(() => {
    function tecla(ev: KeyboardEvent) {
      // Con una demo guiada ya en curso, la flecha es del piloto (que la marca con preventDefault).
      if (ev.defaultPrevented) return;
      if (ev.key === "ArrowRight" || ev.key === "PageDown") {
        ev.preventDefault();
        empezarDemoGuiada();
      }
    }
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, []);

  return (
    <main className="mx-auto grid min-h-dvh max-w-[760px] content-start gap-10 px-6 py-12 sm:py-16">
      <header className="grid gap-6">
        <LogoQuita className="h-10 w-auto" />
        <div className="grid gap-3">
          <p className="rotulo flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-acento" /> Demo guiada · guion v6 · 1 minuto
          </p>
          <h1 className="font-display text-[clamp(30px,5vw,44px)] leading-[1.05] font-medium tracking-[-0.02em]">Avanza con la flecha →</h1>
          <p className="max-w-[58ch] text-[16px] leading-relaxed text-suave">
            Cada → hace sola los clics reales del flujo con la cuenta demo (mismos botones, mismo backend) y oscurece todo menos lo que el juez tiene
            que mirar. Son 11 flechas en un minuto (0:45 a 1:45): →8, →9 y →10 se aprietan sin hablar. Abajo a la derecha, el tiempo contra la meta de
            cada paso.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <button
            type="button"
            onClick={empezarDemoGuiada}
            autoFocus
            className="rounded-full bg-acento px-7 py-3.5 font-display text-[17px] font-medium text-white shadow-[0_10px_30px_rgb(1_72_246/0.3)] transition-colors hover:bg-acentohondo"
          >
            Empezar la demo
          </button>
          <span className="flex items-center gap-2 text-sm text-suave">
            <span
              className={`h-2 w-2 rounded-full ${servidor.estado === "listo" ? "bg-defendida" : servidor.estado === "caido" ? "bg-ilegal" : "animate-pulse bg-alerta"}`}
            />
            {servidor.estado === "listo"
              ? `Servidor despierto (${(servidor.ms / 1000).toFixed(1).replace(".", ",")} s)`
              : servidor.estado === "caido"
                ? "El servidor no respondió: espera 30 s y recarga"
                : "Despertando el servidor…"}
          </span>
        </div>
      </header>

      <section aria-labelledby="teclas" className="grid gap-3">
        <h2 id="teclas" className="subtitulo">
          Teclas
        </h2>
        <ul className="grid gap-2 text-[14.5px] text-suave sm:grid-cols-2">
          <li><Tecla>→</Tecla> o <Tecla>PageDown</Tecla> siguiente paso (sirve el control remoto)</li>
          <li><Tecla>←</Tecla> vuelve a mostrar lo que está marcado</li>
          <li><Tecla>H</Tecla> quita o pone lo oscuro</li>
          <li><Tecla>V</Tecla> abre la voz (solo en las preguntas)</li>
          <li><Tecla>Esc</Tecla> sale de la demo guiada</li>
        </ul>
        <p className="text-[13.5px] leading-snug text-tenue">
          Si un botón no aparece, la demo se detiene y lo dice: haz ese clic a mano y aprieta →. En la voz, después de hablar haz clic fuera de la
          llamada (o en «Seguir →») para que las flechas vuelvan a funcionar. Antes de la mesa, prueba la voz una vez aquí para dar permiso al
          micrófono.
        </p>
      </section>

      <section aria-labelledby="guion" className="grid gap-3">
        <h2 id="guion" className="subtitulo">
          Los {TRAMOS.length} pasos
        </h2>
        <ol className="overflow-hidden rounded-xl bg-panel shadow-panel">
          {TRAMOS.map((t, i) => (
            <li key={t.nombre} className={`grid grid-cols-[2rem_1fr] gap-x-3 px-5 py-3.5 ${i > 0 ? "border-t border-linea" : ""}`}>
              <span className="num pt-px font-mono text-[13px] text-tenue">{String(i + 1).padStart(2, "0")}</span>
              <span className="grid gap-0.5">
                <span className="font-medium">
                  {t.nombre} <span className="font-normal text-tenue">· {t.quien}{t.meta ? ` · hasta ${Math.floor(t.meta / 60)}:${String(t.meta % 60).padStart(2, "0")}` : ""}</span>
                </span>
                <span className="text-[14px] leading-snug text-suave">{t.dice}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}

function Tecla({ children }: { children: React.ReactNode }) {
  return <kbd className="rounded-md border border-linea bg-panel px-1.5 py-0.5 font-mono text-[12px] text-texto shadow-panel">{children}</kbd>;
}
