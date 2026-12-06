"use client";

/**
 * Transparencia del crédito (D97): lo que se paga de verdad, más allá de la cuota.
 *
 *   <CampoCifra etiqueta valor onCambio prefijo? sufijo? ayuda?>   campo grande de cifras (simulador y contraoferta).
 *   <TablaDesarrollo filas pagadas? abierta? resumen?>   cuota por cuota: interés, capital, seguros y comisiones y lo
 *                                                que queda debiendo. Arriba, cuánto de la 1ª cuota baja la deuda.
 *   tablaSinInteres(monto, cuotas, inicio)       la misma tabla para un acuerdo sin intereses (la propuesta de Quita),
 *                                                igual que app/plan/prevencion.tabla_desarrollo con tasa 0.
 *   <FichaPropuesta monto cuotas>                costo total, intereses, CAE y la tabla de la propuesta de Quita.
 *   <Contraoferta casoId deudaId acreedor propuesta>   "¿Te ofrecieron otra cosa?": cuotas, cuota y seguros y
 *                                                comisiones → POST /ofertas/comparar → veredicto, lado a lado y tabla.
 */
import { useId, useState } from "react";
import { IconoChevron } from "@/components/iconos";
import { Aviso, Boton } from "@/components/ui";
import { api, clp, fecha, mensajeHumano } from "@/lib/api";
import type { Comparacion, FichaCredito, FilaTabla } from "@/lib/quita";

const solo = (v: string) => Number(v.replace(/[^\d]/g, "")) || 0;
const miles = (n: number) => (n ? n.toLocaleString("es-CL") : "");
const pct = (n: number) => `${n.toLocaleString("es-CL", { maximumFractionDigits: 1 })}%`;

