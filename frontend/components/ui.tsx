"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { IconoAtras } from "@/components/iconos";
import { clp, type Tono } from "@/lib/api";

// Clases completas (Tailwind no detecta clases armadas con plantillas).
export const TONO: Record<Tono, { texto: string; suave: string; punto: string; borde: string }> = {
  prescrita: { texto: "text-prescrita", suave: "bg-prescritabg text-prescrita", punto: "bg-prescrita", borde: "border-prescrita" },
  ilegal: { texto: "text-ilegal", suave: "bg-ilegalbg text-ilegal", punto: "bg-ilegal", borde: "border-ilegal" },
  alerta: { texto: "text-alerta", suave: "bg-alertabg text-alerta", punto: "bg-alerta", borde: "border-alerta" },
  neutro: { texto: "text-neutro", suave: "bg-neutrobg text-neutro", punto: "bg-neutro", borde: "border-neutro" },
  defendida: { texto: "text-defendida", suave: "bg-defendidabg text-defendida", punto: "bg-defendida", borde: "border-defendida" },
};

/* ---------- Acciones ---------- */

type Variante = "principal" | "secundario" | "texto" | "peligro";

const VARIANTE: Record<Variante, string> = {
  principal: "bg-acento text-acentotexto hover:bg-[#2f49e0]",
  secundario: "bg-hundido text-texto hover:bg-[#e0e2e6]",
  texto: "text-texto hover:underline underline-offset-4 !h-auto !px-0 py-1 text-left !justify-start !whitespace-normal",
  peligro: "bg-ilegalbg text-ilegal hover:bg-[#f8dcda]",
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
  const clases = `inline-flex h-11 items-center justify-center gap-2 rounded-full px-5 text-[15px] font-medium whitespace-nowrap transition-[background-color,opacity,transform] duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 ${VARIANTE[variante]} ${className}`;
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

/** Acción redonda con etiqueta debajo (las de la pantalla de inicio de Revolut). */
export function AccionRedonda({
  icono,
  etiqueta,
  href,
  onClick,
  principal,
  disabled,
}: {
  icono: React.ReactNode;
  etiqueta: string;
  href?: string;
  onClick?: () => void;
  principal?: boolean;
  disabled?: boolean;
}) {
  const circulo = `grid h-12 w-12 place-items-center rounded-full transition-[background-color,transform] duration-150 group-active:scale-95 ${
    principal ? "bg-acento text-acentotexto group-hover:bg-[#2f49e0]" : "bg-panel text-texto group-hover:bg-hover"
  }`;
  const contenido = (
    <>
      <span className={circulo}>{icono}</span>
      <span className="text-[13px] font-medium">{etiqueta}</span>
    </>
  );
  const clases = "group flex w-24 flex-col items-center gap-2 rounded-2xl text-center disabled:opacity-50";
  return href ? (
    <Link href={href} className={clases}>
      {contenido}
    </Link>
  ) : (
    <button type="button" onClick={onClick} disabled={disabled} className={clases}>
      {contenido}
    </button>
  );
}

export function Girando({ className = "h-4 w-4" }: { className?: string }) {
  return <span className={`${className} animate-spin rounded-full border-2 border-current border-t-transparent`} aria-hidden="true" />;
}

/* ---------- Datos ---------- */

export function Avatar({ texto, tono = "neutro", grande }: { texto: string; tono?: Tono; grande?: boolean }) {
  const iniciales = texto
    .replace(/\(.*?\)/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();
  return (
    <span
      className={`grid flex-none place-items-center rounded-full font-semibold ${TONO[tono].suave} ${grande ? "h-14 w-14 text-lg" : "h-10 w-10 text-sm"}`}
      aria-hidden="true"
    >
      {iniciales}
    </span>
  );
}

/** Señal de estado: punto y texto en el color del estado, sin relleno. */
export function Senal({ tono, children }: { tono: Tono; children: React.ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-sm font-medium whitespace-nowrap ${TONO[tono].texto}`}>
      <span className={`h-1.5 w-1.5 flex-none rounded-full ${TONO[tono].punto}`} aria-hidden="true" />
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

/** Plata protegida del caso, en grande. Cuando sube (cobro ilegal detectado, acuerdo mejor), muestra "+$X". */
export function ContadorProtegido({ valor }: { valor: number }) {
  const anterior = useRef<number | null>(null);
  const [subio, setSubio] = useState(0);
  useEffect(() => {
    const antes = anterior.current;
    anterior.current = valor;
    if (antes !== null && valor > antes) {
      setSubio(valor - antes);
      const t = setTimeout(() => setSubio(0), 2600);
      return () => clearTimeout(t);
    }
  }, [valor]);
  return (
    <div className="sm:text-right" aria-live="polite">
      <div className="text-sm text-suave">Plata protegida</div>
      <div className="flex items-baseline gap-3 sm:justify-end">
        <AnimatePresence>
          {subio > 0 && (
            <motion.span
              key={subio}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="cifra rounded-full bg-defendidabg px-2.5 py-0.5 text-sm font-semibold text-defendida"
            >
              +{clp(subio)}
            </motion.span>
          )}
        </AnimatePresence>
        <Contador valor={valor} className="text-[34px] leading-none font-semibold tracking-tight text-defendida sm:text-[44px]" />
      </div>
    </div>
  );
}

/* ---------- Estructura ---------- */

export function Pagina({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <main className={`mx-auto grid max-w-[1280px] gap-8 px-4 pt-6 pb-16 sm:px-8 sm:pt-10 ${className}`}>{children}</main>;
}

export function Tarjeta({
  children,
  className = "",
  as: Tag = "section",
  ...props
}: {
  children: React.ReactNode;
  className?: string;
  as?: "section" | "div" | "article" | "aside";
} & React.HTMLAttributes<HTMLElement>) {
  return (
    <Tag className={`rounded-[20px] ${/\bbg-/.test(className) ? "" : "bg-panel"} ${className}`} {...props}>
      {children}
    </Tag>
  );
}

export function TituloSeccion({ children, accion, id }: { children: React.ReactNode; accion?: React.ReactNode; id?: string }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <h2 id={id} className="text-lg font-semibold tracking-tight">
        {children}
      </h2>
      {accion}
    </div>
  );
}

const PASOS = ["Diagnóstico", "Acuerdo", "Pago", "Cerrado"];

/** Avance del caso como barra de cuatro tramos. */
export function Progreso({ paso }: { paso: number }) {
  return (
    <div aria-label={`Avance del caso: paso ${paso + 1} de 4, ${PASOS[paso]}`} role="img" className="grid grid-cols-4 gap-1.5">
      {PASOS.map((nombre, i) => (
        <div key={nombre} className="grid gap-2">
          <div className="h-1 overflow-hidden rounded-full bg-hundido">
            {i < paso && <div className="h-full w-full rounded-full bg-defendida" />}
            {i === paso && (
              <motion.div className="h-full rounded-full bg-texto" initial={{ width: "0%" }} animate={{ width: "100%" }} transition={{ duration: 0.45, ease: [0.2, 0.8, 0.2, 1] }} />
            )}
          </div>
          <span className={`text-xs sm:text-[13px] ${i === paso ? "font-semibold text-texto" : i < paso ? "text-defendida" : "text-tenue"}`}>{nombre}</span>
        </div>
      ))}
    </div>
  );
}

export function CabeceraCaso({ nombre, rut, id, plata, paso, atras = "/casos" }: { nombre: string; rut: string; id: string; plata: number; paso: number; atras?: string }) {
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
        <div className="flex min-w-0 items-center gap-4">
          <Link href={atras} aria-label="Volver" className="grid h-10 w-10 flex-none place-items-center rounded-full bg-panel text-texto transition-colors duration-150 hover:bg-hover">
            <IconoAtras />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-semibold tracking-tight sm:text-[28px]">{nombre}</h1>
            <p className="text-sm text-suave">
              RUT <span className="num">{rut}</span> · <span className="num">{id}</span>
            </p>
          </div>
        </div>
        <ContadorProtegido valor={plata} />
      </div>
      <Progreso paso={paso} />
    </div>
  );
}

/* ---------- Estados ---------- */

export function Aviso({ tono = "ilegal", titulo, motivos, children }: { tono?: Tono; titulo?: string; motivos?: string[]; children?: React.ReactNode }) {
  const urgente = tono === "ilegal" || tono === "alerta";
  return (
    <div role={urgente ? "alert" : "status"} className={`flex gap-3 rounded-2xl px-4 py-3.5 text-sm ${TONO[tono].suave}`}>
      <span className={`mt-1.5 h-2 w-2 flex-none rounded-full ${TONO[tono].punto}`} aria-hidden="true" />
      <div className="min-w-0">
        {titulo && <p className="font-semibold">{titulo}</p>}
        {motivos && motivos.length > 0 && (
          <ul className="mt-0.5 grid gap-0.5">
            {motivos.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        )}
        {children}
      </div>
    </div>
  );
}

export function Esqueleto({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-2xl bg-hundido ${className}`} />;
}

export function PantallaCargando({ texto = "Cargando…" }: { texto?: string }) {
  return (
    <Pagina>
      <span className="sr-only" role="status">
        {texto}
      </span>
      <div className="flex items-center gap-4">
        <Esqueleto className="h-10 w-10 rounded-full" />
        <div className="grid gap-2">
          <Esqueleto className="h-6 w-56" />
          <Esqueleto className="h-4 w-32" />
        </div>
      </div>
      <Esqueleto className="h-1.5" />
      <div className="grid gap-4 lg:grid-cols-[1fr_400px]">
        <Esqueleto className="h-96 rounded-[20px]" />
        <Esqueleto className="h-72 rounded-[20px]" />
      </div>
    </Pagina>
  );
}

export function PantallaError({ mensaje }: { mensaje: string }) {
  return (
    <Pagina>
      <Tarjeta className="grid max-w-xl gap-4 p-6">
        <h1 className="text-2xl font-semibold tracking-tight">No pudimos cargar esto</h1>
        <Aviso titulo={mensaje}>
          {/(503|fetch|API)/i.test(mensaje) && (
            <p className="mt-0.5">
              Revisa que la API esté corriendo (<span className="num">make api</span>) y vuelve a intentar.
            </p>
          )}
        </Aviso>
        <div className="flex gap-2">
          <Boton onClick={() => location.reload()}>Reintentar</Boton>
          <Boton variante="secundario" href="/casos">
            Ir a casos
          </Boton>
        </div>
      </Tarjeta>
    </Pagina>
  );
}
