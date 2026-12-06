"use client";

// Derivar a un abogado (C38, D84): POST /casos/:id/derivar.
//   Sin cuerpo: solo motivos y opciones (registrado: false). Nada se guarda ni se comparte.
//   { acepta: true }: la persona acepta la derivación que se le mostró → el caso aparece en /estudio.
//   { pide: true, comentario }: la persona pide un abogado aunque el motor no lo vea necesario.
// Solo se deriva con consentimiento: el botón lo aprieta la persona, nunca la pantalla sola.
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { IconoCheck, IconoEscudo, IconoExterno } from "@/components/iconos";
import { Aparecer } from "@/components/movimiento";
import { FechasQueImportan } from "@/components/panel-caso";
import { PantallaPersona, PersonaCargando, PersonaError } from "@/components/quita";
import { PanelSenal } from "@/components/senal";
import { Aviso, Boton, Chip, Tarjeta } from "@/components/ui";
import { api, clp, mensajeHumano } from "@/lib/api";
import type { Derivacion } from "@/lib/quita";

type Opciones = NonNullable<Derivacion["opciones"]>;

/** Corporaciones de Asistencia Judicial: gratis, siempre a mano (columna derecha en escritorio). */
function AsistenciaJudicial({ opciones }: { opciones: Opciones }) {
  return (
    <section aria-labelledby="caj" className="grid gap-3 rounded-[20px] bg-panel p-6 shadow-panel">
      <h2 id="caj" className="text-[12px] font-semibold tracking-[0.08em] text-tenue uppercase">
        Asistencia judicial gratuita
      </h2>
      <p className="text-sm text-suave">{opciones.asistencia_judicial_nota}</p>
      <div className="-mx-3 grid">
        {opciones.asistencia_judicial.map((c) => (
          <a
            key={c.url}
            href={c.url}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between gap-4 rounded-xl px-3 py-2.5 transition-colors duration-150 hover:bg-hundido"
          >
            <span className="grid gap-0.5">
              <span className="text-[15px] font-medium">{c.nombre}</span>
              <span className="text-[13px] text-suave">{c.zona}</span>
            </span>
            <IconoExterno className="h-4 w-4 flex-none text-tenue" />
          </a>
        ))}
      </div>
    </section>
  );
}

