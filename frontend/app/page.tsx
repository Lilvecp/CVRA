"use client";

// Etapa 1 · paso 1 (wireframe "Inicio"): informes + 3 preguntas → caso diagnosticado → semáforo.
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { IconoCheck, IconoMas } from "@/components/iconos";
import { Segmentado } from "@/components/movimiento";
import { Movil } from "@/components/quita";
import { Aviso, Boton, Girando, Tarjeta } from "@/components/ui";
import type { Caso } from "@/lib/api";
import { guardarRespuestas } from "@/lib/quita";

// En la demo se suben "informes de ejemplo": sin clave de Mistral el OCR devuelve el caso simulado
// (Comercial Valle Sur, que se puede repactar). Con clave, hay que subir los PDF reales.
const PDF_EJEMPLO = () => new Blob(["%PDF-1.4\n% ejemplo Quita\n"], { type: "application/pdf" });

function Archivo({
  titulo,
  opcional,
  archivo,
  ejemplo,
  onElegir,
  multiple,
  acepta,
}: {
  titulo: string;
  opcional?: boolean;
  archivo: string | null;
  ejemplo?: boolean;
  onElegir: (f: FileList) => void;
  multiple?: boolean;
  acepta: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const listo = !!archivo || ejemplo;
  return (
    <li className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
      <span className={`grid h-8 w-8 flex-none place-items-center rounded-full ${listo ? "bg-defendidabg text-defendida" : "bg-hundido text-suave"}`} aria-hidden="true">
        {listo ? <IconoCheck className="h-4 w-4" /> : <IconoMas className="h-4 w-4" />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-medium">
          {titulo} {opcional && <span className="text-sm font-normal text-tenue">opcional</span>}
        </p>
        <p className="truncate text-sm text-suave">{archivo ?? (ejemplo ? "Informe de ejemplo (simulado)" : "Sin archivo")}</p>
      </div>
      <input ref={ref} type="file" accept={acepta} multiple={multiple} className="sr-only" onChange={(e) => e.target.files?.length && onElegir(e.target.files)} />
      <Boton variante="texto" className="text-sm" onClick={() => ref.current?.click()}>
        {archivo ? "Cambiar" : "Subir"}
      </Boton>
    </li>
  );
}

function Pesos({ etiqueta, valor, onCambio }: { etiqueta: string; valor: number; onCambio: (n: number) => void }) {
  return (
    <label className="grid gap-0.5 rounded-2xl bg-hundido px-4 py-2.5 ring-texto transition-shadow duration-150 focus-within:ring-2">
      <span className="text-sm text-suave">{etiqueta}</span>
      <span className="flex items-baseline gap-1">
        <span className="text-xl font-semibold text-tenue">$</span>
        <input
          inputMode="numeric"
          autoComplete="off"
          value={valor ? valor.toLocaleString("es-CL") : ""}
          placeholder="0"
          onChange={(e) => onCambio(Number(e.target.value.replace(/\D/g, "") || 0))}
          className="cifra w-full bg-transparent text-xl font-semibold outline-none"
        />
      </span>
    </label>
  );
}

export default function Inicio() {
  const router = useRouter();
  const [informe, setInforme] = useState<File | null>(null);
  const [dicom, setDicom] = useState<File | null>(null);
  const [capturas, setCapturas] = useState<File[]>([]);
  const [ingreso, setIngreso] = useState(900_000);
  const [cuotas, setCuotas] = useState(520_000);
  const [loLlaman, setLoLlaman] = useState<"si" | "no">("si");
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ejemplo = !informe;

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!ingreso) return setError("Cuéntanos cuánto ganas al mes.");
    setOcupado(true);
    setError(null);
    try {
      const datos = new FormData();
      datos.append("informe", informe ?? PDF_EJEMPLO(), informe?.name ?? "informe_cmf.pdf");
      if (dicom || ejemplo) datos.append("dicom", dicom ?? PDF_EJEMPLO(), dicom?.name ?? "dicom.pdf");
      capturas.forEach((c) => datos.append("capturas", c, c.name));
      datos.append("nombre", "Demo");
      const r = await fetch("/api/backend/casos/desde-ocr", { method: "POST", body: datos });
      const cuerpo = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(cuerpo.detail ?? `Error ${r.status}`);
      const caso = cuerpo as Caso;
      guardarRespuestas(caso.id, { ingreso_mensual_clp: ingreso, cuotas_mensuales_clp: cuotas, lo_llaman: loLlaman === "si" });
      router.push(`/mi/${caso.id}/semaforo`);
    } catch (e) {
      setError((e as Error).message);
      setOcupado(false);
    }
  }

  return (
    <Movil>
      <div className="mt-2">
        <h1 className="text-[28px] leading-tight font-semibold tracking-tight">¿Cuánto de tu sueldo se va en deudas?</h1>
        <p className="mt-1 text-suave">Diagnóstico gratis en 1 minuto. La ley, de tu lado.</p>
      </div>

      <form onSubmit={enviar} className="grid gap-4">
        <Tarjeta className="p-4">
          <ul className="divide-y divide-linea">
            <Archivo titulo='Informe "Conoce tu deuda" de la CMF' archivo={informe?.name ?? null} ejemplo={ejemplo} acepta="application/pdf" onElegir={(f) => setInforme(f[0])} />
            <Archivo titulo="Informe DICOM" opcional archivo={dicom?.name ?? null} ejemplo={ejemplo} acepta="application/pdf" onElegir={(f) => setDicom(f[0])} />
            <Archivo
              titulo="Capturas de cobranza"
              opcional
              multiple
              acepta="image/*"
              archivo={capturas.length ? `${capturas.length} captura${capturas.length > 1 ? "s" : ""}` : null}
              onElegir={(f) => setCapturas(Array.from(f))}
            />
          </ul>
        </Tarjeta>

        <Tarjeta className="grid gap-3 p-4">
          <Pesos etiqueta="¿Cuánto ganas al mes?" valor={ingreso} onCambio={setIngreso} />
          <Pesos etiqueta="¿Cuánto pagas en cuotas al mes?" valor={cuotas} onCambio={setCuotas} />
          <div className="grid gap-2">
            <span className="text-sm text-suave">¿Te están llamando cobradores?</span>
            <Segmentado
              ancho
              etiqueta="¿Te están llamando cobradores?"
              grupo="lo-llaman"
              valor={loLlaman}
              onCambio={setLoLlaman}
              opciones={[
                { id: "si", nombre: "Sí" },
                { id: "no", nombre: "No" },
              ]}
            />
          </div>
        </Tarjeta>

        {error && <Aviso titulo="No pudimos leer tus informes" motivos={[error]} />}

        <Boton type="submit" disabled={ocupado} className="h-12 text-base">
          {ocupado && <Girando />}
          {ocupado ? "Leyendo tus informes…" : "Ver mi semáforo"}
        </Boton>
        <p className="text-center text-xs text-tenue">
          Usamos tus informes solo para este diagnóstico. Quita no consulta DICOM por su cuenta.
        </p>
      </form>
    </Movil>
  );
}
