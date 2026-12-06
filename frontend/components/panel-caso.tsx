"use client";

/**
 * Columna derecha por defecto de las pantallas de la persona (escritorio):
 *   "Fechas que importan": las alertas urgentes e importantes más cercanas, con su fecha.
 *   "¿Dudas?": abogado y revisar un mensaje, a un clic.
 * El caso sale del navegador (lo guarda la carcasa al abrir /mi/[id]).
 */
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { IconoChevron, IconoMensaje } from "@/components/iconos";
import { useAlertas } from "@/lib/alertas";
import { fecha } from "@/lib/api";
import type { NivelAlerta } from "@/lib/quita";

export function TarjetaLateral({ titulo, children, className = "" }: { titulo?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`grid gap-4 rounded-[20px] bg-panel p-6 shadow-panel ${className}`}>
      {titulo && <h2 className="text-[12px] font-semibold tracking-[0.08em] text-tenue uppercase">{titulo}</h2>}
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
        <ul className="grid gap-3.5">
          {importan.slice(0, 3).map((a) => (
            <li key={a.id} className="flex gap-3">
              <span aria-hidden="true" className={`mt-[7px] h-2 w-2 flex-none rounded-full ${PUNTO[a.nivel]}`} />
              <div className="grid min-w-0 gap-0.5">
                <p className="text-[15px] leading-snug font-medium">{a.titulo}</p>
                {a.fecha && <p className="cifra text-[13px] text-tenue">Antes del {fecha(a.fecha)}</p>}
              </div>
            </li>
          ))}
        </ul>
      )}
      <Link href={`/mi/${caso}/alertas`} className="flex w-fit items-center gap-1 text-sm font-semibold text-acento hover:underline">
        {/* Sin número (C-15): el contador del menú cuenta solo las urgentes e importantes; aquí van todas. */}
        {datos.alertas.length > 1 ? "Ver todas las alertas" : "Ver alertas"}
        <IconoChevron className="h-4 w-4" />
      </Link>
    </TarjetaLateral>
  );
}

export function AyudaRapida({ caso }: { caso: string }) {
  const fila = "flex items-center gap-3 rounded-xl px-3 py-2.5 -mx-3 text-[15px] font-medium transition-colors duration-150 hover:bg-hundido";
  return (
    <TarjetaLateral titulo="¿Dudas con tu caso?">
      <div className="grid">
        <Link href={`/mi/${caso}/abogado`} className={fila}>
          <span className="grid h-9 w-9 flex-none place-items-center rounded-full bg-acentosuave text-acento">§</span>
          <span className="grid flex-1 leading-tight">
            Hablar con un abogado
            <span className="text-[13px] font-normal text-tenue">Precio fijo o asistencia gratuita</span>
          </span>
          <IconoChevron className="h-4 w-4 text-tenue" />
        </Link>
        <Link href="/revisar" className={fila}>
          <span className="grid h-9 w-9 flex-none place-items-center rounded-full bg-acentosuave text-acento">
            <IconoMensaje className="h-[18px] w-[18px]" />
          </span>
          <span className="grid flex-1 leading-tight">
            ¿Te llegó un mensaje raro?
            <span className="text-[13px] font-normal text-tenue">Revisa si es estafa antes de pagar</span>
          </span>
          <IconoChevron className="h-4 w-4 text-tenue" />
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
      <p className="px-2 text-[13px] leading-relaxed text-tenue">Quita no toca tu plata ni vende créditos: los pagos van directo a tu acreedor.</p>
    </>
  );
}
