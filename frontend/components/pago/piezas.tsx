"use client";

/**
 * Piezas del pago de la persona (spec 8.8). Solo las usa app/mi/[id]/pago/[pagoId].
 *
 *   <DestinoPago acreedor rut acreedorClp otrosCargosClp bloqueos>
 *       "Destino del pago": filas dentro de una sola tarjeta. El RUT del acreedor con check verde,
 *       "Otros cargos" solo si es mayor que 0 y, si hubo intentos bloqueados (R08), una fila roja por intento:
 *       a quién sí se paga (el acreedor del informe CMF, si el evento lo trae) y la hora. Nunca el RUT de destino.
 *   <ResumenAcuerdo acreedor montoClp cuotas>   lateral de escritorio: el acuerdo que se está pagando
 *   <PagoSeguro>                               candado + "Pago seguro con Payku"
 *   <QrPayku url>                              QR tinta sobre blanco para pagar desde el celular
 *   <SelloCheck>                               check verde de línea en un círculo blanco con filete, que
 *                                              entra como un timbre (tarjeta de pago confirmado)
 *
 * Lenguaje de la portada: tarjetas de 12 px con filete fino, filas separadas por filetes, rótulos mono.
 */
import { motion } from "motion/react";
import { QRCodeSVG } from "qrcode.react";
import { IconoAlerta, IconoCandado, IconoCheck, IconoEscudo } from "@/components/iconos";
import { clp } from "@/lib/api";

export function DestinoPago({
  acreedor,
  rut,
  acreedorClp,
  otrosCargosClp,
  bloqueos,
}: {
  acreedor: string;
  rut: string | null;
  acreedorClp: number;
  otrosCargosClp: number;
  bloqueos: { hora: string; acreedor: string | null }[];
}) {
  return (
    <section aria-labelledby="destino-titulo" className="grid gap-3">
      <h2 id="destino-titulo" className="subtitulo">
        Destino del pago
      </h2>
      <div className="overflow-hidden rounded-xl bg-panel shadow-panel">
        <ul className="divide-y divide-linea">
          <li className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-1.5 px-5 py-4 sm:px-6">
            <span className="grid gap-0.5">
              <span className="rotulo">Acreedor</span>
              <span className="text-[16px] font-medium tracking-[-0.01em]">{acreedor}</span>
            </span>
            <span className="cifra self-end text-[16px] font-medium">{clp(acreedorClp)}</span>
            {rut && (
              <span className="col-span-2 flex items-start gap-2 text-sm text-suave">
                <IconoCheck className="mt-px h-4 w-4 flex-none text-defendida" />
                <span>
                  RUT <span className="num text-texto">{rut}</span>, el mismo de tu informe CMF
                </span>
              </span>
            )}
          </li>
          {otrosCargosClp > 0 && (
            <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-5 py-4 sm:px-6">
              <span className="font-medium">Otros cargos</span>
              <span className="cifra font-medium">{clp(otrosCargosClp)}</span>
            </li>
          )}
          {bloqueos.map((b, i) => (
            <li key={`${b.hora}-${i}`} className="flex items-start gap-3 bg-ilegalbg px-5 py-3.5 text-sm text-ilegal sm:px-6">
              <IconoAlerta className="mt-px h-[18px] w-[18px] flex-none" />
              <span className="min-w-0 flex-1">
                <span className="font-medium">Quita bloqueó un pago a una cuenta que no es {b.acreedor ? `de ${b.acreedor}` : "del acreedor"}.</span>{" "}
                Solo se paga directo al acreedor de tu informe CMF.{" "}
                <span className="whitespace-nowrap">
                  A las <span className="num">{b.hora}</span>.
                </span>
              </span>
            </li>
          ))}
        </ul>
        <p className="flex items-start gap-2 border-t border-linea bg-hover px-5 py-3 text-[13.5px] leading-snug text-suave sm:px-6">
          <IconoEscudo className="mt-px h-4 w-4 flex-none text-acento" />
          Quita solo crea el cobro si el RUT es el del acreedor de tu informe CMF.
        </p>
      </div>
    </section>
  );
}

export function ResumenAcuerdo({ acreedor, montoClp, cuotas }: { acreedor: string; montoClp: number; cuotas: number }) {
  const cuota = Math.ceil(montoClp / Math.max(cuotas, 1));
  const filas = [
    { dt: "Con", dd: acreedor, cifra: false },
    { dt: "Cuotas", dd: cuotas > 1 ? `${cuotas} de ${clp(cuota)}` : "1 pago", cifra: true },
    { dt: "Total acordado", dd: clp(montoClp), cifra: true },
  ];
  return (
    <div className="overflow-hidden rounded-xl bg-panel text-[14.5px] shadow-panel">
      <p className="rotulo flex items-center gap-2 border-b border-linea px-5 py-3">
        <span className="h-1.5 w-1.5 rounded-full bg-acento" aria-hidden="true" />
        Tu acuerdo
      </p>
      <dl className="grid px-5">
        {filas.map((f, i) => (
          <div key={f.dt} className={`flex items-baseline justify-between gap-4 py-3 ${i > 0 ? "border-t border-linea" : ""}`}>
            <dt className="text-suave">{f.dt}</dt>
            <dd className={`text-right font-medium ${f.cifra ? "cifra" : ""}`}>{f.dd}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function PagoSeguro({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-[13px] text-suave ${className}`}>
      <IconoCandado className="h-4 w-4 flex-none" />
      Pago seguro con Payku
    </span>
  );
}

/** C-12: el pago real corre en el sandbox de Payku (track Payku: solo sandbox). Se dice siempre junto al QR.
 *  En pantalla, "modo de prueba" (no "sandbox"). */
export function AvisoSandbox({ que = "pago", className = "" }: { que?: "pago" | "inscripción"; className?: string }) {
  return (
    <p className={`flex min-w-0 items-start gap-1.5 text-[13px] leading-snug text-suave ${className}`}>
      <span className="mt-[5px] h-1.5 w-1.5 flex-none rounded-full bg-alerta" aria-hidden="true" />
      <span className="min-w-0">
        <span className="font-medium text-texto">Payku en modo de prueba.</span> {que === "pago" ? "El cobro se crea de verdad" : "La inscripción se crea de verdad"} en Payku, pero se paga con una tarjeta de prueba: no se mueve plata.
      </span>
    </p>
  );
}

export function QrPayku({ url }: { url: string }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      aria-label="Abrir el pago en Payku"
      className="grid w-fit flex-none justify-items-center gap-2.5 rounded-lg bg-panel p-3.5 shadow-panel transition-shadow duration-150 hover:shadow-[0_0_0_1px_rgb(1_72_246/0.35)]"
    >
      <QRCodeSVG value={url} size={132} marginSize={1} fgColor="#0B1020" bgColor="#FFFFFF" />
      {/* Del ancho del QR: así la columna del QR no le quita espacio al texto. */}
      <span className="w-[132px] text-center font-mono text-[10px] leading-snug tracking-[0.08em] text-balance text-tenue uppercase">o escanéalo con tu celular</span>
    </a>
  );
}

/** Check blanco en círculo que entra una vez como un timbre (mismo gesto que el Sello). */
export function SelloCheck() {
  return (
    <motion.span
      aria-hidden="true"
      className="grid h-12 w-12 place-items-center rounded-full bg-panel text-defendida ring-1 ring-defendida/35"
      initial={{ opacity: 0, scale: 1.12, rotate: -8 }}
      animate={{ opacity: 1, scale: 1, rotate: 0 }}
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1], delay: 0.08 }}
    >
      <IconoCheck className="h-6 w-6" />
    </motion.span>
  );
}
