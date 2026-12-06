"use client";

// Derivar a un abogado (C38, D84): POST /casos/:id/derivar.
//   Sin cuerpo: solo motivos y opciones (registrado: false). Nada se guarda ni se comparte.
//   { acepta: true }: la persona acepta la derivación que se le mostró → el caso aparece en /estudio.
//   { pide: true, comentario }: la persona pide un abogado aunque el motor no lo vea necesario.
//   telefono (opcional, en los dos): su WhatsApp, para que el estudio que tome el caso le escriba.
// Cada estudio de la red trae su WhatsApp: "Escribir por WhatsApp" abre el chat (wa.me) con un mensaje listo.
// Solo se deriva con consentimiento: el botón lo aprieta la persona, nunca la pantalla sola.
// Ya derivado (caso.derivacion de GET /completo): seguimiento "Enviado → Tomado por el estudio" (D100),
// que se vuelve a consultar cada 8 s mientras ningún estudio lo toma.
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { IconoCheck, IconoEscudo, IconoExterno, IconoWhatsApp } from "@/components/iconos";
import { Aparecer } from "@/components/movimiento";
import { FechasQueImportan } from "@/components/panel-caso";
import { Antetitulo, PantallaPersona, PersonaCargando, PersonaError } from "@/components/quita";
import { PanelSenal } from "@/components/senal";
import { Aviso, Boton, Chip } from "@/components/ui";
import { api, clp, mensajeHumano, type Derivacion as DerivacionCaso } from "@/lib/api";
import { useCaso } from "@/lib/caso";
import type { Derivacion } from "@/lib/quita";
import { TELEFONO_DEMO, celularChileno, enlaceWhatsApp, telefonoLegible } from "@/lib/whatsapp";

type Opciones = NonNullable<Derivacion["opciones"]>;
type Motivo = Derivacion["motivos"][number];

