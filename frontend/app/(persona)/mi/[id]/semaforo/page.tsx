"use client";

// Semáforo (spec 8.3): palabras antes que números, esperanza con cifras, una sola flecha.
// Mentoría del domingo (estilo QuéPlan): una sola columna, poco texto, los números grandes y "qué hacer primero"
// en orden (A, B, C) con el detalle a un clic. Tus números quedan plegados al final.
// Revelado en orden (5.3) solo la primera vez: veredicto, lámpara, %, plata protegida, hallazgo, próximo paso.
// Lenguaje de la portada: el semáforo en su poste contra el cielo (el panel destacado de la pantalla),
// la lectura del % en Onest 500 tabular, filetes en vez de cajas y una sola señal azul al final.
import { MotionConfig } from "motion/react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  CieloSemaforo,
  desglose,
  ErrorDiagnostico,
  Etapa,
  FlechaSenal,
  FormNumeros,
  TusNumeros,
} from "@/components/diagnostico/piezas";
import { useDiagnostico, usePrimeraVista, useTras } from "@/components/diagnostico/datos";
import { IconoAlerta } from "@/components/iconos";
import { Antetitulo, Norma, PantallaPersona, PersonaCargando } from "@/components/quita";
import { Medidor } from "@/components/senal";
import { Boton, Cifra } from "@/components/ui";
import { accionDe, ahorroEstimado, cifraOpcion, montoARevisar, proximoPaso, semaforoDe, totalProtegido, type Opcion } from "@/lib/quita";
import { clp } from "@/lib/api";

const PUNTO_NIVEL = { rojo: "roja", amarillo: "ambar", verde: "verde" } as const;

