"use client";

/**
 * Botón "¿Por qué?" (D76): cada norma citada es un botón; al tocarlo se abre, bajo los chips, el texto vigente
 * del artículo (GET /api/plan/por-que, LeyChile vía Croma) con su fuente y la fecha de consulta.
 *
 *   <NormasPorQue normas claro? />   reemplaza a la fila de <Norma>. claro = sobre los paneles azules.
 *
 * - Nada se pide hasta que la persona toca un chip: no agrega esperas al recorrido de la demo.
 * - Una norma puede traer su cita ya resuelta (las alertas la traen del backend): se muestra sin llamar a la API.
 * - Si la API responde `disponible: false`, falla o la URL tiene `?api=off`, se muestra el aviso y la referencia.
 *   "Intentar de nuevo" solo aparece si la falla es pasajera (no con 404 ni 429).
 * - Accesible: botón real con aria-expanded/aria-controls, Escape cierra y devuelve el foco al chip,
 *   el resultado se anuncia con aria-live.
 */
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useId, useRef, useState } from "react";
import { IconoCerrar } from "@/components/iconos";
import { SALIDA } from "@/components/movimiento";
import { Girando } from "@/components/ui";
import { ErrorApi, porQue, type PorQue } from "@/lib/api";

export interface NormaConCita {
  norma: string;
  art: string;
  /** Texto ya resuelto por el backend (alertas). Solo se usa si `disponible`. */
  cita?: string | null;
  fuente?: string | null;
  disponible?: boolean;
}

/** `reintentable: false` cuando reintentar al tiro no sirve: 404 (el artículo no está entre los que cita Quita)
 *  o 429 (se acabó el límite de consultas; reintentar solo lo gastaría más). */
type Estado = { estado: "cargando" } | { estado: "listo"; r: PorQue } | { estado: "error"; reintentable: boolean; limite: boolean };

const clave = (n: { norma: string; art: string }) => `${n.norma}|${n.art}`;

