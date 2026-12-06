"use client";

import { useParams } from "next/navigation";
import { ListaIncluye, TarjetaSuscripcion } from "@/components/suscripcion";
import { Boton, Pagina, PantallaCargando, PantallaError, Tarjeta } from "@/components/ui";
import { useCaso } from "@/lib/caso";

export default function SuscripcionPage() {
  const { id } = useParams<{ id: string }>();
  const { datos, error, recargar } = useCaso(id);

  if (error) return <PantallaError mensaje={error} />;
  if (!datos) return <PantallaCargando texto="Cargando…" />;

  const { caso } = datos;
  const activa = caso.suscripcion?.estado === "active";

  return (
    <Pagina>
      <div className="mb-6">
        <Boton variante="texto" href={`/casos/${id}`} className="text-sm text-suave">
          ← Volver al caso
        </Boton>
        <h1 className="mt-2 text-[28px] font-semibold tracking-tight">Suscripción Quita</h1>
        <p className="text-suave">{caso.usuario.nombre ?? caso.id} · el diagnóstico y el semáforo siguen gratis</p>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[400px_minmax(0,1fr)]">
        <TarjetaSuscripcion casoId={id} suscripcion={caso.suscripcion} recargar={recargar} continuar={{ href: `/casos/${id}`, texto: "Volver al caso" }} />
        <div className="grid gap-6">
          {activa && (
            <Tarjeta className="bg-defendidabg p-5 sm:p-6">
              <h2 className="text-lg font-semibold text-defendida">Quita está trabajando en tu caso</h2>
              <p className="text-sm text-defendida">Confirmado consultando a Payku, no por un mensaje. Puedes cancelar cuando quieras.</p>
            </Tarjeta>
          )}
          <ListaIncluye />
        </div>
      </div>
    </Pagina>
  );
}
