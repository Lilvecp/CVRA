"use client";

// Atajo de pago de la demo (D81): con MODO_DEMO=1 el backend confirma un pago o activa una suscripción
// sin pasar por Payku (es simulado), también con el sandbox real de Payku, y lo deja marcado como confirmado en demo.
// Sin MODO_DEMO la ruta responde 404: el botón desaparece y la persona sigue por Payku.
// C-12: parte plegado, porque el camino principal es el QR real del sandbox; se abre con un clic si no hay
// tiempo en la mesa.
import { useState } from "react";
import { Boton } from "@/components/ui";
import { api, ErrorApi, mensajeHumano } from "@/lib/api";

export function AtajoDemo({ ruta, texto, onListo }: { ruta: string; texto: string; onListo: () => unknown }) {
  const [oculto, setOculto] = useState(false);
  const [abierto, setAbierto] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (oculto) return null;

  async function simular() {
    setOcupado(true);
    setError(null);
    try {
      await api(ruta, { method: "POST" });
      await onListo();
    } catch (e) {
      if (e instanceof ErrorApi && e.status === 404) setOculto(true);
      else setError(mensajeHumano(e, "pago").motivos.join(" "));
    } finally {
      setOcupado(false);
    }
  }

  if (!abierto)
    return (
      <button type="button" onClick={() => setAbierto(true)} className="w-fit max-w-full rounded-full text-left text-[13px] font-medium text-suave underline decoration-tenue/50 underline-offset-4 hover:text-texto">
        ¿Sin tiempo para la tarjeta de prueba? Usar el atajo de la demo
      </button>
    );

  return (
    <div className="grid min-w-0 justify-items-start gap-2.5 rounded-lg border border-dashed border-alerta/45 px-4 py-3">
      <p className="flex items-start gap-2 text-[12.5px] leading-snug font-medium text-alerta">
        <span className="mt-[5px] h-1.5 w-1.5 flex-none rounded-full bg-alerta" aria-hidden="true" />
        Solo en la demo: es simulado, no pasa por Payku ni mueve plata
      </p>
      <Boton variante="secundario" cargando={ocupado} onClick={simular}>
        {texto}
      </Boton>
      {error && <p className="text-sm text-ilegal">{error}</p>}
    </div>
  );
}
