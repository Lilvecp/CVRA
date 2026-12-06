"use client";

/**
 * Qué pasó con el caso después de derivarlo (/mi/[id]/abogado). Solo lo que la API ya registra:
 *   1. Enviado: Caso.derivacion.fecha (GET /casos/{id}/completo). Desde ahí el caso está en la bandeja /estudio (D84).
 *   2. Documentos del estudio: GET /casos/{id}/documentos con tipo demanda, carta o reclamo. Esos solo se
 *      generan desde la ficha del estudio (POST /casos/{id}/documentos); la propuesta y el acuerdo de la
 *      persona no cuentan. Se consulta cada 5 s hasta que aparecen o se sale de la pantalla.
 *   Entre ambos: el estudio tomó el caso (Caso.derivacion.tomado_por/tomado_en, POST /casos/{id}/tomar, D97).
 *   Se consulta /completo cada 5 s hasta que aparece.
 */
import { useEffect, useState } from "react";
import { TIPO_DOCUMENTO } from "@/components/estudio/documentos";
import { IconoCheck, IconoDocumento, IconoExterno, IconoReloj } from "@/components/iconos";
import { api, type CasoCompleto, type Documento } from "@/lib/api";

const DEL_ESTUDIO = new Set(["demanda_prescripcion", "carta_prescripcion", "reclamo_sernac"]);
const CADA_MS = 5000;

/** "6 de diciembre a las 08:02", en hora de Chile. */
function cuando(iso: string): string | null {
  const f = new Date(iso);
  if (Number.isNaN(f.getTime())) return null;
  const zona = { timeZone: "America/Santiago" } as const;
  const dia = f.toLocaleDateString("es-CL", { ...zona, day: "numeric", month: "long" });
  const hora = f.toLocaleTimeString("es-CL", { ...zona, hour: "2-digit", minute: "2-digit", hour12: false });
  return `${dia} a las ${hora}`;
}

function Paso({ hecho, titulo, children }: { hecho: boolean; titulo: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3 py-3.5">
      <span
        className={`mt-0.5 grid h-7 w-7 flex-none place-items-center rounded-full ${hecho ? "bg-defendidabg text-defendida" : "bg-acentosuave text-acento"}`}
        aria-hidden="true"
      >
        {hecho ? <IconoCheck className="h-4 w-4" /> : <IconoReloj className="h-4 w-4" />}
      </span>
      <div className="grid min-w-0 gap-1">
        <p className="text-[15px] font-medium tracking-[-0.01em] text-texto">
          {titulo}
          <span className="sr-only">{hecho ? " (listo)" : " (pendiente)"}</span>
        </p>
        {children}
      </div>
    </li>
  );
}

export function EstadoDerivacion({ casoId }: { casoId: string }) {
  const [enviado, setEnviado] = useState<string | null>(null);
  const [tomado, setTomado] = useState<{ por: string; en: string } | null>(null);
  const [docs, setDocs] = useState<Documento[] | null>(null);
  // Acreedor de cada deuda: hay una demanda por deuda y sin el nombre se verían repetidas.
  const [acreedores, setAcreedores] = useState<Record<string, string>>({});

  useEffect(() => {
    let vivo = true;
    let reloj: ReturnType<typeof setTimeout> | undefined;
    const revisar = async () => {
      if (!document.hidden) {
        try {
          const c = await api<CasoCompleto>(`/casos/${encodeURIComponent(casoId)}/completo`);
          if (!vivo) return;
          const d = c.caso.derivacion;
          setEnviado(d?.fecha ?? null);
          setAcreedores(Object.fromEntries(c.deudas.map((x) => [x.id, x.acreedor])));
          if (d?.tomado_en) {
            setTomado({ por: d.tomado_por ?? "Un estudio", en: d.tomado_en });
            return; // listo: no se vuelve a consultar
          }
        } catch {
          // sin la fecha, el paso igual dice que se envió (la API respondió registrado); se reintenta
        }
      }
      if (vivo) reloj = setTimeout(revisar, CADA_MS);
    };
    revisar();
    return () => {
      vivo = false;
      clearTimeout(reloj);
    };
  }, [casoId]);

  useEffect(() => {
    let vivo = true;
    let reloj: ReturnType<typeof setTimeout> | undefined;
    const revisar = async () => {
      if (!document.hidden) {
        try {
          const todos = await api<Documento[]>(`/casos/${encodeURIComponent(casoId)}/documentos`);
          if (!vivo) return;
          const delEstudio = todos.filter((d) => DEL_ESTUDIO.has(d.tipo));
          if (delEstudio.length > 0) {
            setDocs(delEstudio);
            return; // listo: no se vuelve a consultar
          }
        } catch {
          // la API dormida o un error de red no corta la espera: se reintenta en la siguiente vuelta
        }
      }
      if (vivo) reloj = setTimeout(revisar, CADA_MS);
    };
    revisar();
    return () => {
      vivo = false;
      clearTimeout(reloj);
    };
  }, [casoId]);

  const fechaEnvio = enviado ? cuando(enviado) : null;

  return (
    <section aria-labelledby="estado-derivacion" className="grid gap-2 rounded-xl bg-panel p-6 shadow-panel sm:p-7">
      <h2 id="estado-derivacion" className="subtitulo">
        Qué pasa con tu caso
      </h2>
      <ol className="grid divide-y divide-linea border-t border-linea">
        <Paso hecho titulo="Enviado a los estudios">
          <p className="text-sm leading-relaxed text-suave">
            {fechaEnvio ? `El ${fechaEnvio} tu ficha llegó a la bandeja de los estudios.` : "Tu ficha está en la bandeja de los estudios."}
          </p>
        </Paso>
        <Paso hecho={!!tomado} titulo={tomado ? `${tomado.por} tomó tu caso` : "Un estudio toma tu caso"}>
          <p className="text-sm leading-relaxed text-suave" aria-live="polite">
            {tomado
              ? `El ${cuando(tomado.en) ?? "día de hoy"} un abogado empezó a revisar tu ficha. Te contactan por el medio que dejaste.`
              : "Cuando un estudio lo tome, lo verás aquí con su nombre. Esta pantalla se actualiza sola."}
          </p>
        </Paso>
        <Paso hecho={!!docs} titulo={docs ? "Un estudio preparó documentos para tu caso" : "Documentos del estudio"}>
          <div aria-live="polite" className="grid gap-2">
            {docs ? (
              <ul className="-mx-3 grid">
                {docs.map((doc) => (
                  <li key={doc.id}>
                    <a
                      href={`/api/backend/casos/${encodeURIComponent(casoId)}/documentos/${encodeURIComponent(doc.id)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="group flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm transition-colors duration-150 hover:bg-hover"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <IconoDocumento className="h-4 w-4 flex-none text-tenue" />
                        <span className="min-w-0">
                          {TIPO_DOCUMENTO[doc.tipo] ?? "Documento del caso"}
                          {acreedores[doc.deuda_id] && <span className="text-suave"> · {acreedores[doc.deuda_id]}</span>}
                        </span>
                      </span>
                      <IconoExterno className="h-4 w-4 flex-none text-tenue transition-colors duration-150 group-hover:text-acento" />
                      <span className="sr-only">(se abre en otra pestaña)</span>
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm leading-relaxed text-suave">
                Cuando un estudio prepare documentos para tu caso, como el borrador de una demanda, aparecen aquí. Esta pantalla se actualiza sola.
              </p>
            )}
          </div>
        </Paso>
      </ol>
    </section>
  );
}
