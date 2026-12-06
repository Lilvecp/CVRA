"use client";

/**
 * Carga del informe (spec 8.2, paso 2): zona principal para el PDF de la CMF (tocar o arrastrar),
 * desplegables "¿Cómo lo consigo?" y "Agregar más (opcional)" con DICOM y capturas, y el chip de
 * informes de ejemplo, que se puede quitar.
 *
 *   <ZonaInforme archivo onElegir />
 *   <Desplegable titulo>…</Desplegable>
 *   <FilaArchivo titulo detalle acepta multiple? onElegir onQuitar? />
 */
import { useRef, useState } from "react";
import { IconoChevron, IconoDocumento, IconoMas, IconoSubir } from "@/components/iconos";

export function ZonaInforme({ archivo, onElegir }: { archivo: File | null; onElegir: (f: File) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [arrastrando, setArrastrando] = useState(false);

  function soltar(e: React.DragEvent) {
    e.preventDefault();
    setArrastrando(false);
    const f = e.dataTransfer.files?.[0];
    if (f) onElegir(f);
  }

  if (archivo)
    return (
      <div className="flex items-center gap-4 rounded-xl bg-panel p-5 shadow-panel">
        <span className="grid h-12 w-12 flex-none place-items-center rounded-full bg-acentosuave text-acento" aria-hidden="true">
          <IconoDocumento className="h-6 w-6" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[10.5px] tracking-[0.1em] text-tenue uppercase">Informe Conoce tu Deuda de la CMF</p>
          <p className="truncate font-medium tracking-[-0.01em]">{archivo.name}</p>
        </div>
        <button
          type="button"
          onClick={() => ref.current?.click()}
          className="h-10 flex-none rounded-full px-4 text-[15px] font-medium text-acento transition-colors duration-150 hover:bg-acentosuave"
        >
          Cambiar
        </button>
        <input
          ref={ref}
          type="file"
          accept="application/pdf,.pdf"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onElegir(f);
            e.target.value = "";
          }}
        />
      </div>
    );

  return (
    <label
      onDragOver={(e) => {
        e.preventDefault();
        setArrastrando(true);
      }}
      onDragLeave={() => setArrastrando(false)}
      onDrop={soltar}
      className={`group relative isolate grid cursor-pointer justify-items-center gap-3 overflow-hidden rounded-xl border border-dashed px-6 py-10 text-center transition-colors duration-150 focus-within:border-acento ${
        arrastrando ? "border-acento bg-acentosuave" : "border-tinta/25 bg-panel hover:border-acento hover:bg-hover"
      }`}
    >
      {/* Rejilla fina de la portada, desvanecida hacia los bordes (decorativa). */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(rgb(11_16_32/0.05)_1px,transparent_1px),linear-gradient(90deg,rgb(11_16_32/0.05)_1px,transparent_1px)] [mask-image:radial-gradient(60%_80%_at_50%_40%,#000_20%,transparent)] [background-position:-1px_-1px] [background-size:22px_22px]"
      />
      <span className="grid h-12 w-12 place-items-center rounded-full bg-acento text-white transition-transform duration-200 group-hover:-translate-y-0.5" aria-hidden="true">
        <IconoSubir className="h-[22px] w-[22px]" />
      </span>
      <span className="grid gap-1">
        <span className="text-[17px] font-medium tracking-[-0.02em]">Informe Conoce tu Deuda de la CMF</span>
        <span className="text-sm text-suave">PDF. Toca para elegirlo o arrástralo aquí.</span>
      </span>
      <input
        type="file"
        accept="application/pdf,.pdf"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onElegir(f);
          e.target.value = "";
        }}
      />
    </label>
  );
}

export function Desplegable({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <details className="group rounded-xl bg-panel shadow-panel">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-xl px-4 py-3 text-[15px] font-medium tracking-[-0.01em] transition-colors duration-150 select-none hover:bg-hover [&::-webkit-details-marker]:hidden">
        <IconoChevron className="h-4 w-4 flex-none text-suave transition-transform duration-200 group-open:rotate-90" />
        {titulo}
      </summary>
      <div className="px-4 pt-1 pb-4">{children}</div>
    </details>
  );
}

export function FilaArchivo({
  titulo,
  detalle,
  acepta,
  multiple,
  onElegir,
  onQuitar,
}: {
  titulo: string;
  detalle: string | null;
  acepta: string;
  multiple?: boolean;
  onElegir: (f: File[]) => void;
  onQuitar?: () => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div className="flex items-center gap-3 py-2.5">
      <span
        className={`grid h-9 w-9 flex-none place-items-center rounded-full ${detalle ? "bg-acentosuave text-acento" : "bg-hundido text-suave"}`}
        aria-hidden="true"
      >
        {detalle ? <IconoDocumento className="h-[18px] w-[18px]" /> : <IconoMas className="h-[18px] w-[18px]" />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-medium">{titulo}</p>
        <p className="truncate text-sm text-suave">{detalle ?? "Sin archivo"}</p>
      </div>
      {detalle && onQuitar && (
        <button type="button" onClick={onQuitar} className="h-9 rounded-full px-3 text-sm font-medium text-suave transition-colors duration-150 hover:bg-hundido hover:text-texto">
          Quitar
        </button>
      )}
      <button
        type="button"
        onClick={() => ref.current?.click()}
        className="h-9 rounded-full px-3 text-sm font-medium text-acento transition-colors duration-150 hover:bg-acentosuave"
        aria-label={`${detalle ? "Cambiar" : "Subir"} ${titulo.toLowerCase()}`}
      >
        {detalle ? "Cambiar" : "Subir"}
      </button>
      <input
        ref={ref}
        type="file"
        accept={acepta}
        multiple={multiple}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          if (e.target.files?.length) onElegir(Array.from(e.target.files));
          e.target.value = "";
        }}
      />
    </div>
  );
}