export function CampoCifra({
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

/** Suma meses a una fecha ISO, con el día ajustado al fin de mes (como motor.sumar_meses). */
function sumarMeses(iso: string, meses: number): string {
  const [a, m, d] = iso.slice(0, 10).split("-").map(Number);
  const total = m - 1 + meses;
  const ano = a + Math.floor(total / 12);
  const mes = (total % 12) + 1;
  const dia = Math.min(d, new Date(Date.UTC(ano, mes, 0)).getUTCDate());
  return `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

/** Acuerdo sin intereses: cuota pareja (redondeada hacia arriba) y la última ajusta el saldo a $0. */
export function tablaSinInteres(monto: number, cuotas: number, inicio: string | null): FilaTabla[] {
  const base = Math.ceil(monto / Math.max(cuotas, 1));
  const filas: FilaTabla[] = [];
  let saldo = monto;
  for (let n = 1; n <= cuotas; n++) {
    const capital = n === cuotas ? saldo : Math.min(saldo, base);
    filas.push({
      numero: n,
      fecha: inicio ? sumarMeses(inicio, n - 1) : null,
      saldo_inicial_clp: saldo,
      interes_clp: 0,
      capital_clp: capital,
      costos_clp: 0,
      cuota_clp: capital,
      saldo_final_clp: saldo - capital,
    });
    saldo -= capital;
  }
  return filas;
}

export function TablaDesarrollo({
  filas,
  pagadas = 0,
  abierta = false,
  resumen = "Ver la tabla de desarrollo",
}: {
  filas: FilaTabla[];
  pagadas?: number;
  abierta?: boolean;
  resumen?: string;
}) {
  if (!filas.length) return null;
  const primera = filas[0];
  const conCostos = filas.some((f) => f.costos_clp > 0);
  const conFecha = filas.some((f) => f.fecha);
  const parte = primera.cuota_clp ? Math.round((primera.capital_clp / primera.cuota_clp) * 100) : 100;
  const total = filas.reduce(
    (t, f) => ({ interes: t.interes + f.interes_clp, capital: t.capital + f.capital_clp, costos: t.costos + f.costos_clp, cuota: t.cuota + f.cuota_clp }),
    { interes: 0, capital: 0, costos: 0, cuota: 0 },
  );
  return (
    <div className="grid gap-2">
      <p className="text-[14px] leading-snug text-suave">
        {parte >= 100 ? (
          <>
            <span className="font-medium text-defendida">El 100% de cada cuota baja tu deuda:</span> sin intereses, seguros ni comisiones.
          </>
        ) : (
          <>
            De tu primera cuota de <span className="cifra font-medium text-texto">{clp(primera.cuota_clp)}</span>, solo{" "}
            <span className="cifra font-medium text-texto">{clp(primera.capital_clp)}</span> ({parte}%) bajan tu deuda.
          </>
        )}
      </p>
      <details open={abierta} className="group overflow-hidden rounded-xl bg-panel ring-1 ring-linea ring-inset">
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2.5 text-[14px] font-medium select-none hover:bg-hover [&::-webkit-details-marker]:hidden">
          <span>
            {resumen} <span className="font-normal text-tenue">· {filas.length} cuota{filas.length > 1 ? "s" : ""}</span>
          </span>
          <IconoChevron className="h-4 w-4 flex-none text-suave transition-transform duration-200 group-open:rotate-90" />
        </summary>
        <div className="max-h-[420px] overflow-auto border-t border-linea">
          <table className="w-full min-w-[560px] text-right text-[13px] tabular-nums">
            <thead className="sticky top-0 bg-panel font-mono text-[10px] tracking-[0.08em] text-tenue uppercase">
              <tr className="border-b border-linea">
                <th scope="col" className="px-3 py-2 text-left font-normal">N°</th>
                {conFecha && <th scope="col" className="px-3 py-2 text-left font-normal">Fecha</th>}
                <th scope="col" className="px-3 py-2 font-normal">Interés</th>
                <th scope="col" className="px-3 py-2 font-normal">Baja tu deuda</th>
                {conCostos && <th scope="col" className="px-3 py-2 font-normal">Seguros y comisiones</th>}
                <th scope="col" className="px-3 py-2 font-normal">Cuota</th>
                <th scope="col" className="px-3 py-2 font-normal">Quedas debiendo</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => {
                const pagada = f.numero <= pagadas;
                return (
                  <tr key={f.numero} className={`border-b border-linea/60 last:border-0 ${pagada ? "bg-defendidabg/60" : ""}`}>
                    <td className="px-3 py-2 text-left text-suave">
                      {f.numero}
                      {pagada && <span className="ml-1.5 text-defendida" aria-label="pagada">✓</span>}
                    </td>
                    {conFecha && <td className="px-3 py-2 text-left text-suave">{f.fecha ? fecha(f.fecha) : ""}</td>}
                    <td className={`px-3 py-2 ${f.interes_clp ? "text-alerta" : "text-tenue"}`}>{clp(f.interes_clp)}</td>
                    <td className="px-3 py-2 font-medium text-defendida">{clp(f.capital_clp)}</td>
                    {conCostos && <td className="px-3 py-2 text-alerta">{clp(f.costos_clp)}</td>}
                    <td className="px-3 py-2 font-medium">{clp(f.cuota_clp)}</td>
                    <td className="px-3 py-2 text-suave">{clp(f.saldo_final_clp)}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="sticky bottom-0 bg-panel font-medium">
              <tr className="border-t border-linea">
                <th scope="row" className="px-3 py-2 text-left">Total</th>
                {conFecha && <td />}
                <td className="px-3 py-2">{clp(total.interes)}</td>
                <td className="px-3 py-2">{clp(total.capital)}</td>
                {conCostos && <td className="px-3 py-2">{clp(total.costos)}</td>}
                <td className="px-3 py-2">{clp(total.cuota)}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      </details>
    </div>
  );
}

function Dato({ titulo, valor, tono }: { titulo: string; valor: string; tono?: string }) {
  return (
    <div className="grid content-start gap-1">
      <dt className="font-mono text-[10px] tracking-[0.1em] text-tenue uppercase">{titulo}</dt>
      <dd className={`cifra text-[19px] leading-none font-medium tracking-[-0.03em] ${tono ?? ""}`}>{valor}</dd>
    </div>
  );
}

/** Lo que de verdad paga la persona con la propuesta de Quita: sin intereses ni comisiones. */
export function FichaPropuesta({ monto, cuotas }: { monto: number; cuotas: number }) {
  return (
    <section aria-labelledby="lo-que-pagas" className="grid gap-4">
      <h2 id="lo-que-pagas" className="subtitulo">
        Lo que pagas de verdad
      </h2>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 rounded-xl bg-panel px-5 py-4 shadow-panel sm:grid-cols-4">
        <Dato titulo="Costo total" valor={clp(monto)} tono="text-acento" />
        <Dato titulo="Plazo" valor={`${cuotas} ${cuotas > 1 ? "meses" : "pago"}`} />
        <Dato titulo="Intereses y comisiones" valor={clp(0)} tono="text-defendida" />
        <Dato titulo="CAE" valor="0%" tono="text-defendida" />
      </dl>
      <TablaDesarrollo filas={tablaSinInteres(monto, cuotas, null)} />
    </section>
  );
}

const TONO_VEREDICTO: Record<Comparacion["veredicto"], "ilegal" | "alerta" | "defendida"> = {
  no_negocies: "ilegal",
  no_firmes: "ilegal",
  revisa: "alerta",
  conviene: "defendida",
};

function Columna({ titulo, f, destacar }: { titulo: string; f: FichaCredito; destacar?: boolean }) {
  const filas: [string, string, string?][] = [
    ["Cuota al mes", clp(f.valor_cuota_clp)],
    ["Plazo", `${f.cuotas} ${f.cuotas > 1 ? "meses" : "pago"}`],
    ["Costo total", clp(f.costo_total_clp), destacar ? "text-acento" : undefined],
    ["Pagas sobre lo que debes", clp(f.sobre_capital_clp), f.sobre_capital_clp ? "text-alerta" : "text-defendida"],
    ["Tasa de interés anual", pct(f.tasa_anual_pct), f.supera_tmc ? "text-ilegal" : undefined],
    ["CAE (con todo)", pct(f.cae_pct), f.cae_pct > f.tasa_anual_pct ? "text-alerta" : undefined],
  ];
  return (
    <div className="grid content-start gap-2 rounded-xl bg-panel px-4 py-3.5 shadow-panel">
      <p className="rotulo">{titulo}</p>
      <dl className="grid gap-1.5 text-[14px]">
        {filas.map(([k, v, tono]) => (
          <div key={k} className="flex items-baseline justify-between gap-3">
            <dt className="text-suave">{k}</dt>
            <dd className={`cifra font-medium ${tono ?? ""}`}>{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function Contraoferta({
  casoId,
  deudaId,
  acreedor,
  propuesta,
}: {
  casoId: string;
  deudaId: string;
  acreedor: string;
  propuesta: { cuotas: number; cuota_clp: number };
}) {
  const [cuotas, setCuotas] = useState("24");
  const [cuota, setCuota] = useState("");
  const [costos, setCostos] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [r, setR] = useState<Comparacion | null>(null);
  const [error, setError] = useState<{ titulo: string; motivos: string[] } | null>(null);

  async function revisar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!solo(cuotas) || !solo(cuota)) {
      setError({ titulo: "Faltan datos", motivos: ["Escribe el número de cuotas y el valor de cada cuota que te ofrecieron."] });
      return;
    }
    setOcupado(true);
    try {
      setR(
        await api<Comparacion>(`/casos/${casoId}/ofertas/comparar`, {
          method: "POST",
          body: { deuda_id: deudaId, cuotas: solo(cuotas), valor_cuota_clp: solo(cuota), costos_mensuales_clp: solo(costos), propuesta },
        }),
      );
    } catch (err) {
      setR(null);
      setError(mensajeHumano(err, "acuerdo"));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <details className="group overflow-hidden rounded-xl bg-panel shadow-panel">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-5 py-3 text-[15px] font-medium tracking-[-0.01em] transition-colors duration-150 select-none hover:bg-hover group-open:border-b group-open:border-linea [&::-webkit-details-marker]:hidden">
        ¿{acreedor} te ofreció otra cosa?
        <IconoChevron className="h-[18px] w-[18px] flex-none text-suave transition-transform duration-200 ease-[var(--ease-suave)] group-open:rotate-90" />
      </summary>
      <div className="grid gap-5 px-5 pt-4 pb-5">
        <p className="text-[15px] text-texto">
          Una repactación suele bajar la cuota alargando el plazo y sumando seguros o comisiones. Escribe lo que te ofrecieron y te
          mostramos el costo total, la CAE y cuánto pagas de más.
        </p>
        <form onSubmit={revisar} className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <CampoCifra etiqueta="Número de cuotas" valor={cuotas} onCambio={(v) => setCuotas(String(Math.min(solo(v), 120) || ""))} />
            <CampoCifra etiqueta="Valor de cada cuota" prefijo="$" valor={cuota} onCambio={(v) => setCuota(miles(solo(v)))} />
            <CampoCifra
              etiqueta="Seguros y comisiones"
              prefijo="$"
              valor={costos}
              onCambio={(v) => setCostos(miles(solo(v)))}
              ayuda="Al mes. Opcional: están en la hoja resumen."
            />
          </div>
          <Boton type="submit" variante="secundario" cargando={ocupado} className="w-full sm:w-fit">
            Revisar la oferta
          </Boton>
        </form>
        {error && <Aviso tono="alerta" titulo={error.titulo} motivos={error.motivos} />}
        {r && (
          <div aria-live="polite" className="grid gap-4">
            <Aviso tono={TONO_VEREDICTO[r.veredicto]} titulo={r.titulo} motivos={r.motivos} />
            <div className="grid gap-3 sm:grid-cols-2">
              {r.propuesta && <Columna titulo="Propuesta de Quita" f={r.propuesta} />}
              <Columna titulo={`Oferta de ${acreedor}`} f={r.oferta} destacar />
            </div>
            <p className="text-xs text-tenue">
              Se compara contra lo que la ley permite cobrar: {clp(r.debes_clp)} (capital y gastos permitidos).
              {r.oferta.tasa_maxima?.certificado ? ` Tasa máxima convencional según el certificado CMF ${r.oferta.tasa_maxima.certificado}.` : ""}
            </p>
            <TablaDesarrollo filas={r.oferta.tabla} resumen={`Ver la tabla de desarrollo de ${acreedor}`} />
          </div>
        )}
      </div>
    </details>
  );
}
