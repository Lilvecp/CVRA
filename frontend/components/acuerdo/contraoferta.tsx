"use client";

/**
 * "Me ofrecieron otra cosa" (spec 8.6): el acreedor rara vez acepta tal cual; lo normal es que conteste
 * con otras cuotas ("te damos 8 cuotas de $25.000"). La persona escribe la cuota y cuántas cuotas, y
 * Quita la revisa antes de que acepte.
 *
 *   <Contraoferta casoId deudaId acreedor propuesta cuotaMax informe?>
 *       POST /casos/{id}/ofertas/validar {deuda_id, monto_clp (TOTAL = cuota × cuotas), cuotas}.
 *       Ese endpoint aplica R07 (el total contra el máximo de la deuda, techo_clp también es un TOTAL);
 *       la cuota contra el tope del sueldo (cuotaMax, el ?cuota= del plan) se compara aquí, con la misma
 *       cuenta que R11 en la voz: round(total / cuotas). Si conviene, registra con el mismo camino que
 *       "¿… ya aceptó?" (useRegistrarYPagar), con los valores de la contraoferta.
 *   La comparación (contraoferta, tu propuesta, tu deuda en el informe) es solo aritmética del front.
 */
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { type Acreedor, useRegistrarYPagar } from "@/components/acuerdo/aceptado";
import { IconoAlerta, IconoCheck } from "@/components/iconos";
import { Revelar } from "@/components/movimiento";
import { Aviso, Boton, TONO } from "@/components/ui";
import { api, clp, mensajeHumano, motivoLegible, type Validacion } from "@/lib/api";

type Fallo = { titulo: string; motivos: string[] };
type Revisada = { cuota: number; cuotas: number; total: number; ley: Validacion };

/** Un motivo del motor se muestra tal cual; solo si trae códigos de regla o ids pasa por la traducción del front. */
const CON_CODIGOS = /\bR\d{2}b?\b|\b(cas|deu|acu|pag|hal|sus|evt|doc|mock)_[\w-]+/i;
const motivoSimple = (m: string) => (CON_CODIGOS.test(m) ? motivoLegible(m) : m.trim());

const aNumero = (texto: string, max: number): number | null => {
  const d = texto.replace(/\D/g, "").slice(0, max);
  return d ? Number(d) : null;
};

const plazo = (cuotas: number, cuota: number) => (cuotas > 1 ? `${cuotas} cuotas de ${clp(cuota)}` : `Pago único de ${clp(cuota)}`);

/** "$10.100 más que" / "$10.100 menos que" / "lo mismo que". */
function diferencia(a: number, b: number): string {
  if (a === b) return "lo mismo que";
  return `${clp(Math.abs(a - b))} ${a > b ? "más" : "menos"} que`;
}

/** "$12.980 más baja que" / "$12.980 más alta que" / "igual a". */
function diferenciaCuota(a: number, b: number): string {
  if (a === b) return "igual a";
  return `${clp(Math.abs(a - b))} más ${a > b ? "alta" : "baja"} que`;
}

