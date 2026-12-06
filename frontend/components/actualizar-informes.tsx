"use client";

/**
 * "Tus informes" (D98): subir el informe de la CMF del mes, el DICOM o capturas nuevas al MISMO caso, sin
 * empezar de cero ni perder el acuerdo. POST /casos/{id}/actualizar-informes; el backend une las deudas (misma
 * deuda conserva su id), avisa las que ya no aparecen y vuelve a diagnosticar. Después se olvida el plan
 * guardado en el navegador y se abre el plan, que se recalcula con lo nuevo.
 *
 *   <ActualizarInformes caso>   tarjeta: en el panel lateral (escritorio) y al pie del plan (celular).
 */
import { usePathname, useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { IconoCheck } from "@/components/iconos";
import { TarjetaLateral } from "@/components/panel-caso";
import { Boton } from "@/components/ui";
import { olvidarPlanGuardado } from "@/lib/quita";

type Resultado = { agregadas: string[]; actualizadas: string[]; ya_no_aparecen: string[] };

const ERRORES: Record<number, string> = {
  413: "Un archivo pesa más de 10 MB, o subiste más de 8 capturas.",
  415: "El informe tiene que ser un PDF y las capturas, imágenes.",
  422: "No encontramos deudas en lo que subiste. Revisa que sea el informe de la CMF o del DICOM.",
  429: "Subiste muchos archivos seguidos. Espera un momento y vuelve a intentarlo.",
  502: "No pudimos leer el informe. Revisa que sea el PDF de la CMF o del DICOM.",
};

function Archivo({ etiqueta, ayuda, acepta, multiple, onCambio, nombres }: { etiqueta: string; ayuda: string; acepta: string; multiple?: boolean; onCambio: (f: File[]) => void; nombres: string[] }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg bg-hundido px-3 py-2.5">
      <div className="grid min-w-0 gap-0.5">
        <span className="text-[14px] font-medium">{etiqueta}</span>
        <span className="truncate text-[12.5px] text-tenue">{nombres.length ? nombres.join(", ") : ayuda}</span>
      </div>
      <input ref={ref} type="file" accept={acepta} multiple={multiple} className="sr-only" aria-label={etiqueta} onChange={(e) => onCambio(Array.from(e.target.files ?? []))} />
      <Boton type="button" variante="secundario" onClick={() => ref.current?.click()} className="flex-none">
        {nombres.length ? "Cambiar" : "Elegir"}
      </Boton>
    </div>
  );
}

export function ActualizarInformes({ caso, className = "" }: { caso: string; className?: string }) {
  const [abierto, setAbierto] = useState(false);
  const [informe, setInforme] = useState<File | null>(null);
  const [dicom, setDicom] = useState<File | null>(null);
  const [capturas, setCapturas] = useState<File[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listo, setListo] = useState<Resultado | null>(null);
  const router = useRouter();
  const ruta = usePathname();
  const plan = `/mi/${caso}/plan`;
  // En el mismo plan, recargar: el plan ya cargado vive en el estado de la pantalla.
  const verPlan = () => (ruta === plan ? window.location.reload() : router.push(plan));

  async function subir() {
    if (!informe && !dicom) {
      setError("Elige tu informe de la CMF o tu informe DICOM. Las capturas van junto a uno de ellos.");
      return;
    }
    setOcupado(true);
    setError(null);
    const datos = new FormData();
    if (informe) datos.append("informe", informe, informe.name);
    if (dicom) datos.append("dicom", dicom, dicom.name);
    capturas.forEach((c) => datos.append("capturas", c, c.name));
    try {
      const r = await fetch(`/api/backend/casos/${caso}/actualizar-informes`, { method: "POST", body: datos });
      const cuerpo = await r.json().catch(() => null);
      if (!r.ok || !cuerpo) throw new Error(ERRORES[r.status] ?? "Quita no está respondiendo. Intenta de nuevo en unos segundos.");
      olvidarPlanGuardado(caso);
      setListo(cuerpo as Resultado);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Quita no está respondiendo. Intenta de nuevo en unos segundos.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <TarjetaLateral titulo="Tus informes" className={className}>
      {listo ? (
        <div className="grid gap-3">
          <p className="flex items-center gap-2 text-[15px] font-medium text-defendida">
            <IconoCheck className="h-4 w-4" />
            Actualizamos tu caso
          </p>
          <ul className="grid gap-1 text-[14px] text-texto">
            {listo.actualizadas.length > 0 && <li>{listo.actualizadas.length} deuda{listo.actualizadas.length > 1 ? "s" : ""} al día con el informe nuevo.</li>}
            {listo.agregadas.length > 0 && <li>Nuevas: {listo.agregadas.join(", ")}.</li>}
            {listo.ya_no_aparecen.length > 0 && (
              <li className="text-alerta">Ya no aparecen: {listo.ya_no_aparecen.join(", ")}. Si las pagaste, bien; si no, revísalo.</li>
            )}
          </ul>
          <Boton onClick={verPlan} className="w-full">
            Ver mi plan actualizado
          </Boton>
        </div>
      ) : !abierto ? (
        <div className="grid gap-3">
          <p className="text-[14.5px] leading-snug text-suave">¿Llegó tu informe de este mes, el DICOM o un mensaje nuevo? Súbelo y actualizamos tu plan sin perder tu acuerdo.</p>
          <Boton variante="secundario" onClick={() => setAbierto(true)} className="w-full">
            Actualizar mis informes
          </Boton>
        </div>
      ) : (
        <div className="grid gap-2.5">
          <Archivo etiqueta="Informe de la CMF" ayuda="PDF de Conoce tu Deuda" acepta="application/pdf" onCambio={(f) => setInforme(f[0] ?? null)} nombres={informe ? [informe.name] : []} />
          <Archivo etiqueta="Informe DICOM" ayuda="PDF, opcional" acepta="application/pdf" onCambio={(f) => setDicom(f[0] ?? null)} nombres={dicom ? [dicom.name] : []} />
          <Archivo etiqueta="Capturas de cobranza" ayuda="Imágenes, opcional" acepta="image/*" multiple onCambio={setCapturas} nombres={capturas.map((c) => c.name)} />
          {error && <p className="text-sm text-alerta">{error}</p>}
          <Boton onClick={subir} cargando={ocupado} className="mt-1 w-full">
            {ocupado ? "Leyendo tus informes…" : "Actualizar mi caso"}
          </Boton>
          <button type="button" onClick={() => setAbierto(false)} className="text-sm text-suave hover:text-texto">
            Cancelar
          </button>
        </div>
      )}
    </TarjetaLateral>
  );
}
