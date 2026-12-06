"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Copia al portapapeles. Si el navegador no deja (permiso, contexto inseguro), usa una selección temporal. */
async function alPortapapeles(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = texto;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    area.remove();
    return ok;
  }
}

/**
 * Estado de "copiar": `copiado` dura 1,6 s (spec 5.3) y `fallo` queda hasta el próximo intento.
 * `copiar(texto, quien?)` devuelve si se pudo; `quien` distingue qué botón pidió la copia.
 */
export function useCopiar(duracion = 1600) {
  const [copiado, setCopiado] = useState<string | null>(null);
  const [fallo, setFallo] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const copiar = useCallback(
    async (texto: string, quien = "copiar") => {
      const ok = await alPortapapeles(texto);
      setFallo(!ok);
      if (timer.current) clearTimeout(timer.current);
      setCopiado(ok ? quien : null);
      if (ok) timer.current = setTimeout(() => setCopiado(null), duracion);
      return ok;
    },
    [duracion],
  );

  return { copiado, fallo, copiar };
}
