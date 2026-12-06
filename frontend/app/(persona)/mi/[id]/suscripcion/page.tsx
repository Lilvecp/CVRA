"use client";

// Etapa 1 (spec 8.5): el diagnóstico es gratis; para que Quita negocie por la persona, se activa la
// suscripción mensual con Payku. Cobra después del valor y, en la demo, se confirma y avanza sola.
import { useParams, useSearchParams } from "next/navigation";
import { LineaDeValor, QueIncluye } from "@/components/acuerdo/valor";
import { PantallaPersona, PersonaCargando, PersonaError } from "@/components/quita";
import { PRECIO_SUSCRIPCION, TarjetaSuscripcion } from "@/components/suscripcion";
import { Cifra } from "@/components/ui";
import { useCaso } from "@/lib/caso";

/** Grilla fina de 22 px (la del panel del semáforo en la portada), en el azul de Quita. */
const GRILLA =
  "bg-[linear-gradient(rgb(1_72_246/0.07)_1px,transparent_1px),linear-gradient(90deg,rgb(1_72_246/0.07)_1px,transparent_1px)] [background-size:22px_22px] [background-position:-1px_-1px]";

export default function SuscripcionPersona() {
  const { id } = useParams<{ id: string }>();
  const siguiente = useSearchParams().get("siguiente");
  // Solo se sigue a una pantalla del propio recorrido (nada de redirecciones a otros sitios).
  const destino = siguiente?.startsWith(`/mi/${id}/`) ? siguiente : `/mi/${id}/plan`;
  const vaARepactar = destino.startsWith(`/mi/${id}/repactacion`);
  const { datos, error, recargar } = useCaso(id);

  if (error) return <PersonaError mensaje={error} accion={{ href: `/mi/${id}/plan`, texto: "Volver a mi plan" }} />;
  if (!datos) return <PersonaCargando texto="Preparando tu suscripción…" forma="pago" paso={2} />;

  const { caso } = datos;
  const precio = caso.suscripcion?.monto_clp ?? PRECIO_SUSCRIPCION;

  return (
    <PantallaPersona paso={2} atras={`/mi/${id}/plan`} className="gap-6">
      <header className="grid gap-3">
        <p className="rotulo flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full bg-acento" aria-hidden="true" />
          El diagnóstico sigue siendo gratis
        </p>
        <h1 className="titular">Para que Quita negocie por ti</h1>
        <p className="max-w-[52ch] text-[15px] leading-relaxed text-pretty text-suave">Solo pagas si quieres que Quita negocie: la propuesta, la negociación por voz y el cobro de la cuota con el RUT del acreedor verificado.</p>
      </header>

      <LineaDeValor casoId={id} precio={precio} />

      {/* Tarjeta partida, como "Pruébalo con tus números" de la portada: a la izquierda el plan sobre un
          lavado azul con grilla fina; a la derecha, la acción. */}
      <section aria-label="Suscripción mensual" className="grid overflow-hidden rounded-xl bg-panel shadow-panel md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="relative isolate grid content-start gap-6 border-b border-linea bg-acentosuave/45 p-5 sm:p-7 md:border-r md:border-b-0">
          <div aria-hidden="true" className={`pointer-events-none absolute inset-0 -z-10 ${GRILLA} [mask-image:linear-gradient(180deg,#000,transparent_70%)]`} />
          <div className="grid gap-2">
            <p className="rotulo">Quita negocia</p>
            <p className="flex flex-wrap items-baseline gap-x-2">
              <Cifra valor={precio} className="text-[44px] leading-none font-medium tracking-[-0.05em] text-acento sm:text-[52px]" />
              <span className="text-[15px] text-suave">al mes</span>
            </p>
          </div>
          <QueIncluye />
        </div>

        <div className="grid content-between">
          <TarjetaSuscripcion
            casoId={id}
            suscripcion={caso.suscripcion}
            recargar={recargar}
            // Correo de prueba: en casos simulados y mientras la suscripción no sea real de Payku (demo).
            simulado={caso.simulado || !caso.suscripcion?.payku_id || caso.suscripcion.payku_id.startsWith("mock_")}
            autoContinuar
            continuar={{ href: destino, texto: vaARepactar ? "Seguir con la repactación" : "Volver a mi plan" }}
            className="p-5 sm:p-7"
          />
          <p className="border-t border-linea px-5 py-4 text-[13px] leading-relaxed text-tenue sm:px-7">
            Quita no vende créditos ni cobra a los acreedores: solo trabaja para ti. Cancelas cuando quieras.
          </p>
        </div>
      </section>
    </PantallaPersona>
  );
}
