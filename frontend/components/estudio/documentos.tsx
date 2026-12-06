"use client";

/**
 * Documentos del caso para el estudio (C-2): borrador de demanda de prescripción, carta al acreedor
 * y reclamo al SERNAC. Los arma el backend con POST /casos/{id}/documentos (plantillas + normas
 * citadas); aquí se piden y se abren con GET /casos/{id}/documentos/{doc}.
 *
 *   const docs = useDocumentos(casoId, alGenerar?)   { lista, generando, fallo, generar }
 *   <BorradorDemanda casoId docs deuda />    tarjeta que reemplaza "Proponer un acuerdo" en una deuda
 *                                            posiblemente prescrita
 *   <DocumentosCaso casoId docs />           todos los documentos ya generados
 */
import { useCallback, useEffect, useState } from "react";
import { CodigoRegla } from "@/components/estudio/reglas";
import { IconoExterno } from "@/components/iconos";
import { Revelar } from "@/components/movimiento";
import { Aviso, Boton, Chip, Tarjeta } from "@/components/ui";
import { api, mensajeHumano, type Deuda, type Documento } from "@/lib/api";

export const TIPO_DOCUMENTO: Record<string, string> = {
  demanda_prescripcion: "Borrador de demanda de prescripción",
  carta_prescripcion: "Carta al acreedor: deuda posiblemente prescrita",
  reclamo_sernac: "Reclamo al SERNAC por cobros de más",
  propuesta_repactacion: "Propuesta de repactación",
  acuerdo_pago: "Acuerdo de pago",
  poder_simple: "Poder simple",
};
const nombreDocumento = (t: string) => TIPO_DOCUMENTO[t] ?? "Documento del caso";
const urlDocumento = (casoId: string, docId: string) => `/api/backend/casos/${casoId}/documentos/${docId}`;

export interface EstadoDocumentos {
  lista: Documento[] | null;
  generando: boolean;
  fallo: unknown;
  generar: () => Promise<void>;
}

export function useDocumentos(casoId: string, alGenerar?: () => void): EstadoDocumentos {
  const [lista, setLista] = useState<Documento[] | null>(null);
  const [generando, setGenerando] = useState(false);
  const [fallo, setFallo] = useState<unknown>(null);

  useEffect(() => {
    let vivo = true;
    api<Documento[]>(`/casos/${casoId}/documentos`)
      .then((d) => vivo && setLista(d))
      .catch(() => vivo && setLista([]));
    return () => {
      vivo = false;
    };
  }, [casoId]);

  const generar = useCallback(async () => {
    setGenerando(true);
    setFallo(null);
    try {
      await api<Documento[]>(`/casos/${casoId}/documentos`, { method: "POST" });
      // La lista completa incluye también los acuerdos de pago generados antes.
      setLista(await api<Documento[]>(`/casos/${casoId}/documentos`));
      alGenerar?.();
    } catch (e) {
      setFallo(e);
    } finally {
      setGenerando(false);
    }
  }, [casoId, alGenerar]);

  return { lista, generando, fallo, generar };
}

function FilaDocumento({ casoId, doc, acreedor }: { casoId: string; doc: Documento; acreedor?: string }) {
  return (
    <li>
      <a
        href={urlDocumento(casoId, doc.id)}
        target="_blank"
        rel="noopener"
        className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-2xl bg-fondo px-4 py-3 transition-colors duration-150 hover:bg-hundido"
      >
        <span className="min-w-0">
          <span className="block text-[15px] font-medium">{nombreDocumento(doc.tipo)}</span>
          {acreedor && <span className="block truncate text-[13px] text-suave">{acreedor}</span>}
        </span>
        <span className="flex items-center gap-1.5 text-sm font-medium text-acento">
          Abrir
          <IconoExterno className="h-3.5 w-3.5" />
        </span>
      </a>
    </li>
  );
}

/** Reemplaza "Proponer un acuerdo" cuando la deuda elegida es posiblemente prescrita: no se negocia, se alega. */
export function BorradorDemanda({ casoId, docs, deuda }: { casoId: string; docs: EstadoDocumentos; deuda: Deuda }) {
  const propios = (docs.lista ?? []).filter((d) => d.deuda_id === deuda.id);
  const demanda = propios.find((d) => d.tipo === "demanda_prescripcion");
  const error = docs.fallo ? mensajeHumano(docs.fallo, "general") : null;

  return (
    <Tarjeta as="div" className="grid gap-5 p-5 sm:p-6" aria-labelledby="titulo-demanda">
      <div className="grid gap-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="titulo-demanda" className="subtitulo">
            Borrador de demanda
          </h2>
          <Chip tono="prescrita">No se negocia</Chip>
        </div>
        <p className="text-sm text-suave">
          La deuda con {deuda.acreedor} es posiblemente prescrita. Negociarla o pagarla puede reconocerla; lo que corresponde es alegar la prescripción ante el juez.
        </p>
        <div className="flex flex-wrap gap-1.5">
          <CodigoRegla codigo="R01" tono="prescrita" />
          <CodigoRegla codigo="R06" tono="prescrita" />
          <CodigoRegla codigo="R07" tono="prescrita" />
        </div>
      </div>

      {demanda ? (
        <ul className="grid gap-2" aria-label={`Documentos de ${deuda.acreedor}`}>
          {[demanda, ...propios.filter((d) => d !== demanda)].map((d) => (
            <FilaDocumento key={d.id} casoId={casoId} doc={d} />
          ))}
        </ul>
      ) : (
        <div className="grid gap-2">
          <Boton onClick={docs.generar} cargando={docs.generando} disabled={docs.generando || docs.lista === null}>
            {docs.generando ? "Preparando los documentos…" : "Preparar borrador de demanda"}
          </Boton>
          <p className="text-[13px] text-suave">Sale con los datos del informe CMF y las normas citadas. Junto a la demanda se arma la carta al acreedor.</p>
        </div>
      )}

      <p className="text-[13px] text-tenue">Es un borrador: un abogado lo revisa y lo firma antes de presentarlo.</p>
      <Revelar visible={!!error} id="error-demanda">
        {error && <Aviso tono="alerta" titulo={error.titulo} motivos={error.motivos} />}
      </Revelar>
    </Tarjeta>
  );
}

/** Todos los documentos del caso ya generados (demanda, cartas, reclamos, acuerdos). */
export function DocumentosCaso({ casoId, docs, deudas }: { casoId: string; docs: EstadoDocumentos; deudas: Deuda[] }) {
  if (!docs.lista?.length) return null;
  const acreedor = (id: string) => deudas.find((d) => d.id === id)?.acreedor;
  return (
    <Tarjeta as="section" className="grid gap-3 p-5 sm:p-6" aria-labelledby="titulo-documentos">
      <div className="grid gap-0.5">
        <h2 id="titulo-documentos" className="subtitulo">
          Documentos del caso
        </h2>
        <p className="text-sm text-suave">Se abren en otra pestaña, listos para revisar e imprimir.</p>
      </div>
      <ul className="grid gap-2">
        {docs.lista.map((d) => (
          <FilaDocumento key={d.id} casoId={casoId} doc={d} acreedor={acreedor(d.deuda_id)} />
        ))}
      </ul>
    </Tarjeta>
  );
}
