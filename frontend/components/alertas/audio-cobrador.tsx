"use client";

/**
 * "¿Te llamó un cobrador? Sube el audio" (D75): POST /casos/:id/audio-cobrador vía el proxy.
 * El backend transcribe (Voxtral; sin clave, una transcripción simulada), la guardia revisa lo que dijo
 * (amenazas, cobro a terceros, cuenta personal) y el contacto entra a la deuda con su fecha y hora, así el
 * motor vuelve a contar R04 (frecuencia) y R05 (horario). Si salen hallazgos nuevos se refrescan las alertas.
 * Privacidad (backend/app/audio.py): el audio y el texto no se guardan; en el caso queda la fecha, la hora,
 * el medio y qué reglas saltaron. Se sube con un nombre genérico ("llamada.mp3") para que el nombre del
 * archivo de la persona tampoco quede anotado.
 */
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { IconoAlerta, IconoCheck, IconoChevron, IconoInfo, IconoMicrofono, IconoSubir } from "@/components/iconos";
import { Antetitulo, Norma } from "@/components/quita";
import { Aviso, Boton, Esqueleto, Girando, TONO } from "@/components/ui";
import { refrescarAlertas } from "@/lib/alertas";
import { ErrorApi, fecha, type Hallazgo, mensajeHumano, type Tono } from "@/lib/api";
import { useCaso } from "@/lib/caso";

/** El backend acepta 20 MB (MAX_AUDIO), pero Vercel corta el cuerpo de una función en 4,5 MB: el tope real es 4 MB. */
const MAX_BYTES = 4 * 1024 * 1024;
const EJEMPLO = "/ejemplos/nota-voz-cobrador.mp3";

interface AlertaAudio {
  regla: string;
  severidad: "alta" | "media" | "baja";
  texto: string;
  fragmento: string;
  norma: string;
}

/** ResultadoAudio de backend/app/audio.py. */
interface ResultadoAudio {
  transcripcion: string;
  modo: "real" | "demo";
  veredicto: string;
  titulo: string;
  consejo: string;
  alertas: AlertaAudio[];
  contacto: { fecha_hora: string; medio: string; fuente: string | null };
  hallazgos_nuevos: Hallazgo[];
}

type Elegido = { archivo: File; ejemplo: boolean };

/** "Ley 19496" (como viene en el hallazgo) → "Ley 19.496" (como en las alertas y el plan). */
const conPunto = (t: string) => t.replace(/\bLey (\d{2})(\d{3})\b/g, "Ley $1.$2");

