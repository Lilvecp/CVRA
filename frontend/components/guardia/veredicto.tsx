"use client";

/**
 * Resultado de la guardia anti-estafa (spec 8.10). Solo lo usa app/revisar.
 *
 *   <Veredicto revision>
 *       posible_chanta: señal roja "Posible estafa" con cada alerta (su texto y el fragmento citado,
 *       nunca el código de la regla) y debajo "Qué hacer" con el consejo.
 *       Si no: fila verde "No vimos señales de estafa" con el consejo y el recordatorio del acreedor.
 *   errorGuardia(e, conFoto)
 *       Traduce los errores de la revisión a { titulo, motivos }: 503 de la foto, 413 y 429 con copy
 *       propio; el resto con mensajeHumano(e, "guardia").
 */
import { IconoAlerta, IconoCheck } from "@/components/iconos";
import { PanelSenal } from "@/components/senal";
import { ErrorApi, mensajeHumano } from "@/lib/api";
import type { RevisionGuardia } from "@/lib/quita";

type Revision = RevisionGuardia & { titulo?: string; alertas: (RevisionGuardia["alertas"][number] & { norma?: string })[] };

const RECORDATORIO = "Igual, nunca pagues a una cuenta que no sea del acreedor de tu informe CMF.";

export function Veredicto({ revision }: { revision: Revision }) {
  if (!revision.posible_chanta && revision.alertas.length === 0) {
    const consejo = revision.consejo?.trim();
    return (
      <div role="status" className="flex gap-3 rounded-xl bg-defendidabg px-5 py-5 text-defendida ring-1 ring-defendida/15 ring-inset sm:px-6">
        <IconoCheck className="mt-0.5 h-5 w-5 flex-none" />
        <div className="grid gap-1.5">
          <p className="text-[17px] font-medium tracking-[-0.02em]">No vimos señales de estafa</p>
          {consejo && <p className="text-[15px] text-texto">{consejo}</p>}
          {!/acreedor/i.test(consejo ?? "") && <p className="text-[15px] text-texto">{RECORDATORIO}</p>}
        </div>
      </div>
    );
  }

  const subtitulo = revision.titulo && !/^posible estafa$/i.test(revision.titulo.trim()) ? revision.titulo : null;
  return (
    <div className="grid gap-4">
      <PanelSenal tono="roja" as="section" aria-labelledby="veredicto-titulo" className="grid gap-5 p-7 sm:p-9">
        <div className="grid gap-1.5">
          <div className="flex items-center gap-3">
            <IconoAlerta className="h-7 w-7 flex-none" />
            <h2 id="veredicto-titulo" className="titular text-white">
              Posible estafa
            </h2>
          </div>
          {subtitulo && <p className="text-white/90">{subtitulo}</p>}
        </div>
        {revision.alertas.length > 0 && (
          <ul className="grid gap-4">
            {revision.alertas.map((a, i) => (
              <li key={`${a.regla}-${i}`} className="grid gap-2.5 border-t border-white/20 pt-4 first:border-t-0 first:pt-0">
                <p className="text-[15px] leading-relaxed text-white">{a.texto}</p>
                {a.fragmento?.trim() && (
                  <blockquote className="border-l-2 border-white/50 bg-white/10 py-2.5 pr-4 pl-4 font-mono text-[13px] leading-relaxed text-white">
                    “{a.fragmento.trim()}”
                  </blockquote>
                )}
              </li>
            ))}
          </ul>
        )}
      </PanelSenal>
      {revision.consejo?.trim() && (
        <section aria-labelledby="que-hacer" className="grid gap-2 rounded-xl bg-panel p-6 shadow-panel sm:p-7">
          <h3 id="que-hacer" className="flex items-center gap-2 font-mono text-[10.5px] tracking-[0.12em] text-suave uppercase">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-acento" />
            Qué hacer
          </h3>
          <p className="max-w-[60ch] text-[16px] leading-relaxed text-texto">{revision.consejo}</p>
        </section>
      )}
    </div>
  );
}

export function errorGuardia(e: unknown, conFoto: boolean): { titulo: string; motivos: string[] } {
  const status = e instanceof ErrorApi ? e.status : undefined;
  if (conFoto && status === 503) return { titulo: "La revisión de fotos no está disponible en esta demo.", motivos: ["Pega el texto del mensaje."] };
  if (status === 413) return { titulo: "La foto pesa más de 6 MB.", motivos: ["Prueba con una captura de pantalla o pega el texto del mensaje."] };
  if (status === 429) return { titulo: "Hiciste muchas revisiones seguidas.", motivos: ["Espera un minuto."] };
  return mensajeHumano(e, "guardia");
}
