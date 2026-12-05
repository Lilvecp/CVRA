"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { clp, type Tono } from "@/lib/api";

// Clases completas (Tailwind no detecta clases armadas con plantillas).
export const TONO: Record<Tono, { texto: string; suave: string; punto: string; borde: string }> = {
  prescrita: { texto: "text-prescrita", suave: "bg-prescritabg text-prescrita", punto: "bg-prescrita", borde: "border-prescrita" },
  ilegal: { texto: "text-ilegal", suave: "bg-ilegalbg text-ilegal", punto: "bg-ilegal", borde: "border-ilegal" },
  alerta: { texto: "text-alerta", suave: "bg-alertabg text-alerta", punto: "bg-alerta", borde: "border-alerta" },
  neutro: { texto: "text-neutro", suave: "bg-neutrobg text-neutro", punto: "bg-neutro", borde: "border-neutro" },
  defendida: { texto: "text-defendida", suave: "bg-defendidabg text-defendida", punto: "bg-defendida", borde: "border-defendida" },
};

export function Logo() {
  return (
    <svg viewBox="0 0 32 32" className="h-8 w-8 flex-none" aria-hidden="true">
      <path d="M16 2 4 6.5v8.2c0 7.3 5 13.3 12 15.3 7-2 12-8 12-15.3V6.5L16 2Z" fill="currentColor" />
      <path d="m10.5 16.2 3.8 3.8L21.8 12" fill="none" stroke="var(--c-defendida)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const PASOS = ["Diagnóstico", "Acuerdo", "Pago", "Cerrado"];

export function Encabezado({ paso = -1 }: { paso?: number }) {
  return (
    <header className="sticky top-0 z-20 border-b border-linea bg-cabeza text-cabezatexto">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <Logo />
          <div className="leading-tight">
            <div className="titulo text-lg">Defensor</div>
            <div className="text-[11px] opacity-70">La ley, de tu lado</div>
          </div>
        </Link>
        {paso >= 0 && (
          <nav className="hidden items-center gap-1 text-sm md:flex" aria-label="Pasos del caso">
            {PASOS.map((nombre, i) => (
              <span
                key={nombre}
                aria-current={i === paso ? "step" : undefined}
                className={`flex items-center gap-1.5 rounded-marca px-3 py-1.5 font-semibold ${
                  i === paso ? "bg-acento text-acentotexto" : i < paso ? "opacity-90" : "opacity-55"
                }`}
              >
                <span className="num text-xs">{i < paso ? "✓" : i + 1}</span>
                {nombre}
              </span>
            ))}
          </nav>
        )}
        <div className="flex items-center gap-3 text-sm">
          <div className="hidden text-right sm:block">
            <div className="font-semibold">Estudio demo</div>
            <div className="text-xs opacity-70">Vista del abogado</div>
          </div>
          <div className="grid h-9 w-9 place-items-center rounded-full bg-acento text-sm font-bold text-acentotexto">AB</div>
        </div>
      </div>
    </header>
  );
}

export function Contador({ valor, className = "" }: { valor: number; className?: string }) {
  const [mostrado, setMostrado] = useState(0);
  const anterior = useRef(0);
  useEffect(() => {
    const desde = anterior.current;
    anterior.current = valor;
    const ms = matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : 1400;
    const t0 = performance.now();
    let id = 0;
    const paso = (t: number) => {
      const p = Math.min(1, (t - t0) / ms);
      setMostrado(desde + (valor - desde) * (1 - Math.pow(1 - p, 3)));
      if (p < 1) id = requestAnimationFrame(paso);
    };
    id = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(id);
  }, [valor]);
  return <span className={`num ${className}`}>{clp(mostrado)}</span>;
}

export function FranjaCaso({ id, nombre, rut, plata }: { id: string; nombre: string; rut: string; plata: number }) {
  return (
    <div className="border-b border-linea bg-panel">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
        <div className="min-w-0">
          <Link href="/" className="text-xs font-medium text-suave hover:underline">
            ← Bandeja del estudio
          </Link>
          <h1 className="titulo text-2xl">Caso {nombre}</h1>
          <div className="text-xs text-suave">
            <span className="num">{id}</span> · RUT <span className="num">{rut}</span> · Poder simple ante notario
          </div>
        </div>
        <div className="rounded-marca bg-defendidabg px-4 py-2 text-right text-defendida">
          <div className="text-[11px] font-bold uppercase tracking-wider">Plata defendida</div>
          <Contador valor={plata} className="text-3xl font-bold" />
        </div>
      </div>
    </div>
  );
}

export function Aviso({ tono = "ilegal", children }: { tono?: Tono; children: React.ReactNode }) {
  return <div className={`rounded-marca border ${TONO[tono].borde} ${TONO[tono].suave} px-4 py-3 text-sm`}>{children}</div>;
}

export function Cargando({ texto = "Cargando…" }: { texto?: string }) {
  return (
    <div className="flex items-center gap-3 p-8 text-sm text-suave">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-linea border-t-acento" />
      {texto}
    </div>
  );
}
