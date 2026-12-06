"use client";

/**
 * Cielo de mosaico en WebGL: toma public/portada/cielo.jpg y lo dibuja como una grilla nítida de celdas
 * (cada celda una muestra de la foto, cuantizada con dither ordenado y con una junta fina entre celdas),
 * así la imagen de baja resolución se ve intencional y nítida en cualquier pantalla.
 * Las nubes se mecen lento, titilan apenas y el mouse las ilumina y las corre un poco (paralaje).
 *
 *   <CieloMosaico tono? ("color" | "puntos" | "pizarra") celda? posicion? zoom? className? />
 *     color    la foto tal cual, en mosaico (héroe, horizonte del pie)
 *     puntos   solo las nubes, como puntos grises sobre transparente (llamado final)
 *     pizarra  monocromo gris azulado, para paneles (el agente)
 *
 * Rendimiento: un triángulo de pantalla completa, DPR acotado a 2, rAF solo cuando se ve y la pestaña
 * está visible. Sin WebGL queda la foto como fondo CSS. Con prefers-reduced-motion, un cuadro quieto.
 * Decorativo: aria-hidden.
 */

import { useEffect, useRef } from "react";
import { useReducirMovimiento } from "@/components/landing/reducir";

const VERTEX = `
attribute vec2 a_pos;
void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }
`;

const FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D u_img;
uniform vec2 u_res;      // px del canvas
uniform vec2 u_img_px;   // px de la imagen
uniform vec2 u_pos;      // object-position (0..1)
uniform float u_cell;    // lado de la celda en px del canvas
uniform float u_t;
uniform vec2 u_mouse;    // 0..1, origen arriba a la izquierda
uniform float u_mouse_on;
uniform float u_tono;    // 0 color, 1 puntos, 2 pizarra
uniform float u_zoom;    // >1 agranda la foto sobre el encuadre "cover"
uniform float u_ajuste;  // 0 cover; 1 al ancho, con las nubes en u_horiz
uniform float u_horiz;   // px del canvas donde cae el borde de arriba de las nubes (ajuste al ancho)

// Ajuste al ancho: dónde empiezan las nubes en la foto (fracción del alto) y la franja de nubes que se
// repite en espejo bajo la foto, para cubrir secciones más altas que la imagen.
const float LINEA_NUBES = 0.6;
const float FRANJA = 0.38;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }

