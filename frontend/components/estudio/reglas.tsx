"use client";

/**
 * Reglas en el estudio: el código (R07) va como chip mono de filete fino, con un punto del tono, y al
 * lado su nombre en castellano (reglaHumana). En la persona nunca se muestran códigos; en el estudio sí,
 * porque el abogado los usa.
 *
 *   <CodigoRegla codigo tono?>          solo el chip ("R08")
 *   <Regla codigo tono? className?>     chip + nombre ("R08 Pago solo al acreedor del informe CMF")
 *   <ListaReglas codigos tono?>         varias, sin repetir
 */
import { Mono } from "@/components/estudio/piezas";
import type { Tono } from "@/lib/api";
import { reglaHumana } from "@/lib/quita";

export function CodigoRegla({ codigo, tono = "neutro" }: { codigo: string; tono?: Tono | "acento" }) {
  return (
    <Mono tono={tono} title={reglaHumana(codigo)}>
      {codigo}
    </Mono>
  );
}

export function Regla({ codigo, tono, className = "" }: { codigo: string; tono?: Tono | "acento"; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <CodigoRegla codigo={codigo} tono={tono} />
      <span>{reglaHumana(codigo)}</span>
    </span>
  );
}

export function ListaReglas({ codigos, tono }: { codigos: string[]; tono?: Tono | "acento" }) {
  const unicos = Array.from(new Set(codigos.map((c) => c.trim()).filter(Boolean)));
  if (!unicos.length) return null;
  return (
    <ul className="grid gap-1.5 text-sm">
      {unicos.map((c) => (
        <li key={c}>
          <Regla codigo={c} tono={tono} />
        </li>
      ))}
    </ul>
  );
}
