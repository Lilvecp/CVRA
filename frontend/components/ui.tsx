"use client";

/**
 * Piezas base de Quita (spec 6.1), con el lenguaje de la portada. Tokens en app/globals.css. Regla de
 * formas: botones, chips y segmentado = píldora; tarjetas y avisos = 12 px con filete fino; campos = 10 px.
 * Titulares y cifras en Onest 500; rótulos en mono (.rotulo).
 *
 *   <Boton variante? tamano? direccion? cargando? href? externo?>
 *       variante: "principal" (azul, uno por pantalla) | "secundario" | "texto" | "peligro" | "invertido" (blanco, para paneles azules)
 *       tamano: "md" (h-11, por defecto) | "lg" (h-14, 17 px)
 *       direccion: "adelante" | "atras" → con href anima la página (nav-forward / nav-back)
 *       cargando: muestra el spinner, pone aria-busy y deshabilita
 *   <Cifra valor formato? ("clp" | "pct" | "entero") animar? className?>
 *       cuenta una sola vez al entrar en pantalla (y de un valor al siguiente si cambia); pct con coma ("57,8%")
 *   <Chip tono? (Tono | "acento") className?>   píldora micro de estado
 *   <Tarjeta as? className?>  <Aviso tono? titulo? motivos?>  <Esqueleto className?>
 *   <PantallaError mensaje accion?={{ href, texto }}>  (el mensaje pasa por mensajeHumano)
 *   TONO, AccionRedonda, Girando, Avatar, Senal, Contador, ContadorProtegido, Pagina,
 *   TituloSeccion, Progreso, CabeceraCaso, PantallaCargando: misma API de siempre.
 */
import { AnimatePresence, motion, useInView, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { IconoAlerta, IconoAtras, IconoCheck, IconoInfo } from "@/components/iconos";
import { SALIDA } from "@/components/movimiento";
import { clp, mensajeHumano, type Tono } from "@/lib/api";

// Clases completas (Tailwind no detecta clases armadas con plantillas).
export const TONO: Record<Tono, { texto: string; suave: string; punto: string; borde: string }> = {
  prescrita: { texto: "text-prescrita", suave: "bg-prescritabg text-prescrita", punto: "bg-prescrita", borde: "border-prescrita" },
  ilegal: { texto: "text-ilegal", suave: "bg-ilegalbg text-ilegal", punto: "bg-ilegal", borde: "border-ilegal" },
  alerta: { texto: "text-alerta", suave: "bg-alertabg text-alerta", punto: "bg-alerta", borde: "border-alerta" },
  neutro: { texto: "text-neutro", suave: "bg-neutrobg text-neutro", punto: "bg-neutro", borde: "border-neutro" },
  defendida: { texto: "text-defendida", suave: "bg-defendidabg text-defendida", punto: "bg-defendida", borde: "border-defendida" },
};

/* ---------- Acciones ---------- */

type Variante = "principal" | "secundario" | "texto" | "peligro" | "invertido" | "whatsapp";

const VARIANTE: Record<Variante, string> = {
  principal: "bg-acento text-acentotexto hover:bg-acentohondo",
  secundario: "bg-panel text-texto ring-1 ring-linea ring-inset hover:bg-hover",
  texto: "text-texto hover:underline !h-auto !px-0 py-1 text-left !justify-start !whitespace-normal",
  peligro: "bg-ilegalbg text-ilegal hover:bg-ilegal hover:text-white",
  invertido: "foco-claro bg-panel text-acento hover:bg-acentosuave",
  // Verde de WhatsApp con texto oscuro (el blanco sobre #25D366 no da contraste AA).
  whatsapp: "bg-[#25D366] text-[#0B1020] hover:bg-[#1FB859]",
};

const TAMANO = {
  md: "h-11 px-5 text-[15px]",
  lg: "h-14 px-7 text-[17px]",
};

export function Boton({
  variante = "principal",
  href,
  externo,
  direccion,
  tamano = "md",
  cargando = false,
  className = "",
  children,
  disabled,
  ...props
}: {
  variante?: Variante;
  href?: string;
  externo?: boolean;
  /** Con href: anima la navegación hacia adelante ("adelante") o de vuelta ("atras"). */
  direccion?: "adelante" | "atras";
  tamano?: "md" | "lg";
  /** Muestra el spinner, marca aria-busy y deshabilita el botón. */
  cargando?: boolean;
  className?: string;
  children: React.ReactNode;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const clases = `inline-flex items-center justify-center gap-2 rounded-full font-medium tracking-[-0.01em] whitespace-nowrap transition-[background-color,color,box-shadow,opacity,transform] duration-150 ease-[var(--ease-suave)] active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 aria-busy:cursor-progress ${TAMANO[tamano]} ${VARIANTE[variante]} ${className}`;
  if (href && externo)
    return (
      <a href={href} target="_blank" rel="noreferrer" className={clases}>
        {children}
      </a>
    );
  if (href)
    return (
      <Link href={href} transitionTypes={direccion ? [direccion === "adelante" ? "nav-forward" : "nav-back"] : undefined} className={clases}>
        {children}
      </Link>
    );
  return (
    <button type="button" className={clases} disabled={disabled || cargando} aria-busy={cargando || undefined} {...props}>
      {cargando && <Girando />}
      {children}
    </button>
  );
}

/** Acción redonda con etiqueta debajo. */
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
    principal ? "bg-acento text-acentotexto group-hover:bg-acentohondo" : "bg-panel text-texto shadow-panel group-hover:bg-hover"
  }`;
  const contenido = (
    <>
      <span className={circulo}>{icono}</span>
      <span className="text-[13px] font-medium">{etiqueta}</span>
    </>
  );
  const clases = "group flex w-24 flex-col items-center gap-2 rounded-xl text-center disabled:opacity-50";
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
  return <span className={`${className} inline-block flex-none animate-spin rounded-full border-2 border-current border-t-transparent`} aria-hidden="true" />;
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
      className={`grid flex-none place-items-center rounded-full font-medium ${TONO[tono].suave} ${grande ? "h-14 w-14 text-lg" : "h-10 w-10 text-sm"}`}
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

/** Píldora micro: texto del tono sobre su fondo. */
export function Chip({ tono = "neutro", children, className = "" }: { tono?: Tono | "acento"; children: React.ReactNode; className?: string }) {
  const color = tono === "acento" ? "bg-acentosuave text-acento" : TONO[tono].suave;
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${color} ${className}`}>{children}</span>;
}