export function NormasPorQue({ normas, claro = false }: { normas: NormaConCita[]; claro?: boolean }) {
  const base = useId();
  const [abierta, setAbierta] = useState<string | null>(null);
  const [datos, setDatos] = useState<Record<string, Estado>>({});
  const botones = useRef<Record<string, HTMLButtonElement | null>>({});

  // Sin duplicados (el plan junta normas y normas_ruta).
  const unicas = normas.filter((n, i) => normas.findIndex((m) => clave(m) === clave(n)) === i);
  const panelId = `${base}-panel`;
  const actual = unicas.find((n) => clave(n) === abierta) ?? null;

  const cargar = useCallback(async (n: NormaConCita) => {
    const k = clave(n);
    if (n.cita && n.disponible !== false) {
      const r: PorQue = { norma: n.norma, articulo: n.art, texto: n.cita, fuente: n.fuente ?? "", url: "", fecha_consulta: "", disponible: true };
      setDatos((d) => ({ ...d, [k]: { estado: "listo", r } }));
      return;
    }
    setDatos((d) => ({ ...d, [k]: { estado: "cargando" } }));
    try {
      const r = await porQue(n.norma, n.art);
      setDatos((d) => ({ ...d, [k]: { estado: "listo", r } }));
    } catch (e) {
      const status = e instanceof ErrorApi ? e.status : 0;
      setDatos((d) => ({ ...d, [k]: { estado: "error", reintentable: status !== 404 && status !== 429, limite: status === 429 } }));
    }
  }, []);

  function alternar(n: NormaConCita) {
    const k = clave(n);
    if (abierta === k) {
      setAbierta(null);
      return;
    }
    setAbierta(k);
    const previo = datos[k];
    if (!previo || (previo.estado === "error" && previo.reintentable)) void cargar(n);
  }

  function cerrar() {
    const k = abierta;
    setAbierta(null);
    if (k) botones.current[k]?.focus();
  }

  if (unicas.length === 0) return null;

  return (
    <div
      className="grid basis-full gap-2.5"
      onKeyDown={(e) => {
        if (e.key === "Escape" && abierta) {
          e.stopPropagation();
          cerrar();
        }
      }}
    >
      <div className="flex flex-wrap gap-1.5">
        {unicas.map((n) => {
          const k = clave(n);
          const abiertaEsta = abierta === k;
          return (
            <button
              key={k}
              ref={(el) => {
                botones.current[k] = el;
              }}
              type="button"
              aria-expanded={abiertaEsta}
              aria-controls={abiertaEsta ? panelId : undefined}
              aria-label={`${n.norma} artículo ${n.art}. ¿Por qué? Ver el texto de la ley`}
              onClick={() => alternar(n)}
              className={`group/norma inline-flex min-h-8 items-center gap-1.5 rounded-[4px] px-2 py-[5px] font-mono text-[11px] leading-none whitespace-nowrap ring-1 transition-[background-color,box-shadow,color] duration-150 ring-inset focus-visible:outline-2 focus-visible:outline-offset-2 ${
                claro
                  ? `focus-visible:outline-white ${abiertaEsta ? "bg-white text-tinta ring-white" : "bg-white/10 text-white ring-white/35 hover:bg-white/20 hover:ring-white/60"}`
                  : `focus-visible:outline-acento ${abiertaEsta ? "bg-acentosuave text-acentotexto ring-acento/50" : "bg-panel text-tinta/80 ring-linea hover:bg-hundido hover:ring-acento/40"}`
              }`}
            >
              {n.norma} art. {n.art}
              <span
                aria-hidden="true"
                className={`border-l pl-1.5 font-sans text-[11px] font-medium ${
                  claro ? (abiertaEsta ? "border-tinta/20" : "border-white/30 text-white/85") : "border-linea text-acento"
                }`}
              >
                ¿Por qué?
              </span>
            </button>
          );
        })}
      </div>

      <AnimatePresence initial={false} mode="wait">
        {actual && (
          <motion.div
            key={clave(actual)}
            id={panelId}
            role="region"
            aria-label={`Texto de ${actual.norma} artículo ${actual.art}`}
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4, transition: { duration: 0.12 } }}
            transition={{ duration: 0.24, ease: SALIDA }}
            className="relative grid max-w-[64ch] gap-3 rounded-[8px] bg-panel p-4 text-left text-texto shadow-[0_18px_40px_-24px_rgba(20,30,40,0.45)] ring-1 ring-linea"
          >
            <div className="flex items-start justify-between gap-3">
              <p className="font-mono text-[11px] tracking-[0.08em] text-suave uppercase">
                Qué dice la ley · {actual.norma} art. {actual.art}
              </p>
              <button
                type="button"
                onClick={cerrar}
                aria-label="Cerrar el texto de la ley"
                className="-mt-1.5 -mr-1.5 inline-flex h-8 w-8 flex-none items-center justify-center rounded-full text-suave transition-colors duration-150 hover:bg-hundido hover:text-texto focus-visible:outline-2 focus-visible:outline-acento"
              >
                <IconoCerrar className="h-3.5 w-3.5" />
              </button>
            </div>
            <div aria-live="polite">
              <Contenido norma={actual} estado={datos[clave(actual)]} reintentar={() => void cargar(actual)} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Contenido({ norma, estado, reintentar }: { norma: NormaConCita; estado: Estado | undefined; reintentar: () => void }) {
  if (!estado || estado.estado === "cargando") {
    return (
      <p className="flex items-center gap-2 text-sm text-suave">
        <Girando className="h-3.5 w-3.5" />
        Trayendo el texto oficial…
      </p>
    );
  }

  if (estado.estado === "error" || !estado.r.disponible || !estado.r.texto.trim()) {
    return (
      <div className="grid gap-2 text-sm leading-relaxed">
        <p className="text-texto">No pudimos traer el texto oficial ahora.</p>
        <p className="text-suave">
          Referencia: <span className="font-mono text-[12px] text-texto">{norma.norma}, artículo {norma.art}</span>. Puedes leerlo en{" "}
          <a
            href="https://www.bcn.cl/leychile"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-acento underline decoration-acento/30 underline-offset-4 hover:decoration-acento"
          >
            LeyChile
            <span className="sr-only"> (se abre en otra pestaña)</span>
          </a>
          .
        </p>
        {estado.estado === "error" && estado.limite && <p className="text-suave">Hiciste muchas consultas seguidas. Prueba de nuevo en unos minutos.</p>}
        {estado.estado === "error" && estado.reintentable && (
          <button
            type="button"
            onClick={reintentar}
            className="-ml-2 inline-flex h-9 w-fit items-center rounded-full px-2 text-sm font-medium text-acento transition-colors duration-150 hover:bg-hundido focus-visible:outline-2 focus-visible:outline-acento"
          >
            Intentar de nuevo
          </button>
        )}
      </div>
    );
  }

  const { r } = estado;
  return (
    <div className="grid gap-2.5">
      {r.demo && (
        <p className="w-fit rounded-[4px] bg-alertabg px-1.5 py-[3px] font-mono text-[10.5px] tracking-[0.06em] text-alerta uppercase">Texto de ejemplo</p>
      )}
      <blockquote
        tabIndex={0}
        className="max-h-64 overflow-y-auto border-l-2 border-acento/30 pl-4 text-sm leading-relaxed whitespace-pre-line text-texto focus-visible:outline-2 focus-visible:outline-acento"
      >
        {r.texto}
      </blockquote>
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10.5px] tracking-[0.06em] text-tenue uppercase">
        {r.fuente && <span>Fuente: {r.fuente}</span>}
        {r.fecha_consulta && <span>Consultado el {r.fecha_consulta}</span>}
        {r.url && (
          <a
            href={r.url}
            target="_blank"
            rel="noopener noreferrer"
            className="font-sans text-[12px] font-medium tracking-normal text-acento normal-case underline decoration-acento/30 underline-offset-4 hover:decoration-acento"
          >
            Ver en LeyChile
            <span className="sr-only"> (se abre en otra pestaña)</span>
          </a>
        )}
      </p>
    </div>
  );
}
