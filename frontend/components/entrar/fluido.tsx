"use client";

/**
 * Fluido de mármol en WebGL (sin dependencias): ruido fbm con domain warping, en la paleta de
 * marca (azul #0148F6 dominante, celeste y un rosa lavanda). Lento, reacciona un poco al mouse.
 *
 *   <Fluido rol="persona" | "estudio" className? />
 *
 * Rendimiento: resolución interna reducida (DPR acotado a 1,5 y ×0,7), un solo triángulo de
 * pantalla completa, rAF solo cuando el canvas se ve y la pestaña está visible.
 * Sin WebGL: queda el degradado CSS de abajo. Con prefers-reduced-motion: un frame quieto.
 */
import { useEffect, useRef } from "react";
import type { Rol } from "@/lib/sesion";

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
uniform vec2 u_res;
uniform float u_t;
uniform vec2 u_mouse;
uniform float u_rol;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

const mat2 ROT = mat2(0.8, 0.6, -0.6, 0.8);

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = ROT * p * 2.02 + 0.13;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_res;
  vec2 p = (gl_FragCoord.xy - 0.5 * u_res) / u_res.y * 1.05;

  // El mouse tuerce el fluido en un remolino suave alrededor del puntero.
  vec2 m = (u_mouse - 0.5) * vec2(u_res.x / u_res.y, 1.0) * 1.05;
  vec2 d = p - m;
  float giro = exp(-dot(d, d) * 2.2);
  p += 0.22 * giro * vec2(-d.y, d.x);

  float t = u_t;
  vec2 q = vec2(fbm(p + 0.05 * t), fbm(p + vec2(5.2, 1.3) - 0.04 * t));
  vec2 r = vec2(fbm(p + 2.4 * q + vec2(1.7, 9.2) + 0.08 * t), fbm(p + 2.4 * q + vec2(8.3, 2.8) + 0.06 * t));
  float f = fbm(p + 2.2 * r);

  vec3 TINTA = mix(vec3(0.020, 0.090, 0.420), vec3(0.016, 0.045, 0.200), u_rol);
  vec3 AZUL = vec3(0.004, 0.282, 0.965);
  vec3 CELESTE = vec3(0.560, 0.780, 1.000);
  vec3 ROSA = vec3(0.965, 0.735, 0.870);
  vec3 LAVANDA = vec3(0.780, 0.730, 1.000);

  float k = smoothstep(0.30, 0.60, f);
  vec3 col = mix(TINTA, AZUL, k);
  col = mix(col, CELESTE, smoothstep(0.46, 0.70, q.y) * smoothstep(0.35, 0.65, f) * 0.85);
  col = mix(col, mix(ROSA, LAVANDA, uv.y * 0.8), smoothstep(0.50, 0.72, r.x) * smoothstep(0.40, 0.70, f) * mix(0.92, 0.42, u_rol));
  // Pliegues claros y vetas de mármol que siguen el flujo.
  float pliegue = smoothstep(0.60, 0.78, f + 0.25 * (q.x - 0.5));
  col = mix(col, vec3(0.94, 0.95, 1.0), pliegue * 0.55);
  float vena = pow(1.0 - abs(sin(f * 7.0 + r.x * 4.0)), 12.0);
  col = mix(col, vec3(0.97, 0.96, 1.0), vena * 0.28 * k);
  // Sombras profundas en los valles.
  col *= mix(0.72, 1.0, smoothstep(0.18, 0.42, f));

  // Viñeta y un tramado mínimo contra el banding.
  col *= mix(0.82, 1.0, smoothstep(1.25, 0.25, length(uv - vec2(0.55, 0.45))));
  col += (hash(gl_FragCoord.xy + fract(t)) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}
