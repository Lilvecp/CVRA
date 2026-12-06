"use client";

// Guardia anti-estafa (spec 8.10): la persona pega un mensaje de cobranza o sube una foto y las
// reglas dicen si huele a estafa. La foto solo se lee para sacar el texto: no se guarda.
// Copy: nunca prometer borrar a nadie de DICOM (R12); eso solo aparece citando al estafador.
import { useId, useRef, useState } from "react";
import { errorGuardia, Veredicto } from "@/components/guardia/veredicto";
import { IconoAlerta, IconoSubir } from "@/components/iconos";
import { Aparecer, Revelar } from "@/components/movimiento";
import { Antetitulo, PantallaPersona } from "@/components/quita";
import { Aviso, Boton } from "@/components/ui";
import { api, ErrorApi } from "@/lib/api";
import type { RevisionGuardia } from "@/lib/quita";

const EJEMPLO =
  "Abogado te borra de DICOM en 48 horas, sin juicio. Paga $150.000 a la cuenta RUT 12.345.678-9";
const MAXIMO = 6000;

/** Señales típicas (las mismas reglas que revisa la guardia): llenan la columna mientras no hay veredicto. */
const SENALES = [
  "Te prometen borrarte de DICOM a cambio de un pago",
  "Te piden transferir a la cuenta de una persona, no de la empresa",
  'Te apuran: "hoy", "en 48 horas" o te amenazan con cárcel',
  "No dicen qué deuda es, con quién ni por cuánto",
];

/** Rejilla fina (decorativa), la misma de la lectura del semáforo en la portada. */
const GRILLA =
  "bg-[linear-gradient(rgb(11_16_32/0.05)_1px,transparent_1px),linear-gradient(90deg,rgb(11_16_32/0.05)_1px,transparent_1px)] [background-size:22px_22px] [background-position:-1px_-1px]";

function SinVeredicto() {
  return (
    <div className="relative isolate grid gap-5 overflow-hidden rounded-xl bg-panel p-6 shadow-panel sm:p-8">
      <div aria-hidden="true" className={`pointer-events-none absolute inset-0 -z-10 ${GRILLA} [mask-image:radial-gradient(80%_90%_at_100%_0%,#000_20%,transparent)]`} />
      <Antetitulo punto="ambar">Señales de que es una estafa</Antetitulo>
      <ul className="grid divide-y divide-linea">
        {SENALES.map((t, i) => (
          <li key={t} className="flex items-start gap-4 py-3.5 text-[15px] leading-snug text-texto first:pt-0">
            <span className="mt-[3px] font-mono text-[11px] text-alerta">{String(i + 1).padStart(2, "0")}</span>
            {t}
          </li>
        ))}
      </ul>
      <p className="flex items-center gap-2 border-t border-linea pt-4 text-sm text-suave">
        <IconoAlerta className="h-4 w-4 flex-none text-tenue" />
        Pega el mensaje y te decimos cuáles aparecen.
      </p>
    </div>
  );
}

