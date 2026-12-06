"use client";

/**
 * "Me ofrecieron otra cosa": el acreedor contesta con su propia oferta y Quita la revisa antes de que
 * la persona la firme.
 *
 *   <MeOfrecieron casoId deudaId acreedor cuotaMax propia>
 *       La persona escribe cuántas cuotas, de cuánto, y si le suman gastos de cobranza aparte.
 *       POST /casos/{id}/ofertas/validar {deuda_id, monto_clp: cuotas × cuota + gastos, cuotas}
 *       (R07: techo legal de la deuda y deudas posiblemente prescritas). Además, en el front, la cuota
 *       contra la cuota máxima del plan (R11). Veredicto:
 *         "No la firmes" con los motivos, o "Te conviene" con "Aceptarla y pagar la 1ª cuota"
 *         (useCerrarAcuerdo: registra el acuerdo con R07 otra vez y crea el cobro).
 *       Validar no registra nada; el backend anota el evento oferta_validada en la línea de tiempo.
 *   Mismo desplegable que "¿Ya aceptó?": tarjeta de 12 px, filete al abrirse.
 */
import { useId, useState } from "react";
import { useCerrarAcuerdo } from "@/components/acuerdo/aceptado";
import { IconoAlerta, IconoCheck, IconoChevron } from "@/components/iconos";
import { Revelar } from "@/components/movimiento";
import { Aviso, Boton } from "@/components/ui";
import { api, clp, ErrorApi, mensajeHumano, type Validacion } from "@/lib/api";

type Veredicto = { conviene: boolean; motivos: string[]; total: number; cuota: number; cuotas: number };

const numero = (t: string) => Number(t.replace(/\D/g, "")) || 0;

/** Los motivos de R07 en castellano. El techo es el menor entre el máximo legal y el que autorizó la persona (D29). */
function motivosR07(v: Validacion, total: number): string[] {
  return v.motivos.map((m) =>
    /supera el techo/i.test(m) && v.techo_clp != null
      ? `En total te piden ${clp(total)}. Por esta deuda no corresponde pagar más de ${clp(v.techo_clp)}: ni más de lo que la ley permite cobrar (capital y solo los gastos que permite) ni más de lo que autorizaste.`
      : mensajeHumano(new ErrorApi(422, "", { ...v, motivos: [m] }), "acuerdo").motivos[0],
  );
}

function Monto({ id, etiqueta, valor, onChange, ayuda, prefijo = true }: { id: string; etiqueta: string; valor: string; onChange: (v: string) => void; ayuda?: string; prefijo?: boolean }) {
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-texto">
        {etiqueta}
      </label>
      <div className="flex items-baseline gap-1 rounded-[10px] bg-hover px-3.5 py-2.5 ring-1 ring-linea transition-shadow duration-150 ring-inset focus-within:bg-panel focus-within:ring-2 focus-within:ring-acento">
        {prefijo && <span className="text-[17px] text-tenue">$</span>}
        <input
          id={id}
          inputMode="numeric"
          autoComplete="off"
          value={valor ? numero(valor).toLocaleString("es-CL") : ""}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 9))}
          aria-describedby={ayuda ? `${id}-ayuda` : undefined}
          className="w-full bg-transparent text-[19px] font-medium tracking-[-0.03em] tabular-nums outline-none!"
        />
      </div>
      {ayuda && (
        <p id={`${id}-ayuda`} className="text-[13px] text-suave">
          {ayuda}
        </p>
      )}
    </div>
  );
}

