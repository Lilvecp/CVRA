"use client";

/**
 * "¿{acreedor} ya aceptó?" (spec 8.6, punto 5). Desplegable cerrado a propósito: registrar el acuerdo
 * y crear el cobro es la única acción con consecuencias de la pantalla.
 *
 *   <YaAcepto casoId deudaId acreedor propuesta>
 *       POST /acuerdos {deuda_id, monto_clp, cuotas} y POST /pagos {acuerdo_id, beneficiario_rut}
 *       (el RUT del acreedor del informe), y avanza a /mi/{id}/pago/{pago.id}.
 *       Si el acuerdo se registró pero el cobro falló, el reintento solo crea el cobro.
 *   Tarjeta de 12 px con filete; al abrirse, un filete separa la pregunta del contenido.
 *
 *   useRegistrarYPagar({ casoId, deudaId, acreedor }) → { registrarYPagar(oferta), ocupado, fallo }
 *       El mismo camino para la propuesta de Quita y para la contraoferta del acreedor (contraoferta.tsx).
 */
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { IconoChevron } from "@/components/iconos";
import { Aviso, Boton } from "@/components/ui";
import { api, ErrorApi, mensajeHumano, type Acuerdo, type Pago } from "@/lib/api";
import { reglaHumana } from "@/lib/quita";

export type Fallo = { titulo: string; motivos: string[] };
export type Acreedor = { nombre: string; rut: string };
export type Oferta = { monto_clp: number; cuotas: number };

const CODIGO = /^R\d{2}b?$/;

/** 422 al registrar: la ley no permite el acuerdo. Los motivos salen en castellano, sin códigos. */
function falloAcuerdo(e: unknown): Fallo {
  if (e instanceof ErrorApi && e.status === 422) {
    const crudos = e.validacion?.motivos ?? [];
    const sueltos = crudos.filter((m) => CODIGO.test(m.trim())).map((m) => reglaHumana(m));
    const { motivos } = mensajeHumano(e, "acuerdo");
    const unicos = Array.from(new Set([...sueltos, ...motivos.filter((m) => !sueltos.includes(m))]));
    return { titulo: "La ley no permite este acuerdo", motivos: unicos.length ? unicos : ["Revisa la propuesta desde tu plan."] };
  }
  return mensajeHumano(e, "acuerdo");
}

/** Registra el acuerdo (el backend lo revisa con la ley) y crea el cobro de la 1ª cuota al RUT del informe. */
export function useRegistrarYPagar({ casoId, deudaId, acreedor }: { casoId: string; deudaId: string; acreedor: Acreedor | null }) {
  const router = useRouter();
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<Fallo | null>(null);
  // Acuerdo ya registrado para esta oferta: si el cobro falla, el reintento no registra otro.
  const registrado = useRef<{ clave: string; id: string } | null>(null);

  async function registrarYPagar(oferta: Oferta) {
    if (!acreedor) return;
    const clave = `${oferta.monto_clp}x${oferta.cuotas}`;
    setOcupado(true);
    setFallo(null);
    try {
      if (registrado.current?.clave !== clave) {
        const acuerdo = await api<Acuerdo>(`/casos/${casoId}/acuerdos`, {
          method: "POST",
          body: { deuda_id: deudaId, monto_clp: oferta.monto_clp, cuotas: oferta.cuotas },
        });
        registrado.current = { clave, id: acuerdo.id };
      }
    } catch (e) {
      setFallo(falloAcuerdo(e));
      setOcupado(false);
      return;
    }
    try {
      const pago = await api<Pago>(`/casos/${casoId}/pagos`, {
        method: "POST",
        body: { acuerdo_id: registrado.current?.id, beneficiario_rut: acreedor.rut },
      });
      router.push(`/mi/${casoId}/pago/${pago.id}`, { transitionTypes: ["nav-forward"] });
    } catch (e) {
      const h = mensajeHumano(e, "pago");
      setFallo({ titulo: h.titulo, motivos: ["Tu acuerdo quedó registrado. Falta crear el cobro de la 1ª cuota.", ...h.motivos] });
      setOcupado(false);
    }
  }

  return { registrarYPagar, ocupado, fallo };
}

export function YaAcepto({
  casoId,
  deudaId,
  acreedor,
  propuesta,
}: {
  casoId: string;
  deudaId: string;
  acreedor: Acreedor | null;
  propuesta: Oferta;
}) {
  const { registrarYPagar, ocupado, fallo } = useRegistrarYPagar({ casoId, deudaId, acreedor });
  const nombre = acreedor?.nombre ?? "tu acreedor";

  return (
    <details className="group overflow-hidden rounded-xl bg-panel shadow-panel">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-5 py-3 text-[15px] font-medium tracking-[-0.01em] transition-colors duration-150 select-none hover:bg-hover group-open:border-b group-open:border-linea [&::-webkit-details-marker]:hidden">
        ¿{nombre} ya aceptó?
        <IconoChevron className="h-[18px] w-[18px] flex-none text-suave transition-transform duration-200 ease-[var(--ease-suave)] group-open:rotate-90" />
      </summary>
      <div className="grid gap-4 px-5 pt-4 pb-5">
        <p className="flex items-start gap-2 text-[13px] leading-snug font-medium text-alerta">
          <span className="mt-[5px] h-1.5 w-1.5 flex-none rounded-full bg-alerta" aria-hidden="true" />
          En esta demo, la aceptación del acreedor es simulada.
        </p>
        <p className="text-[15px] text-texto">
          Registramos el acuerdo, lo revisamos con la ley y creamos el cobro de la 1ª cuota. El pago va directo al RUT de {nombre} que aparece en tu informe CMF.
        </p>
        <Boton
          variante="secundario"
          onClick={() => registrarYPagar({ monto_clp: propuesta.monto_clp, cuotas: propuesta.cuotas })}
          cargando={ocupado}
          disabled={!acreedor}
          className="w-full whitespace-normal! sm:w-fit max-sm:h-auto! max-sm:min-h-11 max-sm:py-2.5"
        >
          {ocupado ? "Registrando el acuerdo…" : "Sí, registrar el acuerdo y pagar la 1ª cuota"}
        </Boton>
        {fallo && <Aviso tono="ilegal" titulo={fallo.titulo} motivos={fallo.motivos} />}
      </div>
    </details>
  );
}
