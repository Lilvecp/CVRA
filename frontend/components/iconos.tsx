// Iconos de trazo (24x24, 1.8 px, puntas redondas, currentColor, aria-hidden), solo donde acompañan
// una acción o una sección con nombre. Uso: <IconoCheck className="h-5 w-5" /> (por defecto h-5 w-5).
// Prohibidos por marca: goma, tijera, papelera, tachado, balanza, mazo, columnas, moneda, alcancía, signo $.
type P = { className?: string };
const base = (className = "h-5 w-5") => ({
  className,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
});

export const IconoInicio = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1v-8.5Z" />
  </svg>
);
export const IconoCasos = ({ className }: P) => (
  <svg {...base(className)}>
    <rect x="3.5" y="6.5" width="17" height="13" rx="2" />
    <path d="M9 6.5V5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 5v1.5M3.5 12h17" />
  </svg>
);
export const IconoCaso = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M7 3.5h7l4 4V20a.5.5 0 0 1-.5.5h-10.5a.5.5 0 0 1-.5-.5V4a.5.5 0 0 1 .5-.5Z" />
    <path d="M14 3.5V8h4M9 12.5h6M9 16h4" />
  </svg>
);
export const IconoMas = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);
export const IconoFlecha = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);
export const IconoAtras = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M19 12H5M11 6l-6 6 6 6" />
  </svg>
);
export const IconoLista = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />
  </svg>
);
export const IconoChevron = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="m9 6 6 6-6 6" />
  </svg>
);
export const IconoCheck = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </svg>
);
export const IconoEscudo = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M12 3.5 5 6v5.5c0 4.3 3 8 7 9 4-1 7-4.7 7-9V6l-7-2.5Z" />
    <path d="m9 12 2 2 4-4" />
  </svg>
);
export const IconoExterno = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
  </svg>
);

/* ---------- Agregados para el rediseño (spec 4.5) ---------- */

export const IconoCandado = ({ className }: P) => (
  <svg {...base(className)}>
    <rect x="5" y="10.5" width="14" height="10" rx="2" />
    <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5M12 14.5v2" />
  </svg>
);
export const IconoSubir = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M12 15V4.5M7.5 9 12 4.5 16.5 9M4.5 15v3.5a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5V15" />
  </svg>
);
export const IconoDocumento = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M7 3.5h7l4 4V19a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19V5a1.5 1.5 0 0 1 1-1.5Z" />
    <path d="M14 3.5V8h4M9 12h6M9 15.5h6" />
  </svg>
);
export const IconoTelefono = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M6.5 3.5h2.6l1.4 4-2 1.3a11 11 0 0 0 6.7 6.7l1.3-2 4 1.4v2.6a2 2 0 0 1-2 2A15.5 15.5 0 0 1 4.5 5.5a2 2 0 0 1 2-2Z" />
  </svg>
);
export const IconoMicrofono = ({ className }: P) => (
  <svg {...base(className)}>
    <rect x="9" y="3.5" width="6" height="11" rx="3" />
    <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5" />
  </svg>
);
export const IconoColgar = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M3.5 14.2c4.7-4.3 12.3-4.3 17 0l-1.6 2.6-3.6-1.1-.5-2.4a9.5 9.5 0 0 0-6.6 0l-.5 2.4-3.6 1.1-1.6-2.6Z" />
  </svg>
);
export const IconoMensaje = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M5 4.5h14A1.5 1.5 0 0 1 20.5 6v9a1.5 1.5 0 0 1-1.5 1.5H10l-4.5 3.5v-3.5H5A1.5 1.5 0 0 1 3.5 15V6A1.5 1.5 0 0 1 5 4.5Z" />
    <path d="M8 9h8M8 12h5" />
  </svg>
);
/** Globo de chat con auricular, al estilo de WhatsApp (trazo, como el resto de los íconos). */
export const IconoWhatsApp = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M4.5 19.5l1.1-3.6A8 8 0 1 1 8.4 18.6L4.5 19.5Z" />
    <path d="M9.2 8.6c.2-.4.6-.4.8 0l.6 1.3c.1.2 0 .5-.2.7l-.4.4c.5 1 1.3 1.8 2.3 2.3l.4-.4c.2-.2.5-.3.7-.2l1.3.6c.4.2.4.6 0 .8-.6.6-1.5.8-2.3.4a7.5 7.5 0 0 1-3.6-3.6c-.4-.8-.2-1.7.4-2.3Z" />
  </svg>
);
export const IconoCopiar = ({ className }: P) => (
  <svg {...base(className)}>
    <rect x="8.5" y="8.5" width="11" height="11" rx="2" />
    <path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5" />
  </svg>
);
export const IconoAlerta = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M10.7 4.3 3.2 17.5a1.5 1.5 0 0 0 1.3 2.2h15a1.5 1.5 0 0 0 1.3-2.2L13.3 4.3a1.5 1.5 0 0 0-2.6 0Z" />
    <path d="M12 9.5v4M12 16.5h.01" />
  </svg>
);
export const IconoInfo = ({ className }: P) => (
  <svg {...base(className)}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 11v5M12 8h.01" />
  </svg>
);
export const IconoReloj = ({ className }: P) => (
  <svg {...base(className)}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </svg>
);
/** Flecha de señal de ruta: trazo más grueso (2.2) para leerse sobre paneles azules. */
export const IconoFlechaDerecha = ({ className }: P) => (
  <svg {...base(className)} strokeWidth={2.2}>
    <path d="M4.5 12h14M13 6l6 6-6 6" />
  </svg>
);
export const IconoCerrar = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);
export const IconoBuscar = ({ className }: P) => (
  <svg {...base(className)}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m16 16 4 4" />
  </svg>
);