export default function Revisar() {
  const [texto, setTexto] = useState("");
  const [revision, setRevision] = useState<RevisionGuardia | null>(null);
  const [ocupado, setOcupado] = useState<"texto" | "foto" | null>(null);
  const [error, setError] = useState<{
    titulo: string;
    motivos: string[];
  } | null>(null);
  const [vacio, setVacio] = useState(false);
  const [foto, setFoto] = useState<string | null>(null);
  const campo = useRef<HTMLTextAreaElement>(null);
  const entradaFoto = useRef<HTMLInputElement>(null);
  const idCampo = useId();
  const idAyuda = useId();

  function cambiar(valor: string) {
    setTexto(valor.slice(0, MAXIMO));
    setRevision(null);
    setFoto(null);
    setVacio(false);
  }

  function usarEjemplo() {
    cambiar(EJEMPLO);
    setError(null);
    campo.current?.focus();
  }

  async function revisar(e: React.FormEvent) {
    e.preventDefault();
    if (!texto.trim()) {
      setVacio(true);
      campo.current?.focus();
      return;
    }
    setOcupado("texto");
    setError(null);
    try {
      setRevision(
        await api<RevisionGuardia>("/guardia/revisar", {
          method: "POST",
          body: { texto },
        }),
      );
    } catch (err) {
      setError(errorGuardia(err, false));
    } finally {
      setOcupado(null);
    }
  }

  async function revisarFoto(archivo: File) {
    setOcupado("foto");
    setError(null);
    setRevision(null);
    setVacio(false);
    setFoto(archivo.name);
    try {
      const datos = new FormData();
      datos.append("foto", archivo, archivo.name);
      const r = await fetch("/api/backend/guardia/revisar-imagen", {
        method: "POST",
        body: datos,
      });
      const cuerpo = await r.json().catch(() => ({}));
      if (!r.ok)
        throw new ErrorApi(r.status, cuerpo.detail ?? `Error ${r.status}`);
      setRevision(cuerpo as RevisionGuardia);
    } catch (err) {
      setError(errorGuardia(err, true));
      setFoto(null);
    } finally {
      setOcupado(null);
      if (entradaFoto.current) entradaFoto.current.value = "";
    }
  }

  return (
    <PantallaPersona lateral={false} ancho="completo">
      <Aparecer className="grid gap-3">
        <Antetitulo>Guardia anti-estafa</Antetitulo>
        <h1 className="titular max-w-[22ch]">¿Te llegó un mensaje de cobranza raro?</h1>
        <p className="text-[15px] leading-relaxed text-suave">
          Pégalo o sube una foto. Te decimos si huele a estafa.
        </p>
      </Aparecer>

      <div className="mt-2 grid items-start gap-6 lg:grid-cols-2 lg:gap-8">
        <Aparecer retraso={0.06} className="lg:sticky lg:top-10">
          <form onSubmit={revisar} noValidate className="grid gap-5 rounded-xl bg-acentosuave p-5 ring-1 ring-acento/10 ring-inset sm:p-7">
            <div className="grid gap-2.5">
              <label htmlFor={idCampo} className="flex items-center gap-2 font-mono text-[10.5px] tracking-[0.12em] text-acento uppercase">
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-acento" />
                El mensaje
              </label>
              <textarea
                ref={campo}
                id={idCampo}
                value={texto}
                onChange={(e) => cambiar(e.target.value)}
                rows={7}
                maxLength={MAXIMO}
                aria-describedby={idAyuda}
                aria-invalid={vacio || undefined}
                className={`min-h-44 w-full resize-y rounded-[10px] bg-panel px-4 py-3.5 text-base leading-relaxed text-texto shadow-panel ring-inset placeholder:text-tenue focus-visible:ring-2 focus-visible:ring-acento focus-visible:outline-none ${
                  vacio ? "ring-2 ring-ilegal" : "ring-0"
                }`}
                placeholder="Pega aquí el WhatsApp, SMS o correo que te llegó"
              />
              <div
                id={idAyuda}
                className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2"
              >
                <button
                  type="button"
                  onClick={usarEjemplo}
                  className="inline-flex h-8 items-center rounded-full bg-panel px-3.5 text-sm font-medium text-acento shadow-panel transition-[box-shadow,transform] duration-150 hover:ring-1 hover:ring-acento/40 hover:ring-inset active:scale-[0.98]"
                >
                  Probar con un ejemplo
                </button>
                <span className="cifra font-mono text-[11px] text-suave" aria-live="off">
                  {texto.length.toLocaleString("es-CL")} /{" "}
                  {MAXIMO.toLocaleString("es-CL")}
                </span>
              </div>
              {vacio && (
                <p role="alert" className="text-sm font-medium text-ilegal">
                  Pega el mensaje o prueba con un ejemplo.
                </p>
              )}
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <Boton
                type="submit"
                tamano="lg"
                cargando={ocupado === "texto"}
                disabled={ocupado === "foto"}
                className="w-full sm:w-fit"
              >
                Revisar
              </Boton>
              <Boton
                variante="secundario"
                tamano="lg"
                onClick={() => entradaFoto.current?.click()}
                cargando={ocupado === "foto"}
                disabled={ocupado === "texto"}
                className="w-full sm:w-fit"
              >
                {ocupado !== "foto" && (
                  <IconoSubir className="h-[18px] w-[18px]" />
                )}
                Subir una foto
              </Boton>
              <input
                ref={entradaFoto}
                type="file"
                accept="image/*"
                tabIndex={-1}
                aria-hidden="true"
                className="sr-only"
                onChange={(e) =>
                  e.target.files?.[0] && revisarFoto(e.target.files[0])
                }
              />
            </div>
            {foto && (
              <p className="text-sm text-texto">
                Revisamos la foto {foto} y no la guardamos.
              </p>
            )}
          </form>
        </Aparecer>

        <div aria-live="polite" className="grid gap-4">
          {error && (
            <Aviso
              tono="alerta"
              titulo={error.titulo}
              motivos={error.motivos}
            />
          )}
          {!revision && !error && <SinVeredicto />}
          <Revelar
            visible={!!revision}
            id={
              revision
                ? `${revision.posible_chanta}-${revision.alertas.map((a) => a.regla).join(",")}-${revision.consejo}`
                : undefined
            }
          >
            {revision && <Veredicto revision={revision} />}
          </Revelar>
        </div>
      </div>
    </PantallaPersona>
  );
}
