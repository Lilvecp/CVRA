"use client";

// Alertas con fecha y norma (C37, D83): GET /casos/:id/alertas. Deterministas, desde el informe y el motor;
// ordenadas urgente → importante → aviso. Las que piden abogado llevan a /mi/[id]/abogado.
import { useParams } from "next/navigation";
import { IconoFlechaDerecha } from "@/components/iconos";
import { Aparecer, Escalonado } from "@/components/movimiento";
import { AyudaRapida, TarjetaLateral } from "@/components/panel-caso";
import { focoDeAlerta, NormasPorQue } from "@/components/plan/por-que";
import { Antetitulo, PantallaPersona, PersonaCargando, PersonaError } from "@/components/quita";
import { Boton } from "@/components/ui";
import { useAlertas } from "@/lib/alertas";
import { fecha, mensajeHumano } from "@/lib/api";
import type { Alerta, NivelAlerta } from "@/lib/quita";

const NIVEL: Record<NivelAlerta, { etiqueta: string; texto: string; punto: string }> = {
  urgente: { etiqueta: "Urgente", texto: "text-ilegal", punto: "bg-ilegal" },
  importante: { etiqueta: "Importante", texto: "text-alerta", punto: "bg-alerta" },
  aviso: { etiqueta: "Aviso", texto: "text-suave", punto: "bg-tenue" },
};

/** Qué puede hacer la persona con cada alerta, dentro de su cuenta. */
function accion(a: Alerta, id: string): { href: string; texto: string } | null {
  if (a.tipo === "demanda_notificada") return { href: `/mi/${id}/abogado`, texto: "Hablar con un abogado hoy" };
  if (a.tipo === "no_reconocer") return { href: `/mi/${id}/abogado`, texto: "Hablar con un abogado" };
  if (a.tipo === "mora_90") return { href: `/mi/${id}/plan`, texto: "Ver cómo repactar" };
  if (a.tipo === "tasa_maxima" || a.tipo === "cobranza_abusiva") return { href: `/mi/${id}/plan`, texto: "Ver mi plan" };
  return null;
}

/** "3 alertas y 1 aviso de tu informe": las alertas cuentan lo mismo que el contador del menú. */
function resumenAlertas(alertas: number, avisos: number): string {
  const partes = [
    alertas > 0 ? `${alertas} ${alertas === 1 ? "alerta" : "alertas"}` : "",
    avisos > 0 ? `${avisos} ${avisos === 1 ? "aviso" : "avisos"}` : "",
  ].filter(Boolean);
  return `${partes.join(" y ")} de tu informe`;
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
      className="gap-8"
      lateral={
        <>
          <TarjetaLateral titulo="Resumen">
            <dl className="grid grid-cols-3 divide-x divide-linea overflow-hidden rounded-lg ring-1 ring-linea ring-inset">
              {(["urgente", "importante", "aviso"] as const).map((n) => (
                <div key={n} className="flex flex-col-reverse gap-2 px-3 py-3.5">
                  <dt className="flex items-center gap-1.5 text-[12px] text-suave">
                    <span aria-hidden="true" className={`h-1.5 w-1.5 flex-none rounded-full ${NIVEL[n].punto}`} />
                    {NIVEL[n].etiqueta}
                  </dt>
                  <dd className={`cifra text-[28px] leading-none font-medium tracking-[-0.04em] ${cuenta(n) > 0 ? NIVEL[n].texto : "text-tenue"}`}>{cuenta(n)}</dd>
                </div>
              ))}
            </dl>
            <p className="text-[13px] leading-relaxed text-tenue">Revisado al {fecha(datos.hoy)}. Las alertas no reemplazan a un abogado: te dicen qué mirar y para cuándo.</p>
          </TarjetaLateral>
          <AyudaRapida caso={id} />
        </>
      }
    >
      <Aparecer className="grid gap-3">
        <Antetitulo punto={urgentes > 0 ? "roja" : datos.alertas.length > 0 ? "ambar" : "verde"}>
          {/* Mismo número que el contador del menú (urgentes e importantes); los avisos van aparte. */}
          {datos.alertas.length === 0 ? "Sin alertas" : resumenAlertas(cuenta("urgente") + cuenta("importante"), cuenta("aviso"))}
        </Antetitulo>
        <h1 className="titular">Tus alertas</h1>
        <p className="max-w-[60ch] text-[15px] leading-relaxed text-suave">
          {datos.alertas.length === 0
            ? "Hoy no hay nada que se te venga encima."
            : urgentes > 0
              ? `${urgentes === 1 ? "Una necesita" : `${urgentes} necesitan`} atención hoy. Cada alerta sale de tu informe y cita la ley.`
              : "Cada alerta sale de tu informe y cita la ley. Ninguna es urgente hoy."}
        </p>
      </Aparecer>

      {datos.alertas.length === 0 ? (
        <section className="grid gap-2 rounded-xl bg-panel p-6 shadow-panel">
          <p className="font-medium">Sin alertas por ahora</p>
          <p className="text-sm text-suave">Te avisamos si una deuda se acerca a los 90 días de mora, si te cobran sobre la tasa máxima o si llega una demanda.</p>
        </section>
      ) : (
        <div className="overflow-hidden rounded-xl bg-panel shadow-panel">
          <Escalonado as="ul" className="divide-y divide-linea">
            {datos.alertas.map((a) => (
              <TarjetaAlerta key={a.id} alerta={a} id={id} />
            ))}
          </Escalonado>
        </div>
      )}

      {/* Audio del cobrador (D75, A-22): una sola entrada, la pantalla /mi/[id]/audio. Al volver, la alerta nueva ya está. */}
      <Aparecer retraso={0.05}>
        <section aria-labelledby="audio-cobrador" className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-panel p-5 shadow-panel sm:p-6">
          <div className="grid min-w-0 gap-1">
            <h2 id="audio-cobrador" className="subtitulo">
              ¿Te llamó un cobrador?
            </h2>
            <p className="max-w-[52ch] text-sm leading-relaxed text-suave">
              Sube el audio de la llamada: Quita revisa si hubo amenazas o llamados fuera de horario y lo suma a tus alertas.
            </p>
          </div>
          <Boton variante="secundario" href={`/mi/${id}/audio`}>
            Subir el audio
            <IconoFlechaDerecha className="h-4 w-4" />
          </Boton>
        </section>
      </Aparecer>

      <Aparecer retraso={0.1} className="lg:hidden">
        <p className="text-xs text-tenue">Revisado al {fecha(datos.hoy)}. Las alertas no reemplazan a un abogado: te dicen qué mirar y para cuándo.</p>
      </Aparecer>
    </PantallaPersona>
  );
}

