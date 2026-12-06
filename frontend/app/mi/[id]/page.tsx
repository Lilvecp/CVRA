import { redirect } from "next/navigation";

// /mi/{id} no tiene pantalla propia: el diagnóstico empieza en el semáforo (spec 3.1).
export default async function MiCaso({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/mi/${encodeURIComponent(id)}/semaforo`);
}