vec2 cover(vec2 p) {
  if (u_ajuste > 0.5) {
    // La foto al ancho; arriba el cielo se extiende (clamp) y abajo la franja de nubes va en espejo.
    float a = u_res.x / u_img_px.x * u_zoom;
    vec2 tam = u_img_px * a;
    vec2 uv = (p - vec2((u_res.x - tam.x) * u_pos.x, u_horiz - LINEA_NUBES * tam.y)) / tam;
    if (uv.y > 1.0) uv.y = 1.0 - (FRANJA - abs(mod(uv.y - 1.0, 2.0 * FRANJA) - FRANJA));
    return uv;
  }
  float s = max(u_res.x / u_img_px.x, u_res.y / u_img_px.y) * u_zoom;
  vec2 size = u_img_px * s;
  vec2 off = (u_res - size) * u_pos;
  return (p - off) / size;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y);
  vec2 celda = floor(p / u_cell);
  vec2 f = fract(p / u_cell);
  vec2 c = (celda + 0.5) * u_cell;

  // Paralaje: lo de abajo (las nubes) se mueve más que el cielo. Vaivén lento + mouse.
  float hondo = clamp(c.y / u_res.y, 0.0, 1.0);
  vec2 m = (u_mouse - 0.5) * u_mouse_on;
  vec2 corre = vec2(sin(u_t * 0.045) * 0.014 * u_res.x + m.x * 0.02 * u_res.x, m.y * 0.012 * u_res.y) * hondo;
  vec2 uv = clamp(cover(c + corre), vec2(0.001), vec2(0.999));
  vec3 col = texture2D(u_img, uv).rgb;

  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  float nube = smoothstep(0.015, 0.16, col.r - col.b) * smoothstep(0.42, 0.72, lum);

  // Dither ordenado por celda, solo en la luz (el color se conserva): el cielo queda liso con pocos
  // escalones y las nubes en pocos tonos, como un tejido.
  float niveles = mix(30.0, 11.0, nube);
  float lq = floor(lum * niveles + (bayer4(celda) - 0.5) * 0.9 + 0.5) / niveles;
  col *= lq / max(lum, 0.001);

  // Las nubes titilan apenas (cada celda a su ritmo) y el mouse las ilumina.
  float tit = hash(celda + floor(u_t * 1.2 + hash(celda) * 3.0));
  col += (tit - 0.5) * 0.035 * nube;
  vec2 dm = (c - u_mouse * u_res) / u_res.y;
  float luz = exp(-dot(dm, dm) * 14.0) * u_mouse_on;
  col += luz * (0.04 + 0.08 * nube);

  // Junta entre celdas en las nubes (grilla) y líneas de barrido finas en el cielo.
  float junta = 0.24;
  vec2 g = step(vec2(junta * 0.5), f) * step(f, vec2(1.0 - junta * 0.5));
  float dentro = g.x * g.y;
  float fila = step(0.16, f.y);

  if (u_tono < 0.5) {
    // Cielo corrido hacia el azul Quita (acero); las nubes conservan su crema para contrastar.
    vec3 sombra = vec3(0.39, 0.5, 0.66);
    vec3 azulado = mix(col, col * vec3(0.82, 0.95, 1.2) + vec3(0.0, 0.0, 0.015), 1.0 - smoothstep(0.1, 0.6, nube));
    vec3 cielo = azulado * mix(0.955, 1.0, fila);
    vec3 nubes = mix(mix(azulado, sombra, 0.34), azulado, dentro);
    gl_FragColor = vec4(mix(cielo, nubes, smoothstep(0.12, 0.55, nube)), 1.0);
  } else if (u_tono < 1.5) {
    // Puntos: solo nubes, grises, sobre transparente; el tamaño del punto sigue al brillo.
    float lado = 0.25 + 0.6 * nube;
    vec2 q = abs(f - 0.5);
    float punto = step(max(q.x, q.y), lado * 0.5);
    float a = punto * smoothstep(0.08, 0.5, nube) * (0.35 + 0.5 * lum) + luz * 0.15 * punto;
    vec3 gris = vec3(0.47, 0.56, 0.8); // gris azulado, pariente del azul Quita
    gl_FragColor = vec4(gris * a, a);
  } else {
    // Pizarra: monocromo azul pizarra, con las nubes más claras.
    float v = floor((lum + (bayer4(celda) - 0.5) * 0.08) * 9.0 + 0.5) / 9.0;
    vec3 base = mix(vec3(0.33, 0.43, 0.66), vec3(0.85, 0.89, 0.97), smoothstep(0.35, 0.85, v));
    base += luz * 0.06;
    gl_FragColor = vec4(base * mix(0.9, 1.0, dentro), 1.0);
  }
}
`;

const TONO = { color: 0, puntos: 1, pizarra: 2 } as const;

function compilar(gl: WebGLRenderingContext, tipo: number, src: string) {
  const s = gl.createShader(tipo)!;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    console.warn("mosaico:", gl.getShaderInfoLog(s));
    return null;
  }
  return s;
}

export function CieloMosaico({
  tono = "color",
  celda = 4,
  posicion = [0.5, 1],
  src = "/portada/cielo.jpg",
  zoom = 1,
  zoomMovil,
  horizonte,
  className = "",
}: {
  tono?: keyof typeof TONO;
  /** Lado de la celda en px CSS. */
  celda?: number;
  /** object-position de la foto: [x, y] de 0 a 1. */
  posicion?: [number, number];
  src?: string;
  /** Agranda la foto sobre el encuadre "cover" (con `posicion` eliges qué parte queda a la vista). */
  zoom?: number;
  /** Zoom bajo 640 px de ancho (por defecto, el mismo). */
  zoomMovil?: number;
  /**
   * px CSS (desde arriba del lienzo) donde empiezan las nubes. Con esto la foto se
   * ajusta al ancho en vez de "cover": se ve la franja de nubes entera de lado a lado (como en wafer.ai),
   * el cielo sigue hacia arriba y las nubes se repiten en espejo hacia abajo. Bajo 640 px usa `zoomMovil`.
   */
  horizonte?: number;
  className?: string;
}) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const reducir = useReducirMovimiento();
  const [px, py] = posicion;
  // El horizonte cambia con el layout: va por ref para no reiniciar WebGL; `aplicar` lo sube al shader.
  const horiz = useRef(horizonte);
  const aplicar = useRef<(() => void) | null>(null);
  useEffect(() => {
    horiz.current = horizonte;
    aplicar.current?.();
  }, [horizonte]);

  useEffect(() => {
    const canvas = lienzo.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl", { antialias: false, premultipliedAlpha: true, alpha: tono === "puntos" });
    if (!gl) {
      canvas.dataset.sinWebgl = "1";
      return;
    }
    const vs = compilar(gl, gl.VERTEX_SHADER, VERTEX);
    const fs = compilar(gl, gl.FRAGMENT_SHADER, FRAGMENT);
    if (!vs || !fs) return;
    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "a_pos");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const u = (n: string) => gl.getUniformLocation(prog, n);
    const U = {
      res: u("u_res"),
      img: u("u_img_px"),
      pos: u("u_pos"),
      cell: u("u_cell"),
      t: u("u_t"),
      mouse: u("u_mouse"),
      on: u("u_mouse_on"),
      tono: u("u_tono"),
      zoom: u("u_zoom"),
      ajuste: u("u_ajuste"),
      horiz: u("u_horiz"),
    };
    gl.uniform1i(u("u_img"), 0);
    gl.uniform2f(U.pos, px, py);
    gl.uniform1f(U.tono, TONO[tono]);

    let listo = false;
    let vivo = true;
    let visible = false;
    let cuadro = 0;
    let dpr = 1;
    const raton = { x: 0.5, y: 0.5, on: 0, ox: 0.5, oy: 0.5, oon: 0 };
    const inicio = performance.now();

    const tex = gl.createTexture();
    const img = new Image();
    img.decoding = "async";
    img.src = src;
    img.onload = () => {
      if (!vivo || gl.isContextLost()) return;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.uniform2f(U.img, img.naturalWidth, img.naturalHeight);
      listo = true;
      canvas.dataset.listo = "1";
      dibujar(performance.now());
    };

    function medir() {
      if (!vivo) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas!.clientWidth;
      const h = canvas!.clientHeight;
      canvas!.width = Math.max(1, Math.round(w * dpr));
      canvas!.height = Math.max(1, Math.round(h * dpr));
      gl!.viewport(0, 0, canvas!.width, canvas!.height);
      gl!.uniform2f(U.res, canvas!.width, canvas!.height);
      gl!.uniform1f(U.zoom, w < 640 ? (zoomMovil ?? zoom) : zoom);
      subirHorizonte();
      // Celda entera en px del dispositivo: juntas parejas, sin moiré.
      gl!.uniform1f(U.cell, Math.max(2, Math.round(celda * dpr)));
      if (listo) dibujar(performance.now());
    }

    function subirHorizonte() {
      const h = horiz.current;
      const alAncho = h != null;
      gl!.uniform1f(U.ajuste, alAncho ? 1 : 0);
      gl!.uniform1f(U.horiz, alAncho ? h * dpr : 0);
    }
    aplicar.current = () => {
      if (!vivo) return;
      subirHorizonte();
      if (listo) dibujar(performance.now());
    };

    function dibujar(ahora: number) {
      if (!listo) return;
      // El mouse llega suavizado (sin saltos).
      raton.ox += (raton.x - raton.ox) * 0.08;
      raton.oy += (raton.y - raton.oy) * 0.08;
      raton.oon += (raton.on - raton.oon) * 0.06;
      gl!.uniform1f(U.t, reducir ? 0 : (ahora - inicio) / 1000);
      gl!.uniform2f(U.mouse, raton.ox, raton.oy);
      gl!.uniform1f(U.on, reducir ? 0 : raton.oon);
      gl!.drawArrays(gl!.TRIANGLES, 0, 3);
    }

    function bucle(ahora: number) {
      cuadro = requestAnimationFrame(bucle);
      if (!visible || document.hidden) return;
      dibujar(ahora);
    }

    const padre = canvas.parentElement!;
    const mover = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      raton.x = (e.clientX - r.left) / r.width;
      raton.y = (e.clientY - r.top) / r.height;
      raton.on = 1;
    };
    const salir = () => (raton.on = 0);
    padre.addEventListener("pointermove", mover);
    padre.addEventListener("pointerleave", salir);

    const ro = new ResizeObserver(medir);
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting), { rootMargin: "80px" });
    io.observe(canvas);
    medir();
    if (!reducir) cuadro = requestAnimationFrame(bucle);

    return () => {
      vivo = false;
      aplicar.current = null;
      img.onload = null;
      cancelAnimationFrame(cuadro);
      ro.disconnect();
      io.disconnect();
      padre.removeEventListener("pointermove", mover);
      padre.removeEventListener("pointerleave", salir);
      gl.deleteTexture(tex);
      gl.deleteProgram(prog);
      gl.deleteBuffer(buf);
    };
  }, [tono, celda, px, py, src, zoom, zoomMovil, reducir]);

  return (
    <canvas
      ref={lienzo}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 h-full w-full ${tono === "puntos" ? "" : "bg-cover data-[listo]:bg-none"} ${className}`}
      style={tono === "puntos" ? undefined : { backgroundImage: `url(${src})`, backgroundPosition: `${px * 100}% ${py * 100}%` }}
    />
  );
}
