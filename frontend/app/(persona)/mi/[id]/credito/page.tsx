"use client";

// Simulador de crédito (C39, D85): POST /prevencion/simular-credito. Para quien está al día:
// "¿me conviene este crédito?". Cuota, costo total, tasa anual implícita contra la tasa máxima
// convencional del día (art. 6 Ley 18.010) y el semáforo antes y después con su ingreso y cuotas.
// También en /credito, sin caso (puerta de prevención de /empezar): usa los números que escribió ahí.
import { useParams } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { IconoAlerta, IconoCheck } from "@/components/iconos";
import { Cambio } from "@/components/movimiento";
import { Antetitulo, Norma, PantallaPersona } from "@/components/quita";
import { Aviso, Boton, Tarjeta, TONO } from "@/components/ui";
import { api, clp, mensajeHumano } from "@/lib/api";
import {
  leerBorrador,
  leerRespuestas,
  type Respuestas,
  semaforoDe,
  type SimulacionCredito,
} from "@/lib/quita";

const solo = (v: string) => Number(v.replace(/[^\d]/g, "")) || 0;
const miles = (n: number) => (n ? n.toLocaleString("es-CL") : "");
const pct = (n: number) =>
  `${n.toLocaleString("es-CL", { maximumFractionDigits: 1 })}%`;

function Campo({
  etiqueta,
  valor,
  onCambio,
  prefijo,
  sufijo,
  ayuda,
}: {
  etiqueta: string;
  valor: string;
  onCambio: (v: string) => void;
  prefijo?: string;
  sufijo?: string;
  ayuda?: string;
}) {
  const id = useId();
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-[13px] text-suave">
        {etiqueta}
      </label>
      <div className="flex h-14 items-center gap-1.5 rounded-[10px] bg-panel px-4 shadow-panel transition-shadow duration-150 focus-within:shadow-[inset_0_0_0_2px_var(--c-acento)]">
        {prefijo && <span className="text-[18px] text-tenue">{prefijo}</span>}
        <input
          id={id}
          inputMode="decimal"
          value={valor}
          onChange={(e) => onCambio(e.target.value)}
          className="cifra w-full min-w-0 bg-transparent text-[20px] font-medium tracking-[-0.03em] outline-none focus-visible:outline-none"
        />
        {sufijo && <span className="text-[18px] text-tenue">{sufijo}</span>}
      </div>
      {ayuda && <p className="text-xs text-tenue">{ayuda}</p>}
    </div>
  );
}

