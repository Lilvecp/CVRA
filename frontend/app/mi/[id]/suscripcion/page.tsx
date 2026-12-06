"use client";

// Etapa 1: el diagnóstico es gratis; para que Quita negocie por la persona, suscripción de $9.990/mes (C23, C30).
import { useParams, useSearchParams } from "next/navigation";
import { Movil, MovilCargando, MovilError } from "@/components/quita";
import { INCLUYE_SUSCRIPCION, TarjetaSuscripcion } from "@/components/suscripcion";
import { IconoCheck } from "@/components/iconos";
import { useCaso } from "@/lib/caso";

export default function SuscripcionPersona() {
  const { id } = useParams<{ id: string }>();
  const siguiente = useSearchParams().get("siguiente");
  // Solo se sigue a una pantalla del propio recorrido (nada de redirecciones a otros sitios).
  const destino = siguiente?.startsWith(`/mi/${id}/`) ? siguiente : `/mi/${id}/plan`;
  const { datos, error, recargar } = useCaso(id);

  if (error) return <MovilError mensaje={error} />;
  if (!datos) return <MovilCargando texto="Cargando…" />;

  return (
    <Movil titulo="Que Quita negocie por ti" atras={`/mi/${id}/plan`}>
      <p className="text-suave">Tu diagnóstico, el semáforo y el plan son gratis. Para que Quita proponga la repactación y negocie con tu acreedor, se activa la suscripción.</p>
      <TarjetaSuscripcion casoId={id} suscripcion={datos.caso.suscripcion} recargar={recargar} continuar={{ href: destino, texto: "Seguir con la repactación" }} />
      <ul className="grid gap-2 px-1">
        {INCLUYE_SUSCRIPCION.map((t) => (
          <li key={t} className="flex items-center gap-2.5 text-[15px]">
            <IconoCheck className="h-4 w-4 flex-none text-defendida" />
            {t}
          </li>
        ))}
      </ul>
      <p className="px-1 text-xs text-tenue">Quita no vende créditos ni cobra a los acreedores. Puedes cancelar cuando quieras.</p>
    </Movil>
  );
}
