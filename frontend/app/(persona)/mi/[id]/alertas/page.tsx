"use client";

// Alertas con fecha y norma (C37, D83): GET /casos/:id/alertas. Deterministas, desde el informe y el motor;
// ordenadas urgente → importante → aviso. Las que piden abogado llevan a /mi/[id]/abogado.
import { useParams } from "next/navigation";
import { IconoAlerta, IconoChevron, IconoFlechaDerecha, IconoInfo, IconoReloj } from "@/components/iconos";
import { Aparecer, Escalonado } from "@/components/movimiento";
import { AyudaRapida, TarjetaLateral } from "@/components/panel-caso";
import { Norma, PantallaPersona, PersonaCargando, PersonaError } from "@/components/quita";
import { Boton, Tarjeta } from "@/components/ui";
import { useAlertas } from "@/lib/alertas";
import { fecha, mensajeHumano } from "@/lib/api";
import type { Alerta, NivelAlerta } from "@/lib/quita";

const NIVEL: Record<NivelAlerta, { etiqueta: string; caja: string; texto: string; Icono: typeof IconoAlerta }> = {
  urgente: { etiqueta: "Urgente", caja: "bg-ilegalbg", texto: "text-ilegal", Icono: IconoAlerta },
  importante: { etiqueta: "Importante", caja: "bg-alertabg", texto: "text-alerta", Icono: IconoAlerta },
  aviso: { etiqueta: "Aviso", caja: "bg-hundido", texto: "text-suave", Icono: IconoInfo },
};

/** Qué puede hacer la persona con cada alerta, dentro de su cuenta. */
function accion(a: Alerta, id: string): { href: string; texto: string } | null {
  if (a.tipo === "demanda_notificada") return { href: `/mi/${id}/abogado`, texto: "Hablar con un abogado hoy" };
  if (a.tipo === "no_reconocer") return { href: `/mi/${id}/abogado`, texto: "Hablar con un abogado" };
  if (a.tipo === "mora_90") return { href: `/mi/${id}/plan`, texto: "Ver cómo repactar" };
  if (a.tipo === "tasa_maxima" || a.tipo === "cobranza_abusiva") return { href: `/mi/${id}/plan`, texto: "Ver mi plan" };
  return null;
}

export default function AlertasPage() {
  const { id } = useParams<{ id: string }>();
  const { datos, fallo } = useAlertas(id);

  if (fallo) {
    const m = mensajeHumano(fallo, "general");
    return <PersonaError titulo={m.titulo} mensaje={m.motivos.join(" ")} accion={{ href: `/mi/${id}/plan`, texto: "Volver a mi plan" }} />;
  }
  if (!datos) return <PersonaCargando texto="Revisando tus alertas…" forma="lista" />;

  const urgentes = datos.alertas.filter((a) => a.nivel === "urgente").length;
  const cuenta = (n: NivelAlerta) => datos.alertas.filter((a) => a.nivel === n).length;

  return (
    <PantallaPersona
      className="gap-6"
      lateral={
        <>
          <TarjetaLateral titulo="Resumen">
            <dl className="grid grid-cols-3 gap-2 text-center">
              {(["urgente", "importante", "aviso"] as const).map((n) => (
                <div key={n} className={`grid gap-0.5 rounded-2xl px-2 py-3 ${NIVEL[n].caja}`}>
                  <dd className={`cifra font-display text-[26px] leading-none font-extrabold ${NIVEL[n].texto}`}>{cuenta(n)}</dd>
                  <dt className="text-[12px] font-medium text-suave">{NIVEL[n].etiqueta}</dt>
                </div>
              ))}
            </dl>
            <p className="text-[13px] leading-relaxed text-tenue">Revisado al {fecha(datos.hoy)}. Las alertas no reemplazan a un abogado: te dicen qué mirar y para cuándo.</p>
          </TarjetaLateral>
          <AyudaRapida caso={id} />
        </>
      }
    >
      <div className="grid gap-2">
        <h1 className="titular">Tus alertas</h1>
        <p className="max-w-[60ch] text-[15px] text-suave">
          {datos.alertas.length === 0
            ? "Hoy no hay nada que se te venga encima."
            : urgentes > 0
              ? `${urgentes === 1 ? "Una necesita" : `${urgentes} necesitan`} atención hoy. Cada alerta sale de tu informe y cita la ley.`
              : "Cada alerta sale de tu informe y cita la ley. Ninguna es urgente hoy."}
        </p>
      </div>

      {datos.alertas.length === 0 ? (
        <Tarjeta className="grid gap-2 p-6">
          <p className="font-semibold">Sin alertas por ahora</p>
          <p className="text-sm text-suave">Te avisamos si una deuda se acerca a los 90 días de mora, si te cobran sobre la tasa máxima o si llega una demanda.</p>
        </Tarjeta>
      ) : (
        <Escalonado as="ul" className="grid gap-3">
          {datos.alertas.map((a) => (
            <TarjetaAlerta key={a.id} alerta={a} id={id} />
          ))}
        </Escalonado>
      )}

      <Aparecer retraso={0.1} className="lg:hidden">
        <p className="text-xs text-tenue">Revisado al {fecha(datos.hoy)}. Las alertas no reemplazan a un abogado: te dicen qué mirar y para cuándo.</p>
      </Aparecer>
    </PantallaPersona>
  );
}

