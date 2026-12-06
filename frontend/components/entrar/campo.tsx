"use client";

/**
 * Campo del login con el lenguaje de las placas de la portada: caja blanca con filete fino, la etiqueta
 * chica arriba y el valor debajo. Con foco el filete se pone azul (y la etiqueta también); con error, rojo
 * y el mensaje debajo con su ícono (no depende solo del color). El filete es un ring por fuera de la caja: así
 * ni el input ni el relleno de autocompletar de Chrome lo tapan (antes se veía la caja partida en dos).
 *
 *   <Campo id etiqueta tipo? valor onCambio error? icono? accion? autoComplete? inputMode? placeholder? />
 */
import { forwardRef } from "react";
import { IconoAlerta } from "@/components/iconos";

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
  placeholder?: string;
};

export const Campo = forwardRef<HTMLInputElement, Props>(function Campo(
  { id, etiqueta, tipo = "text", valor, onCambio, error, icono, accion, autoComplete, inputMode, placeholder },
  ref,
) {
  const idError = `${id}-error`;
  return (
    <div>
      <div
        className={`group relative rounded-[10px] bg-white transition-[box-shadow] duration-150 ease-[var(--ease-suave)] ${
          error ? "ring-[1.5px] ring-ilegal focus-within:ring-2" : "ring-1 ring-[#d5d9e2] hover:ring-[#b3b9c7] focus-within:ring-2 focus-within:ring-acento hover:focus-within:ring-acento"
        }`}
      >
        <label
          htmlFor={id}
          className={`block px-4 pt-3 text-[12.5px] leading-none transition-colors duration-150 ${
            error ? "font-medium text-ilegal" : "text-suave group-focus-within:text-acento"
          }`}
        >
          {etiqueta}
        </label>
        <input
          ref={ref}
          id={id}
          name={id}
          type={tipo}
          value={valor}
          onChange={(e) => onCambio(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          inputMode={inputMode}
          spellCheck={false}
          autoCapitalize="none"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? idError : undefined}
          className="block h-9 w-full rounded-b-[10px] bg-transparent pr-14 pb-1 pl-4 text-[16px] tracking-[-0.01em] text-texto caret-acento outline-none! placeholder:text-tenue/55 autofill:shadow-[inset_0_0_0_1000px_#fff]"
        />
        <span
          className={`absolute inset-y-0 right-1.5 flex items-center transition-colors duration-150 ${error ? "text-ilegal" : "text-tenue group-focus-within:text-acento"}`}
        >
          {accion ?? <span className="grid h-11 w-11 place-items-center">{icono}</span>}
        </span>
      </div>
      {error && (
        <p id={idError} className="mt-2 flex items-center gap-1.5 pl-1 text-[13px] font-medium text-ilegal">
          <IconoAlerta className="h-4 w-4 flex-none" />
          {error}
        </p>
      )}
    </div>
  );
});
