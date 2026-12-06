// Íconos propios del login, con el mismo trazo que components/iconos.tsx (24x24, 1.8, round,
// currentColor, aria-hidden). Viven aquí para no tocar foundation; se pueden mover allá después.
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

export const IconoSobre = ({ className }: P) => (
  <svg {...base(className)}>
    <rect x="3.5" y="5.5" width="17" height="13" rx="2.5" />
    <path d="m4.5 7.5 7.5 5.5 7.5-5.5" />
  </svg>
);

export const IconoOjo = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M2.8 12c1.9-3.9 5.3-6.2 9.2-6.2s7.3 2.3 9.2 6.2c-1.9 3.9-5.3 6.2-9.2 6.2S4.7 15.9 2.8 12Z" />
    <circle cx="12" cy="12" r="2.8" />
  </svg>
);

export const IconoOjoCerrado = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M9.9 6.1A9.6 9.6 0 0 1 12 5.8c3.9 0 7.3 2.3 9.2 6.2a12 12 0 0 1-2.4 3.3M6.4 7.6A11.7 11.7 0 0 0 2.8 12c1.9 3.9 5.3 6.2 9.2 6.2 1.6 0 3.1-.4 4.4-1.1" />
    <path d="M9.9 10a2.8 2.8 0 0 0 4 4M4 4l16 16" />
  </svg>
);