export default function CreditoPage() {
  const { id } = useParams<{ id?: string }>();
  const [respuestas, setRespuestas] = useState<Respuestas | null>(null);
  const [monto, setMonto] = useState("1.000.000");
  const [cuotas, setCuotas] = useState("24");
  const [modo, setModo] = useState<"cuota" | "cae">("cuota");
  const [cuota, setCuota] = useState("62.000");
  const [cae, setCae] = useState("35");
  const [resultado, setResultado] = useState<SimulacionCredito | null>(null);
  const [error, setError] = useState<{
    titulo: string;
    motivos: string[];
  } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    // /credito (sin caso): los números que escribió en /empezar, si los escribió.
    const b = id ? null : leerBorrador();
    const sinCaso = b && b.ingreso_mensual_clp > 0 ? { ingreso_mensual_clp: b.ingreso_mensual_clp, cuotas_mensuales_clp: b.cuotas_mensuales_clp, lo_llaman: false } : null;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- las respuestas viven en sessionStorage
    setRespuestas(id ? leerRespuestas(id) : sinCaso);
  }, [id]);

  async function simular(e: React.FormEvent) {
    e.preventDefault();
    setOcupado(true);
    setError(null);
    try {
      const cuerpo = {
        monto_clp: solo(monto),
        cuotas: solo(cuotas),
        ...(modo === "cuota"
          ? { valor_cuota_clp: solo(cuota) }
          : { cae_pct: Number(cae.replace(",", ".")) || 0 }),
        ...(respuestas
          ? {
              ingreso_mensual_clp: respuestas.ingreso_mensual_clp,
              cuotas_mensuales_clp: respuestas.cuotas_mensuales_clp,
            }
          : {}),
      };
      setResultado(
        await api<SimulacionCredito>("/prevencion/simular-credito", {
          method: "POST",
          body: cuerpo,
        }),
      );
    } catch (e) {
      setResultado(null);
      setError(mensajeHumano(e, "general"));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <PantallaPersona lateral={false} ancho="completo" className="gap-6">
      <div className="grid gap-3">
        <Antetitulo>Simulador de crédito</Antetitulo>
        <h1 className="titular">¿Te conviene este crédito?</h1>
        <p className="max-w-[60ch] text-[15px] leading-relaxed text-suave">
          Escribe lo que te ofrecen. Te decimos cuánto pagas en total, si la
          tasa pasa el máximo legal y cómo queda tu semáforo.
        </p>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-2 lg:gap-8">
        <Tarjeta as="div" className="bg-hover p-5 shadow-panel sm:p-7 lg:sticky lg:top-10">
          <form onSubmit={simular} className="grid gap-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Campo
                etiqueta="Monto que te prestan"
                prefijo="$"
                valor={monto}
                onCambio={(v) => setMonto(miles(solo(v)))}
              />
              <Campo
                etiqueta="Número de cuotas"
                valor={cuotas}
                onCambio={(v) =>
                  setCuotas(String(Math.min(solo(v), 120) || ""))
                }
              />
            </div>
            <div
              role="radiogroup"
              aria-label="Qué dato tienes"
              className="flex w-fit gap-0.5 rounded-full bg-hundido p-1 text-sm font-medium"
            >
              {(["cuota", "cae"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={modo === m}
                  onClick={() => setModo(m)}
                  className={`h-9 rounded-full px-4 transition-[background-color,color,box-shadow] duration-150 ${modo === m ? "bg-panel text-texto shadow-panel" : "text-suave hover:text-texto"}`}
                >
                  {m === "cuota" ? "Sé el valor de la cuota" : "Sé la CAE"}
                </button>
              ))}
            </div>
            {modo === "cuota" ? (
              <Campo
                etiqueta="Valor de cada cuota"
                prefijo="$"
                valor={cuota}
                onCambio={(v) => setCuota(miles(solo(v)))}
              />
            ) : (
              <Campo
                etiqueta="CAE anual que te informan"
                sufijo="%"
                valor={cae}
                onCambio={(v) => setCae(v.replace(/[^\d,.]/g, ""))}
                ayuda="La Carga Anual Equivalente aparece en la hoja de resumen del crédito."
              />
            )}
            <p className="border-t border-linea pt-4 text-[13.5px] leading-relaxed text-suave">
              {respuestas
                ? `Usamos tu ingreso de ${clp(respuestas.ingreso_mensual_clp)} y tus cuotas de ${clp(respuestas.cuotas_mensuales_clp)} al mes para el semáforo.`
                : "Sin tu ingreso no podemos mostrar el semáforo: hazlo desde tu diagnóstico."}
            </p>
            <Boton
              type="submit"
              tamano="lg"
              cargando={ocupado}
              className="w-full sm:w-fit"
            >
              Simular el crédito
            </Boton>
          </form>
        </Tarjeta>

        <div aria-live="polite" className="grid gap-4">
          {error && (
            <Aviso
              tono="alerta"
              titulo={error.titulo}
              motivos={error.motivos}
            />
          )}
          <Cambio
            clave={
              resultado
                ? `${resultado.valor_cuota_clp}-${resultado.costo_total_clp}-${resultado.tasa_anual_pct}`
                : "vacio"
            }
          >
            {resultado ? <Resultado r={resultado} /> : <SinResultado />}
          </Cambio>
        </div>
      </div>
    </PantallaPersona>
  );
}

/** Rejilla fina (decorativa), la misma de la lectura del semáforo en la portada. */
const GRILLA =
  "bg-[linear-gradient(rgb(11_16_32/0.05)_1px,transparent_1px),linear-gradient(90deg,rgb(11_16_32/0.05)_1px,transparent_1px)] [background-size:22px_22px] [background-position:-1px_-1px]";

