"use client";

// Semáforo (spec 8.3): palabras antes que números, esperanza con cifras, una sola flecha.
// Revelado en orden (5.3) solo la primera vez: veredicto, lámpara, %, plata protegida, hallazgo, próximo paso.
// Lenguaje de la portada: el semáforo en su poste contra el cielo (el panel destacado de la pantalla),
// la lectura del % en Onest 500 tabular, filetes en vez de cajas y una sola señal azul al final.
import { MotionConfig } from "motion/react";
import { useParams } from "next/navigation";
import {
  CieloSemaforo,
  CifraDiferida,
  desglose,
  ErrorDiagnostico,
  Etapa,
  FlechaSenal,
  FormNumeros,
  GrillaSenal,
  MorphProximoPaso,
  TusNumeros,
} from "@/components/diagnostico/piezas";
import { pctConComa, useDiagnostico, usePrimeraVista, useTras } from "@/components/diagnostico/datos";
import { IconoAlerta } from "@/components/iconos";
import { FechasQueImportan } from "@/components/panel-caso";
import { Antetitulo, Norma, PantallaPersona, PersonaCargando } from "@/components/quita";
import { Medidor, PanelSenal } from "@/components/senal";
import { Boton } from "@/components/ui";
import { accionDe, proximoPaso, semaforoDe, totalProtegido } from "@/lib/quita";
import { clp } from "@/lib/api";

const PUNTO_NIVEL = { rojo: "roja", amarillo: "ambar", verde: "verde" } as const;

export default function Semaforo() {
  const { id } = useParams<{ id: string }>();
  const { plan, respuestas, cargando, sinRespuestas, fallo, recargar } = useDiagnostico(id);
  const revelar = usePrimeraVista(id);
  // Tiempos del revelado (s). Sin revelado, todo en 0.
  const t = (s: number) => (revelar ? s : 0);
  const lampara = useTras(revelar ? 120 : 0);
  const medidorListo = useTras(revelar ? 240 : 0);

  if (cargando) return <PersonaCargando texto="Calculando tu semáforo…" forma="semaforo" paso={0} />;
  if (!plan) return <ErrorDiagnostico casoId={id} fallo={fallo} sinRespuestas={sinRespuestas} onListo={recargar} paso={0} />;

  const info = semaforoDe(plan.semaforo.nivel);
  const pct = plan.semaforo.carga_pct;
  const conNumeros = info.luz !== null && pct != null;
  const total = totalProtegido(plan);
  const detalle = desglose(plan);
  // Todos los cobros de más, no solo el primero: juntos suman lo que dice "La ley te protege" (C-6).
  const excesos = plan.opciones.filter((o) => o.accion === "reclamar_exceso");
  const sumaExcesos = excesos.reduce((s, o) => s + o.ahorro_estimado_clp, 0);
  const normasExceso = Array.from(new Map(excesos.flatMap((o) => o.normas).map((n) => [n.norma + n.art, n])).values());
  const paso = proximoPaso(plan);
  const acciones = plan.opciones.length;
  const titular = conNumeros ? info.titular : semaforoDe("sin_datos").titular;
  const protege = total > 0 || !!detalle;

  return (
    <PantallaPersona
      paso={0}
      lateral={
        <>
          <TusNumeros casoId={id} respuestas={respuestas} onCambio={recargar} />
          <FechasQueImportan caso={id} />
        </>
      }
      className="gap-8 sm:gap-10"
    >
      {/* 1. Veredicto en palabras */}
      <Etapa revelar={revelar} className="grid gap-3">
        <Antetitulo punto={info.luz ? PUNTO_NIVEL[info.luz] : "tinta"}>Tu semáforo</Antetitulo>
        <h1 className="titular max-w-[20ch]">{titular}</h1>
      </Etapa>

      {conNumeros ? (
        /* 2. El semáforo contra el cielo y cuánto del sueldo se va en cuotas */
        <Etapa revelar={revelar} retraso={t(0.08)} as="section" className="@container overflow-hidden rounded-xl bg-panel shadow-panel">
          <h2 className="sr-only">Tu carga de cuotas</h2>
          <div className="grid @xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <CieloSemaforo
              nivel={lampara ? info.luz : null}
              probar={revelar}
              className="h-[200px] border-b border-linea @xl:h-auto @xl:min-h-[340px] @xl:border-r @xl:border-b-0"
            />
            <div className="grid content-center gap-6 p-6 sm:p-8">
              <Etapa revelar={revelar} retraso={t(0.24)} className="grid gap-2">
                <p className="rotulo">Parte de tu sueldo en cuotas</p>
                <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <CifraDiferida valor={pct} formato="pct" retraso={revelar ? 240 : 0} className="cifra-hero text-tinta" />
                </p>
                <p className="text-[17px] leading-snug font-medium tracking-[-0.02em] text-texto">de tu sueldo se va en cuotas</p>
              </Etapa>
              <MotionConfig reducedMotion={revelar ? "user" : "always"}>
                <Medidor key={medidorListo ? "listo" : "espera"} pct={pct} nivel={info.luz} />
              </MotionConfig>
              {plan.semaforo.texto && (
                <Etapa revelar={revelar} retraso={t(0.36)} as="p" className="border-t border-linea pt-5 text-[14.5px] leading-relaxed text-suave">
                  {pctConComa(plan.semaforo.texto)}
                </Etapa>
              )}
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
                  <CifraDiferida
                    valor={total}
                    retraso={revelar ? 600 : 0}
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
                      <span className="cifra text-[17px] font-medium tracking-[-0.03em] text-ilegal">{clp(o.ahorro_estimado_clp)}</span>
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

      {/* 5. Una sola flecha */}
      <Etapa revelar={revelar} retraso={t(1.1)}>
        <MorphProximoPaso>
          <PanelSenal aria-labelledby="proximo-paso" className="grid gap-7 p-7 sm:p-9">
            <GrillaSenal />
            <div className="grid gap-3">
              <p id="proximo-paso" className="flex items-center gap-2 font-mono text-[11px] tracking-[0.12em] text-white/80 uppercase">
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-white" />
                Tu próximo paso
              </p>
              <p className="max-w-[22ch] text-[1.75rem] leading-[1.06] font-medium tracking-[-0.04em] text-balance sm:text-[2.125rem]">
                {paso ? titularPaso(paso.accion, paso.acreedor) : "Revisa tu plan completo"}
              </p>
            </div>
            <Boton href={`/mi/${id}/plan`} direccion="adelante" variante="invertido" tamano="lg" className="group w-full sm:w-fit">
              Ver mi plan · {acciones} {acciones === 1 ? "acción" : "acciones"}
              <span className="transition-transform duration-200 group-hover:translate-x-0.5">
                <FlechaSenal />
              </span>
            </Boton>
          </PanelSenal>
        </MorphProximoPaso>
      </Etapa>
    </PantallaPersona>
  );
}

/** "Repactar con Comercial Valle Sur SpA"; para otras acciones, "Etiqueta: acreedor". */
function titularPaso(accion: string, acreedor: string): string {
  const { etiqueta } = accionDe(accion);
  if (!acreedor) return etiqueta;
  return accion === "repactar" ? `${etiqueta} con ${acreedor}` : `${etiqueta}: ${acreedor}`;
}
