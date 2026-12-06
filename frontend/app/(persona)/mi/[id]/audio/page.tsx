"use client";

// Audio del cobrador (D75, D100): la persona sube la grabación de una llamada o una nota de voz y Quita le
// dice si la acosaron. POST /casos/{id}/audio-cobrador (multipart: audio, deuda_id, fecha_hora?):
// Voxtral transcribe, la guardia revisa el texto (amenazas, cobro a terceros, cuenta personal, R12) y el
// contacto entra a la deuda, así el motor vuelve a contar R04 (frecuencia) y R05 (horario).
// "Probar con un audio de ejemplo" sube public/ejemplo-cobrador.mp3 (voz sintética, el mismo del detector).
// El audio y el texto no se guardan.
import { refrescarAlertas } from "@/lib/alertas";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { IconoAlerta, IconoCheck, IconoFlechaDerecha, IconoMicrofono, IconoSubir } from "@/components/iconos";
import { Revelar } from "@/components/movimiento";
import { Antetitulo, Norma, PantallaPersona, PersonaCargando, PersonaError } from "@/components/quita";
import { PanelSenal } from "@/components/senal";
import { Aviso, Boton } from "@/components/ui";
import { ErrorApi, mensajeHumano, type Hallazgo } from "@/lib/api";
import { useCaso } from "@/lib/caso";

type Alerta = { regla: string; severidad: string; texto: string; fragmento?: string; norma?: string };
interface Resultado {
  transcripcion: string;
  modo: "real" | "demo" | "ejemplo";
  veredicto: string;
  titulo: string;
  consejo: string;
  alertas: Alerta[];
  hallazgos_nuevos: Hallazgo[];
}

const MAX_MB = 4; // el proxy del front corre en Vercel, que corta los cuerpos de más de 4,5 MB
const EJEMPLO = "/ejemplo-cobrador.mp3";

const TITULAR: Record<string, string> = {
  chanta: "Ojo: puede ser una estafa",
  falso_cobrador: "Ojo: puede ser un falso cobrador",
  cobranza_ilegal: "Esa llamada no respetó la ley",
  manipulacion: "Te presionaron más de lo que la ley permite",
};

function errorAudio(e: unknown): { titulo: string; motivos: string[] } {
  const status = e instanceof ErrorApi ? e.status : undefined;
  if (status === 415) return { titulo: "Eso no parece un audio", motivos: ["Sube un MP3, M4A, WAV, OGG (nota de voz de WhatsApp) o WebM."] };
  if (status === 413) return { titulo: `El audio pesa más de ${MAX_MB} MB`, motivos: ["Recorta la grabación a la parte de la amenaza."] };
  if (status === 502) return { titulo: "No pudimos escuchar el audio ahora", motivos: ["Prueba de nuevo en un rato, o usa el audio de ejemplo."] };
  if (status === 422) return { titulo: "No se entendió nada en el audio", motivos: ["Prueba con una grabación más clara."] };
  return mensajeHumano(e, "general");
}

async function subir(casoId: string, audio: Blob, nombre: string, deudaId: string, fechaHora: string): Promise<Resultado> {
  const datos = new FormData();
  datos.append("audio", audio, nombre);
  datos.append("deuda_id", deudaId);
  if (fechaHora) datos.append("fecha_hora", fechaHora);
  const r = await fetch(`/api/backend/casos/${casoId}/audio-cobrador`, { method: "POST", body: datos });
  const cuerpo = await r.json().catch(() => ({}));
  if (!r.ok) throw new ErrorApi(r.status, typeof cuerpo.detail === "string" ? cuerpo.detail : `Error ${r.status}`);
  return cuerpo as Resultado;
}