/** "Banco Austral", "Banco Austral y Tienda Rubí", "A, B y C". */
const enLista = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}` : (xs[0] ?? ""));

/**
 * La API devuelve un motivo por deuda: el mismo motivo se repite para cada acreedor. Se agrupan por motivo
 * (mismo texto y norma) con la lista de acreedores, y se cuentan los motivos distintos.
 */
function agruparMotivos(motivos: Motivo[]): { clave: string; motivo: Motivo; acreedores: string[] }[] {
  const grupos = new Map<string, { clave: string; motivo: Motivo; acreedores: string[] }>();
  for (const m of motivos) {
    const clave = `${m.tipo}|${m.texto}|${m.norma ?? ""}`;
    const g = grupos.get(clave) ?? { clave, motivo: m, acreedores: [] };
    if (m.acreedor && !g.acreedores.includes(m.acreedor)) g.acreedores.push(m.acreedor);
    grupos.set(clave, g);
  }
  return [...grupos.values()];
}

const FECHA = new Intl.DateTimeFormat("es-CL", { timeZone: "America/Santiago", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const cuando = (iso: string) => FECHA.format(new Date(iso)).replace(",", " a las");
const ESPERA_MS = 8000;

/** Enviado al estudio → tomado por el estudio. */
function Seguimiento({ derivacion }: { derivacion: DerivacionCaso }) {
  const tomada = !!derivacion.tomada_en;
  const pasos = [
    { hecho: true, titulo: "Enviado a la bandeja de los estudios", detalle: cuando(derivacion.fecha) },
    tomada
      ? { hecho: true, titulo: `${derivacion.tomada_por ?? "Un estudio"} tomó tu caso`, detalle: `${cuando(derivacion.tomada_en!)}. Te va a contactar para la primera conversación.` }
      : { hecho: false, titulo: "Esperando que un estudio lo tome", detalle: "Te avisamos aquí apenas lo tomen." },
  ];
  return (
    <section aria-labelledby="seguimiento" className="grid gap-4 rounded-xl bg-panel p-6 shadow-panel sm:p-7">
      <h2 id="seguimiento" className="rotulo">
        Tu caso en el estudio
      </h2>
      <ol className="grid gap-4" aria-live="polite">
        {pasos.map((p) => (
          <li key={p.titulo} className="flex gap-3">
            <span
              aria-hidden="true"
              className={`mt-0.5 grid h-6 w-6 flex-none place-items-center rounded-full ${p.hecho ? "bg-defendida text-white" : "ring-2 ring-linea ring-inset"}`}
            >
              {p.hecho ? <IconoCheck className="h-3.5 w-3.5" /> : <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-acento" />}
            </span>
            <span className="grid gap-0.5">
              <span className={`text-[15px] font-medium tracking-[-0.01em] ${p.hecho ? "text-texto" : "text-suave"}`}>{p.titulo}</span>
              <span className="text-sm text-suave">{p.detalle}</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Corporaciones de Asistencia Judicial: gratis, siempre a mano (columna derecha en escritorio). */
function AsistenciaJudicial({ opciones }: { opciones: Opciones }) {
  return (
    <section aria-labelledby="caj" className="grid gap-3 rounded-xl bg-panel p-6 shadow-panel">
      <h2 id="caj" className="rotulo">
        Asistencia judicial gratuita
      </h2>
      <p className="text-sm leading-relaxed text-suave">{opciones.asistencia_judicial_nota}</p>
      <div className="-mx-3 grid">
        {opciones.asistencia_judicial.map((c) => (
          <a
            key={c.url}
            href={c.url}
            target="_blank"
            rel="noreferrer"
            className="group flex items-center justify-between gap-4 rounded-lg px-3 py-2.5 transition-colors duration-150 hover:bg-hover"
          >
            <span className="grid gap-0.5">
              <span className="text-[15px] font-medium tracking-[-0.01em]">{c.nombre}</span>
              <span className="font-mono text-[11px] tracking-[0.04em] text-tenue uppercase">{c.zona}</span>
            </span>
            <IconoExterno className="h-4 w-4 flex-none text-tenue transition-colors duration-150 group-hover:text-acento" />
          </a>
        ))}
      </div>
    </section>
  );
}

/** "Tu WhatsApp (opcional)": para que el estudio que tome el caso le escriba a la persona. */
function CampoWhatsApp({ valor, cambiar, error }: { valor: string; cambiar: (v: string) => void; error: string | null }) {
  return (
    <div className="grid max-w-[420px] gap-2">
      <div className="flex min-h-7 flex-wrap items-center justify-between gap-2">
        <label htmlFor="telefono" className="text-sm font-medium text-texto">
          Tu WhatsApp <span className="font-normal text-suave">(opcional)</span>
        </label>
        <button
          type="button"
          onClick={() => cambiar(telefonoLegible(TELEFONO_DEMO))}
          className="inline-flex h-7 max-w-full items-center rounded-full bg-acentosuave px-3 text-xs font-medium text-acento transition-colors duration-150 hover:bg-acento hover:text-white active:scale-[0.98]"
        >
          Usar número de prueba
        </button>
      </div>
      <input
        id="telefono"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        maxLength={20}
        value={valor}
        onChange={(e) => cambiar(e.target.value)}
        placeholder="+56 9 1234 5678"
        aria-invalid={error ? true : undefined}
        aria-describedby="telefono-ayuda"
        className={`h-12 w-full rounded-[10px] bg-panel px-3.5 text-[16px] text-texto ring-1 transition-shadow duration-150 ring-inset outline-none placeholder:text-tenue hover:ring-tinta/25 focus-visible:ring-2 focus-visible:ring-acento ${
          error ? "ring-ilegal" : "ring-linea"
        }`}
      />
      <p id="telefono-ayuda" className={`text-[13px] ${error ? "font-medium text-ilegal" : "text-suave"}`}>
        {error ?? "Escríbelo si quieres que el estudio te contacte por WhatsApp. Solo lo ve el estudio que recibe tu caso."}
      </p>
    </div>
  );
}

/** Mensaje con el que la persona abre el chat con un estudio: el servicio y el precio, sin datos suyos. */
const mensajeAlEstudio = (a: { nombre: string; servicio: string; precio_fijo_clp: number }) =>
  `Hola, ${a.nombre}. Vengo de Quita y quiero consultar por: ${a.servicio} (precio fijo ${clp(a.precio_fijo_clp)}). ¿Me pueden orientar?`;

export default function AbogadoPage() {
  const { id } = useParams<{ id: string }>();
  const [d, setD] = useState<Derivacion | null>(null);
  const [fallo, setFallo] = useState<unknown>(null);
  const [errorEnvio, setErrorEnvio] = useState<{ titulo: string; motivos: string[] } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [comentario, setComentario] = useState("");
  const [telefono, setTelefono] = useState("");
  const [errorTelefono, setErrorTelefono] = useState<string | null>(null);
  const pedido = useRef(false);
  const ruta = `/casos/${encodeURIComponent(id)}/derivar`;
  const { datos: caso, recargar } = useCaso(id);
  const derivacion = caso?.caso.derivacion ?? null;
  const esperando = !!derivacion && !derivacion.tomada_en;

  useEffect(() => {
    if (!esperando) return;
    const t = setInterval(recargar, ESPERA_MS);
    return () => clearInterval(t);
  }, [esperando, recargar]);

  useEffect(() => {
    if (pedido.current) return; // StrictMode monta dos veces: una sola consulta
    pedido.current = true;
    api<Derivacion>(ruta, { method: "POST", body: {} })
      .then(setD)
      .catch(setFallo);
  }, [ruta]);

  function cambiarTelefono(v: string) {
    setTelefono(v);
    if (errorTelefono) setErrorTelefono(null);
  }

  async function enviar(cuerpo: { acepta: true } | { pide: true; comentario?: string }) {
    // El WhatsApp es opcional; si lo escribió, tiene que ser un celular chileno (el backend valida lo mismo).
    const tel = telefono.trim() ? celularChileno(telefono) : null;
    if (telefono.trim() && !tel) {
      setErrorTelefono("Escribe un celular chileno: +56 9 y 8 dígitos.");
      return;
    }
    setEnviando(true);
    setErrorEnvio(null);
    try {
      setD(await api<Derivacion>(ruta, { method: "POST", body: tel ? { ...cuerpo, telefono: tel } : cuerpo }));
      void recargar();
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

  const grupos = agruparMotivos(d.motivos);
  // Volver a la pantalla ya derivado: POST /derivar sin cuerpo dice registrado: false, pero el caso ya lo está.
  const registrado = d.registrado || !!derivacion;
  // El resumen de la API cuenta un motivo por deuda ("por 4 motivos"): se corrige a los motivos distintos.
  const resumen = grupos.length > 0 ? d.resumen.replace(/por \d+ motivos?/, `por ${grupos.length} ${grupos.length === 1 ? "motivo" : "motivos"}`) : d.resumen;

  return (
    <PantallaPersona
      className="gap-6"
      lateral={
        d.opciones && d.opciones.asistencia_judicial.length > 0 ? (
          <>
            <AsistenciaJudicial opciones={d.opciones} />
            <p className="px-1 text-[12.5px] leading-relaxed text-tenue">Solo con tu sí compartimos tu caso. Nadie te cobra por adelantado.</p>
          </>
        ) : (
          <FechasQueImportan caso={id} />
        )
      }
    >
      <Aparecer className="grid gap-3">
        <Antetitulo punto={registrado ? "verde" : "acento"}>{registrado ? "Caso derivado" : "Solo con tu sí"}</Antetitulo>
        <h1 className="titular">Hablar con un abogado</h1>
        <p className="max-w-[60ch] text-[15px] leading-relaxed text-suave">{resumen}</p>
      </Aparecer>

      {registrado ? (
        <PanelSenal tono="verde" className="grid gap-3 p-7 sm:p-9">
          <p className="flex items-center gap-2.5 text-[1.5rem] leading-tight font-medium tracking-[-0.035em] text-white">
            <IconoCheck className="h-6 w-6 flex-none" /> Tu caso quedó derivado
          </p>
          <p className="max-w-[56ch] text-[15px] leading-relaxed text-white/85">
            Un abogado lo ve en su bandeja con tu informe ya leído. Tú eliges con quién seguir: abajo están los precios y la asistencia judicial gratuita.
          </p>
          <p className="max-w-[56ch] text-[15px] leading-relaxed text-white/85">
            {d.telefono_contacto ? (
              <>
                El estudio te puede escribir al WhatsApp <span className="num font-medium text-white">{telefonoLegible(d.telefono_contacto)}</span>. También puedes escribirle tú.
              </>
            ) : (
              "No dejaste tu WhatsApp: escríbele tú al estudio que elijas."
            )}
          </p>
        </PanelSenal>
      ) : (
        d.motivos.length > 0 && (
          <section aria-labelledby="motivos" className="grid gap-4 rounded-xl bg-panel p-6 shadow-panel sm:p-7">
            <h2 id="motivos" className="subtitulo">
              Por qué te conviene un abogado
            </h2>
            <ul className="grid divide-y divide-linea border-t border-linea">
              {grupos.map(({ clave, motivo: m, acreedores }) => (
                <li key={clave} className="flex gap-3 py-3.5 text-[15px] leading-relaxed">
                  <span className="mt-0.5 grid h-7 w-7 flex-none place-items-center rounded-full bg-acentosuave text-acento">
                    <IconoEscudo className="h-4 w-4" />
                  </span>
                  <span className="grid min-w-0 gap-1.5">
                    {acreedores.length > 0 && <span className="font-medium tracking-[-0.01em] text-texto">{enLista(acreedores)}</span>}
                    {m.texto}
                    {m.norma && (
                      <span className="w-fit rounded-[4px] px-2 py-[5px] font-mono text-[11px] leading-none text-tinta/80 ring-1 ring-linea ring-inset">{m.norma}</span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )
      )}

      {registrado && derivacion && <Seguimiento derivacion={derivacion} />}

      {!registrado &&
        (d.derivado ? (
          <div className="grid gap-4">
            <CampoWhatsApp valor={telefono} cambiar={cambiarTelefono} error={errorTelefono} />
            <Boton tamano="lg" cargando={enviando} onClick={() => enviar({ acepta: true })} className="w-full sm:w-fit">
              Acepto que me deriven
            </Boton>
            <p className="text-sm text-suave">Solo con tu sí compartimos tu caso con el abogado. No pagas nada por adelantado.</p>
          </div>
        ) : (
          <section aria-labelledby="pedir" className="grid gap-4 rounded-xl bg-acentosuave p-6 ring-1 ring-acento/10 ring-inset sm:p-7">
            <Antetitulo as="h2" id="pedir" className="text-acento">
              Si igual quieres hablar con uno
            </Antetitulo>
            <p className="max-w-[60ch] text-[15px] leading-relaxed text-texto">
              Según tu informe no hace falta un abogado ahora. Si igual quieres hablar con uno, cuéntanos qué te preocupa.
            </p>
            <label htmlFor="comentario" className="sr-only">
              Qué te preocupa
            </label>
            <textarea
              id="comentario"
              value={comentario}
              onChange={(e) => setComentario(e.target.value.slice(0, 500))}
              rows={3}
              placeholder="Por ejemplo: me llegó una carta de un juzgado"
              className="w-full resize-none rounded-[10px] bg-panel px-4 py-3 text-[15px] leading-relaxed shadow-panel outline-none placeholder:text-tenue focus-visible:ring-2 focus-visible:ring-acento"
            />
            <CampoWhatsApp valor={telefono} cambiar={cambiarTelefono} error={errorTelefono} />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Boton cargando={enviando} onClick={() => enviar({ pide: true, ...(comentario.trim() ? { comentario: comentario.trim() } : {}) })} className="w-full sm:w-fit">
                Quiero hablar con un abogado
              </Boton>
              <span className="cifra font-mono text-[11px] text-suave">{comentario.length} / 500</span>
            </div>
          </section>
        ))}

      {errorEnvio && <Aviso tono="alerta" titulo={errorEnvio.titulo} motivos={errorEnvio.motivos} />}

      {d.opciones && (
        <Aparecer retraso={0.08} className="grid gap-6">
          {d.opciones.red_quita.length > 0 && (
            <section aria-labelledby="red" className="grid gap-4">
              <div className="grid gap-2">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 id="red" className="subtitulo">
                    Abogados con precio fijo
                  </h2>
                  <Chip tono="alerta">Red simulada</Chip>
                </div>
                <p className="max-w-[62ch] text-sm leading-relaxed text-suave">{d.opciones.red_quita_nota}</p>
              </div>
              <ul className="grid overflow-hidden rounded-xl bg-panel shadow-panel xl:grid-cols-2">
                {d.opciones.red_quita.map((a, i) => (
                  <li key={a.id} className={`flex flex-col gap-2.5 p-5 sm:p-6 ${i > 0 ? "border-t border-linea" : ""} ${i % 2 === 1 ? "xl:border-l" : ""} ${i === 1 ? "xl:border-t-0" : ""}`}>
                    <div className="flex items-start justify-between gap-4">
                      <div className="grid gap-1">
                        <h3 className="text-[16px] font-medium tracking-[-0.015em]">{a.nombre}</h3>
                        <p className="font-mono text-[11px] tracking-[0.04em] text-tenue uppercase">
                          {a.servicio} · {a.region}
                        </p>
                      </div>
                      <p className="grid flex-none justify-items-end gap-1 text-right">
                        <span className="font-mono text-[10px] tracking-[0.1em] text-tenue uppercase">Precio fijo</span>
                        <span className="cifra text-[18px] leading-none font-medium tracking-[-0.035em]! text-acento">{clp(a.precio_fijo_clp)}</span>
                      </p>
                    </div>
                    <p className="text-sm leading-relaxed">{a.incluye}</p>
                    <p className="text-xs text-tenue">{a.cobro}</p>
                    {a.whatsapp && (
                      // mt-auto: el botón queda abajo, a la misma altura en las dos tarjetas de la fila.
                      <Boton variante="whatsapp" href={enlaceWhatsApp(a.whatsapp, mensajeAlEstudio(a))} externo className="mt-auto w-full sm:w-fit">
                        <IconoWhatsApp className="h-4 w-4" />
                        Escribir por WhatsApp
                      </Boton>
                    )}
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