export function MeOfrecieron({
  casoId,
  deudaId,
  acreedor,
  cuotaMax,
  propia,
}: {
  casoId: string;
  deudaId: string;
  acreedor: { nombre: string; rut: string } | null;
  cuotaMax: number;
  /** La propuesta que Quita redactó, para comparar. */
  propia: { monto_clp: number; cuotas: number };
}) {
  const base = useId();
  const nombre = acreedor?.nombre ?? "tu acreedor";
  const [cuotas, setCuotas] = useState("");
  const [cuota, setCuota] = useState("");
  const [gastos, setGastos] = useState("");
  const [revisando, setRevisando] = useState(false);
  const [veredicto, setVeredicto] = useState<Veredicto | null>(null);
  const [fallo, setFallo] = useState<{ titulo: string; motivos: string[] } | null>(null);
  const cierre = useCerrarAcuerdo(casoId, deudaId, acreedor);

  const nCuotas = Math.min(numero(cuotas), 120);
  const nCuota = numero(cuota);
  const nGastos = numero(gastos);
  const completa = nCuotas >= 1 && nCuota > 0;
  const total = nCuotas * nCuota + nGastos;

  const cambiar = (set: (v: string) => void) => (v: string) => {
    set(v);
    setVeredicto(null);
    setFallo(null);
  };

  async function revisar(e: React.FormEvent) {
    e.preventDefault();
    if (!completa) return;
    setRevisando(true);
    setFallo(null);
    setVeredicto(null);
    try {
      const v = await api<Validacion>(`/casos/${casoId}/ofertas/validar`, {
        method: "POST",
        body: { deuda_id: deudaId, monto_clp: total, cuotas: nCuotas },
      });
      const motivos = v.ok ? [] : motivosR07(v, total);
      // Los gastos se pagan con la 1ª cuota: es lo que sale del sueldo ese mes.
      const primera = nCuota + nGastos;
      if (cuotaMax > 0 && primera > cuotaMax)
        motivos.push(
          nGastos > 0 && nCuota <= cuotaMax
            ? `Con los gastos, el primer mes pagas ${clp(primera)} y tu cuota máxima es ${clp(cuotaMax)}.`
            : `La cuota de ${clp(nCuota)} no cabe en tu sueldo: tu cuota máxima es ${clp(cuotaMax)}.`,
        );
      setVeredicto({ conviene: motivos.length === 0, motivos, total, cuota: nCuota, cuotas: nCuotas });
    } catch (err) {
      setFallo(mensajeHumano(err, "acuerdo"));
    } finally {
      setRevisando(false);
    }
  }

  const masQuePropia = veredicto ? veredicto.total - propia.monto_clp : 0;

  return (
    <details className="group overflow-hidden rounded-xl bg-panel shadow-panel">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-5 py-3 text-[15px] font-medium tracking-[-0.01em] transition-colors duration-150 select-none hover:bg-hover group-open:border-b group-open:border-linea [&::-webkit-details-marker]:hidden">
        {nombre} me ofreció otra cosa
        <IconoChevron className="h-[18px] w-[18px] flex-none text-suave transition-transform duration-200 ease-[var(--ease-suave)] group-open:rotate-90" />
      </summary>
      <form onSubmit={revisar} className="grid gap-4 px-5 pt-4 pb-5">
        <p className="text-[15px] text-texto">Escribe lo que te ofrecieron. Quita lo revisa con la ley y con tu sueldo antes de que firmes.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Monto id={`${base}-cuotas`} etiqueta="Número de cuotas" valor={cuotas} onChange={cambiar(setCuotas)} prefijo={false} />
          <Monto id={`${base}-cuota`} etiqueta="Monto de cada cuota" valor={cuota} onChange={cambiar(setCuota)} />
        </div>
        <Monto
          id={`${base}-gastos`}
          etiqueta="Gastos de cobranza aparte (si te los cobran)"
          valor={gastos}
          onChange={cambiar(setGastos)}
          ayuda="Déjalo vacío si la oferta no suma gastos."
        />
        {completa && (
          <p className="text-[13px] text-suave">
            En total pagarías <span className="cifra font-medium text-texto">{clp(total)}</span>.
          </p>
        )}
        <Boton variante="secundario" type="submit" cargando={revisando} disabled={!completa} className="w-full sm:w-fit">
          {revisando ? "Revisando con la ley…" : "Revisar la oferta"}
        </Boton>

        <div aria-live="polite">
          <Revelar visible={veredicto != null} id={`${base}-veredicto`}>
            {veredicto && (
              <div className="grid gap-4">
                {veredicto.conviene ? (
                  <div className="flex gap-3 rounded-xl bg-defendidabg px-4 py-4 text-defendida ring-1 ring-defendida/15 ring-inset">
                    <IconoCheck className="mt-0.5 h-5 w-5 flex-none" />
                    <div className="grid gap-1">
                      <p className="text-[17px] font-medium tracking-[-0.02em]">Te conviene</p>
                      <p className="text-[15px] text-texto">
                        {veredicto.cuotas > 1 ? `${veredicto.cuotas} cuotas de ${clp(veredicto.cuota)}` : `Un pago de ${clp(veredicto.cuota)}`}: está dentro de lo que la ley permite cobrarte
                        {cuotaMax > 0 ? " y cabe en tu sueldo" : ""}.
                        {masQuePropia > 0 && ` Son ${clp(masQuePropia)} más que tu propuesta, así que puedes pedir menos.`}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div role="alert" className="grid gap-2.5 rounded-xl bg-ilegalbg px-4 py-4 text-ilegal ring-1 ring-ilegal/15 ring-inset">
                    <p className="flex items-center gap-2 text-[17px] font-medium tracking-[-0.02em]">
                      <IconoAlerta className="h-5 w-5 flex-none" />
                      No la firmes
                    </p>
                    <ul className="grid gap-1.5 text-[15px] text-texto">
                      {veredicto.motivos.map((m) => (
                        <li key={m}>{m}</li>
                      ))}
                    </ul>
                    <p className="text-[15px] text-texto">Responde con tu propuesta de arriba: es la que cumple la ley.</p>
                  </div>
                )}
                {veredicto.conviene && (
                  <>
                    <p className="flex items-start gap-2 text-[13px] leading-snug font-medium text-alerta">
                      <span className="mt-[5px] h-1.5 w-1.5 flex-none rounded-full bg-alerta" aria-hidden="true" />
                      En esta demo, la aceptación del acreedor es simulada.
                    </p>
                    <Boton
                      onClick={() => cierre.cerrar({ monto_clp: veredicto.total, cuotas: veredicto.cuotas })}
                      cargando={cierre.ocupado}
                      disabled={!acreedor}
                      className="w-full whitespace-normal! sm:w-fit max-sm:h-auto! max-sm:min-h-11 max-sm:py-2.5"
                    >
                      {cierre.ocupado ? "Registrando el acuerdo…" : "Aceptarla y pagar la 1ª cuota"}
                    </Boton>
                    {cierre.fallo && <Aviso tono="ilegal" titulo={cierre.fallo.titulo} motivos={cierre.fallo.motivos} />}
                  </>
                )}
              </div>
            )}
          </Revelar>
          {fallo && <Aviso tono="ilegal" titulo={fallo.titulo} motivos={fallo.motivos} />}
        </div>
      </form>
    </details>
  );
}
