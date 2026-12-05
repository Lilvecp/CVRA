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

/* ---------- Marca y navegación ---------- */

export function Logo() {
  return (
    <svg viewBox="0 0 32 32" className="h-7 w-7 flex-none" aria-hidden="true">
      <path d="M16 2 4 6.5v8.2c0 7.3 5 13.3 12 15.3 7-2 12-8 12-15.3V6.5L16 2Z" fill="currentColor" />
      <path d="m10.5 16.2 3.8 3.8L21.8 12" fill="none" stroke="var(--c-defendida)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const PASOS = ["Diagnóstico", "Acuerdo", "Pago", "Cerrado"];

function Pasos({ paso }: { paso: number }) {
  return (
    <>
      <ol className="hidden items-center gap-2 text-sm md:flex" aria-label="Avance del caso">
        {PASOS.map((nombre, i) => (
          <li key={nombre} aria-current={i === paso ? "step" : undefined} className="flex items-center gap-2">
            {i > 0 && <span className={`h-px w-6 ${i <= paso ? "bg-texto" : "bg-linea"}`} aria-hidden="true" />}
            <span
              className={`grid h-6 w-6 place-items-center rounded-full text-xs font-semibold transition-colors duration-200 ${
                i < paso ? "bg-defendida text-white" : i === paso ? "bg-acento text-acentotexto" : "bg-hundido text-suave"
              }`}
              aria-hidden="true"
            >
              {i < paso ? "✓" : i + 1}
            </span>
            <span className={i === paso ? "font-semibold" : "text-suave"}>
              {nombre}
              {i < paso && <span className="sr-only"> (listo)</span>}
            </span>
          </li>
        ))}
      </ol>
      <p className="text-sm md:hidden">
        <span className="text-suave">
          Paso {paso + 1} de {PASOS.length} ·{" "}
        </span>
        <span className="font-semibold">{PASOS[paso]}</span>
      </p>
    </>
  );
}

export function Encabezado({ paso = -1 }: { paso?: number }) {
  return (
    <header className="sticky top-0 z-20 border-b border-linea bg-fondo/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2 rounded-lg" aria-label="Defensor, ir a la bandeja">
          <Logo />
          <span className="text-[17px] font-semibold tracking-tight">Defensor</span>
        </Link>
        {paso >= 0 ? <Pasos paso={paso} /> : <span className="text-sm text-suave">Estudio demo</span>}
      </div>
    </header>
  );
}

/* ---------- Acciones ---------- */

type Variante = "principal" | "secundario" | "texto" | "peligro";

const VARIANTE: Record<Variante, string> = {
  principal: "bg-acento text-acentotexto hover:bg-[#1c2b57]",
  secundario: "bg-panel text-texto ring-1 ring-inset ring-linea hover:ring-texto",
  texto: "text-texto underline-offset-4 hover:underline !h-auto !px-0 py-1 text-left !whitespace-normal",
  peligro: "text-ilegal ring-1 ring-inset ring-ilegal/30 hover:bg-ilegalbg",
};

export function Boton({
  variante = "principal",
  href,
  externo,
  className = "",
  children,
  ...props
}: {
  variante?: Variante;
  href?: string;
  externo?: boolean;
  className?: string;
  children: React.ReactNode;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const clases = `inline-flex h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold whitespace-nowrap transition-[background-color,box-shadow,opacity] duration-150 active:opacity-80 disabled:pointer-events-none disabled:opacity-50 ${VARIANTE[variante]} ${className}`;
  if (href && externo)
    return (
      <a href={href} target="_blank" rel="noreferrer" className={clases}>
        {children}
      </a>
    );
  if (href)
    return (
      <Link href={href} className={clases}>
        {children}
      </Link>
    );
  return (
    <button type="button" className={clases} {...props}>
      {children}
    </button>
  );
}

export function Girando() {
  return <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />;
}

/* ---------- Datos ---------- */

export function Chip({ tono, children }: { tono: Tono; children: React.ReactNode }) {
  return <span className={`inline-flex h-6 items-center rounded-full px-2.5 text-xs font-semibold whitespace-nowrap ${TONO[tono].suave}`}>{children}</span>;
}

export function Estado({ tono, children }: { tono: Tono; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm">
      <span className={`h-2 w-2 flex-none rounded-full ${TONO[tono].punto}`} aria-hidden="true" />
      {children}
    </span>
  );
}

export function Contador({ valor, className = "" }: { valor: number; className?: string }) {
  const [mostrado, setMostrado] = useState(0);
  const anterior = useRef(0);
  useEffect(() => {
    const desde = anterior.current;
    anterior.current = valor;
    const ms = matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : 900;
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
  return (
    <span className={`cifra ${className}`}>
      <span aria-hidden="true">{clp(mostrado)}</span>
      <span className="sr-only">{clp(valor)}</span>
    </span>
  );
}

/* ---------- Estructura ---------- */

export function Pagina({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <main className={`mx-auto grid max-w-6xl gap-10 px-4 pt-8 pb-20 sm:px-6 sm:pt-10 ${className}`}>{children}</main>;
}

export function Superficie({
  children,
  className = "",
  as: Tag = "section",
}: {
  children: React.ReactNode;
  className?: string;
  as?: "section" | "div" | "article";
}) {
  return <Tag className={`rounded-3xl p-5 sm:p-6 ${/\bbg-/.test(className) ? "" : "bg-panel"} ${className}`}>{children}</Tag>;
}

export function CabeceraCaso({ nombre, rut, id, plata }: { nombre: string; rut: string; id: string; plata: number }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
      <div className="min-w-0">
        <Link href="/" className="inline-flex items-center gap-1 rounded text-sm text-suave hover:text-texto">
          <span aria-hidden="true">←</span> Bandeja
        </Link>
        <h1 className="titulo mt-2 text-3xl sm:text-4xl">{nombre}</h1>
        <p className="mt-1 text-sm text-suave">
          RUT <span className="num">{rut}</span> · caso <span className="num">{id}</span>
        </p>
      </div>
      <div className="sm:text-right">
        <div className="text-sm text-suave">Plata defendida</div>
        <Contador valor={plata} className="text-3xl font-semibold text-defendida sm:text-4xl" />
      </div>
    </div>
  );
}

/* ---------- Estados ---------- */

export function Aviso({
  tono = "ilegal",
  titulo,
  motivos,
  children,
}: {
  tono?: Tono;
  titulo?: string;
  motivos?: string[];
  children?: React.ReactNode;
}) {
  const urgente = tono === "ilegal" || tono === "alerta";
  return (
    <div role={urgente ? "alert" : "status"} className={`rounded-2xl px-4 py-3 text-sm ${TONO[tono].suave}`}>
      {titulo && <p className="font-semibold">{titulo}</p>}
      {motivos && motivos.length > 0 && (
        <ul className="mt-1 grid gap-0.5">
          {motivos.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      )}
      {children}
    </div>
  );
}

export function Esqueleto({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-2xl bg-hundido ${className}`} />;
}

export function PantallaCargando({ paso = -1, texto = "Cargando…" }: { paso?: number; texto?: string }) {
  return (
    <>
      <Encabezado paso={paso} />
      <Pagina>
        <span className="sr-only" role="status">
          {texto}
        </span>
        <div className="grid gap-3">
          <Esqueleto className="h-4 w-24" />
          <Esqueleto className="h-10 w-72" />
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <Esqueleto className="h-48" />
          <Esqueleto className="h-48" />
          <Esqueleto className="h-48" />
        </div>
      </Pagina>
    </>
  );
}

export function PantallaError({ paso = -1, mensaje }: { paso?: number; mensaje: string }) {
  return (
    <>
      <Encabezado paso={paso} />
      <Pagina>
        <div className="grid max-w-xl gap-4">
          <h1 className="titulo text-3xl">No pudimos cargar esto</h1>
          <Aviso titulo={mensaje}>
            {/(503|fetch|API)/i.test(mensaje) && (
              <p className="mt-1">
                Revisa que la API esté corriendo (<span className="num">make api</span>) y vuelve a intentar.
              </p>
            )}
          </Aviso>
          <div className="flex gap-2">
            <Boton onClick={() => location.reload()}>Reintentar</Boton>
            <Boton variante="secundario" href="/">
              Ir a la bandeja
            </Boton>
          </div>
        </div>
      </Pagina>
    </>
  );
}
