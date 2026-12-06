"use client";

/**
 * Campo de puntos (matriz de puntos, como la credencial de Hack Infra Futuro). Un canvas que llena
 * a su padre y dibuja una grilla de cuadraditos cuyo tamaño sale de una función:
 *   modo "nubes"   nubes de ruido que se mueven lento; más densas abajo. El mouse las "aparta".
 *   modo "banda"   una franja ondulada a lo ancho (el llamado final).
 *   modo "texto"   el texto que se le pase, hecho de puntos, con un brillo que lo recorre.
 *   modo "imagen"  una imagen con transparencia (el logo, en el pie) hecha de puntos, con el mismo brillo;
 *                  lo azul de la imagen sale en `colorAcento` y el resto en `color`.
 * Solo anima cuando está en pantalla (IntersectionObserver), a ~30 fps; con reduced motion dibuja un cuadro.
 * Es decorativo: aria-hidden.
 */

import { useEffect, useRef } from "react";
import { useReducirMovimiento } from "@/components/landing/reducir";

type Modo = "nubes" | "banda" | "texto" | "imagen";

/* Ruido de valor 2D (rápido, sin dependencias). */
function hash(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function ruido(x: number, y: number) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi);
  const b = hash(xi + 1, yi);
  const c = hash(xi, yi + 1);
  const d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x: number, y: number) {
  return ruido(x, y) * 0.55 + ruido(x * 2.1, y * 2.1) * 0.3 + ruido(x * 4.3, y * 4.3) * 0.15;
}
const recorte = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