`;

function compilar(gl: WebGLRenderingContext, tipo: number, fuente: string) {
  const s = gl.createShader(tipo);
  if (!s) return null;
  gl.shaderSource(s, fuente);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    console.warn("[fluido] shader:", gl.getShaderInfoLog(s));
    gl.deleteShader(s);
    return null;
  }
  return s;
}

export function Fluido({ rol, className = "" }: { rol: Rol; className?: string }) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const rolObjetivo = useRef(rol === "estudio" ? 1 : 0);
  const redibujar = useRef<() => void>(() => {});

  useEffect(() => {
    rolObjetivo.current = rol === "estudio" ? 1 : 0;
    redibujar.current();
  }, [rol]);

  useEffect(() => {
    const canvas = lienzo.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl", { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "low-power", preserveDrawingBuffer: false });
    if (!gl) {
      console.warn("[fluido] sin WebGL");
      return; // queda el degradado CSS
    }

    const vs = compilar(gl, gl.VERTEX_SHADER, VERTEX);
    const fs = compilar(gl, gl.FRAGMENT_SHADER, FRAGMENT);
    const prog = gl.createProgram();
    if (!vs || !fs || !prog) {
      console.warn("[fluido] sin shaders");
      return;
    }
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.warn("[fluido] programa:", gl.getProgramInfoLog(prog));
      return;
    }
    gl.useProgram(prog);

    // Un triángulo que cubre toda la pantalla.
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(prog, "a_pos");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const uRes = gl.getUniformLocation(prog, "u_res");
    const uT = gl.getUniformLocation(prog, "u_t");
    const uMouse = gl.getUniformLocation(prog, "u_mouse");
    const uRol = gl.getUniformLocation(prog, "u_rol");

    const quieto = window.matchMedia("(prefers-reduced-motion: reduce)");
    const mouse = { x: 0.62, y: 0.42, tx: 0.62, ty: 0.42 };
    let rolActual = rolObjetivo.current;
    let raf = 0;
    let visible = true;
    let ultimo = performance.now();
    let tiempo = 18; // arranca en un punto con buena forma
    let mostrado = false;

    const ajustar = () => {
      const escala = Math.min(window.devicePixelRatio || 1, 1.5) * 0.7;
      const w = Math.max(1, Math.round(canvas.clientWidth * escala));
      const h = Math.max(1, Math.round(canvas.clientHeight * escala));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
    };

    const dibujar = () => {
      ajustar();
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uT, tiempo);
      gl.uniform2f(uMouse, mouse.x, mouse.y);
      gl.uniform1f(uRol, rolActual);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!mostrado) {
        mostrado = true;
        canvas.dataset.listo = "1";
      }
    };

    const cuadro = (ahora: number) => {
      const dt = Math.min((ahora - ultimo) / 1000, 0.05);
      ultimo = ahora;
      tiempo += dt * 0.55;
      const k = 1 - Math.exp(-dt * 2.5); // suavizado independiente del framerate
      mouse.x += (mouse.tx - mouse.x) * k;
      mouse.y += (mouse.ty - mouse.y) * k;
      rolActual += (rolObjetivo.current - rolActual) * (1 - Math.exp(-dt * 3));
      dibujar();
      raf = requestAnimationFrame(cuadro);
    };

    const arrancar = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      if (quieto.matches) {
        rolActual = rolObjetivo.current;
        dibujar();
        return;
      }
      if (!visible || document.hidden) return;
      ultimo = performance.now();
      raf = requestAnimationFrame(cuadro);
    };
    redibujar.current = () => {
      if (quieto.matches) {
        rolActual = rolObjetivo.current;
        dibujar();
      }
    };

    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      arrancar();
    });
    io.observe(canvas);
    const ro = new ResizeObserver(() => {
      if (!raf) dibujar();
    });
    ro.observe(canvas);
    const alCambiarVisibilidad = () => arrancar();
    document.addEventListener("visibilitychange", alCambiarVisibilidad);
    quieto.addEventListener("change", arrancar);

    // El puntero se escucha en el panel (el canvas queda debajo del contenido).
    const zona = canvas.parentElement ?? canvas;
    const mover = (e: PointerEvent) => {
      const r = zona.getBoundingClientRect();
      mouse.tx = (e.clientX - r.left) / r.width;
      mouse.ty = 1 - (e.clientY - r.top) / r.height;
    };
    const soltar = () => {
      mouse.tx = 0.62;
      mouse.ty = 0.42;
    };
    zona.addEventListener("pointermove", mover);
    zona.addEventListener("pointerleave", soltar);

    const perdido = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(raf);
      raf = 0;
    };
    canvas.addEventListener("webglcontextlost", perdido);

    dibujar(); // primer frame de inmediato, aunque la pestaña aún no esté visible
    arrancar();

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", alCambiarVisibilidad);
      quieto.removeEventListener("change", arrancar);
      zona.removeEventListener("pointermove", mover);
      zona.removeEventListener("pointerleave", soltar);
      canvas.removeEventListener("webglcontextlost", perdido);
      redibujar.current = () => {};
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, []);

  return (
    <div className={`absolute inset-0 overflow-hidden ${className}`} aria-hidden="true">
      {/* Respaldo sin WebGL (y lo que se ve el primer instante). */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(60% 50% at 78% 18%, rgb(246 188 222 / 0.85), transparent 70%), radial-gradient(55% 45% at 20% 78%, rgb(143 199 255 / 0.8), transparent 70%), radial-gradient(70% 60% at 30% 25%, rgb(1 72 246) 0%, rgb(1 72 246 / 0) 75%), linear-gradient(160deg, #0b2a9e 0%, #0148f6 45%, #0a1a6b 100%)",
        }}
      />
      <canvas
        ref={lienzo}
        className="absolute inset-0 h-full w-full opacity-0 transition-opacity duration-700 ease-[var(--ease-salida)] data-[listo]:opacity-100"
      />
    </div>
  );
}