function Veredicto({ r, casoId, deudaId }: { r: Resultado; casoId: string; deudaId: string }) {
  const grave = r.alertas.length > 0 || r.hallazgos_nuevos.length > 0;
  const reclamable = r.hallazgos_nuevos.some((h) => h.salida === "infraccion_cobranza");
  return (
    <div className="grid gap-4">
      {grave ? (
        <PanelSenal tono="roja" as="section" aria-labelledby="veredicto-audio" className="grid gap-5 p-7 sm:p-9">
          <div className="grid gap-1.5">
            <div className="flex items-center gap-3">
              <IconoAlerta className="h-7 w-7 flex-none" />
              <h2 id="veredicto-audio" className="titular text-white">
                {TITULAR[r.veredicto] ?? "Esa llamada no respetó la ley"}
              </h2>
            </div>
            {r.titulo && <p className="text-white/90">{r.titulo}</p>}
          </div>
          {r.alertas.length > 0 && (
            <ul className="grid gap-4">
              {r.alertas.map((a, i) => (
                <li key={`${a.regla}-${i}`} className="grid gap-2.5 border-t border-white/20 pt-4 first:border-t-0 first:pt-0">
                  <p className="text-[15px] leading-relaxed text-white">{a.texto}</p>
                  {a.fragmento?.trim() && (
                    <blockquote className="border-l-2 border-white/50 bg-white/10 py-2.5 pr-4 pl-4 font-mono text-[13px] leading-relaxed text-white">“{a.fragmento.trim()}”</blockquote>
                  )}
                  {a.norma && (
                    <span className="w-fit rounded-[4px] bg-white/10 px-2 py-[5px] font-mono text-[11px] leading-none text-white ring-1 ring-white/35 ring-inset">{a.norma}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </PanelSenal>
      ) : (
        <div role="status" className="flex gap-3 rounded-xl bg-defendidabg px-5 py-5 text-defendida ring-1 ring-defendida/15 ring-inset sm:px-6">
          <IconoCheck className="mt-0.5 h-5 w-5 flex-none" />
          <div className="grid gap-1.5">
            <p className="text-[17px] font-medium tracking-[-0.02em]">No vimos amenazas en la llamada</p>
            <p className="text-[15px] text-texto">Igual quedó anotada en tu caso con su fecha y hora: si te llaman más de una vez por semana, Quita lo cuenta.</p>
          </div>
        </div>
      )}

      {r.hallazgos_nuevos.length > 0 && (
        <section aria-labelledby="sumado" className="grid gap-3 rounded-xl bg-panel p-6 shadow-panel sm:p-7">
          <h3 id="sumado" className="rotulo flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-ilegal" aria-hidden="true" />
            Lo sumamos a tu caso
          </h3>
          <ul className="grid gap-3">
            {r.hallazgos_nuevos.map((h) => (
              <li key={h.id} className="grid gap-1.5 text-[15px] leading-relaxed">
                {h.texto}
                <span className="w-fit">
                  <Norma norma={h.articulo.norma} art={h.articulo.art} />
                </span>
              </li>
            ))}
          </ul>
          {reclamable && (
            <Boton href={`/mi/${casoId}/reclamo?deuda=${encodeURIComponent(deudaId)}`} direccion="adelante" className="mt-1 w-full sm:w-fit">
              Armar mi reclamo al SERNAC
              <IconoFlechaDerecha className="h-4 w-4" />
            </Boton>
          )}
        </section>
      )}

      {r.consejo?.trim() && (
        <section aria-labelledby="que-hacer-audio" className="grid gap-2 rounded-xl bg-panel p-6 shadow-panel sm:p-7">
          <h3 id="que-hacer-audio" className="rotulo flex items-center gap-2">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-acento" />
            Qué hacer
          </h3>
          <p className="max-w-[60ch] text-[16px] leading-relaxed text-texto">{r.consejo}</p>
        </section>
      )}

      <details className="group rounded-xl bg-panel shadow-panel [&_summary::-webkit-details-marker]:hidden">
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-5 text-[15px] font-medium">
          Lo que escuchamos
          <span className="font-mono text-[10.5px] tracking-[0.08em] text-tenue uppercase">
            {r.modo === "ejemplo" ? "Audio de ejemplo · voz sintética" : r.modo === "demo" ? "Transcripción simulada" : "Transcrito con Voxtral"}
          </span>
        </summary>
        <p className="border-t border-linea px-5 py-4 text-[15px] leading-relaxed text-suave italic">“{r.transcripcion}”</p>
      </details>
    </div>
  );
}

export default function AudioCobrador() {
  const { id } = useParams<{ id: string }>();
  const base = useId();
  const { datos, error } = useCaso(id);
  const [deudaId, setDeudaId] = useState("");
  const [fechaHora, setFechaHora] = useState("");
  const [archivo, setArchivo] = useState<File | null>(null);
  const [ocupado, setOcupado] = useState<"archivo" | "ejemplo" | null>(null);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [fallo, setFallo] = useState<{ titulo: string; motivos: string[] } | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- la primera deuda, apenas llega el caso
    if (datos && !deudaId && datos.deudas[0]) setDeudaId(datos.deudas[0].id);
  }, [datos, deudaId]);

  if (error) return <PersonaError mensaje={error} accion={{ href: `/mi/${id}/plan`, texto: "Volver a mi plan" }} />;
  if (!datos) return <PersonaCargando texto="Cargando tu caso…" forma="lista" />;

  async function revisar(cual: "archivo" | "ejemplo") {
    setOcupado(cual);
    setFallo(null);
    setResultado(null);
    try {
      let audio: Blob = archivo!;
      let nombre = archivo?.name ?? "audio";
      if (cual === "ejemplo") {
        const r = await fetch(EJEMPLO);
        if (!r.ok) throw new Error("No pudimos cargar el audio de ejemplo.");
        audio = await r.blob();
        nombre = "ejemplo-cobrador.mp3";
      } else if (archivo!.size > MAX_MB * 1024 * 1024) {
        throw new ErrorApi(413, "");
      }
      const r = await subir(id, audio, nombre, deudaId, fechaHora);
      if (r.hallazgos_nuevos?.length) refrescarAlertas(id); // /alertas no espera los 60 s de caché para mostrarla
      setResultado(r);
    } catch (e) {
      setFallo(errorAudio(e));
    } finally {
      setOcupado(null);
    }
  }

  const deuda = datos.deudas.find((d) => d.id === deudaId);

  return (
    <PantallaPersona atras={`/mi/${id}/plan`} className="gap-7">
      <div className="grid gap-3">
        <Antetitulo>Audio del cobrador</Antetitulo>
        <h1 className="titular max-w-[20ch]">¿Te acosaron por teléfono?</h1>
        <p className="max-w-[58ch] text-[15px] leading-relaxed text-suave">
          Sube la grabación de la llamada o la nota de voz. Quita la escucha, te dice si la ley lo permite y la suma a tu caso con su fecha y hora.
        </p>
      </div>

      <section aria-labelledby={`${base}-datos`} className="grid gap-5 rounded-xl bg-panel p-6 shadow-panel sm:p-7">
        <h2 id={`${base}-datos`} className="sr-only">
          Datos de la llamada
        </h2>
        <fieldset className="grid min-w-0 gap-2">
          <legend className="mb-2 text-sm font-medium">¿De qué deuda te llamaron?</legend>
          <div className="flex flex-wrap gap-2">
            {datos.deudas.map((d) => (
              <label
                key={d.id}
                className={`cursor-pointer rounded-full px-4 py-2 text-sm font-medium ring-1 transition-colors duration-150 ring-inset ${d.id === deudaId ? "bg-acentosuave text-acento ring-acento/30" : "text-suave ring-linea hover:text-texto"}`}
              >
                <input type="radio" name={`${base}-deuda`} value={d.id} checked={d.id === deudaId} onChange={() => setDeudaId(d.id)} className="sr-only" />
                {d.acreedor}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-1.5">
          <label htmlFor={`${base}-cuando`} className="text-sm font-medium">
            ¿Cuándo fue la llamada? <span className="font-normal text-suave">(opcional)</span>
          </label>
          <input
            id={`${base}-cuando`}
            type="datetime-local"
            value={fechaHora}
            onChange={(e) => setFechaHora(e.target.value)}
            aria-describedby={`${base}-cuando-ayuda`}
            className="w-full rounded-[10px] bg-hover px-3.5 py-2.5 text-[15px] ring-1 ring-linea outline-none ring-inset focus-visible:bg-panel focus-visible:ring-2 focus-visible:ring-acento sm:w-fit"
          />
          <p id={`${base}-cuando-ayuda`} className="text-[13px] text-suave">
            La ley permite llamar de lunes a sábado entre 8:00 y 20:00, una vez por semana. Si no la pones, usamos la hora de ahora.
          </p>
        </div>

        <div className="grid gap-3 border-t border-linea pt-5">
          <label className="flex min-h-14 cursor-pointer items-center gap-3 rounded-[10px] border border-dashed border-tenue/40 px-4 py-3 text-[15px] transition-colors duration-150 hover:bg-hover focus-within:ring-2 focus-within:ring-acento">
            <IconoSubir className="h-5 w-5 flex-none text-acento" />
            <span className="min-w-0 [overflow-wrap:anywhere]">{archivo ? archivo.name : "Elegir la grabación (MP3, M4A, nota de voz de WhatsApp…)"}</span>
            <input
              type="file"
              accept="audio/*,.mp3,.m4a,.ogg,.opus,.wav,.webm"
              className="sr-only"
              onChange={(e) => {
                setArchivo(e.target.files?.[0] ?? null);
                setResultado(null);
                setFallo(null);
              }}
            />
          </label>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Boton tamano="lg" onClick={() => revisar("archivo")} cargando={ocupado === "archivo"} disabled={!archivo || !deuda || ocupado !== null} className="w-full sm:w-fit">
              <IconoMicrofono className="h-5 w-5" />
              {ocupado === "archivo" ? "Escuchando…" : "Revisar la llamada"}
            </Boton>
            <Boton variante="secundario" tamano="lg" onClick={() => revisar("ejemplo")} cargando={ocupado === "ejemplo"} disabled={!deuda || ocupado !== null} className="w-full sm:w-fit">
              {ocupado === "ejemplo" ? "Escuchando…" : "Probar con un audio de ejemplo"}
            </Boton>
          </div>
          <audio controls preload="none" src={EJEMPLO} aria-label="Escuchar el audio de ejemplo" className="h-9 w-full max-w-sm" />
          <p className="text-[13px] text-tenue">El audio de ejemplo es una voz sintética, no una llamada real. No guardamos tu audio ni lo que dice.</p>
        </div>
      </section>

      <div aria-live="polite" className="grid gap-4">
        <Revelar visible={resultado != null} id="resultado-audio">
          {resultado && <Veredicto r={resultado} casoId={id} deudaId={deudaId} />}
        </Revelar>
        {fallo && <Aviso tono="alerta" titulo={fallo.titulo} motivos={fallo.motivos} />}
      </div>

      <p className="text-sm text-suave">
        ¿Te llegó un mensaje escrito?{" "}
        <Link href="/revisar" className="font-medium text-acento underline decoration-acento/30 underline-offset-4 hover:decoration-acento">
          Revísalo aquí
        </Link>
      </p>
    </PantallaPersona>
  );
}
