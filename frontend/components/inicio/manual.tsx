"use client";

/**
 * "No tengo el informe: escribo mis deudas" (D100), dentro del paso "informe" de /empezar.
 *
 *   <DeudasAMano lista onChange />    una tarjeta por deuda (máximo 10): acreedor, RUT (opcional), tipo,
 *                                     capital, gastos de cobranza, desde cuándo no paga y si hay demanda.
 *   deudaVacia()                      una fila nueva
 *   problemas(lista)                  qué falta, por deuda (vacío = se puede analizar)
 *   cuerpoManual(lista, nombre)       el JSON de POST /casos/manual
 *
 * El backend vuelve a validar todo (RUT con dígito verificador, fecha no futura): lo de aquí es para
 * avisar antes de enviar.
 */
import { useId } from "react";
import { IconoCerrar, IconoMas } from "@/components/iconos";

export type TipoDeuda = "tarjeta" | "credito_consumo" | "pagare" | "otro";

export interface DeudaEscrita {
  clave: number;
  acreedor: string;
  rut: string;
  tipo: TipoDeuda;
  capital: string;
  gastos: string;
  desde: string;
  demanda: boolean;
}

const MAX_DEUDAS = 10;
const TIPOS: { id: TipoDeuda; texto: string }[] = [
  { id: "tarjeta", texto: "Tarjeta de crédito" },
  { id: "credito_consumo", texto: "Crédito de consumo" },
  { id: "pagare", texto: "Pagaré" },
  { id: "otro", texto: "Otra" },
];

let siguiente = 1;
export const deudaVacia = (): DeudaEscrita => ({ clave: siguiente++, acreedor: "", rut: "", tipo: "tarjeta", capital: "", gastos: "", desde: "", demanda: false });

const numero = (t: string) => Number(t.replace(/\D/g, "")) || 0;
const hoyIso = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Santiago" });

/** Dígito verificador del RUT (módulo 11). */
export function rutValido(rut: string): boolean {
  const limpio = rut.replace(/[.\s]/g, "").toUpperCase();
  const m = limpio.match(/^(\d{7,8})-?([\dK])$/);
  if (!m) return false;
  let suma = 0;
  let factor = 2;
  for (let i = m[1].length - 1; i >= 0; i--) {
    suma += Number(m[1][i]) * factor;
    factor = factor === 7 ? 2 : factor + 1;
  }
  const dv = 11 - (suma % 11);
  return m[2] === (dv === 11 ? "0" : dv === 10 ? "K" : String(dv));
}

export function problemas(lista: DeudaEscrita[]): string[] {
  const hoy = hoyIso();
  return lista.flatMap((d, i) => {
    const quien = d.acreedor.trim() || `la deuda ${i + 1}`;
    const p: string[] = [];
    if (d.acreedor.trim().length < 2) p.push(`Escribe a quién le debes (deuda ${i + 1}).`);
    if (numero(d.capital) <= 0) p.push(`Falta cuánto debes a ${quien}.`);
    if (!d.desde) p.push(`Falta desde cuándo no le pagas a ${quien}.`);
    else if (d.desde > hoy) p.push(`La fecha de ${quien} es futura.`);
    if (d.rut.trim() && !rutValido(d.rut)) p.push(`El RUT de ${quien} no es válido: revísalo o déjalo vacío.`);
    return p;
  });
}

export function cuerpoManual(lista: DeudaEscrita[], nombre: string) {
  return {
    nombre,
    deudas: lista.map((d) => ({
      acreedor: d.acreedor.trim(),
      rut_acreedor: d.rut.trim(),
      tipo: d.tipo,
      monto_capital_clp: numero(d.capital),
      gastos_cobranza_cobrados_clp: numero(d.gastos),
      fecha_vencimiento: d.desde,
      demanda_notificada: d.demanda,
    })),
  };
}

const CAMPO =
  "w-full rounded-[10px] bg-hover px-3.5 py-2.5 text-[15px] ring-1 ring-linea outline-none ring-inset transition-shadow duration-150 focus-visible:bg-panel focus-visible:ring-2 focus-visible:ring-acento";

function Pesos({ id, valor, onChange }: { id: string; valor: string; onChange: (v: string) => void }) {
  return (
    <div className="flex items-baseline gap-1 rounded-[10px] bg-hover px-3.5 py-2.5 ring-1 ring-linea ring-inset focus-within:bg-panel focus-within:ring-2 focus-within:ring-acento">
      <span className="text-tenue">$</span>
      <input
        id={id}
        inputMode="numeric"
        autoComplete="off"
        value={valor ? numero(valor).toLocaleString("es-CL") : ""}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 10))}
        className="w-full bg-transparent text-[15px] font-medium tabular-nums outline-none!"
      />
    </div>
  );
}

