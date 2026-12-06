"use client";

// Guardia anti-estafa (spec 8.10): la persona pega un mensaje de cobranza o sube una foto y las
// reglas dicen si huele a estafa. La foto solo se lee para sacar el texto: no se guarda.
// Copy: nunca prometer borrar a nadie de DICOM (R12); eso solo aparece citando al estafador.
import { useId, useRef, useState, useSyncExternalStore } from "react";
import { errorGuardia, Veredicto } from "@/components/guardia/veredicto";
import { IconoSubir } from "@/components/iconos";
import { Aparecer, Revelar } from "@/components/movimiento";
import { PantallaPersona } from "@/components/quita";
import { Aviso, Boton } from "@/components/ui";
import { api, ErrorApi } from "@/lib/api";
import { casoReciente, type RevisionGuardia } from "@/lib/quita";

const EJEMPLO = "Abogado te borra de DICOM en 48 horas, sin juicio. Paga $150.000 a la cuenta RUT 12.345.678-9";
const MAXIMO = 6000;

// El último caso vive en sessionStorage: se lee solo en el navegador (en el servidor no hay caso).
const sinCambios = () => () => {};
function useCasoReciente() {
  return useSyncExternalStore(sinCambios, casoReciente, () => null);
}

export default function Revisar() {
  const caso = useCasoReciente();
  const [texto, setTexto] = useState("");
  const [revision, setRevision] = useState<RevisionGuardia | null>(null);
  const [ocupado, setOcupado] = useState<"texto" | "foto" | null>(null);
  const [error, setError] = useState<{ titulo: string; motivos: string[] } | null>(null);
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
      setRevision(await api<RevisionGuardia>("/guardia/revisar", { method: "POST", body: { texto } }));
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
      const r = await fetch("/api/backend/guardia/revisar-imagen", { method: "POST", body: datos });
      const cuerpo = await r.json().catch(() => ({}));
      if (!r.ok) throw new ErrorApi(r.status, cuerpo.detail ?? `Error ${r.status}`);
      setRevision(cuerpo as RevisionGuardia);
    } catch (err) {
      setError(errorGuardia(err, true));
      setFoto(null);
    } finally {
      setOcupado(null);
      if (entradaFoto.current) entradaFoto.current.value = "";
    }
  }

  const salida = caso ? { href: `/mi/${caso}/plan`, texto: "Volver a mi plan" } : { href: "/", texto: "Ver mi semáforo gratis" };

  return (
    <PantallaPersona atras={caso ? `/mi/${caso}/plan` : "/"}>
      <Aparecer className="grid gap-2">
        <h1 className="titular">¿Te llegó un mensaje de cobranza raro?</h1>
        <p className="text-suave">Pégalo o sube una foto. Te decimos si huele a estafa.</p>
      </Aparecer>

      <Aparecer retraso={0.06} className="mt-2">
        <form onSubmit={revisar} noValidate className="grid gap-4">
          <div className="grid gap-2">
            <label htmlFor={idCampo} className="text-[15px] font-semibold">
              El mensaje
            </label>
            <textarea
              ref={campo}
              id={idCampo}
              value={texto}
              onChange={(e) => cambiar(e.target.value)}
              rows={5}
              maxLength={MAXIMO}
              aria-describedby={idAyuda}
              aria-invalid={vacio || undefined}
              className={`w-full resize-y rounded-[14px] bg-panel px-4 py-3.5 text-base leading-relaxed text-texto shadow-panel ring-1 ring-inset placeholder:text-tenue ${
                vacio ? "ring-ilegal" : "ring-linea"
              }`}
              placeholder="Pega aquí el WhatsApp, SMS o correo que te llegó"
            />
            <div id={idAyuda} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <button
                type="button"
                onClick={usarEjemplo}
                className="inline-flex h-8 items-center rounded-full bg-acentosuave px-3.5 text-sm font-medium text-acento transition-colors duration-150 hover:ring-1 hover:ring-acento/40 hover:ring-inset active:scale-[0.98]"
              >
                Probar con un ejemplo
              </button>
              <span className="cifra text-sm text-tenue" aria-live="off">
                {texto.length.toLocaleString("es-CL")} / {MAXIMO.toLocaleString("es-CL")}
              </span>
            </div>
            {vacio && (
              <p role="alert" className="text-sm font-medium text-ilegal">
                Pega el mensaje o prueba con un ejemplo.
              </p>
            )}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <Boton type="submit" tamano="lg" cargando={ocupado === "texto"} disabled={ocupado === "foto"} className="w-full sm:w-fit">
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
              {ocupado !== "foto" && <IconoSubir className="h-[18px] w-[18px]" />}
              Subir una foto
            </Boton>
            <input
              ref={entradaFoto}
              type="file"
              accept="image/*"
              tabIndex={-1}
              aria-hidden="true"
              className="sr-only"
              onChange={(e) => e.target.files?.[0] && revisarFoto(e.target.files[0])}
            />
          </div>
          {foto && <p className="text-sm text-suave">Revisamos la foto {foto} y no la guardamos.</p>}
        </form>
      </Aparecer>

      {error && (
        <div className="mt-2">
          <Aviso tono="alerta" titulo={error.titulo} motivos={error.motivos} />
        </div>
      )}

      <div aria-live="polite" className="mt-2">
        <Revelar visible={!!revision} id={revision ? `${revision.posible_chanta}-${revision.alertas.map((a) => a.regla).join(",")}-${revision.consejo}` : undefined}>
          {revision && <Veredicto revision={revision} />}
        </Revelar>
      </div>

      <div className="mt-4 border-t border-linea pt-6">
        <Boton variante="secundario" href={salida.href} direccion="atras" className="w-full sm:w-fit">
          {salida.texto}
        </Boton>
      </div>
    </PantallaPersona>
  );
}