export default function AbogadoPage() {
  const { id } = useParams<{ id: string }>();
  const [d, setD] = useState<Derivacion | null>(null);
  const [fallo, setFallo] = useState<unknown>(null);
  const [errorEnvio, setErrorEnvio] = useState<{ titulo: string; motivos: string[] } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [comentario, setComentario] = useState("");
  const pedido = useRef(false);
  const ruta = `/casos/${encodeURIComponent(id)}/derivar`;

  useEffect(() => {
    if (pedido.current) return; // StrictMode monta dos veces: una sola consulta
    pedido.current = true;
    api<Derivacion>(ruta, { method: "POST", body: {} })
      .then(setD)
      .catch(setFallo);
  }, [ruta]);

  async function enviar(cuerpo: { acepta: true } | { pide: true; comentario?: string }) {
    setEnviando(true);
    setErrorEnvio(null);
    try {
      setD(await api<Derivacion>(ruta, { method: "POST", body: cuerpo }));
    } catch (e) {
      setErrorEnvio(mensajeHumano(e, "general"));
    } finally {
      setEnviando(false);
    }
  }

  if (fallo) {
    const m = mensajeHumano(fallo, "general");
    return <PersonaError titulo={m.titulo} mensaje={m.motivos.join(" ")} accion={{ href: `/mi/${id}/plan`, texto: "Volver a mi plan" }} />;
  }
  if (!d) return <PersonaCargando texto="Revisando si necesitas un abogado…" forma="lista" />;

  return (
    <PantallaPersona
      className="gap-6"
      lateral={
        d.opciones && d.opciones.asistencia_judicial.length > 0 ? (
          <>
            <AsistenciaJudicial opciones={d.opciones} />
            <p className="px-2 text-[13px] leading-relaxed text-tenue">Solo con tu sí compartimos tu caso. Nadie te cobra por adelantado.</p>
          </>
        ) : (
          <FechasQueImportan caso={id} />
        )
      }
    >
      <div className="grid gap-2">
        <h1 className="titular">Hablar con un abogado</h1>
        <p className="max-w-[60ch] text-[15px] text-suave">{d.resumen}</p>
      </div>

      {d.registrado ? (
        <PanelSenal tono="verde" className="grid gap-3 p-7">
          <p className="flex items-center gap-2 font-display text-xl font-bold text-white">
            <IconoCheck className="h-5 w-5" /> Tu caso quedó derivado
          </p>
          <p className="max-w-[56ch] text-white/85">
            Un abogado lo ve en su bandeja con tu informe ya leído. Tú eliges con quién seguir: abajo están los precios y la asistencia judicial gratuita.
          </p>
        </PanelSenal>
      ) : (
        d.motivos.length > 0 && (
          <Tarjeta className="grid gap-3 p-5">
            <h2 className="font-semibold">Por qué te conviene un abogado</h2>
            <ul className="grid gap-2.5">
              {d.motivos.map((m, i) => (
                <li key={`${m.tipo}-${m.deuda_id ?? i}`} className="flex gap-2.5 text-[15px]">
                  <IconoEscudo className="mt-0.5 h-[18px] w-[18px] flex-none text-acento" />
                  <span>
                    {m.texto}
                    {m.norma && <span className="ml-1.5 text-xs text-tenue">({m.norma})</span>}
                  </span>
                </li>
              ))}
            </ul>
          </Tarjeta>
        )
      )}

      {!d.registrado &&
        (d.derivado ? (
          <div className="grid gap-2">
            <Boton tamano="lg" cargando={enviando} onClick={() => enviar({ acepta: true })} className="w-full sm:w-fit">
              Acepto que me deriven
            </Boton>
            <p className="text-sm text-suave">Solo con tu sí compartimos tu caso con el abogado. No pagas nada por adelantado.</p>
          </div>
        ) : (
          <Tarjeta className="grid gap-3 p-5">
            <p className="text-[15px]">Según tu informe no hace falta un abogado ahora. Si igual quieres hablar con uno, cuéntanos qué te preocupa.</p>
            <textarea
              value={comentario}
              onChange={(e) => setComentario(e.target.value.slice(0, 500))}
              rows={3}
              placeholder="Por ejemplo: me llegó una carta de un juzgado"
              className="w-full resize-none rounded-[14px] bg-fondo px-4 py-3 text-[15px] ring-1 ring-linea outline-none ring-inset placeholder:text-tenue focus-visible:ring-2 focus-visible:ring-acento"
            />
            <Boton cargando={enviando} onClick={() => enviar({ pide: true, ...(comentario.trim() ? { comentario: comentario.trim() } : {}) })} className="w-full sm:w-fit">
              Quiero hablar con un abogado
            </Boton>
          </Tarjeta>
        ))}

      {errorEnvio && <Aviso tono="alerta" titulo={errorEnvio.titulo} motivos={errorEnvio.motivos} />}

      {d.opciones && (
        <Aparecer retraso={0.08} className="grid gap-6">
          {d.opciones.red_quita.length > 0 && (
            <section aria-labelledby="red" className="grid gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="red" className="subtitulo">
                  Abogados con precio fijo
                </h2>
                <Chip tono="alerta">Red simulada</Chip>
              </div>
              <p className="text-sm text-suave">{d.opciones.red_quita_nota}</p>
              <ul className="grid gap-3 xl:grid-cols-2">
                {d.opciones.red_quita.map((a) => (
                  <li key={a.id}>
                    <Tarjeta as="article" className="grid h-full content-start gap-2 p-5">
                      <div className="flex items-start justify-between gap-4">
                        <div className="grid gap-0.5">
                          <h3 className="font-semibold">{a.nombre}</h3>
                          <p className="text-sm text-suave">
                            {a.servicio} · {a.region}
                          </p>
                        </div>
                        <p className="grid flex-none text-right">
                          <span className="text-xs text-tenue">Precio fijo</span>
                          <span className="cifra font-display text-[17px] font-bold">{clp(a.precio_fijo_clp)}</span>
                        </p>
                      </div>
                      <p className="text-sm">{a.incluye}</p>
                      <p className="text-xs text-tenue">{a.cobro}</p>
                    </Tarjeta>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {d.opciones.asistencia_judicial.length > 0 && (
            <div className="lg:hidden">
              <AsistenciaJudicial opciones={d.opciones} />
            </div>
          )}
        </Aparecer>
      )}
    </PantallaPersona>
  );
}
