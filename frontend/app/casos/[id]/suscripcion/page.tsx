import { redirect } from "next/navigation";

// La suscripción es de la persona (D9): esta ruta del estudio queda como redirección a su pantalla.
export default async function SuscripcionEstudio({ params }: PageProps<"/casos/[id]/suscripcion">) {
  const { id } = await params;
  redirect(`/mi/${encodeURIComponent(id)}/suscripcion`);
}