function TarjetaAlerta({ alerta: a, id }: { alerta: Alerta; id: string }) {
  const n = NIVEL[a.nivel];
  const ir = accion(a, id);
  return (
    <Tarjeta as="article" className="grid gap-3 p-5">
      <div className="flex items-start gap-3">
        <span className={`grid h-9 w-9 flex-none place-items-center rounded-full ${n.caja} ${n.texto}`}>
          <n.Icono className="h-[18px] w-[18px]" />
        </span>
        <div className="grid min-w-0 gap-1">
          <p className={`text-[13px] font-semibold ${n.texto}`}>{n.etiqueta}</p>
          <h2 className="text-[16px] leading-snug font-semibold">{a.titulo}</h2>
        </div>
      </div>
      <p className="max-w-[62ch] text-[15px] leading-relaxed text-suave">{a.texto}</p>

      <div className="flex flex-wrap items-center gap-2">
        {a.fecha && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-hundido px-2.5 py-1 text-xs font-medium">
            <IconoReloj className="h-3.5 w-3.5" />
            <span>
              {a.tipo === "informe_mensual" ? "Recordatorio el " : "Antes del "}
              <span className="cifra">{fecha(a.fecha)}</span>
            </span>
          </span>
        )}
        {a.norma && <Norma norma={a.norma.norma} art={a.norma.art} />}
      </div>

      {a.norma?.cita && (
        <details className="group [&_summary::-webkit-details-marker]:hidden">
          <summary className="-ml-2 inline-flex h-9 cursor-pointer list-none items-center gap-1 rounded-full px-2 text-sm font-medium text-suave transition-colors duration-150 hover:bg-hundido hover:text-texto">
            Qué dice la ley
            <IconoChevron className="h-3.5 w-3.5 transition-transform duration-150 group-open:rotate-90" />
          </summary>
          <blockquote className="mt-1 border-l-2 border-linea pl-3 text-sm leading-relaxed text-texto">
            {a.norma.cita}
            {a.norma.fuente && <span className="mt-1 block text-xs text-tenue">Fuente: {a.norma.fuente}</span>}
          </blockquote>
        </details>
      )}

      {ir && (
        <Boton href={ir.href} variante={a.nivel === "urgente" ? "principal" : "secundario"} direccion="adelante" className="w-full sm:w-fit">
          {ir.texto}
          <IconoFlechaDerecha className="h-4 w-4" />
        </Boton>
      )}
    </Tarjeta>
  );
}
