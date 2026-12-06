"use client";

/**
 * Campo con borde y etiqueta flotante sobre el borde (estilo outlined). En reposo la etiqueta
 * vive dentro del campo; con foco o con texto sube al borde. Activo: borde y etiqueta en azul.
 * La etiqueta se mueve con translate y scale (nada de top ni font-size animados).
 *
 *   <Campo id etiqueta tipo? valor onCambio error? icono? accion? autoComplete? />
 */
import { forwardRef } from "react";

type Props = {
  id: string;
  etiqueta: string;
  tipo?: "email" | "password" | "text";
  valor: string;
  onCambio: (v: string) => void;
  error?: string | null;
  /** Ícono decorativo a la derecha (si no hay acción). */
  icono?: React.ReactNode;
  /** Botón a la derecha (mostrar u ocultar la contraseña). */
  accion?: React.ReactNode;
  autoComplete?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
};

export const Campo = forwardRef<HTMLInputElement, Props>(function Campo(
  { id, etiqueta, tipo = "text", valor, onCambio, error, icono, accion, autoComplete, inputMode },
  ref,
) {
  const idError = `${id}-error`;
  return (
    <div>
      <div className="relative">
        <input
          ref={ref}
          id={id}
          name={id}
          type={tipo}
          value={valor}
          onChange={(e) => onCambio(e.target.value)}
          placeholder=" "
          autoComplete={autoComplete}
          inputMode={inputMode}
          spellCheck={false}
          autoCapitalize="none"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? idError : undefined}
          className="peer block h-14 w-full rounded-[14px] border border-[#8f96aa] bg-panel pr-12 pl-4 text-[16px] text-texto caret-acento outline-none focus-visible:outline-none transition-[border-color,box-shadow] duration-150 ease-[var(--ease-suave)] autofill:shadow-[inset_0_0_0_1000px_#fff] hover:border-suave focus:border-acento focus:shadow-[inset_0_0_0_1px_var(--c-acento)] aria-invalid:border-ilegal aria-invalid:focus:shadow-[inset_0_0_0_1px_var(--c-ilegal)]"
        />
        <label
          htmlFor={id}
          className="pointer-events-none absolute top-7 left-3 origin-left -translate-y-[calc(50%_+_28px)] scale-[0.8] bg-panel px-1.5 text-[16px] leading-none font-medium text-suave transition-[translate,scale,color] duration-200 ease-[var(--ease-salida)] peer-placeholder-shown:-translate-y-1/2 peer-placeholder-shown:scale-100 peer-placeholder-shown:font-normal peer-placeholder-shown:text-tenue peer-focus:-translate-y-[calc(50%_+_28px)] peer-focus:scale-[0.8] peer-focus:font-medium peer-focus:text-acento peer-aria-invalid:text-ilegal"
        >
          {etiqueta}
        </label>
        <span className="absolute inset-y-0 right-1.5 flex items-center text-tenue transition-colors duration-150 peer-focus:text-acento">
          {accion ?? <span className="grid h-11 w-11 place-items-center">{icono}</span>}
        </span>
      </div>
      {error && (
        <p id={idError} className="mt-1.5 pl-4 text-[13px] font-medium text-ilegal">
          {error}
        </p>
      )}
    </div>
  );
});
