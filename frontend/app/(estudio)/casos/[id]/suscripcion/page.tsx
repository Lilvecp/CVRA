import { redirect } from "next/navigation";

// La suscripción es de la persona (D9) y se gestiona en su cuenta. Esta ruta vieja del estudio vuelve al caso.
export default async function SuscripcionEstudio({ params }: PageProps<"/casos/[id]/suscripcion">) {
  const { id } = await params;
  redirect(`/casos/${encodeURIComponent(id)}`); // la suscripción la gestiona la persona en su cuenta: las vistas no se mezclan
}
