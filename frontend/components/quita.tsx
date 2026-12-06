"use client";

// Piezas de las pantallas de la persona (etapa 1): una columna angosta, pensada para el celular.
import Link from "next/link";
import { IconoAtras } from "@/components/iconos";
import { Aviso, Boton, Esqueleto } from "@/components/ui";

export function Movil({ children, titulo, atras }: { children: React.ReactNode; titulo?: string; atras?: string }) {
  return (
    <main className="mx-auto grid w-full max-w-[480px] gap-4 px-4 pt-4 pb-16 sm:pt-8">
      {(titulo || atras) && (
        <div className="flex items-center gap-2">
          {atras && (
            <Link href={atras} aria-label="Volver" className="-ml-2 grid h-10 w-10 place-items-center rounded-full text-suave hover:bg-hundido hover:text-texto">
              <IconoAtras className="h-5 w-5" />
            </Link>
          )}
          {titulo && <h1 className="text-lg font-semibold tracking-tight">{titulo}</h1>}
        </div>
      )}
      {children}
    </main>
  );
}

export function MovilCargando({ texto }: { texto: string }) {
  return (
    <Movil>
      <span className="sr-only" role="status">
        {texto}
      </span>
      <Esqueleto className="h-8 w-40" />
      <Esqueleto className="h-56 rounded-[20px]" />
      <Esqueleto className="h-32 rounded-[20px]" />
      <p className="text-center text-sm text-tenue">{texto}</p>
    </Movil>
  );
}

export function MovilError({ mensaje }: { mensaje: string }) {
  return (
    <Movil>
      <Aviso titulo="No pudimos cargar esto" motivos={[mensaje]} />
      <Boton href="/">Volver al inicio</Boton>
    </Movil>
  );
}

/** Etiqueta pequeña con la norma citada (p. ej. "Ley 19.496 art. 37"). */
export function Norma({ norma, art }: { norma: string; art: string }) {
  return (
    <span className="num rounded-md bg-hundido px-1.5 py-0.5 text-[11px] text-suave">
      {norma} art. {art}
    </span>
  );
}