/** Campo numérico con formato es-CL mientras se escribe (sin que el cursor salte al corregir un dígito). */
function CampoNumero({
  id,
  etiqueta,
  valor,
  onCambio,
  prefijo,
  sufijo,
  maxDigitos,
  error,
  refInput,
}: {
  id: string;
  etiqueta: string;
  valor: number | null;
  onCambio: (n: number | null) => void;
  prefijo?: string;
  sufijo?: string;
  maxDigitos: number;
  error?: string | null;
  refInput?: React.RefObject<HTMLInputElement | null>;
}) {
  const propio = useRef<HTMLInputElement | null>(null);
  const el = refInput ?? propio;
  const digitosAntes = useRef<number | null>(null);
  const idError = `${id}-error`;

  useLayoutEffect(() => {
    const input = el.current;
    const n = digitosAntes.current;
    digitosAntes.current = null;
    if (!input || n == null || document.activeElement !== input) return;
    let pos = 0;
    for (let vistos = 0; pos < input.value.length && vistos < n; pos++) if (/\d/.test(input.value[pos])) vistos++;
    input.setSelectionRange(pos, pos);
  });

  return (
    <div className="grid content-start gap-1.5">
      <label htmlFor={id} className="text-[13px] text-suave">
        {etiqueta}
      </label>
      <div
        className={`flex h-14 items-center gap-1.5 rounded-[10px] bg-panel px-4 transition-shadow duration-150 ${
          error ? "shadow-[inset_0_0_0_2px_var(--c-ilegal)]" : "shadow-panel focus-within:shadow-[inset_0_0_0_2px_var(--c-acento)]"
        }`}
      >
        {prefijo && (
          <span className="text-[18px] text-tenue" aria-hidden="true">
            {prefijo}
          </span>
        )}
        <input
          ref={el}
          id={id}
          name={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={valor == null ? "" : valor.toLocaleString("es-CL")}
          onChange={(e) => {
            const t = e.target;
            digitosAntes.current = t.value.slice(0, t.selectionStart ?? t.value.length).replace(/\D/g, "").length;
            onCambio(aNumero(t.value, maxDigitos));
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? idError : undefined}
          placeholder="0"
          className="cifra w-full min-w-0 bg-transparent text-[20px] font-medium tracking-[-0.03em] text-texto outline-none placeholder:text-tenue/60 focus-visible:outline-none"
        />
        {sufijo && <span className="text-[15px] text-tenue">{sufijo}</span>}
      </div>
      {error && (
        <p id={idError} className="flex items-center gap-1.5 text-[13px] font-medium text-ilegal">
          <IconoAlerta className="h-4 w-4 flex-none" />
          {error}
        </p>
      )}
    </div>
  );
}

export function Contraoferta({
  casoId,
  deudaId,
  acreedor,
  propuesta,
  cuotaMax,
  informe,
}: {
  casoId: string;
  deudaId: string;
  acreedor: Acreedor | null;
  /** La propuesta de Quita: total, cuotas y cuota. */
  propuesta: { monto_clp: number; cuotas: number; cuota_clp: number };
  /** Tope de cuota del plan (lo que cabe en el sueldo). 0 si no se conoce. */
  cuotaMax: number;
  /** Lo que dice el informe CMF de esta deuda (capital + gastos de cobranza cobrados), si se conoce. */
  informe: number | null;
}) {
  const base = useId();
  const idPanel = `${base}-panel`;
  const [abierto, setAbierto] = useState(false);
  const [cuota, setCuota] = useState<number | null>(null);
  const [cuotas, setCuotas] = useState<number | null>(null);
  const [errores, setErrores] = useState<{ cuota?: string; cuotas?: string }>({});
  const [revisando, setRevisando] = useState(false);
  const [revisada, setRevisada] = useState<Revisada | null>(null);
  const [falloRevision, setFalloRevision] = useState<Fallo | null>(null);
  const pedido = useRef(0);
  const primerCampo = useRef<HTMLInputElement | null>(null);
  const { registrarYPagar, ocupado, fallo } = useRegistrarYPagar({ casoId, deudaId, acreedor });
  const nombre = acreedor?.nombre ?? "tu acreedor";
  const total = cuota && cuotas ? cuota * cuotas : null;

  useEffect(() => {
    if (abierto) primerCampo.current?.focus();
  }, [abierto]);

  /** Cambiar un número deja sin efecto la revisión anterior (era de otra oferta). */
  function cambiar(set: (n: number | null) => void, campo: "cuota" | "cuotas") {
    return (n: number | null) => {
      set(n);
      pedido.current++;
      setRevisada(null);
      setFalloRevision(null);
      setRevisando(false);
      setErrores((e) => ({ ...e, [campo]: undefined }));
    };
  }

  async function revisar(e: React.FormEvent) {
    e.preventDefault();
    const faltan = {
      cuota: cuota ? undefined : "Escribe la cuota que te ofrecieron.",
      cuotas: cuotas ? undefined : "Escribe cuántas cuotas son.",
    };
    setErrores(faltan);
    if (!cuota || !cuotas) return;
    const yo = ++pedido.current;
    const oferta = { cuota, cuotas, total: cuota * cuotas };
    setRevisando(true);
    setRevisada(null);
    setFalloRevision(null);
    try {
      const ley = await api<Validacion>(`/casos/${casoId}/ofertas/validar`, {
        method: "POST",
        body: { deuda_id: deudaId, monto_clp: oferta.total, cuotas: oferta.cuotas },
      });
      if (yo === pedido.current) setRevisada({ ...oferta, ley });
    } catch (err) {
      if (yo === pedido.current) setFalloRevision(mensajeHumano(err, "general"));
    } finally {
      if (yo === pedido.current) setRevisando(false);
    }
  }

  // Veredicto: la ley (backend, R07 sobre el total) y la cuota contra el tope del sueldo (aritmética).
  // total = cuota × cuotas, así que round(total / cuotas) (la cuenta de R11) es la misma cuota escrita.
  const cabe = revisada && cuotaMax > 0 ? revisada.cuota <= cuotaMax : null;
  const conviene = revisada ? revisada.ley.ok && cabe !== false : false;
  const motivos: string[] = [];
  if (revisada && !conviene) {
    // La cuota y su tope van juntos; después, lo que dijo el motor.
    if (cabe === false) motivos.push(`La cuota de ${clp(revisada.cuota)} al mes no cabe en tu sueldo.`, `Lo máximo que cabe en tu sueldo es ${clp(cuotaMax)} al mes.`);
    for (const m of revisada.ley.motivos.map(motivoSimple)) if (!motivos.includes(m)) motivos.push(m);
    // Solo si el total es lo que pasa el máximo: una deuda posiblemente prescrita también trae techo_clp.
    // Si el motor ya nombró ese techo ("supera el techo de $189.900"), no se repite.
    const techo = revisada.ley.techo_clp;
    if (!revisada.ley.ok && techo != null && revisada.total > techo && !motivos.some((m) => m.includes(clp(techo))))
      motivos.push(`Quita acepta como máximo ${clp(techo)} en total por esta deuda.`);
  }
  const tono = TONO[conviene ? "defendida" : "ilegal"];

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <Boton
          variante="secundario"
          onClick={() => setAbierto((v) => !v)}
          aria-expanded={abierto}
          aria-controls={idPanel}
          className="w-full sm:w-fit"
        >
          Me ofrecieron otra cosa
        </Boton>
        <p className="text-sm text-suave">¿Te contestaron con otras cuotas? Revísalas antes de aceptar.</p>
      </div>

      <Revelar visible={abierto} id={idPanel}>
        <section id={idPanel} aria-labelledby={`${base}-titulo`} className="grid gap-5 rounded-xl bg-panel px-5 pt-4 pb-5 shadow-panel">
          <div className="grid gap-1">
            <h3 id={`${base}-titulo`} className="text-[15px] font-medium tracking-[-0.01em] text-texto">
              ¿Qué te ofreció {nombre}?
            </h3>
            <p className="text-sm text-suave">Escribe la cuota y cuántas cuotas. La revisamos con la ley y con tu sueldo antes de que aceptes.</p>
          </div>

          <form onSubmit={revisar} noValidate className="grid gap-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <CampoNumero
                id={`${base}-cuota`}
                etiqueta="Cuota mensual"
                prefijo="$"
                valor={cuota}
                onCambio={cambiar(setCuota, "cuota")}
                maxDigitos={9}
                error={errores.cuota}
                refInput={primerCampo}
              />
              <CampoNumero
                id={`${base}-cuotas`}
                etiqueta="Número de cuotas"
                sufijo="cuotas"
                valor={cuotas}
                onCambio={cambiar(setCuotas, "cuotas")}
                maxDigitos={3}
                error={errores.cuotas}
              />
            </div>
            <p className="text-[15px] text-suave">
              Total:{" "}
              {total ? (
                <>
                  {cuotas} × {clp(cuota ?? 0)} = <span className="cifra font-medium text-texto">{clp(total)}</span>
                </>
              ) : (
                "escribe la cuota y el número de cuotas"
              )}
            </p>
            <Boton type="submit" variante="secundario" cargando={revisando} className="w-full sm:w-fit">
              {revisando ? "Revisando la oferta…" : "Revisar esta oferta"}
            </Boton>
          </form>

          {/* El veredicto se anuncia al lector de pantalla; la tabla de abajo no, para no leer cifras de más. */}
          <div aria-live="polite" aria-atomic="true">
            {falloRevision && <Aviso tono="alerta" titulo={falloRevision.titulo} motivos={falloRevision.motivos} />}
            {revisada && (
              <div className={`grid gap-1.5 rounded-xl px-4 py-3.5 ${tono.suave}`}>
                <p className="flex items-start gap-2 text-[15px] font-medium">
                  {conviene ? <IconoCheck className="mt-px h-[18px] w-[18px] flex-none" /> : <IconoAlerta className="mt-px h-[18px] w-[18px] flex-none" />}
                  {conviene
                    ? cabe
                      ? `Te conviene: cabe en tu tope de ${clp(cuotaMax)} al mes`
                      : "Puedes aceptarla: pasó la revisión con la ley"
                    : "No la firmes todavía"}
                </p>
                {motivos.length > 0 && (
                  <ul className="grid gap-0.5 pl-[26px] text-sm text-texto">
                    {motivos.map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          {revisada && (
            <div className="grid gap-2">
              <h4 className="rotulo">Comparación</h4>
              <dl className="grid text-[15px]">
                {[
                  { etiqueta: `Lo que te ofrece ${nombre}`, total: revisada.total, detalle: plazo(revisada.cuotas, revisada.cuota), fuerte: true },
                  { etiqueta: "Tu propuesta", total: propuesta.monto_clp, detalle: plazo(propuesta.cuotas, propuesta.cuota_clp) },
                  ...(informe ? [{ etiqueta: "Tu deuda en el informe CMF", total: informe, detalle: null }] : []),
                ].map((f) => (
                  <div key={f.etiqueta} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 border-t border-linea py-2.5">
                    <dt className={f.fuerte ? "font-medium text-texto" : "text-suave"}>{f.etiqueta}</dt>
                    <dd className={`cifra text-right ${f.fuerte ? "font-medium text-texto" : "text-texto"}`}>{clp(f.total)}</dd>
                    {f.detalle && <dd className="col-span-2 text-sm text-suave">{f.detalle}</dd>}
                  </div>
                ))}
              </dl>
              <p className="text-sm text-suave">
                En total pagarías {diferencia(revisada.total, propuesta.monto_clp)} con tu propuesta
                {informe ? ` y ${diferencia(revisada.total, informe)} tu deuda en el informe` : ""}.
                {revisada.cuota !== propuesta.cuota_clp ? ` La cuota es ${diferenciaCuota(revisada.cuota, propuesta.cuota_clp)} la de tu propuesta.` : ""}
              </p>
            </div>
          )}

          {revisada && conviene && (
            <div className="grid gap-3 border-t border-linea pt-4">
              <p className="text-[15px] text-texto">
                Registramos este acuerdo, lo revisamos otra vez con la ley y creamos el cobro de la 1ª cuota. El pago va directo al RUT de {nombre} que aparece en tu informe CMF.
              </p>
              <Boton
                variante="secundario"
                onClick={() => registrarYPagar({ monto_clp: revisada.total, cuotas: revisada.cuotas })}
                cargando={ocupado}
                disabled={!acreedor}
                className="w-full whitespace-normal! sm:w-fit max-sm:h-auto! max-sm:min-h-11 max-sm:py-2.5"
              >
                {ocupado ? "Registrando el acuerdo…" : "Sí, registrar este acuerdo y pagar la 1ª cuota"}
              </Boton>
              {fallo && <Aviso tono="ilegal" titulo={fallo.titulo} motivos={fallo.motivos} />}
            </div>
          )}
        </section>
      </Revelar>
    </div>
  );
}
