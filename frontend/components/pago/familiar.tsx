"use client";

/**
 * "Pídele ayuda a un familiar" (C-8): la persona comparte por WhatsApp el link de pago de Payku de su
 * cuota. El familiar paga directo al acreedor del informe (la guardia R08 sigue aplicando: el link
 * ya está creado para ese RUT), nunca a la persona ni a un cobrador.
 *
 *   <PideAyuda url acreedor rut montoClp />
 */
import { useState } from "react";
import { IconoCheck, IconoExterno } from "@/components/iconos";
import { Boton } from "@/components/ui";
import { clp } from "@/lib/api";

export function PideAyuda({ url, acreedor, rut, montoClp }: { url: string; acreedor: string; rut: string | null; montoClp: number }) {
  const [copiado, setCopiado] = useState(false);
  const mensaje =
    `Hola, ¿me puedes ayudar con la cuota de mi deuda con ${acreedor}? Son ${clp(montoClp)}. ` +
    `El link es de Payku y el pago va directo a ${acreedor}${rut ? ` (RUT ${rut})` : ""}, no a mí: ${url}`;
  const whatsapp = `https://wa.me/?text=${encodeURIComponent(mensaje)}`;

  async function copiar() {
    try {
      await navigator.clipboard.writeText(url);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2400);
    } catch {
      setCopiado(false);
    }
  }

  return (
    <section aria-labelledby="titulo-familiar" className="grid gap-3 rounded-2xl bg-fondo p-5 ring-1 ring-linea ring-inset">
      <div className="grid gap-1">
        <h2 id="titulo-familiar" className="text-[15px] font-semibold">
          ¿Te ayuda un familiar?
        </h2>
        <p className="max-w-[56ch] text-sm text-suave">
          Mándale este link de pago. Paga {clp(montoClp)} directo a {acreedor}: la plata no pasa por ti ni por un cobrador.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Boton href={whatsapp} externo variante="secundario">
          Mandar por WhatsApp
          <IconoExterno className="h-4 w-4" />
        </Boton>
        <Boton variante="texto" onClick={copiar} className="font-semibold">
          {copiado ? (
            <>
              <IconoCheck className="h-4 w-4 text-defendida" />
              Link copiado
            </>
          ) : (
            "Copiar el link"
          )}
        </Boton>
      </div>
      <p className="text-[13px] text-tenue">Si alguien te pide que le transfieran a otra cuenta para “pagar tu deuda”, es una estafa.</p>
    </section>
  );
}
