"use client";

// Etapa 1 · paso 5 (wireframe "Y si te llega esto…"): la guardia R12/R08 revisa un mensaje de cobranza
// o un aviso que promete borrarte de DICOM. Copy: nunca "te borramos de DICOM" (R12, docs/marca.md).
import { useRef, useState } from "react";
import { Revelar } from "@/components/movimiento";
import { Movil } from "@/components/quita";
import { Aviso, Boton, Girando, Tarjeta } from "@/components/ui";
import { api } from "@/lib/api";
import type { RevisionGuardia } from "@/lib/quita";

const EJEMPLO = "Abogado te borra de DICOM en 48 horas, sin juicio. Paga $150.000 a la cuenta RUT 12.345.678-9";

export default function Revisar() {
  const [texto, setTexto] = useState(EJEMPLO);
  const [revision, setRevision] = useState<RevisionGuardia | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [foto, setFoto] = useState<string | null>(null);
  const entradaFoto = useRef<HTMLInputElement>(null);

  // Foto de un aviso o captura: Mistral OCR solo lee el texto y las reglas deciden (D69). No se guarda.
  async function revisarFoto(archivo: File) {
    setOcupado(true);
    setError(null);
    setRevision(null);
    setFoto(archivo.name);
    try {
      const datos = new FormData();
      datos.append("foto", archivo, archivo.name);
      const r = await fetch("/api/backend/guardia/revisar-imagen", { method: "POST", body: datos });
      const cuerpo = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(cuerpo.detail ?? `Error ${r.status}`);
      setRevision(cuerpo as RevisionGuardia);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
      if (entradaFoto.current) entradaFoto.current.value = "";
    }
  }

  async function revisar(e: React.FormEvent) {
    e.preventDefault();
    if (!texto.trim()) return;
    setOcupado(true);
    setError(null);
    try {
      setRevision(await api<RevisionGuardia>("/guardia/revisar", { method: "POST", body: { texto } }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  const [principal, ...otras] = revision?.alertas ?? [];

  return (
    <Movil titulo="Revisar un mensaje">
      <p className="text-suave">¿Te llegó un mensaje de cobranza o un aviso que promete borrarte de DICOM?</p>
      <form onSubmit={revisar} className="grid gap-3">
        <label className="sr-only" htmlFor="mensaje">
          Mensaje a revisar
        </label>
        <textarea
          id="mensaje"
          value={texto}
          onChange={(e) => (setTexto(e.target.value), setRevision(null), setFoto(null))}
          rows={4}
          className="w-full resize-none rounded-2xl bg-panel p-4 text-[15px] ring-texto outline-none focus:ring-2"
          placeholder="Pega aquí el mensaje"
        />
        <Boton type="submit" disabled={ocupado || !texto.trim()} className="h-12 text-base">
          {ocupado && <Girando />}
          Revisar
        </Boton>
        <input ref={entradaFoto} type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => e.target.files?.[0] && revisarFoto(e.target.files[0])} />
        <Boton variante="secundario" onClick={() => entradaFoto.current?.click()} disabled={ocupado}>
          Subir foto del aviso o captura
        </Boton>
        {foto && <p className="text-center text-xs text-tenue">Revisando la foto {foto}: no la guardamos.</p>}
      </form>

      {error && <Aviso titulo="No pudimos revisarlo" motivos={[error]} />}

      <div aria-live="polite">
        <Revelar visible={!!revision} id={revision ? JSON.stringify(revision.alertas.map((a) => a.regla)) : undefined}>
          {revision && (
            <div className="grid gap-3">
              {revision.posible_chanta || principal ? (
                <Tarjeta className="bg-ilegalbg p-4">
                  <p className="text-lg font-semibold text-ilegal">Posible estafa</p>
                  {principal && <p className="mt-1 text-[15px]">{principal.texto}</p>}
                  {otras.map((a) => (
                    <p key={a.regla} className="mt-2 text-sm text-suave">
                      También: {a.texto.charAt(0).toLowerCase() + a.texto.slice(1)}
                    </p>
                  ))}
                </Tarjeta>
              ) : (
                <Tarjeta className="bg-defendidabg p-4">
                  <p className="text-lg font-semibold text-defendida">No vemos señales de estafa</p>
                  <p className="mt-1 text-sm">Igual: paga solo al acreedor que aparece en tu informe de la CMF.</p>
                </Tarjeta>
              )}
              {revision.consejo && (
                <Tarjeta className="p-4">
                  <p className="font-semibold">Qué hacer</p>
                  <p className="mt-1 text-[15px] text-suave">{revision.consejo}</p>
                </Tarjeta>
              )}
            </div>
          )}
        </Revelar>
      </div>
    </Movil>
  );
}