function Tarjeta({ d, n, onChange, onQuitar }: { d: DeudaEscrita; n: number; onChange: (d: DeudaEscrita) => void; onQuitar?: () => void }) {
  const base = useId();
  const set = <K extends keyof DeudaEscrita>(k: K) => (v: DeudaEscrita[K]) => onChange({ ...d, [k]: v });
  return (
    <fieldset className="grid gap-3 rounded-xl bg-panel p-5 shadow-panel">
      <div className="flex items-center justify-between">
        <legend className="font-mono text-[10.5px] tracking-[0.1em] text-suave uppercase">Deuda {n}</legend>
        {onQuitar && (
          <button
            type="button"
            onClick={onQuitar}
            aria-label={`Quitar la deuda ${n}`}
            className="grid h-8 w-8 place-items-center rounded-full text-suave transition-colors duration-150 hover:bg-hundido hover:text-texto"
          >
            <IconoCerrar className="h-4 w-4" />
          </button>
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <label htmlFor={`${base}-acreedor`} className="text-sm font-medium">
            ¿A quién le debes?
          </label>
          <input id={`${base}-acreedor`} value={d.acreedor} maxLength={80} onChange={(e) => set("acreedor")(e.target.value)} placeholder="Banco, tienda o caja" className={CAMPO} />
        </div>
        <div className="grid gap-1.5">
          <label htmlFor={`${base}-tipo`} className="text-sm font-medium">
            Tipo
          </label>
          <select id={`${base}-tipo`} value={d.tipo} onChange={(e) => set("tipo")(e.target.value as TipoDeuda)} className={CAMPO}>
            {TIPOS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.texto}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-1.5">
          <label htmlFor={`${base}-capital`} className="text-sm font-medium">
            ¿Cuánto debes? <span className="font-normal text-suave">(sin gastos ni intereses)</span>
          </label>
          <Pesos id={`${base}-capital`} valor={d.capital} onChange={set("capital")} />
        </div>
        <div className="grid gap-1.5">
          <label htmlFor={`${base}-gastos`} className="text-sm font-medium">
            Gastos de cobranza que te cobran <span className="font-normal text-suave">(si sabes)</span>
          </label>
          <Pesos id={`${base}-gastos`} valor={d.gastos} onChange={set("gastos")} />
        </div>
        <div className="grid gap-1.5">
          <label htmlFor={`${base}-desde`} className="text-sm font-medium">
            ¿Desde cuándo no pagas?
          </label>
          <input id={`${base}-desde`} type="date" value={d.desde} max={hoyIso()} onChange={(e) => set("desde")(e.target.value)} className={CAMPO} />
        </div>
        <div className="grid gap-1.5">
          <label htmlFor={`${base}-rut`} className="text-sm font-medium">
            RUT de la empresa <span className="font-normal text-suave">(opcional)</span>
          </label>
          <input id={`${base}-rut`} value={d.rut} maxLength={14} onChange={(e) => set("rut")(e.target.value)} placeholder="76.123.456-7" className={CAMPO} />
        </div>
      </div>
      <label className="flex items-center gap-2.5 text-[15px]">
        <input type="checkbox" checked={d.demanda} onChange={(e) => set("demanda")(e.target.checked)} className="h-4 w-4 accent-[var(--c-acento)]" />
        Me notificaron una demanda por esta deuda
      </label>
    </fieldset>
  );
}

export function DeudasAMano({ lista, onChange }: { lista: DeudaEscrita[]; onChange: (l: DeudaEscrita[]) => void }) {
  return (
    <div className="grid gap-3">
      {lista.map((d, i) => (
        <Tarjeta
          key={d.clave}
          d={d}
          n={i + 1}
          onChange={(nueva) => onChange(lista.map((x) => (x.clave === d.clave ? nueva : x)))}
          onQuitar={lista.length > 1 ? () => onChange(lista.filter((x) => x.clave !== d.clave)) : undefined}
        />
      ))}
      {lista.length < MAX_DEUDAS && (
        <button
          type="button"
          onClick={() => onChange([...lista, deudaVacia()])}
          className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-dashed border-tenue/40 text-[15px] font-medium text-acento transition-colors duration-150 hover:bg-hover"
        >
          <IconoMas className="h-4 w-4" />
          Agregar otra deuda
        </button>
      )}
      <p className="text-[13px] leading-relaxed text-tenue">
        El RUT de la empresa sale en la carta o el mensaje de cobranza. Sin él podemos revisar tus deudas, pero no crear cobros: Quita solo paga al RUT del acreedor.
      </p>
    </div>
  );
}
