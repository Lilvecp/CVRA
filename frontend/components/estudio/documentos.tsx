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
 *   <AbrirDemanda casoId docs deudaId />     un clic: genera la demanda si falta y la abre en otra pestaña (C-11)
 */
import { useCallback, useEffect, useState } from "react";
import { CabeceraPanel, Kicker } from "@/components/estudio/piezas";
import { CodigoRegla } from "@/components/estudio/reglas";
import { IconoDocumento, IconoExterno } from "@/components/iconos";
import { Revelar } from "@/components/movimiento";
import { Aviso, Boton, Tarjeta } from "@/components/ui";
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
  /** Devuelve la lista nueva, o null si falló. */
  generar: () => Promise<Documento[] | null>;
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
      const nueva = await api<Documento[]>(`/casos/${casoId}/documentos`);
      setLista(nueva);
      alGenerar?.();
      return nueva;
    } catch (e) {
      setFallo(e);
      return null;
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
        className="group grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 py-3 transition-colors duration-150 focus-visible:-outline-offset-2"
      >
        <IconoDocumento className="h-[18px] w-[18px] text-tenue transition-colors duration-150 group-hover:text-acento" />
        <span className="min-w-0">
          <span className="block text-[15px] leading-snug font-medium transition-colors duration-150 group-hover:text-acento">{nombreDocumento(doc.tipo)}</span>
          {acreedor && <span className="block truncate text-[13px] text-suave">{acreedor}</span>}
        </span>
        <span className="flex items-center gap-1.5 text-sm font-medium text-acento">
          Abrir
          <IconoExterno className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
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
    <Tarjeta as="div" className="overflow-hidden" aria-labelledby="titulo-demanda">
      <div className="grid gap-3 px-5 pt-5 pb-5 sm:px-6">
        <Kicker tono="prescrita">No se negocia</Kicker>
        <div className="grid gap-1.5">
          <h2 id="titulo-demanda" className="subtitulo">
            Borrador de demanda
          </h2>
          <p className="text-sm leading-relaxed text-suave">
            La deuda con {deuda.acreedor} es posiblemente prescrita. Negociarla o pagarla puede reconocerla; lo que corresponde es alegar la prescripción ante el juez.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <CodigoRegla codigo="R01" tono="prescrita" />
          <CodigoRegla codigo="R06" tono="prescrita" />
          <CodigoRegla codigo="R07" tono="prescrita" />
        </div>
      </div>

      <div className="grid gap-3 border-t border-linea px-5 pt-4 pb-5 sm:px-6">
        {demanda ? (
          <ul className="grid divide-y divide-linea" aria-label={`Documentos de ${deuda.acreedor}`}>
            {[demanda, ...propios.filter((d) => d !== demanda)].map((d) => (
              <FilaDocumento key={d.id} casoId={casoId} doc={d} />
            ))}
          </ul>
        ) : (
          <div className="grid gap-2">
            <Boton onClick={docs.generar} cargando={docs.generando} disabled={docs.generando || docs.lista === null}>
              {docs.generando ? "Preparando los documentos…" : "Preparar borrador de demanda"}
            </Boton>
            <p className="text-[13px] leading-snug text-suave">Sale con los datos del informe CMF y las normas citadas. Junto a la demanda se arma la carta al acreedor.</p>
          </div>
        )}
        <p className="text-[13px] text-tenue">Es un borrador: un abogado lo revisa y lo firma antes de presentarlo.</p>
        <Revelar visible={!!error} id="error-demanda">
          {error && <Aviso tono="alerta" titulo={error.titulo} motivos={error.motivos} />}
        </Revelar>
      </div>
    </Tarjeta>
  );
}

/**
 * Un clic hasta la demanda (C-11). Si ya existe, es un enlace. Si no, abre la pestaña al tiro (así el
 * navegador no la bloquea), genera los documentos y la lleva a la demanda; si falla, la cierra.
 */
export function AbrirDemanda({ casoId, docs, deudaId }: { casoId: string; docs: EstadoDocumentos; deudaId: string }) {
  const demanda = docs.lista?.find((d) => d.deuda_id === deudaId && d.tipo === "demanda_prescripcion");
  if (demanda)
    return (
      <Boton href={urlDocumento(casoId, demanda.id)} externo className="w-full sm:w-fit">
        Abrir el borrador de demanda
        <IconoExterno className="h-4 w-4" />
      </Boton>
    );

  async function abrir() {
    const pestana = window.open("about:blank", "_blank");
    const lista = await docs.generar();
    const nueva = lista?.find((d) => d.deuda_id === deudaId && d.tipo === "demanda_prescripcion");
    if (pestana && nueva) pestana.location.href = urlDocumento(casoId, nueva.id);
    else pestana?.close();
  }
  return (
    <Boton onClick={abrir} cargando={docs.generando} disabled={docs.generando || docs.lista === null} className="w-full sm:w-fit">
      {docs.generando ? "Preparando la demanda…" : "Abrir el borrador de demanda"}
      {!docs.generando && <IconoExterno className="h-4 w-4" />}
    </Boton>
  );
}

/** Todos los documentos del caso ya generados (demanda, cartas, reclamos, acuerdos). */
export function DocumentosCaso({ casoId, docs, deudas }: { casoId: string; docs: EstadoDocumentos; deudas: Deuda[] }) {
  if (!docs.lista?.length) return null;
  const acreedor = (id: string) => deudas.find((d) => d.id === id)?.acreedor;
  return (
    <Tarjeta as="section" className="overflow-hidden" aria-labelledby="titulo-documentos">
      <CabeceraPanel id="titulo-documentos" titulo="Documentos del caso" meta={docs.lista.length === 1 ? "1 documento" : `${docs.lista.length} documentos`} />
      <div className="px-5 pb-2 sm:px-6">
        <p className="pt-3 text-sm text-suave">Se abren en otra pestaña, listos para revisar e imprimir.</p>
        <ul className="grid divide-y divide-linea">
          {docs.lista.map((d) => (
            <FilaDocumento key={d.id} casoId={casoId} doc={d} acreedor={acreedor(d.deuda_id)} />
          ))}
        </ul>
      </div>
    </Tarjeta>
  );
}
