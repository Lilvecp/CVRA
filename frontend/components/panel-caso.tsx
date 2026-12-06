"use client";

/**
 * Columna derecha por defecto de las pantallas de la persona (escritorio):
 *   "Fechas que importan": las alertas urgentes e importantes más cercanas, con su fecha.
 *   "¿Dudas?": abogado y revisar un mensaje, a un clic.
 *   "Tus informes": subir el informe del mes, el DICOM o capturas al mismo caso (D98).
 * El caso sale del navegador (lo guarda la carcasa al abrir /mi/[id]).
 */
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { ActualizarInformes } from "@/components/actualizar-informes";
import { IconoChevron, IconoMensaje } from "@/components/iconos";
import { useAlertas } from "@/lib/alertas";
import { fecha } from "@/lib/api";
import type { NivelAlerta } from "@/lib/quita";

export function TarjetaLateral({ titulo, children, className = "" }: { titulo?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`grid gap-4 rounded-xl bg-panel p-6 shadow-panel ${className}`}>
      {titulo && <h2 className="rotulo">{titulo}</h2>}
      {children}
    </section>
  );
}

const PUNTO: Record<NivelAlerta, string> = { urgente: "bg-ilegal", importante: "bg-alerta", aviso: "bg-tenue" };

const sinCambios = () => () => {};
function useCasoGuardado() {
  return useSyncExternalStore(
    sinCambios,
    () => localStorage.getItem("quita:caso"),
    () => null,
  );
}

export function FechasQueImportan({ caso }: { caso: string }) {
  const { datos } = useAlertas(caso);
  if (!datos) return null;
  const importan = datos.alertas.filter((a) => a.nivel !== "aviso");
  return (
    <TarjetaLateral titulo="Fechas que importan">
      {importan.length === 0 ? (
        <p className="text-[15px] text-suave">Hoy no se te viene nada encima.</p>
      ) : (
        <ul className="relative grid gap-4">
          {/* Filete vertical que une los puntos: una línea de tiempo corta. */}
          {importan.length > 1 && <span aria-hidden="true" className="absolute top-2 bottom-2 left-[3.5px] w-px bg-linea" />}
          {importan.slice(0, 3).map((a) => (
            <li key={a.id} className="relative flex gap-3">
              <span aria-hidden="true" className={`mt-[6px] h-2 w-2 flex-none rounded-full ring-2 ring-panel ${PUNTO[a.nivel]}`} />
              <div className="grid min-w-0 gap-1">
                <p className="text-[14.5px] leading-snug font-medium tracking-[-0.005em]">{a.titulo}</p>
                {a.fecha && <p className="font-mono text-[11px] tracking-[0.04em] text-tenue uppercase">Antes del {fecha(a.fecha)}</p>}
              </div>
            </li>
          ))}
        </ul>
      )}
      <Link href={`/mi/${caso}/alertas`} className="flex w-fit items-center gap-1 text-sm font-medium text-acento underline decoration-acento/30 underline-offset-4 transition-colors duration-150 hover:decoration-acento">
        {/* Sin número (C-15): el contador del menú cuenta solo las urgentes e importantes; aquí van todas. */}
        {datos.alertas.length > 1 ? "Ver todas las alertas" : "Ver alertas"}
        <IconoChevron className="h-4 w-4" />
      </Link>
    </TarjetaLateral>
  );
}

export function AyudaRapida({ caso }: { caso: string }) {
  const fila = "group flex items-center gap-3 rounded-lg px-3 py-2.5 -mx-3 text-[15px] font-medium tracking-[-0.01em] transition-colors duration-150 hover:bg-hover";
  return (
    <TarjetaLateral titulo="¿Dudas con tu caso?">
      <div className="grid">
        <Link href={`/mi/${caso}/abogado`} className={fila}>
          <span className="grid h-9 w-9 flex-none place-items-center rounded-full bg-acentosuave font-mono text-[15px] text-acento">§</span>
          <span className="grid flex-1 leading-tight">
            Hablar con un abogado
            <span className="text-[13px] font-normal text-tenue">Precio fijo o asistencia gratuita</span>
          </span>
          <IconoChevron className="h-4 w-4 text-tenue transition-transform duration-150 group-hover:translate-x-0.5" />
        </Link>
        <Link href="/revisar" className={fila}>
          <span className="grid h-9 w-9 flex-none place-items-center rounded-full bg-acentosuave text-acento">
            <IconoMensaje className="h-[18px] w-[18px]" />
          </span>
          <span className="grid flex-1 leading-tight">
            ¿Te llegó un mensaje raro?
            <span className="text-[13px] font-normal text-tenue">Revisa si es estafa antes de pagar</span>
          </span>
          <IconoChevron className="h-4 w-4 text-tenue transition-transform duration-150 group-hover:translate-x-0.5" />
        </Link>
      </div>
    </TarjetaLateral>
  );
}

export function PanelCaso() {
  const caso = useCasoGuardado();
  if (!caso) return null;
  return (
    <>
      <FechasQueImportan caso={caso} />
      <AyudaRapida caso={caso} />
      <ActualizarInformes caso={caso} />
      <p className="px-1 text-[12.5px] leading-relaxed text-tenue">Quita no vende créditos y solo crea un cobro si el RUT es el del acreedor de tu informe CMF.</p>
    </>
  );
}