/** Antes de simular: qué va a ver, para que el espacio no quede vacío. */
function SinResultado() {
  const puntos = [
    "Cuánto pagas en total y cuánto son intereses",
    "Si la tasa pasa el máximo legal (Ley 18.010)",
    "Cómo queda tu semáforo si lo tomas",
  ];
  return (
    <div className="relative isolate grid gap-5 overflow-hidden rounded-xl bg-acentosuave p-6 ring-1 ring-acento/10 ring-inset sm:p-8">
      <div aria-hidden="true" className={`pointer-events-none absolute inset-0 -z-10 ${GRILLA} [mask-image:radial-gradient(80%_90%_at_100%_0%,#000_20%,transparent)]`} />
      <Antetitulo className="text-acento">Aquí verás el resultado</Antetitulo>
      <ul className="grid divide-y divide-acento/10">
        {puntos.map((t, i) => (
          <li key={t} className="flex items-center gap-4 py-3.5 text-[15px] text-texto first:pt-0 last:pb-0">
            <span className="font-mono text-[11px] text-acento">{String(i + 1).padStart(2, "0")}</span>
            {t}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Resultado({ r }: { r: SimulacionCredito }) {
  const ilegal = r.supera_tmc === true;
  const antes = r.semaforo_antes;
  const despues = r.semaforo_despues;
  return (
    <Tarjeta className="grid gap-6 p-5 sm:p-7">
      <div
        className={`flex gap-3 rounded-lg px-4 py-3.5 ${ilegal ? "bg-ilegalbg text-ilegal" : "bg-defendidabg text-defendida"}`}
      >
        {ilegal ? (
          <IconoAlerta className="mt-0.5 h-5 w-5 flex-none" />
        ) : (
          <IconoCheck className="mt-0.5 h-5 w-5 flex-none" />
        )}
        <p className="text-[15px] font-medium">
          {ilegal
            ? "Este crédito cobra sobre la tasa máxima que permite la ley."
            : "La tasa está dentro del máximo legal."}
        </p>
      </div>

      <dl className="grid grid-cols-2 gap-x-6 gap-y-5 border-y border-linea py-5 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3">
        <Dato titulo="Cuota al mes" valor={clp(r.valor_cuota_clp)} />
        <Dato titulo="Pagas en total" valor={clp(r.costo_total_clp)} tono="text-acento" />
        <Dato
          titulo="Intereses y costos"
          valor={clp(r.intereses_y_costos_clp)}
        />
        <Dato
          titulo="Tasa anual"
          valor={pct(r.tasa_anual_pct)}
          tono={ilegal ? "text-ilegal" : undefined}
        />
        {r.tasa_maxima && (
          <Dato
            titulo="Máximo legal hoy"
            valor={pct(r.tasa_maxima.tmc_anual_pct)}
            nota={
              r.tasa_maxima.tramo
                ? `Tramo ${r.tasa_maxima.tramo} de la CMF`
                : undefined
            }
          />
        )}
        {r.promedio_mercado && (
          <Dato
            titulo="Promedio en Chile"
            valor={pct(r.promedio_mercado.pct)}
            nota={`Consumo en cuotas, ${r.promedio_mercado.mes_texto}`}
          />
        )}
      </dl>

      {antes &&
        despues &&
        antes.carga_pct != null &&
        despues.carga_pct != null && (
          <div className="grid gap-2.5">
            <p className="rotulo">Tu semáforo</p>
            <p className="flex flex-wrap items-center gap-2 text-[15px]">
              <Luz nivel={antes.nivel} pct={antes.carga_pct} />
              <span className="text-tenue">→</span>
              <Luz nivel={despues.nivel} pct={despues.carga_pct} />
            </p>
          </div>
        )}

      <p className="max-w-[62ch] text-[15px] leading-relaxed">{r.texto}</p>
      {r.normas.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {r.normas.map((n) => (
            <Norma key={n.norma + n.art} {...n} />
          ))}
        </div>
      )}
      {r.tasa_maxima?.certificado && (
        <p className="text-xs text-tenue">
          Tasa máxima convencional según el certificado CMF{" "}
          {r.tasa_maxima.certificado}.
          {r.promedio_mercado &&
            " Promedio en Chile: tasa promedio de los créditos de consumo en cuotas del Banco Central de Chile; es una referencia, no un límite legal."}
        </p>
      )}
    </Tarjeta>
  );
}

function Dato({
  titulo,
  valor,
  tono,
  nota,
}: {
  titulo: string;
  valor: string;
  tono?: string;
  nota?: string;
}) {
  return (
    <div className="grid content-start gap-1.5">
      <dt className="font-mono text-[10px] tracking-[0.1em] text-tenue uppercase">{titulo}</dt>
      <dd className={`cifra text-[22px] leading-none font-medium tracking-[-0.04em]! ${tono ?? ""}`}>
        {valor}
      </dd>
      {nota && <dd className="text-xs text-tenue">{nota}</dd>}
    </div>
  );
}

function Luz({ nivel, pct: p }: { nivel: string; pct: number }) {
  const info = semaforoDe(nivel);
  const color = TONO[info.tono].texto;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full bg-panel px-3 py-1 font-medium ring-1 ring-linea ring-inset ${color}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
      {pct(p)}
    </span>
  );
}