/**
 * Una alerta como fila de una hoja: a la izquierda (escritorio) la fecha en mono, como en una línea de tiempo;
 * a la derecha el nivel con su punto, el título, el texto, la norma y la acción.
 */
function TarjetaAlerta({ alerta: a, id }: { alerta: Alerta; id: string }) {
  const n = NIVEL[a.nivel];
  const ir = accion(a, id);
  const cuando = a.tipo === "informe_mensual" ? "Recordatorio" : "Antes del";
  return (
    <article className="grid gap-4 px-5 py-6 sm:grid-cols-[132px_minmax(0,1fr)] sm:gap-6 sm:px-6">
      <div className="flex items-center gap-3 sm:grid sm:content-start sm:gap-1.5">
        <span className={`flex items-center gap-2 text-[13px] font-medium ${n.texto}`}>
          <span aria-hidden="true" className={`h-2 w-2 flex-none rounded-full ${n.punto} ${a.nivel === "urgente" ? "ring-4 ring-ilegalbg" : ""}`} />
          {n.etiqueta}
        </span>
        {a.fecha && (
          <span className="flex items-center gap-1.5 font-mono text-[11px] tracking-[0.04em] text-suave uppercase sm:grid sm:gap-0.5">
            <span className="text-tenue">{cuando}</span>
            <span className="cifra text-texto">{fecha(a.fecha)}</span>
          </span>
        )}
      </div>

      <div className="grid min-w-0 gap-3">
        <h2 className="text-[17px] leading-snug font-medium tracking-[-0.02em]">{a.titulo}</h2>
        <p className="max-w-[62ch] text-[15px] leading-relaxed text-suave">{a.texto}</p>

        {a.norma && (
          <NormasPorQue
            normas={[{ norma: a.norma.norma, art: a.norma.art, cita: a.norma.cita, fuente: a.norma.fuente, disponible: a.norma.disponible, foco: focoDeAlerta(a.tipo) }]}
          />
        )}

        {ir && (
          <Boton href={ir.href} variante={a.nivel === "urgente" ? "principal" : "secundario"} direccion="adelante" className="group mt-1 w-full sm:w-fit">
            {ir.texto}
            <IconoFlechaDerecha className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
          </Boton>
        )}
      </div>
    </article>
  );
}