type FormatoCifra = "clp" | "pct" | "entero";

function formatear(v: number, formato: FormatoCifra): string {
  if (formato === "pct") return `${v.toLocaleString("es-CL", { maximumFractionDigits: 1 })}%`;
  if (formato === "entero") return Math.round(v).toLocaleString("es-CL");
  return clp(v);
}

/** Duración del conteo (C-19): siempre bajo 1 s. */
const DURACION_CIFRA = 800;
/** Ease de salida (aprox. SALIDA [0.16, 1, 0.3, 1]): rápido al inicio, se asienta al final. */
const salidaCifra = (t: number) => 1 - (1 - t) ** 4;

/**
 * Cifra que cuenta (spec 5.3): de 0 al valor la primera vez que entra en pantalla, y del valor
 * anterior al nuevo si cambia. Escribe el texto directo en el DOM (sin setState por frame).
 * C-19: nunca queda un valor intermedio.
 *  - El conteo dura 800 ms y se calcula con el reloj real (performance.now), no por cuadros:
 *    si el navegador pausa requestAnimationFrame (pestaña en segundo plano), al volver salta al final.
 *  - Con la pestaña oculta, reduced motion o animar={false} muestra el valor final de inmediato.
 *  - Si la pestaña se oculta a mitad de conteo, escribe el final al tiro; y un temporizador de respaldo
 *    escribe el final aunque requestAnimationFrame no vuelva a correr (capturas, pestañas congeladas).
 *  - Los lectores de pantalla leen siempre el valor final (el texto que cuenta va aria-hidden).
 */
