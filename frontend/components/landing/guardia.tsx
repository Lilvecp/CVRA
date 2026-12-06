// Guardia (spec 8.1.6): a la izquierda el mensaje de un estafador y el veredicto; a la derecha qué hacer.
import { IconoAlerta } from "@/components/iconos";
import { AlEntrar } from "@/components/movimiento";
import { Boton, Chip } from "@/components/ui";
import { CONTENEDOR, H2, SECCION } from "@/components/landing/estilos";

export function Guardia() {
  return (
    <section aria-labelledby="guardia-titulo" className={`${CONTENEDOR} ${SECCION}`}>
      <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-20">
        <div className="order-2 grid justify-items-start gap-4 lg:order-1">
          <AlEntrar className="w-full max-w-[480px]">
            <p className="rounded-[20px] rounded-bl-md bg-hundido px-6 py-5 text-[19px] leading-relaxed text-texto">
              Abogado te borra de DICOM en 48 horas. Paga <span className="cifra">$150.000</span> a la cuenta RUT <span className="cifra">12.345.678-9</span>
            </p>
          </AlEntrar>
          <AlEntrar retraso={0.35}>
            <Chip tono="ilegal" className="gap-1.5 px-3.5 py-1.5 text-sm font-semibold">
              <IconoAlerta className="h-[18px] w-[18px]" />
              Posible estafa
            </Chip>
          </AlEntrar>
        </div>
        <div className="order-1 grid justify-items-start gap-5 lg:order-2">
          <h2 id="guardia-titulo" className={`${H2} max-w-[18ch]`}>
            ¿Te prometen borrarte de DICOM por un pago?
          </h2>
          <p className="max-w-[44ch] text-lg text-pretty text-suave">Eso no existe. Revisa el mensaje con Quita antes de pagar nada.</p>
          <Boton variante="secundario" href="/entrar?rol=persona" direccion="adelante" className="mt-2">
            Crear mi cuenta gratis
          </Boton>
        </div>
      </div>
    </section>
  );
}
