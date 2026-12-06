"use client";

// Etapa 1 · paso 4 (wireframe "Repactación y pago"): propuesta validada por R07, mensaje listo
// para enviar y, cuando el acreedor acepta, acuerdo + pago de la 1ª cuota con Payku.
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { IconoCheck, IconoExterno } from "@/components/iconos";
import { Movil, MovilCargando, MovilError } from "@/components/quita";
import { Aviso, Boton, Girando, Tarjeta } from "@/components/ui";
import { api, clp, type Acuerdo, type CasoCompleto, type Pago } from "@/lib/api";
import type { Propuesta } from "@/lib/quita";

export default function Repactacion() {
  const { id } = useParams<{ id: string }>();
  const busqueda = useSearchParams();
  const router = useRouter();
  const deudaId = busqueda.get("deuda") ?? "";
  const cuotaMax = Number(busqueda.get("cuota") ?? 0);
  const [propuesta, setPropuesta] = useState<Propuesta | null>(null);
  const [acreedor, setAcreedor] = useState<{ nombre: string; rut: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorPago, setErrorPago] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [pagando, setPagando] = useState(false);
  const pedida = useRef(false);

  useEffect(() => {
    if (pedida.current || !deudaId) return;
    pedida.current = true; // una sola propuesta por visita (React monta dos veces en desarrollo)
    const clave = `quita:${id}:propuesta:${deudaId}`;
    (async () => {
      try {
        const completo = await api<CasoCompleto>(`/casos/${id}/completo`);
        const deuda = completo.deudas.find((d) => d.id === deudaId);
        if (deuda) setAcreedor({ nombre: deuda.acreedor, rut: deuda.rut_acreedor });
        const guardada = sessionStorage.getItem(clave);
        if (guardada) return setPropuesta(JSON.parse(guardada));
        const p = await api<Propuesta>(`/casos/${id}/propuesta-repactacion`, { method: "POST", body: { deuda_id: deudaId, cuota_max_clp: cuotaMax } });
        sessionStorage.setItem(clave, JSON.stringify(p));
        setPropuesta(p);
      } catch (e) {
        setError((e as Error).message);
      }
    })();
  }, [id, deudaId, cuotaMax]);

  async function copiar() {
    if (!propuesta) return;
    await navigator.clipboard.writeText(propuesta.texto_corto);
    setCopiado(true);
    setTimeout(() => setCopiado(false), 1600);
  }

  // En la demo la aceptación del acreedor es simulada; el acuerdo lo revalida R07 y el pago, R08.
  async function aceptarYPagar() {
    if (!propuesta || !acreedor) return;
    setPagando(true);
    setErrorPago(null);
    try {
      const { monto_clp, cuotas } = propuesta.propuesta;
      const acuerdo = await api<Acuerdo>(`/casos/${id}/acuerdos`, { method: "POST", body: { deuda_id: deudaId, monto_clp, cuotas } });
      const pago = await api<Pago>(`/casos/${id}/pagos`, { method: "POST", body: { acuerdo_id: acuerdo.id, beneficiario_rut: acreedor.rut } });
      router.push(`/casos/${id}/pago/${pago.id}`);
    } catch (e) {
      setErrorPago((e as Error).message);
      setPagando(false);
    }
  }

  if (!deudaId) return <MovilError mensaje="Elige la deuda a repactar desde tu plan." />;
  if (error) return <MovilError mensaje={error} />;
  if (!propuesta) return <MovilCargando texto="Redactando la propuesta y validándola con la ley…" />;

  const { monto_clp, cuotas, cuota_clp } = propuesta.propuesta;

  return (
    <Movil titulo="Propuesta" atras={`/mi/${id}/plan`}>
      <Tarjeta className="p-5">
        <p className="text-sm text-suave">Propuesta a {acreedor?.nombre ?? "tu acreedor"}</p>
        <p className="cifra mt-1 text-[34px] leading-tight font-semibold tracking-tight">{clp(monto_clp)}</p>
        <p className="text-suave">
          {cuotas > 1 ? `${cuotas} cuotas de ${clp(cuota_clp)}` : "Pago único"} · sin gastos de cobranza
        </p>
        <p className="mt-3 flex items-center gap-2 rounded-xl bg-defendidabg px-3 py-2 text-sm font-semibold text-defendida">
          <IconoCheck className="h-4 w-4 flex-none" /> Validada por la ley antes de enviarla (R07)
        </p>
      </Tarjeta>

      <Tarjeta className="grid gap-3 p-5">
        <p className="text-sm text-suave">Mensaje listo para WhatsApp o correo</p>
        <p className="rounded-2xl rounded-br-md bg-[#dcf8c6] p-3 text-sm whitespace-pre-line">{propuesta.texto_corto}</p>
        <div className="grid grid-cols-2 gap-2">
          <Boton variante="secundario" onClick={copiar}>
            {copiado ? "Copiado" : "Copiar"}
          </Boton>
          <Boton variante="secundario" href={`/api/backend/casos/${id}/documentos/${propuesta.id}`} externo>
            Ver documento <IconoExterno className="h-4 w-4" />
          </Boton>
        </div>
      </Tarjeta>

      {errorPago && <Aviso titulo="No pudimos generar el pago" motivos={[errorPago]} />}

      <Boton href={`/mi/${id}/llamada?deuda=${deudaId}&cuota=${cuotaMax}`} className="h-12 text-base">
        Que Quita negocie por mí
      </Boton>
      <Boton variante="secundario" onClick={aceptarYPagar} disabled={pagando || !acreedor}>
        {pagando && <Girando />}
        {pagando ? "Creando el cobro…" : "El acreedor ya aceptó · pagar 1ª cuota"}
      </Boton>
      <p className="text-center text-xs text-tenue">Quita llama al acreedor por voz con tu cuota máxima como techo. El pago va directo al RUT del acreedor de tu informe CMF.</p>
    </Movil>
  );
}