export function Cifra({ valor, formato = "clp", className = "", animar = true }: { valor: number; formato?: FormatoCifra; className?: string; animar?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const reducir = useReducedMotion();
  const enVista = useInView(ref, { once: true, amount: 0.5 });
  const mostrado = useRef<number | null>(null);
  // El texto inicial no cambia nunca desde React: después lo escribe el efecto.
  // Es "$0" / "0%" (o el final si no anima), nunca una cifra a mitad de camino.
  const [inicial] = useState(() => formatear(animar ? 0 : valor, formato));

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const final = () => {
      el.textContent = formatear(valor, formato);
      mostrado.current = valor;
    };
    const oculta = typeof document !== "undefined" && document.hidden;
    if (!animar || reducir || oculta) {
      final();
      return;
    }
    if (!enVista) return;
    const desde = mostrado.current ?? 0;
    if (desde === valor) {
      final();
      return;
    }
    // Desde aquí el valor "comprometido" es el final: si el efecto se corta, el próximo parte de él.
    mostrado.current = valor;
    const t0 = performance.now();
    let cuadro = 0;
    let terminado = false;
    const terminar = () => {
      if (terminado) return;
      terminado = true;
      cancelAnimationFrame(cuadro);
      clearTimeout(respaldo);
      document.removeEventListener("visibilitychange", alCambiarVisibilidad);
      final();
    };
    const paso = (ahora: number) => {
      if (terminado) return;
      const t = (ahora - t0) / DURACION_CIFRA;
      if (t >= 1 || document.hidden) return terminar();
      el.textContent = formatear(desde + (valor - desde) * salidaCifra(Math.max(0, t)), formato);
      cuadro = requestAnimationFrame(paso);
    };
    function alCambiarVisibilidad() {
      // Oculta o de vuelta: en ambos casos, directo al final.
      terminar();
    }
    const respaldo = setTimeout(terminar, DURACION_CIFRA + 150);
    document.addEventListener("visibilitychange", alCambiarVisibilidad);
    cuadro = requestAnimationFrame(paso);
    return () => {
      // Al desmontar o cambiar de valor: deja escrito el final de esta corrida, nunca uno intermedio.
      if (!terminado) terminar();
    };
  }, [valor, formato, animar, reducir, enVista]);

  return (
    <span className={`cifra ${className}`}>
      <span ref={ref} aria-hidden="true">
        {inicial}
      </span>
      <span className="sr-only">{formatear(valor, formato)}</span>
    </span>
  );
}

/** Monto en pesos que cuenta. Delega en Cifra. */
export function Contador({ valor, className = "" }: { valor: number; className?: string }) {
  return <Cifra valor={valor} formato="clp" className={className} />;
}

/** Plata protegida del caso, en grande. Cuando sube (cobro ilegal detectado, acuerdo mejor), muestra "+$X". */
export function ContadorProtegido({ valor, prescrito = 0 }: { valor: number; prescrito?: number }) {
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
      <div className="rotulo flex items-center gap-2 sm:justify-end">
        <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-defendida" />
        {/* Solo los cobros de más (D89): la persona ve además los gastos de cobranza que evita, por eso su cifra es mayor. */}
        Cobros de más
      </div>
      <div className="flex items-baseline gap-3 sm:justify-end">
        <AnimatePresence>
          {subio > 0 && (
            <motion.span
              key={subio}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="cifra rounded-full bg-defendidabg px-2.5 py-0.5 text-sm font-medium text-defendida"
            >
              +{clp(subio)}
            </motion.span>
          )}
        </AnimatePresence>
        <Contador valor={valor} className="mt-1.5 text-[30px] leading-none font-medium tracking-[-0.045em] text-texto sm:text-[38px]" />
      </div>
      {prescrito > 0 && <div className="mt-1 text-sm text-suave">+ <span className="cifra">{clp(prescrito)}</span> posiblemente prescrito</div>}
    </div>
  );
}

/* ---------- Estructura ---------- */

export function Pagina({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <main className={`mx-auto grid w-full max-w-[1280px] gap-8 px-4 pt-6 pb-16 sm:px-6 sm:pt-10 lg:px-10 ${className}`}>{children}</main>;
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
    <Tag className={`rounded-xl ${/\bbg-/.test(className) ? "" : "bg-panel shadow-panel"} ${className}`} {...props}>
      {children}
    </Tag>
  );
}

export function TituloSeccion({ children, accion, id }: { children: React.ReactNode; accion?: React.ReactNode; id?: string }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <h2 id={id} className="subtitulo">
        {children}
      </h2>
      {accion}
    </div>
  );
}

