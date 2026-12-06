"use client";

/**
 * Piezas de la propuesta de repactación (spec 8.6).
 *
 *   <MontoPropuesta monto cuotas cuota cuotaMax?>   cifra grande, cuotas, sello (entra como timbre
 *                                                   cuando la cifra terminó de contar) y "Cabe en tu sueldo".
 *   <MensajePropuesta texto documento? titulo?>     burbuja propia con "Copiar" y "Ver documento" (si hay
 *                                                   documento). También la usa el reclamo al SERNAC.
 *   <EnviarPropuesta llamada acreedor texto>        "Que Quita negocie por voz" y "La envío yo por WhatsApp".
 *
 * Lenguaje de la portada: Onest 500 en cifras y textos fuertes, el dato clave (la cuota) en azul, la
 * burbuja propia lavada de azul con radio de 12 px y una esquina chica.
 */
import { useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { useCopiar } from "@/components/acuerdo/copiar";
import { IconoCheck, IconoCopiar, IconoDocumento, IconoTelefono } from "@/components/iconos";
import { Aparecer, Revelar } from "@/components/movimiento";
import { Sello } from "@/components/senal";
import { Boton, Cifra } from "@/components/ui";
import { clp } from "@/lib/api";

/** El sello espera a que la cifra termine de contar (0,9 s): primero el monto, después la firma. */
const RETRASO_SELLO_MS = 820;

export function MontoPropuesta({ monto, cuotas, cuota, cuotaMax }: { monto: number; cuotas: number; cuota: number; cuotaMax?: number }) {
  const reducir = useReducedMotion();
  const [sellada, setSellada] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setSellada(true), reducir ? 0 : RETRASO_SELLO_MS);
    return () => clearTimeout(t);
  }, [reducir]);

  return (
    <section aria-label="La propuesta" className="grid gap-3">
      <div className="grid gap-2">
        <Cifra valor={monto} className="cifra-hero" />
        <p className="text-[17px] text-texto">
          {cuotas > 1 ? (
            <>
              <span className="font-medium">
                {cuotas} cuotas de <span className="cifra text-acento">{clp(cuota)}</span>
              </span>{" "}
              al mes, sin gastos de cobranza
            </>
          ) : (
            <>
              <span className="font-medium">Pago único</span>, sin gastos de cobranza
            </>
          )}
        </p>
      </div>
      {/* Alto reservado: el sello aparece sin empujar lo de abajo. */}
      <div className="h-10">{sellada && <Sello />}</div>
      {cuotaMax != null && cuotaMax > 0 && (
        <p className="text-[15px] text-suave">
          Cabe en tu sueldo: tu cuota máxima es <span className="cifra font-medium text-texto">{clp(cuotaMax)}</span>
        </p>
      )}
    </section>
  );
}

export function MensajePropuesta({ texto, documento, titulo = "El mensaje" }: { texto: string; documento?: string; titulo?: string }) {
  const { copiado, fallo, copiar } = useCopiar();
  const listo = copiado === "burbuja";
  return (
    <section aria-labelledby="el-mensaje" className="grid gap-3">
      <h2 id="el-mensaje" className="subtitulo">
        {titulo}
      </h2>
      <Aparecer retraso={0.12}>
        <blockquote className="ml-auto max-w-[min(100%,34rem)] rounded-xl rounded-br-[4px] bg-acentosuave px-4 py-3.5 text-[15px] leading-relaxed whitespace-pre-line text-texto ring-1 ring-acento/10">
          {texto}
        </blockquote>
      </Aparecer>
      <div className="flex flex-wrap justify-end gap-2">
        <Boton variante="secundario" onClick={() => copiar(texto, "burbuja")} aria-label={listo ? "Mensaje copiado" : "Copiar el mensaje"}>
          {listo ? <IconoCheck className="h-4 w-4 text-defendida" /> : <IconoCopiar className="h-4 w-4" />}
          {listo ? "Copiado" : "Copiar"}
        </Boton>
        {documento && (
          <Boton variante="secundario" href={documento} externo>
            <IconoDocumento className="h-4 w-4" />
            Ver documento
          </Boton>
        )}
      </div>
      {fallo && <p className="text-right text-sm text-alerta">No pudimos copiar. Mantén presionado el mensaje para copiarlo.</p>}
      <span className="sr-only" aria-live="polite">
        {listo ? "Mensaje copiado" : ""}
      </span>
    </section>
  );
}

export function EnviarPropuesta({ llamada, acreedor, texto }: { llamada: string; acreedor: string; texto: string }) {
  const { copiado, fallo, copiar } = useCopiar(6000);
  const avisado = copiado === "whatsapp";
  return (
    <section aria-labelledby="como-enviar" className="grid gap-4">
      <h2 id="como-enviar" className="subtitulo">
        ¿Cómo la enviamos?
      </h2>
      <div className="grid gap-2">
        <Boton href={llamada} direccion="adelante" tamano="lg" className="w-full sm:w-fit">
          <IconoTelefono className="h-5 w-5" />
          Que Quita negocie por voz
        </Boton>
        <p className="text-sm text-suave">Nuestro agente de voz negocia con tu cuota como tope.</p>
      </div>
      <div className="grid gap-1">
        <Boton variante="texto" onClick={() => copiar(texto, "whatsapp")} className="w-fit font-medium underline decoration-texto/30 underline-offset-4 hover:decoration-texto">
          La envío yo por WhatsApp
        </Boton>
        <div aria-live="polite">
          <Revelar visible={avisado} id="copiado-whatsapp">
            <p className="flex items-center gap-2 text-sm text-defendida">
              <IconoCheck className="h-4 w-4 flex-none" />
              Copiado. Pégalo en el chat con {acreedor}.
            </p>
          </Revelar>
          {fallo && <p className="text-sm text-alerta">No pudimos copiar. Copia el mensaje de arriba a mano.</p>}
        </div>
      </div>
    </section>
  );
}