export function CampoPuntos({
  modo,
  color = "255,255,255",
  paso = 7,
  texto,
  src,
  colorAcento,
  alfa = 1,
  className = "",
}: {
  modo: Modo;
  /** "r,g,b" */
  color?: string;
  /** Distancia entre puntos, en px. */
  paso?: number;
  texto?: string;
  /** Modo "imagen": la imagen (PNG con transparencia) que dibujan los puntos. */
  src?: string;
  /** Modo "imagen": "r,g,b" para los puntos donde la imagen es azul (por defecto, `color`). */
  colorAcento?: string;
  alfa?: number;
  className?: string;
}) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const reducir = useReducirMovimiento();

  useEffect(() => {
    const canvas = lienzo.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const padre = canvas.parentElement!;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let w = 0;
    let h = 0;
    let mascara: Uint8ClampedArray | null = null;
    let imagen: HTMLImageElement | null = null;
    let vivo = true;
    let raton = { x: -9999, y: -9999 };
    let visible = false;
    let cuadro = 0;
    let ultimo = 0;
    const inicio = performance.now();

    function medir() {
      w = padre.clientWidth;
      h = padre.clientHeight;
      canvas!.width = Math.round(w * dpr);
      canvas!.height = Math.round(h * dpr);
      canvas!.style.width = `${w}px`;
      canvas!.style.height = `${h}px`;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (modo === "texto" && texto) {
        // El texto se dibuja una vez en un canvas aparte; cada punto lee su opacidad.
        const off = document.createElement("canvas");
        off.width = Math.max(1, Math.round(w));
        off.height = Math.max(1, Math.round(h));
        const o = off.getContext("2d")!;
        // next/font le pone un nombre propio a la familia: se lee de la variable CSS.
        const familia = getComputedStyle(document.documentElement).getPropertyValue("--f-cuerpo").trim() || "system-ui";
        let tam = h * 0.92;
        o.font = `500 ${tam}px ${familia}, system-ui, sans-serif`;
        const ancho = o.measureText(texto).width;
        if (ancho > w * 0.96) tam *= (w * 0.96) / ancho;
        o.font = `500 ${tam}px ${familia}, system-ui, sans-serif`;
        o.textAlign = "center";
        o.textBaseline = "alphabetic";
        o.fillStyle = "#fff";
        o.fillText(texto, w / 2, h * 0.74);
        mascara = o.getImageData(0, 0, off.width, off.height).data;
      }
      if (modo === "imagen" && imagen?.complete && imagen.naturalWidth) {
        // La imagen, centrada y contenida, se dibuja una vez en un canvas aparte (como el texto).
        const off = document.createElement("canvas");
        off.width = Math.max(1, Math.round(w));
        off.height = Math.max(1, Math.round(h));
        const o = off.getContext("2d")!;
        const k = Math.min((w * 0.94) / imagen.naturalWidth, (h * 0.9) / imagen.naturalHeight);
        const iw = imagen.naturalWidth * k;
        const ih = imagen.naturalHeight * k;
        o.drawImage(imagen, (w - iw) / 2, (h - ih) / 2, iw, ih);
        mascara = o.getImageData(0, 0, off.width, off.height).data;
      }
      dibujar(performance.now());
    }

    function valor(x: number, y: number, t: number) {
      if (modo === "nubes") {
        const n = fbm(x * 0.0042 + t * 0.018, y * 0.0065 - t * 0.006);
        const abajo = recorte((y / h - 0.18) / 0.82); // más nube abajo, cielo despejado arriba
        let v = recorte((n - 0.62 + abajo * 0.32) * 2.6);
        const dx = x - raton.x;
        const dy = y - raton.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 22000) v *= 0.25 + 0.75 * (d2 / 22000); // el mouse abre un claro
        return v;
      }
      if (modo === "banda") {
        const centro = h * 0.55 + Math.sin(x * 0.006 + t * 0.5) * h * 0.12 + Math.sin(x * 0.013 - t * 0.3) * h * 0.06;
        const dist = Math.abs(y - centro) / (h * 0.32);
        const n = fbm(x * 0.01 + t * 0.05, y * 0.02);
        return recorte((1 - dist) * 1.2 - 0.25 + (n - 0.5) * 0.6);
      }
      // texto / imagen
      if (!mascara) return 0;
      const i = (Math.round(y) * Math.round(w) + Math.round(x)) * 4 + 3;
      const m = (mascara[i] ?? 0) / 255;
      if (m < 0.1) return 0;
      const brillo = Math.exp(-(((x / w - ((t * 0.08) % 1.6) + 0.3) * 6) ** 2)); // barrido de luz
      return recorte(m * (0.55 + 0.45 * brillo + (fbm(x * 0.03, y * 0.03 + t * 0.2) - 0.5) * 0.4));
    }

    /** Modo "imagen": ¿el píxel de la imagen bajo el punto es azul? */
    function esAzul(x: number, y: number) {
      if (!mascara) return false;
      const i = (Math.round(y) * Math.round(w) + Math.round(x)) * 4;
      const [r, g, b] = [mascara[i] ?? 0, mascara[i + 1] ?? 0, mascara[i + 2] ?? 0];
      return b > r + 60 && b > g + 30;
    }

    function dibujar(ahora: number) {
      const t = (ahora - inicio) / 1000;
      ctx!.clearRect(0, 0, w, h);
      const lado = paso * 0.78;
      // Dos pasadas en modo imagen: primero lo gris, después lo azul (un solo fillStyle por pasada).
      const pasadas = modo === "imagen" && colorAcento ? [false, true] : [null];
      for (const azul of pasadas) {
        ctx!.fillStyle = `rgba(${azul ? colorAcento : color},${alfa})`;
        for (let y = paso / 2; y < h; y += paso) {
          for (let x = paso / 2; x < w; x += paso) {
            if (azul !== null && esAzul(x, y) !== azul) continue;
            const v = valor(x, y, t);
            if (v < 0.06) continue;
            const s = lado * (0.25 + 0.75 * v);
            ctx!.globalAlpha = 0.25 + 0.75 * v;
            ctx!.fillRect(x - s / 2, y - s / 2, s, s);
          }
        }
      }
      ctx!.globalAlpha = 1;
    }

    function bucle(ahora: number) {
      cuadro = requestAnimationFrame(bucle);
      if (!visible || ahora - ultimo < 33) return;
      ultimo = ahora;
      dibujar(ahora);
    }

    const ro = new ResizeObserver(medir);
    ro.observe(padre);
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting), { rootMargin: "100px" });
    io.observe(canvas);
    const mover = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      raton = { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const salir = () => (raton = { x: -9999, y: -9999 });
    if (modo === "nubes") {
      padre.addEventListener("pointermove", mover);
      padre.addEventListener("pointerleave", salir);
    }
    if (modo === "imagen" && src) {
      imagen = new Image();
      imagen.decoding = "async";
      imagen.onload = () => vivo && medir();
      imagen.src = src;
    }
    medir();
    // La fuente puede llegar después del primer cuadro: se vuelve a medir cuando esté.
    document.fonts?.ready.then(medir).catch(() => {});
    if (!reducir) cuadro = requestAnimationFrame(bucle);

    return () => {
      vivo = false;
      if (imagen) imagen.onload = null;
      cancelAnimationFrame(cuadro);
      ro.disconnect();
      io.disconnect();
      padre.removeEventListener("pointermove", mover);
      padre.removeEventListener("pointerleave", salir);
    };
  }, [modo, color, paso, texto, src, colorAcento, alfa, reducir]);

  return <canvas ref={lienzo} aria-hidden="true" className={`pointer-events-none absolute inset-0 ${className}`} />;
}