export default function Semaforo() {
  const { id } = useParams<{ id: string }>();
  const { plan, respuestas, cargando, sinRespuestas, fallo, recargar } = useDiagnostico(id);
  const revelar = usePrimeraVista(id);
  // Tiempos del revelado (s). Sin revelado, todo en 0.
  const t = (s: number) => (revelar ? s : 0);
  const lampara = useTras(revelar ? 120 : 0);

  if (cargando) return <PersonaCargando texto="Calculando tu semáforo…" forma="semaforo" paso={0} />;
  if (!plan) return <ErrorDiagnostico casoId={id} fallo={fallo} sinRespuestas={sinRespuestas} onListo={recargar} paso={0} />;

  const info = semaforoDe(plan.semaforo.nivel);
  const pct = plan.semaforo.carga_pct;
  const conNumeros = info.luz !== null && pct != null;
  const total = totalProtegido(plan);
  const detalle = desglose(plan);
  // Todos los cobros de más, no solo el primero: juntos suman lo que dice "La ley te protege" (C-6).
  const excesos = plan.opciones.filter((o) => o.accion === "reclamar_exceso");
  const sumaExcesos = excesos.reduce((s, o) => s + ahorroEstimado(o), 0);
  const normasExceso = Array.from(new Map(excesos.flatMap((o) => o.normas).map((n) => [n.norma + n.art, n])).values());
  const paso = proximoPaso(plan);
  const acciones = plan.opciones.length;
  // Qué hacer primero: el próximo paso va como A y después el resto en el orden del plan.
  const orden = paso ? [paso, ...plan.opciones.filter((o) => o !== paso)] : plan.opciones;
  const titular = conNumeros ? info.titular : semaforoDe("sin_datos").titular;
  const protege = total > 0 || !!detalle;

  return (
    <PantallaPersona paso={0} lateral={false} className="gap-8 sm:gap-10">
      {/* 1. Veredicto en palabras */}
      <Etapa revelar={revelar} className="grid gap-3">
        <Antetitulo punto={info.luz ? PUNTO_NIVEL[info.luz] : "tinta"}>Tu semáforo</Antetitulo>
        <h1 className="titular max-w-[20ch]">{titular}</h1>
        {conNumeros && acciones > 0 && <p className="text-[17px] leading-snug text-suave">Tiene solución. Te mostramos qué hacer primero.</p>}
      </Etapa>

      {conNumeros ? (
        /* 2. El semáforo contra el cielo y cuánto del sueldo se va en cuotas */
        <Etapa revelar={revelar} retraso={t(0.08)} as="section" className="@container overflow-hidden rounded-xl bg-panel shadow-panel">
          <h2 className="sr-only">Tu carga de cuotas</h2>
          <div className="grid @xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <CieloSemaforo
              nivel={lampara ? info.luz : null}
              className="h-[200px] border-b border-linea @xl:h-auto @xl:min-h-[340px] @xl:border-r @xl:border-b-0"
            />
            <div className="grid content-center gap-6 p-6 sm:p-8">
              <Etapa revelar={revelar} retraso={t(0.24)} className="grid gap-2">
                <p className="rotulo">Parte de tu sueldo en cuotas</p>
                <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  {/* C-14: las cifras y la marca llegan ya en su valor final (sin conteo): nunca se ve un 15,6% junto al texto "57,8%". */}
                  <Cifra valor={pct} formato="pct" animar={false} className="cifra-hero text-tinta" />
                </p>
                <p className="text-[17px] leading-snug font-medium tracking-[-0.02em] text-texto">de tu sueldo se va en cuotas</p>
              </Etapa>
              <MotionConfig reducedMotion="always">
                <Medidor pct={pct} nivel={info.luz} />
              </MotionConfig>
            </div>
          </div>
        </Etapa>
      ) : (
        <Etapa revelar={revelar} retraso={t(0.24)} className="grid gap-5">
          <p className="max-w-[60ch] text-[15px] text-suave">Para medir tu carga necesitamos tu ingreso y lo que pagas en cuotas cada mes.</p>
          <FormNumeros casoId={id} inicial={respuestas} onListo={recargar} conEjemplo lectura texto="Completar mis números" />
        </Etapa>
      )}

      {/* 3. Plata que la ley protege y 4. cobros de más, uno por acreedor (una sola hoja, con filete) */}
      {(protege || excesos.length > 0) && (
        <Etapa revelar={revelar} retraso={t(0.6)} as="section" className="overflow-hidden rounded-xl bg-panel shadow-panel">
          {protege && (
            <div className="grid gap-3 p-6 sm:p-8">
              <Antetitulo as="h2" punto="verde">
                La ley te protege
              </Antetitulo>
              {total > 0 && (
                <p className="text-defendida">
                  <Cifra
                    valor={total}
                    animar={false}
                    className="text-[2.75rem] leading-none font-medium tracking-[-0.05em]! sm:text-[3.25rem]"
                  />
                </p>
              )}
              {detalle && <p className="max-w-[60ch] text-[15px] leading-relaxed text-suave">{detalle}</p>}
            </div>
          )}

          {excesos.length > 0 && (
            <Etapa revelar={revelar} retraso={t(0.9)} className={`grid gap-4 p-6 sm:px-8 ${protege ? "border-t border-linea" : ""}`}>
              <p className="flex items-start gap-2.5 text-[15px] leading-snug font-medium tracking-[-0.01em] text-texto">
                <IconoAlerta className="mt-px h-[18px] w-[18px] flex-none text-ilegal" />
                {excesos.length === 1 ? (
                  excesos[0].titulo
                ) : (
                  <span>
                    Te cobran <span className="cifra text-ilegal">{clp(sumaExcesos)}</span> de más en {excesos.length} deudas
                  </span>
                )}
              </p>
              {excesos.length > 1 && (
                <ul className="grid divide-y divide-linea border-y border-linea">
                  {excesos.map((o) => (
                    <li key={o.deuda_id} className="flex items-baseline justify-between gap-4 py-3">
                      <span className="flex min-w-0 items-center gap-2.5 text-[15px] text-texto">
                        <span aria-hidden="true" className="h-1.5 w-1.5 flex-none rounded-full bg-ilegal" />
                        <span className="truncate">{o.acreedor}</span>
                      </span>
                      <span className="cifra text-[17px] font-medium tracking-[-0.03em] text-ilegal">{clp(ahorroEstimado(o))}</span>
                    </li>
                  ))}
                </ul>
              )}
              {normasExceso.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 text-[13px] text-tenue">Lo dice la</span>
                  {normasExceso.map((n) => (
                    <Norma key={n.norma + n.art} {...n} />
                  ))}
                </div>
              )}
            </Etapa>
          )}
        </Etapa>
      )}

      {/* 5. Qué hacer primero (A, B, C): cada fila lleva al plan, donde está el detalle */}
      {orden.length > 0 && (
        <Etapa revelar={revelar} retraso={t(1.1)} as="section" aria-labelledby="que-hacer" className="grid gap-3">
          <Antetitulo as="h2" punto="tinta">
            <span id="que-hacer">Qué hacer primero</span>
          </Antetitulo>
          <ol className="overflow-hidden rounded-xl bg-panel shadow-panel">
            {orden.map((o, i) => (
              <li key={`${o.accion}-${o.deuda_id}`} className={i > 0 ? "border-t border-linea" : ""}>
                <Link
                  href={`/mi/${id}/plan`}
                  className="group grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 px-5 py-4 transition-colors duration-150 hover:bg-hover sm:px-6 sm:py-5"
                >
                  <span
                    aria-hidden="true"
                    className={`grid h-10 w-10 place-items-center rounded-full font-display text-[17px] font-medium ${i === 0 ? "bg-acento text-white" : "bg-acentosuave text-acento"}`}
                  >
                    {String.fromCharCode(65 + i)}
                  </span>
                  <span className="grid min-w-0 gap-0.5">
                    <span className="text-[16.5px] leading-snug font-medium tracking-[-0.01em] text-texto">{tituloOpcion(o)}</span>
                    <span className="text-[14px] leading-snug text-suave">{lineaOpcion(o)}</span>
                  </span>
                  <span className="flex items-center gap-3">
                    {cifraOpcion(o) > 0 && (
                      <span className="hidden text-right sm:grid">
                        <span className={`cifra text-[17px] font-medium tracking-[-0.03em] ${montoARevisar(o) ? "text-alerta" : COLOR_TONO[accionDe(o.accion).tono]}`}>
                          {clp(cifraOpcion(o))}
                        </span>
                        <span className="text-[12px] text-tenue">{montoARevisar(o) ? "a revisar" : o.accion === "reclamar_exceso" ? "de más" : "evitas"}</span>
                      </span>
                    )}
                    <span aria-hidden="true" className="text-tenue transition-transform duration-200 group-hover:translate-x-0.5">
                      <FlechaSenal />
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </Etapa>
      )}

      {/* 6. Un solo botón grande */}
      <Etapa revelar={revelar} retraso={t(1.25)}>
        <Boton href={`/mi/${id}/plan`} direccion="adelante" tamano="lg" className="group w-full sm:w-fit">
          Ver mi plan · {acciones} {acciones === 1 ? "acción" : "acciones"}
          <span className="transition-transform duration-200 group-hover:translate-x-0.5">
            <FlechaSenal />
          </span>
        </Boton>
      </Etapa>

      {/* Tus números, plegados: el detalle a un clic */}
      {respuestas && (
        <details className="group/numeros rounded-xl">
          <summary className="flex w-fit cursor-pointer list-none items-center gap-2 rounded-full text-[14px] text-suave hover:text-texto [&::-webkit-details-marker]:hidden">
            <span>
              Tus números: ganas <span className="cifra">{clp(respuestas.ingreso_mensual_clp)}</span> y pagas{" "}
              <span className="cifra">{clp(respuestas.cuotas_mensuales_clp)}</span> en cuotas
            </span>
            <span className="text-acento underline underline-offset-4 group-open/numeros:hidden">Ver o cambiar</span>
          </summary>
          <div className="mt-4 max-w-[420px]">
            <TusNumeros casoId={id} respuestas={respuestas} onCambio={recargar} />
          </div>
        </details>
      )}
    </PantallaPersona>
  );
}

const COLOR_TONO: Record<string, string> = {
  ilegal: "text-ilegal",
  acento: "text-acento",
  alerta: "text-alerta",
  defendida: "text-defendida",
  neutro: "text-suave",
};

/** "Repactar con Comercial Valle Sur SpA", "Reclamar el cobro de más: Tienda Rubí". */
function tituloOpcion(o: Opcion): string {
  return titularPaso(o.accion, o.acreedor);
}

/** Una línea, sin jerga: qué significa para la persona. */
function lineaOpcion(o: Opcion): string {
  switch (o.accion) {
    case "reclamar_exceso":
      return `Te cobran ${clp(ahorroEstimado(o))} de más y la ley lo prohíbe`;
    case "repactar":
      return o.cuota_max_clp ? `Cuotas de hasta ${clp(o.cuota_max_clp)} al mes, que te caben en el sueldo` : "Cuotas que te caben en el sueldo";
    case "no_pagar_derivar":
    case "revisar_abogado":
      return "Posiblemente prescrita: un abogado la revisa antes de que pagues";
    default: {
      const q = accionDe(o.accion).queHace;
      return q ? q.split(". ")[0].replace(/\.$/, "") : o.titulo;
    }
  }
}

/** "Repactar con Comercial Valle Sur SpA"; para otras acciones, "Etiqueta: acreedor". */
function titularPaso(accion: string, acreedor: string): string {
  const { etiqueta } = accionDe(accion);
  if (!acreedor) return etiqueta;
  return accion === "repactar" ? `${etiqueta} con ${acreedor}` : `${etiqueta}: ${acreedor}`;
}
