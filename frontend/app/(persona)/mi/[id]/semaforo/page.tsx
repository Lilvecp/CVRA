"use client";

// Semáforo (spec 8.3): palabras antes que números, esperanza con cifras, una sola flecha.
// Revelado en orden (5.3) solo la primera vez: veredicto, lámpara, %, plata protegida, hallazgo, próximo paso.
import { MotionConfig } from "motion/react";
import { useParams } from "next/navigation";
import { CifraDiferida, desglose, ErrorDiagnostico, Etapa, FlechaSenal, FormNumeros, MorphProximoPaso, TusNumeros } from "@/components/diagnostico/piezas";
import { pctConComa, useDiagnostico, usePrimeraVista, useTras } from "@/components/diagnostico/datos";
import { IconoAlerta } from "@/components/iconos";
import { FechasQueImportan } from "@/components/panel-caso";
import { Norma, PantallaPersona, PersonaCargando } from "@/components/quita";
import { Medidor, PanelSenal, SenalSemaforo } from "@/components/senal";
import { Boton, TONO } from "@/components/ui";
import { accionDe, proximoPaso, semaforoDe, totalProtegido } from "@/lib/quita";
import { clp } from "@/lib/api";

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

  return (
    <PantallaPersona paso={0} lateral={
        <>
          <TusNumeros casoId={id} respuestas={respuestas} onCambio={recargar} />
          <FechasQueImportan caso={id} />
        </>
      } className="gap-10">
      {/* 1. Veredicto en palabras */}
      <Etapa revelar={revelar} className="flex flex-col items-start gap-5 sm:flex-row sm:items-center">
        <SenalSemaforo nivel={lampara && conNumeros ? info.luz : null} orientacion="horizontal" tamano="md" />
        <h1 className="titular">{titular}</h1>
      </Etapa>

      {conNumeros ? (
        /* 2. Cuánto del sueldo se va en cuotas */
        <section aria-label="Tu carga de cuotas" className="grid gap-5">
          <Etapa revelar={revelar} retraso={t(0.24)} className="grid gap-6">
            <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <CifraDiferida valor={pct} formato="pct" retraso={revelar ? 240 : 0} className={`cifra-hero ${TONO[info.tono].texto}`} />
              <span className="text-lg font-medium text-texto">de tu sueldo se va en cuotas</span>
            </p>
            <MotionConfig reducedMotion={revelar ? "user" : "always"}>
              <Medidor key={medidorListo ? "listo" : "espera"} pct={pct} nivel={info.luz} />
            </MotionConfig>
          </Etapa>
          {plan.semaforo.texto && (
            <Etapa revelar={revelar} retraso={t(0.36)} as="p" className="max-w-[60ch] text-[15px] text-suave">
              {pctConComa(plan.semaforo.texto)}
            </Etapa>
          )}
        </section>
      ) : (
        <Etapa revelar={revelar} retraso={t(0.24)} className="grid gap-5">
          <p className="max-w-[60ch] text-[15px] text-suave">Para medir tu carga necesitamos tu ingreso y lo que pagas en cuotas cada mes.</p>
          <FormNumeros casoId={id} inicial={respuestas} onListo={recargar} conEjemplo texto="Completar mis números" />
        </Etapa>
      )}

      {/* 3. Plata que la ley protege */}
      {total > 0 && (
        <Etapa revelar={revelar} retraso={t(0.6)} as="section" className="grid gap-2 border-t border-linea pt-8">
          <h2 className="text-[15px] font-semibold text-texto">La ley te protege</h2>
          <p className="flex flex-wrap items-baseline gap-x-2.5 font-display text-defendida">
            <span className="text-2xl font-bold tracking-[-0.02em]">Hasta</span>
            <CifraDiferida valor={total} retraso={revelar ? 600 : 0} className="text-[2.5rem] leading-none font-extrabold tracking-[-0.04em] sm:text-5xl" />
          </p>
          {detalle && <p className="max-w-[60ch] text-[15px] text-suave">{detalle}</p>}
        </Etapa>
      )}

      {/* 4. Cobros de más, uno por acreedor */}
      {excesos.length > 0 && (
        <Etapa revelar={revelar} retraso={t(0.9)} className="flex gap-3 rounded-2xl bg-ilegalbg px-4 py-4 sm:px-5">
          <IconoAlerta className="mt-0.5 h-5 w-5 flex-none text-ilegal" />
          <div className="grid min-w-0 flex-1 gap-3">
            {excesos.length === 1 ? (
              <p className="text-[15px] leading-snug font-semibold text-ilegal">{excesos[0].titulo}</p>
            ) : (
              <>
                <p className="text-[15px] leading-snug font-semibold text-ilegal">
                  Te cobran {clp(sumaExcesos)} de más en {excesos.length} deudas
                </p>
                <ul className="grid gap-1.5 text-[15px]">
                  {excesos.map((o) => (
                    <li key={o.deuda_id} className="flex items-baseline justify-between gap-4 border-t border-ilegal/15 pt-1.5 first:border-0 first:pt-0">
                      <span className="min-w-0 truncate text-texto">{o.acreedor}</span>
                      <span className="cifra font-semibold text-ilegal">{clp(o.ahorro_estimado_clp)}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {normasExceso.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {normasExceso.map((n) => (
                  <Norma key={n.norma + n.art} {...n} />
                ))}
              </div>
            )}
          </div>
        </Etapa>
      )}

      {/* 5. Una sola flecha */}
      <Etapa revelar={revelar} retraso={t(1.1)}>
        <MorphProximoPaso>
          <PanelSenal aria-labelledby="proximo-paso" className="grid gap-6 p-7 sm:p-9">
            <div className="grid gap-2">
              <p id="proximo-paso" className="font-display text-[15px] font-bold text-white/80">
                Tu próximo paso
              </p>
              <p className="font-display text-[1.625rem] leading-[1.1] font-extrabold tracking-[-0.03em] text-balance sm:text-[1.875rem]">
                {paso ? titularPaso(paso.accion, paso.acreedor) : "Revisa tu plan completo"}
              </p>
            </div>
            <Boton href={`/mi/${id}/plan`} direccion="adelante" variante="invertido" tamano="lg" className="w-full sm:w-fit">
              Ver mi plan · {acciones} {acciones === 1 ? "acción" : "acciones"}
              <FlechaSenal />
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
