"use client";

// Etapa 1 (spec 8.5): el diagnóstico es gratis; para que Quita negocie por la persona, se activa la
// suscripción mensual con Payku. Cobra después del valor y, en la demo, se confirma y avanza sola.
import { useParams, useSearchParams } from "next/navigation";
import { LineaDeValor, QueIncluye } from "@/components/acuerdo/valor";
import { PantallaPersona, PersonaCargando, PersonaError } from "@/components/quita";
import { PRECIO_SUSCRIPCION, TarjetaSuscripcion } from "@/components/suscripcion";
import { Cifra } from "@/components/ui";
import { useCaso } from "@/lib/caso";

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
    <PantallaPersona paso={2} atras={`/mi/${id}/plan`} className="gap-8">
      <header className="grid gap-5">
        <h1 className="titular">Para que Quita negocie por ti</h1>
        <div className="grid gap-2">
          <p className="flex flex-wrap items-baseline gap-x-2">
            <Cifra valor={precio} className="cifra-hero" />
            <span className="text-lg font-medium text-suave">al mes</span>
          </p>
          <p className="max-w-[52ch] text-[15px] text-pretty text-suave">El diagnóstico sigue siendo gratis. Solo pagas si quieres que Quita negocie.</p>
        </div>
        <LineaDeValor casoId={id} precio={precio} />
      </header>

      <QueIncluye />

      <TarjetaSuscripcion
        casoId={id}
        suscripcion={caso.suscripcion}
        recargar={recargar}
        // Correo de prueba: en casos simulados y mientras la suscripción no sea real de Payku (demo).
        simulado={caso.simulado || !caso.suscripcion?.payku_id || caso.suscripcion.payku_id.startsWith("mock_")}
        autoContinuar
        continuar={{ href: destino, texto: vaARepactar ? "Seguir con la repactación" : "Volver a mi plan" }}
      />

      <p className="text-sm text-suave">Quita no vende créditos ni cobra a los acreedores: solo trabaja para ti. Cancelas cuando quieras.</p>
    </PantallaPersona>
  );
}