/** El fragmento de la guardia es una ventana de la transcripción: si corta a media frase, lo dice con "…". */
const citaCortada = (t: string) => (/[.!?…"”»]$/.test(t) ? t : `${t}…`);

const ROJOS = new Set(["chanta", "falso_cobrador", "cobranza_ilegal", "manipulacion"]);
const PUNTO_SEVERIDAD = { alta: "bg-ilegal", media: "bg-alerta", baja: "bg-tenue" } as const;

/** Veredicto en el lenguaje de tonos de la app: rojo si la guardia vio abuso, ámbar si hay algo que mirar, verde si no. */
function lectura(r: ResultadoAudio): { tono: Tono; titulo: string; consejo: string } {
  if (ROJOS.has(r.veredicto)) return { tono: "ilegal", titulo: r.titulo, consejo: r.consejo };
  if (r.veredicto === "muy_corto")
    return { tono: "alerta", titulo: "Se escuchó muy poco", consejo: "Sube una grabación donde se escuche al cobrador decir quién cobra, cuánto y qué te pide." };
  if (r.hallazgos_nuevos.length > 0)
    return {
      tono: "alerta",
      titulo: "La llamada no cumple las reglas de cobranza",
      consejo: "Lo que dijo no suena a estafa, pero la hora o la cantidad de llamadas no respeta la ley. Guarda la grabación: te sirve si reclamas.",
    };
  if (r.alertas.length > 0) return { tono: "alerta", titulo: "Hay algo que revisar en esta llamada", consejo: r.consejo };
  return { tono: "defendida", titulo: "No vimos señales de abuso en esta llamada", consejo: r.consejo };
}

/** Lo mismo que es_audio() del backend: MP3, WAV, M4A/MP4, OGG/Opus, WebM o FLAC, mirando los primeros bytes. */
async function pareceAudio(f: File): Promise<boolean> {
  const c = new Uint8Array(await f.slice(0, 12).arrayBuffer());
  const txt = (a: number, b: number) => String.fromCharCode(...c.slice(a, b));
  return (
    ["ID3", "OggS", "fLaC"].some((m) => txt(0, m.length) === m) ||
    (c[0] === 0x1a && c[1] === 0x45 && c[2] === 0xdf && c[3] === 0xa3) ||
    (c.length > 1 && c[0] === 0xff && (c[1] & 0xe0) === 0xe0) ||
    (txt(0, 4) === "RIFF" && txt(8, 12) === "WAVE") ||
    txt(4, 8) === "ftyp"
  );
}

/** "AAAA-MM-DDTHH:mm" en la hora del teléfono, para el input datetime-local. */
function ahoraLocal(): string {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

const pesoMb = (b: number) => `${(b / 1024 / 1024).toLocaleString("es-CL", { maximumFractionDigits: 1 })} MB`;

function errorAudio(e: unknown): { titulo: string; motivos: string[] } {
  const status = e instanceof ErrorApi ? e.status : undefined;
  if (status === 413) return { titulo: "El audio pesa demasiado", motivos: ["Sube uno de hasta 4 MB: corta la parte donde habla el cobrador."] };
  if (status === 415) return { titulo: "Eso no parece un audio", motivos: ["Sube un MP3, M4A, WAV, OGG o WebM."] };
  if (status === 422) return { titulo: "No se entendió nada en el audio", motivos: ["Prueba con una grabación donde se escuche más fuerte al cobrador."] };
  if (status === 502) return { titulo: "No pudimos transcribir el audio", motivos: ["El servicio que transcribe no respondió. Prueba de nuevo en un rato."] };
  if (status === 429) return { titulo: "Revisaste varios audios seguidos", motivos: ["Espera un minuto y vuelve a intentar."] };
  if (status === 400) return { titulo: "No pudimos revisar esta llamada", motivos: ["Elige de nuevo la deuda y vuelve a intentar."] };
  return mensajeHumano(e, "guardia");
}

async function enviar(casoId: string, elegido: File, deudaId: string, cuando: string): Promise<ResultadoAudio> {
  const fd = new FormData();
  const extension = /\.[a-z0-9]{1,5}$/i.exec(elegido.name)?.[0]?.toLowerCase() ?? "";
  fd.append("audio", elegido, `llamada${extension}`);
  fd.append("deuda_id", deudaId);
  if (cuando) fd.append("fecha_hora", cuando);
  fd.append("medio", "llamada");
  // Sin Content-Type: el navegador lo arma con el boundary y el proxy lo reenvía tal cual.
  const r = await fetch(`/api/backend/casos/${encodeURIComponent(casoId)}/audio-cobrador`, { method: "POST", body: fd, cache: "no-store" });
  const datos = await r.json().catch(() => ({}));
  if (!r.ok) throw new ErrorApi(r.status, typeof datos.detail === "string" ? datos.detail : `Error ${r.status}`);
  return datos as ResultadoAudio;
}

export function AudioCobrador({ casoId }: { casoId: string }) {
  const { datos: caso, error: errorCaso } = useCaso(casoId);
  const deudas = caso?.deudas ?? [];
  const ids = { deuda: useId(), archivo: useId(), cuando: useId(), ayuda: useId() };

  const [deudaElegida, setDeudaElegida] = useState("");
  const [elegido, setElegido] = useState<Elegido | null>(null);
  const [cuando, setCuando] = useState(ahoraLocal);
  const [enviando, setEnviando] = useState(false);
  const [cargandoEjemplo, setCargandoEjemplo] = useState(false);
  const [error, setError] = useState<{ titulo: string; motivos: string[] } | null>(null);
  const [falta, setFalta] = useState(false);
  const [resultado, setResultado] = useState<ResultadoAudio | null>(null);
  const resultadoRef = useRef<HTMLHeadingElement>(null);

  const deudaId = deudas.some((d) => d.id === deudaElegida) ? deudaElegida : (deudas[0]?.id ?? "");

  useEffect(() => {
    if (resultado) resultadoRef.current?.focus();
  }, [resultado]);

  function elegir(archivo: File | undefined, ejemplo = false) {
    if (!archivo) return;
    setError(null);
    setFalta(false);
    if (archivo.size > MAX_BYTES) {
      setElegido(null);
      setError({ titulo: `El audio pesa ${pesoMb(archivo.size)}`, motivos: ["Sube uno de hasta 4 MB: corta la parte donde habla el cobrador."] });
      return;
    }
    setElegido({ archivo, ejemplo });
  }

  async function usarEjemplo() {
    setCargandoEjemplo(true);
    try {
      const r = await fetch(EJEMPLO);
      if (!r.ok) throw new Error(`Error ${r.status}`);
      elegir(new File([await r.blob()], "nota-voz-cobrador.mp3", { type: "audio/mpeg" }), true);
    } catch {
      setError({ titulo: "No pudimos cargar el audio de ejemplo", motivos: ["Sube un audio tuyo o intenta de nuevo."] });
    } finally {
      setCargandoEjemplo(false);
    }
  }

  async function revisar(e: React.FormEvent) {
    e.preventDefault();
    if (enviando) return;
    if (!elegido) {
      setFalta(true);
      return;
    }
    setError(null);
    if (!(await pareceAudio(elegido.archivo))) {
      setError({ titulo: "Eso no parece un audio", motivos: ["Sube un MP3, M4A, WAV, OGG o WebM."] });
      return;
    }
    setEnviando(true);
    try {
      const r = await enviar(casoId, elegido.archivo, deudaId, cuando);
      setResultado(r);
      if (r.hallazgos_nuevos.length > 0) refrescarAlertas(casoId);
    } catch (err) {
      setError(errorAudio(err));
    } finally {
      setEnviando(false);
    }
  }

  function otra() {
    setResultado(null);
    setElegido(null);
    setError(null);
    setCuando(ahoraLocal());
  }

  const acreedor = deudas.find((d) => d.id === deudaId)?.acreedor;
  // Una sola región viva que no se desmonta: el formulario y el resultado se reemplazan entre sí.
  const anuncio = enviando
    ? "Transcribiendo y revisando la llamada…"
    : resultado
      ? `${lectura(resultado).titulo}.${resultado.hallazgos_nuevos.length > 0 ? " Se agregó a tus alertas." : ""}`
      : "";

  if (caso && deudas.length === 0) return null;

  return (
    <section aria-labelledby={`${ids.deuda}-titulo`} className="grid gap-5 rounded-xl bg-panel p-5 shadow-panel sm:p-7">
      <div className="grid gap-2">
        <Antetitulo punto="acento">Llamadas de cobranza</Antetitulo>
        <h2 id={`${ids.deuda}-titulo`} className="subtitulo">
          ¿Te llamó un cobrador? Sube el audio
        </h2>
        <p className="max-w-[60ch] text-[15px] leading-relaxed text-suave">
          Revisamos lo que te dijo (amenazas, cobrarle a tu familia, pagar a una cuenta personal) y la hora de la llamada. Si te llamaron fuera de horario o
          demasiadas veces, queda en tus alertas.
        </p>
      </div>
      <p role="status" aria-live="polite" className="sr-only">
        {anuncio}
      </p>

      {errorCaso && !caso ? (
        <Aviso tono="alerta" titulo="No pudimos cargar tus deudas" motivos={["Recarga la página para revisar una llamada."]} />
      ) : !caso ? (
        <div className="grid gap-3" aria-hidden="true">
          <Esqueleto className="h-24" />
          <Esqueleto className="h-11 w-48 rounded-full" />
        </div>
      ) : resultado ? (
        <Resultado r={resultado} acreedor={acreedor} refFoco={resultadoRef} onOtra={otra} />
      ) : (
        <form onSubmit={revisar} noValidate className="grid gap-5" aria-busy={enviando || undefined}>
          {deudas.length > 1 && (
            <div className="grid gap-1.5">
              <label htmlFor={ids.deuda} className="text-[13px] text-suave">
                ¿De qué deuda te llamaron?
              </label>
              <div className="relative">
                <select
                  id={ids.deuda}
                  value={deudaId}
                  onChange={(e) => setDeudaElegida(e.target.value)}
                  disabled={enviando}
                  className="h-12 w-full appearance-none rounded-[10px] bg-panel pr-10 pl-4 text-base text-texto ring-1 ring-linea ring-inset focus-visible:ring-2 focus-visible:ring-acento focus-visible:outline-none"
                >
                  {deudas.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.acreedor}
                      {d.cobrador ? ` (cobra ${d.cobrador})` : ""}
                    </option>
                  ))}
                </select>
                <IconoChevron className="pointer-events-none absolute top-1/2 right-4 h-4 w-4 -translate-y-1/2 rotate-90 text-suave" />
              </div>
            </div>
          )}

          <div className="grid gap-2">
            <span id={`${ids.archivo}-rotulo`} className="text-[13px] text-suave">
              La grabación o el audio de WhatsApp
            </span>
            {elegido ? (
              <ArchivoElegido elegido={elegido} onQuitar={() => setElegido(null)} deshabilitado={enviando} />
            ) : (
              <label
                htmlFor={ids.archivo}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  elegir(e.dataTransfer.files?.[0]);
                }}
                className={`group flex cursor-pointer items-center gap-4 rounded-xl border border-dashed px-4 py-4 transition-colors duration-150 focus-within:border-acento hover:border-acento hover:bg-hover sm:px-5 ${
                  falta ? "border-ilegal bg-ilegalbg/40" : "border-tinta/25"
                }`}
              >
                <span aria-hidden="true" className="grid h-11 w-11 flex-none place-items-center rounded-full bg-acento text-white transition-transform duration-200 group-hover:-translate-y-0.5">
                  <IconoSubir className="h-5 w-5" />
                </span>
                <span className="grid min-w-0 gap-0.5">
                  <span className="text-[15px] font-medium tracking-[-0.01em]">Elegir un audio</span>
                  <span className="text-[13px] text-suave">MP3, M4A, WAV, OGG o WebM, hasta 4 MB</span>
                </span>
                <input
                  id={ids.archivo}
                  type="file"
                  accept="audio/*,.m4a,.opus"
                  aria-describedby={`${ids.archivo}-rotulo`}
                  aria-invalid={falta || undefined}
                  disabled={enviando}
                  className="sr-only"
                  onChange={(e) => {
                    elegir(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </label>
            )}
            {falta && (
              <p role="alert" className="text-sm font-medium text-ilegal">
                Elige un audio o usa el de ejemplo.
              </p>
            )}
            {!elegido && (
              <div className="flex flex-wrap items-center gap-2">
                {/* En el teléfono, capture abre la grabadora: sirve si pones la llamada en altavoz. */}
                <label className="hidden h-9 cursor-pointer items-center gap-1.5 rounded-full bg-panel px-3.5 text-sm font-medium text-texto ring-1 ring-linea ring-inset transition-colors duration-150 focus-within:ring-2 focus-within:ring-acento hover:bg-hover pointer-coarse:inline-flex">
                  <IconoMicrofono className="h-4 w-4" />
                  Grabar ahora
                  <input
                    type="file"
                    accept="audio/*"
                    capture
                    disabled={enviando}
                    className="sr-only"
                    onChange={(e) => {
                      elegir(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </label>
                <button
                  type="button"
                  onClick={usarEjemplo}
                  disabled={cargandoEjemplo || enviando}
                  aria-busy={cargandoEjemplo || undefined}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-panel px-3.5 text-sm font-medium text-acento ring-1 ring-linea ring-inset transition-[box-shadow,transform] duration-150 hover:ring-acento/40 active:scale-[0.98] disabled:opacity-50"
                >
                  {cargandoEjemplo && <Girando className="h-3.5 w-3.5" />}
                  Usar un audio de ejemplo
                </button>
              </div>
            )}
          </div>

          <div className="grid gap-1.5 sm:max-w-xs">
            <label htmlFor={ids.cuando} className="text-[13px] text-suave">
              ¿Cuándo te llamaron?
            </label>
            <input
              id={ids.cuando}
              type="datetime-local"
              value={cuando}
              max={ahoraLocal()}
              onChange={(e) => setCuando(e.target.value)}
              disabled={enviando}
              aria-describedby={ids.ayuda}
              className="cifra h-12 w-full rounded-[10px] bg-panel px-4 text-base text-texto ring-1 ring-linea ring-inset focus-visible:ring-2 focus-visible:ring-acento focus-visible:outline-none"
            />
            <p id={ids.ayuda} className="text-xs text-tenue">
              Con la fecha y la hora vemos si te llamaron fuera de horario o demasiadas veces en la semana.
            </p>
          </div>

          <div className="grid gap-3">
            <Boton type="submit" cargando={enviando} disabled={cargandoEjemplo} className="w-full sm:w-fit">
              Revisar la llamada
            </Boton>
            <div className="grid gap-3">
              {enviando && (
                <p className="flex items-center gap-2 text-sm text-texto">
                  <Girando className="h-3.5 w-3.5 text-acento" />
                  Transcribiendo y revisando… puede tardar hasta un minuto si la llamada es larga.
                </p>
              )}
              {error && <Aviso tono="alerta" titulo={error.titulo} motivos={error.motivos} />}
            </div>
            <p className="text-xs leading-relaxed text-tenue">
              No guardamos el audio ni lo que dice: lo transcribimos, lo revisamos y lo descartamos. En tu caso queda solo la fecha y hora de la llamada y qué
              alertas saltaron.
            </p>
          </div>
        </form>
      )}
    </section>
  );
}

function ArchivoElegido({ elegido, onQuitar, deshabilitado }: { elegido: Elegido; onQuitar: () => void; deshabilitado: boolean }) {
  const url = useMemo(() => URL.createObjectURL(elegido.archivo), [elegido.archivo]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return (
    <div className="grid gap-3 rounded-xl bg-hundido/60 p-4 ring-1 ring-linea ring-inset">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="grid h-10 w-10 flex-none place-items-center rounded-full bg-acentosuave text-acento">
          <IconoMicrofono className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-medium tracking-[-0.01em]">{elegido.ejemplo ? "Audio de ejemplo" : elegido.archivo.name}</p>
          <p className="text-[13px] text-suave">{elegido.ejemplo ? "Voz sintética de un cobrador inventado. No es una llamada real." : pesoMb(elegido.archivo.size)}</p>
        </div>
        <button
          type="button"
          onClick={onQuitar}
          disabled={deshabilitado}
          className="h-9 flex-none rounded-full px-3.5 text-sm font-medium text-acento transition-colors duration-150 hover:bg-acentosuave disabled:opacity-50"
        >
          Cambiar
        </button>
      </div>
      <audio controls preload="metadata" src={url} className="h-10 w-full">
        Tu navegador no puede reproducir este audio.
      </audio>
    </div>
  );
}

function Resultado({ r, acreedor, refFoco, onOtra }: { r: ResultadoAudio; acreedor?: string; refFoco: React.RefObject<HTMLHeadingElement | null>; onOtra: () => void }) {
  const l = lectura(r);
  const Icono = l.tono === "defendida" ? IconoCheck : IconoAlerta;
  const fh = r.contacto.fecha_hora;
  return (
    <div className="grid gap-4">
      <div className={`flex gap-3 rounded-xl px-5 py-5 sm:px-6 ${TONO[l.tono].suave}`}>
        <Icono className="mt-0.5 h-5 w-5 flex-none" />
        <div className="grid gap-1.5">
          <h3 ref={refFoco} tabIndex={-1} className="text-[17px] leading-snug font-medium tracking-[-0.02em] outline-none">
            {l.titulo}
          </h3>
          {l.consejo && <p className="max-w-[60ch] text-[15px] leading-relaxed text-texto">{l.consejo}</p>}
        </div>
      </div>

      {r.alertas.length > 0 && (
        <ul className="grid divide-y divide-linea rounded-xl ring-1 ring-linea ring-inset">
          {r.alertas.map((a, i) => (
            <li key={`${a.regla}-${i}`} className="grid gap-2.5 px-4 py-4 sm:px-5">
              <p className="flex gap-2.5 text-[15px] leading-relaxed text-texto">
                <span aria-hidden="true" className={`mt-[9px] h-1.5 w-1.5 flex-none rounded-full ${PUNTO_SEVERIDAD[a.severidad] ?? "bg-tenue"}`} />
                {a.texto}
              </p>
              {a.fragmento?.trim() && (
                <blockquote className="ml-4 border-l-2 border-linea py-1 pl-3 text-[14px] leading-relaxed text-suave italic">“{citaCortada(a.fragmento.trim())}”</blockquote>
              )}
              {a.norma?.trim() && (
                <span className="ml-4 inline-flex w-fit items-center rounded-[4px] bg-panel px-2 py-[5px] font-mono text-[11px] leading-none text-tinta/80 ring-1 ring-linea ring-inset">
                  {conPunto(a.norma.trim())}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      {r.hallazgos_nuevos.length > 0 && (
        <div className="grid gap-3 rounded-xl bg-defendidabg/50 px-4 py-4 ring-1 ring-defendida/15 ring-inset sm:px-5">
          <p className="flex items-center gap-2 text-[15px] font-medium text-defendida">
            <IconoCheck className="h-4 w-4 flex-none" />
            Se agregó a tus alertas
          </p>
          <ul className="grid gap-2.5">
            {r.hallazgos_nuevos.map((h) => (
              <li key={h.id} className="grid justify-items-start gap-1.5">
                <p className="text-[15px] leading-relaxed text-texto">{h.texto}</p>
                {/* justify-items-start: el chip de la norma no se estira a todo el ancho (en grid se estiraba). */}
                <Norma norma={conPunto(h.articulo.norma)} art={conPunto(h.articulo.art)} />
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="text-sm text-suave">
        Anotamos la llamada del <span className="cifra text-texto">{fecha(fh)}</span> a las <span className="cifra text-texto">{fh.slice(11, 16)}</span>
        {acreedor ? ` en tu deuda con ${acreedor}` : ""}.
      </p>

      <details className="group rounded-xl ring-1 ring-linea ring-inset [&_summary::-webkit-details-marker]:hidden">
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-xl px-4 py-3 transition-colors duration-150 hover:bg-hover sm:px-5">
          <span className="flex-1 text-[15px] font-medium tracking-[-0.01em]">Lo que dijo</span>
          {r.modo === "demo" && <span className="rounded-[4px] px-1.5 py-[3px] font-mono text-[11px] leading-none text-suave ring-1 ring-linea ring-inset">Simulada</span>}
          <IconoChevron className="h-4 w-4 flex-none text-suave transition-transform duration-150 group-open:rotate-90" />
        </summary>
        <div className="grid gap-3 border-t border-linea px-4 py-4 sm:px-5">
          {r.modo === "demo" && (
            <p className="flex gap-2 text-[13px] leading-relaxed text-suave">
              <IconoInfo className="mt-0.5 h-4 w-4 flex-none" />
              Esta demo no tiene conectado el servicio que transcribe: revisamos una llamada de ejemplo, no tu audio.
            </p>
          )}
          <p className="max-w-[65ch] text-[15px] leading-relaxed whitespace-pre-line text-texto">{r.transcripcion}</p>
        </div>
      </details>

      <Boton variante="secundario" onClick={onOtra} className="w-full sm:w-fit">
        Revisar otra llamada
      </Boton>
    </div>
  );
}
