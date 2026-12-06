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
 * - Si se sabe por qué se cita (las reglas de la opción o el tipo de alerta, `foco`), primero se muestra, resaltado,
 *   el inciso del artículo que lo dice (p. ej. el tope de los gastos de cobranza, no las letras a) y b) del art. 37),
 *   con "Ver el artículo completo". Si no se encuentra, el artículo entero, como antes. El texto nunca se resume:
 *   solo se arregla la presentación (limpiarTextoLey).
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
  /** Palabras (sin tildes ni mayúsculas) que ubican el inciso que justifica el paso. Ver focoDeReglas/focoDeAlerta. */
  foco?: readonly string[];
}

/* ---------- Qué parte del artículo justifica el paso ---------- */

const GASTOS = ["gastos de cobranza", "porcentajes indicados"];
const CONTACTO = ["llamados telefonicos", "dias y horas"];
/** Por regla del motor (backend/app/reglas/reglas.yaml), las palabras del inciso que la respalda. */
const FOCO_REGLA: Record<string, readonly string[]> = {
  R02: GASTOS, // gastos de cobranza sobre el tope
  R03: [...GASTOS, "veinte dias"], // gastos antes de 20 días de atraso
  R11: GASTOS, // repactar antes de que corran los gastos de cobranza y la cobranza externa
  R04: CONTACTO, // exceso de gestiones de cobranza
  R05: CONTACTO, // contacto en día u hora inhábil
  R09: ["interes maximo", "exceda en mas"], // interés sobre la tasa máxima convencional
};
const FOCO_ALERTA: Record<string, readonly string[]> = {
  mora_90: FOCO_REGLA.R11,
  tasa_maxima: FOCO_REGLA.R09,
  cobranza_abusiva: CONTACTO,
};

function unir(listas: (readonly string[] | undefined)[]): string[] | undefined {
  const todas = Array.from(new Set(listas.flatMap((l) => l ?? [])));
  return todas.length > 0 ? todas : undefined;
}

/** Las normas de una opción del plan, con el foco que dan sus reglas. */
export function conFoco(normas: readonly { norma: string; art: string }[], reglas: readonly string[]): NormaConCita[] {
  const foco = unir(reglas.map((r) => FOCO_REGLA[r]));
  return normas.map((n) => ({ ...n, foco }));
}

export function focoDeAlerta(tipo: string): readonly string[] | undefined {
  return FOCO_ALERTA[tipo];
}

/**
 * Presentación del texto que entrega LeyChile, sin reescribirlo: colapsa espacios, quita el espacio antes de
 * ; , . : y une la secuencia exacta "s e refiere" (un corte del origen). Nada más se toca.
 */
export function limpiarTextoLey(t: string): string {
  return t
    .replace(/[^\S\n]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/ +([;,.:])/g, "$1")
    .replace(/\bs e refiere\b/g, "se refiere")
    .trim();
}

const plano = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ");

type Tramo = { ini: number; fin: number };

/** Párrafos, incisos, letras, numerales u oraciones. Croma entrega el artículo sin saltos de línea: se corta
 *  tras ". ; :" si sigue una mayúscula, una letra de inciso ("b) ") o un numeral ("2. ", "2) "). */
function fragmentos(t: string): Tramo[] {
  const corte = /([.;:])\s+(?=[A-ZÁÉÍÓÚÑ]|[a-z]\)\s|\d+[.)]\s)|\s*\n\s*/g;
  const out: Tramo[] = [];
  let ini = 0;
  let m: RegExpExecArray | null;
  while ((m = corte.exec(t))) {
    const fin = m[1] ? m.index + 1 : m.index;
    if (fin > ini) out.push({ ini, fin });
    ini = m.index + m[0].length;
  }
  if (ini < t.length) out.push({ ini, fin: t.length });
  return out;
}

/** El primer fragmento que contiene alguna de las palabras y los que le siguen mientras también las tengan
 *  (hasta 4). null si no aparece o si el pasaje es el artículo entero. */
export function pasaje(t: string, palabras: readonly string[]): Tramo | null {
  const claves = palabras.map(plano).filter(Boolean);
  if (claves.length === 0) return null;
  const fr = fragmentos(t);
  const tiene = (f: Tramo) => {
    const p = plano(t.slice(f.ini, f.fin));
    return claves.some((c) => p.includes(c));
  };
  const i = fr.findIndex(tiene);
  if (i < 0) return null;
  let j = i;
  while (j + 1 < fr.length && j - i < 3 && tiene(fr[j + 1])) j++;
  if (fr[i].ini === 0 && fr[j].fin === t.length) return null;
  return { ini: fr[i].ini, fin: fr[j].fin };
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
      <TextoLey texto={r.texto} foco={r.demo ? undefined : norma.foco} />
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

const MARCA = "rounded-[2px] bg-acentosuave px-0.5 text-texto [box-decoration-break:clone] [-webkit-box-decoration-break:clone]";

/** El texto del artículo. Con foco: primero el inciso que justifica el paso, resaltado, y el botón para ver
 *  el artículo completo (con el mismo inciso resaltado en su lugar). Sin foco o sin coincidencia: el artículo. */
function TextoLey({ texto, foco }: { texto: string; foco?: readonly string[] }) {
  const id = useId();
  const [completo, setCompleto] = useState(false);
  const limpio = limpiarTextoLey(texto);
  const tramo = foco ? pasaje(limpio, foco) : null;
  // Croma entrega hasta 2.000 caracteres: si el texto termina a media palabra, se marca el corte (no se completa).
  const cortado = !/[.;:)\]»"”]$/.test(limpio);
  const corte = cortado ? <span className="text-suave"> […]</span> : null;
  const caja =
    "max-h-64 overflow-y-auto border-l-2 border-acento/30 pl-4 text-sm leading-relaxed whitespace-pre-line text-texto focus-visible:outline-2 focus-visible:outline-acento";

  if (!tramo) {
    return (
      <blockquote tabIndex={0} className={caja}>
        {limpio}
        {corte}
      </blockquote>
    );
  }

  const resaltado = <mark className={MARCA}>{limpio.slice(tramo.ini, tramo.fin)}</mark>;
  const alFinal = tramo.fin === limpio.length;
  return (
    <div className="grid gap-2">
      {!completo && <p className="font-mono text-[10.5px] tracking-[0.06em] text-suave uppercase">La parte que aplica a tu caso</p>}
      <blockquote id={id} tabIndex={0} className={caja}>
        {completo ? (
          <>
            {limpio.slice(0, tramo.ini)}
            {resaltado}
            {limpio.slice(tramo.fin)}
            {corte}
          </>
        ) : (
          <>
            {tramo.ini > 0 && <span className="text-suave">[…] </span>}
            {resaltado}
            {alFinal ? corte : <span className="text-suave"> […]</span>}
          </>
        )}
      </blockquote>
      <button
        type="button"
        aria-expanded={completo}
        aria-controls={id}
        onClick={() => setCompleto((c) => !c)}
        className="-ml-2 inline-flex h-9 w-fit items-center rounded-full px-2 text-sm font-medium text-acento transition-colors duration-150 hover:bg-hundido focus-visible:outline-2 focus-visible:outline-acento"
      >
        {completo ? "Ver solo la parte que aplica" : "Ver el artículo completo"}
      </button>
    </div>
  );
}
