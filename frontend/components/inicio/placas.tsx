"use client";

/**
 * Placas de números (portada y /empezar). Dos campos de monto con etiqueta arriba, "$" en tenue y
 * formato es-CL mientras se escribe. Vacías por defecto (valor null). Lenguaje de la portada: campo
 * blanco de 10 px con filete fino, cifra en Onest 500 apretada, foco con filete azul de 2 px.
 *
 *   <PlacasNumeros ingreso cuotas onIngreso onCuotas error? idBase refIngreso? sobreAzul? apiladas? />
 *   EJEMPLO_NUMEROS   900.000 / 520.000 (el ejemplo simulado de la demo)
 *   frasePct(nivel)   la línea que acompaña al % del semáforo
 */
import { type Ref, useImperativeHandle, useLayoutEffect, useRef } from "react";
import { IconoAlerta } from "@/components/iconos";

export const EJEMPLO_NUMEROS = { ingreso: 900_000, cuotas: 520_000 } as const;

const MAX_DIGITOS = 10;

export function frasePct(nivel: "verde" | "amarillo" | "rojo" | null | undefined): string {
  if (nivel === "rojo") return "Más de la mitad de tu sueldo";
  if (nivel === "amarillo") return "Entre 30% y 50% de tu sueldo";
  if (nivel === "verde") return "Menos de 30% de tu sueldo";
  return "Escribe tus números";
}

function aNumero(texto: string): number | null {
  const digitos = texto.replace(/\D/g, "").slice(0, MAX_DIGITOS);
  return digitos ? Number(digitos) : null;
}

function PlacaMonto({
  id,
  etiqueta,
  valor,
  onCambio,
  error,
  refInput,
  sobreAzul,
}: {
  id: string;
  etiqueta: string;
  valor: number | null;
  onCambio: (n: number | null) => void;
  error?: string | null;
  refInput?: Ref<HTMLInputElement>;
  sobreAzul?: boolean;
}) {
  const idError = `${id}-error`;
  const propio = useRef<HTMLInputElement | null>(null);
  // Dígitos a la izquierda del cursor antes de reformatear: los puntos de miles cambian el largo del
  // texto y, sin esto, el cursor salta al final al corregir un dígito del medio.
  const digitosAntes = useRef<number | null>(null);
  // El ref de afuera (la portada enfoca el primer campo) apunta al mismo input.
  useImperativeHandle(refInput, () => propio.current as HTMLInputElement, []);
  useLayoutEffect(() => {
    const el = propio.current;
    const n = digitosAntes.current;
    digitosAntes.current = null;
    if (!el || n == null || document.activeElement !== el) return;
    let pos = 0;
    for (let vistos = 0; pos < el.value.length && vistos < n; pos++) if (/\d/.test(el.value[pos])) vistos++;
    el.setSelectionRange(pos, pos);
  });
  return (
    <div
      className={`grid content-start gap-1 rounded-[10px] bg-panel px-4 pt-3 pb-3.5 transition-shadow duration-150 ${
        error ? "shadow-[inset_0_0_0_2px_var(--c-ilegal)]" : `focus-within:shadow-[inset_0_0_0_2px_var(--c-acento)] ${sobreAzul ? "" : "shadow-panel"}`
      }`}
    >
      <label htmlFor={id} className="text-[13px] text-suave">
        {etiqueta}
      </label>
      <div className="flex items-baseline gap-1.5">
        <span className="text-[20px] font-normal text-tenue" aria-hidden="true">
          $
        </span>
        <input
          ref={propio}
          id={id}
          name={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          enterKeyHint="next"
          value={valor == null ? "" : valor.toLocaleString("es-CL")}
          onChange={(e) => {
            const t = e.target;
            digitosAntes.current = t.value.slice(0, t.selectionStart ?? t.value.length).replace(/\D/g, "").length;
            onCambio(aNumero(t.value));
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? idError : undefined}
          className="cifra w-full min-w-0 bg-transparent text-[26px] leading-[1.15] font-medium tracking-[-0.035em]! text-texto outline-none placeholder:text-tenue/60 focus-visible:outline-none"
          placeholder="0"
        />
      </div>
      {error && (
        <p id={idError} className="flex items-center gap-1.5 text-sm font-medium text-ilegal">
          <IconoAlerta className="h-4 w-4 flex-none" />
          {error}
        </p>
      )}
    </div>
  );
}

export function PlacasNumeros({
  ingreso,
  cuotas,
  onIngreso,
  onCuotas,
  error,
  idBase,
  refIngreso,
  sobreAzul = false,
  apiladas = false,
  className = "",
}: {
  ingreso: number | null;
  cuotas: number | null;
  onIngreso: (n: number | null) => void;
  onCuotas: (n: number | null) => void;
  error?: string | null;
  idBase: string;
  refIngreso?: Ref<HTMLInputElement>;
  sobreAzul?: boolean;
  /** Una columna siempre (columnas angostas, como el lateral del semáforo). */
  apiladas?: boolean;
  className?: string;
}) {
  return (
    <div className={`grid gap-3 ${apiladas ? "" : "sm:grid-cols-2"} ${className}`}>
      <PlacaMonto id={`${idBase}-ingreso`} etiqueta="Ganas al mes" valor={ingreso} onCambio={onIngreso} error={error} refInput={refIngreso} sobreAzul={sobreAzul} />
      <PlacaMonto id={`${idBase}-cuotas`} etiqueta="Pagas en cuotas al mes" valor={cuotas} onCambio={onCuotas} sobreAzul={sobreAzul} />
    </div>
  );
}
