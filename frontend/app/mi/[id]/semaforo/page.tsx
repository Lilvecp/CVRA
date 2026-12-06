"use client";

// Etapa 1 · paso 2 (wireframe "Semáforo"): carga financiera R10 y plata que la ley protege.
import { motion } from "motion/react";
import { useParams } from "next/navigation";
import { Movil, MovilCargando, MovilError, Norma } from "@/components/quita";
import { Boton, Contador, Tarjeta, TONO } from "@/components/ui";
import { SEMAFORO, totalProtegido, usePlan } from "@/lib/quita";

const TRAMOS = 20; // cada tramo = 5% del sueldo

function colorTramo(i: number) {
  const pct = (i + 1) * (100 / TRAMOS);
  return pct <= 30 ? "bg-defendida" : pct <= 50 ? "bg-alerta" : "bg-ilegal";
}

export default function Semaforo() {
  const { id } = useParams<{ id: string }>();
  const { plan, error } = usePlan(id);

  if (error) return <MovilError mensaje={error} />;
  if (!plan) return <MovilCargando texto="Calculando tu semáforo…" />;

  const { semaforo } = plan;
  const tono = SEMAFORO[semaforo.nivel].tono;
  const llenos = Math.min(TRAMOS, Math.round(semaforo.carga_pct / (100 / TRAMOS)));
  const exceso = plan.opciones.find((o) => o.accion === "reclamar_exceso");
  const acciones = plan.opciones.length;

  return (
    <Movil titulo="Tu semáforo" atras="/">
      <Tarjeta className="p-5">
        <p className="text-sm text-suave">De tu sueldo se va en cuotas</p>
        <p className={`cifra mt-1 text-[64px] leading-none font-semibold tracking-tight ${TONO[tono].texto}`}>
          {semaforo.carga_pct.toLocaleString("es-CL", { maximumFractionDigits: 1 })}%
        </p>
        <div className="mt-4 flex gap-[3px]" role="img" aria-label={`Carga financiera ${semaforo.carga_pct}%, nivel ${semaforo.nivel}`}>
          {Array.from({ length: TRAMOS }, (_, i) => (
            <motion.i
              key={i}
              className={`h-2 flex-1 rounded-full ${i < llenos ? colorTramo(i) : "bg-hundido"}`}
              initial={{ opacity: 0.3, scaleY: 0.5 }}
              animate={{ opacity: 1, scaleY: 1 }}
              transition={{ delay: i * 0.025, duration: 0.2 }}
            />
          ))}
        </div>
        <div className="relative mt-1.5 h-4 text-[11px] text-tenue" aria-hidden="true">
          <span className="absolute left-0">0%</span>
          <span className="absolute left-[30%] -translate-x-1/2">30%</span>
          <span className="absolute left-[50%] -translate-x-1/2">50%</span>
          <span className="absolute right-0">100%</span>
        </div>
        <p className="mt-4 text-[15px]">
          <span className={`font-semibold ${TONO[tono].texto}`}>{SEMAFORO[semaforo.nivel].etiqueta}.</span> {semaforo.texto}
        </p>
      </Tarjeta>

      <Tarjeta className="p-5">
        <p className="text-sm text-suave">Plata que la ley te protege</p>
        <Contador valor={totalProtegido(plan)} className="mt-1 block text-[40px] leading-tight font-semibold tracking-tight text-defendida" />
        <p className="mt-1 text-sm text-suave">Entre deudas posiblemente prescritas, cobros sobre lo que permite la ley y gastos de cobranza que puedes evitar.</p>
      </Tarjeta>

      {exceso && (
        <Tarjeta className="flex items-start gap-3 bg-ilegalbg p-4">
          <span className="grid h-7 w-7 flex-none place-items-center rounded-full bg-ilegal text-sm font-bold text-white" aria-hidden="true">
            !
          </span>
          <div className="grid gap-1">
            <p className="font-medium text-ilegal">{exceso.titulo}</p>
            <div className="flex flex-wrap gap-1">
              {exceso.normas.map((n) => (
                <Norma key={n.norma + n.art} {...n} />
              ))}
            </div>
          </div>
        </Tarjeta>
      )}

      <Boton href={`/mi/${id}/plan`} className="mt-2 h-12 text-base">
        Ver mi plan · {acciones} {acciones === 1 ? "acción" : "acciones"}
      </Boton>
    </Movil>
  );
}