const PASOS = ["Diagnóstico", "Acuerdo", "Pago", "Cerrado"];

/** Avance del caso como barra de cuatro tramos (el tramo actual crece con scaleX). */
export function Progreso({ paso }: { paso: number }) {
  return (
    <div aria-label={`Avance del caso: paso ${paso + 1} de 4, ${PASOS[paso]}`} role="img" className="grid grid-cols-4 gap-1.5">
      {PASOS.map((nombre, i) => (
        <div key={nombre} className="grid gap-2">
          <div className="h-1 overflow-hidden rounded-full bg-hundido">
            {i < paso && <div className="h-full w-full rounded-full bg-defendida" />}
            {i === paso && (
              <motion.div
                className="h-full w-full origin-left rounded-full bg-acento"
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 0.45, ease: SALIDA }}
              />
            )}
          </div>
          <span className={`font-mono text-[10.5px] tracking-[0.08em] uppercase ${i === paso ? "text-acento" : i < paso ? "text-defendida" : "text-tenue"}`}>{nombre}</span>
        </div>
      ))}
    </div>
  );
}

export function CabeceraCaso({ nombre, rut, id, plata, prescrito = 0, paso, atras = "/casos" }: { nombre: string; rut: string; id: string; plata: number; prescrito?: number; paso: number; atras?: string }) {
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
        <div className="flex min-w-0 items-center gap-4">
          <Link
            href={atras}
            transitionTypes={["nav-back"]}
            aria-label="Volver"
            className="grid h-10 w-10 flex-none place-items-center rounded-full bg-panel text-texto shadow-panel transition-colors duration-150 hover:bg-hover"
          >
            <IconoAtras />
          </Link>
          <div className="min-w-0">
            <h1 className="titular truncate">{nombre}</h1>
            <p className="mt-1 text-sm text-suave">
              RUT <span className="num">{rut}</span> · <span className="num text-xs text-tenue">{id}</span>
            </p>
          </div>
        </div>
        <ContadorProtegido valor={plata} prescrito={prescrito} />
      </div>
      <Progreso paso={paso} />
    </div>
  );
}

/* ---------- Estados ---------- */

export function Aviso({ tono = "ilegal", titulo, motivos, children }: { tono?: Tono; titulo?: string; motivos?: string[]; children?: React.ReactNode }) {
  const urgente = tono === "ilegal" || tono === "alerta";
  const Icono = urgente ? IconoAlerta : tono === "defendida" ? IconoCheck : IconoInfo;
  return (
    <div role={urgente ? "alert" : "status"} className={`flex gap-3 rounded-xl px-4 py-3.5 text-sm ${TONO[tono].suave}`}>
      <Icono className="mt-px h-[18px] w-[18px] flex-none" />
      <div className="min-w-0">
        {titulo && <p className="font-medium">{titulo}</p>}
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
  return <div className={`esqueleto rounded-xl bg-hundido ${className}`} aria-hidden="true" />;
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
          <Esqueleto className="h-7 w-56" />
          <Esqueleto className="h-4 w-32" />
        </div>
      </div>
      <Esqueleto className="h-1.5" />
      <div className="grid gap-4 lg:grid-cols-[1fr_400px]">
        <Esqueleto className="h-96" />
        <Esqueleto className="h-72" />
      </div>
    </Pagina>
  );
}

/** Error de pantalla completa del estudio. El mensaje pasa por mensajeHumano: nunca muestra ids, rutas ni inglés. */
export function PantallaError({ mensaje, accion }: { mensaje: string; accion?: { href: string; texto: string } }) {
  const { titulo, motivos } = mensajeHumano(mensaje);
  const salida = accion ?? { href: "/casos", texto: "Volver a la bandeja" };
  return (
    <Pagina>
      <Tarjeta className="grid max-w-xl gap-4 p-6">
        <h1 className="titular">No pudimos cargar esto</h1>
        <Aviso titulo={titulo} motivos={motivos} />
        <div className="flex flex-wrap gap-2">
          <Boton onClick={() => location.reload()}>Reintentar</Boton>
          <Boton variante="secundario" href={salida.href} direccion="atras">
            {salida.texto}
          </Boton>
        </div>
      </Tarjeta>
    </Pagina>
  );
}
