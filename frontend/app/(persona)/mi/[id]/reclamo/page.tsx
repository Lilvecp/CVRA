"use client";

// "Armar mi reclamo" (acción reclamar_exceso del plan): lo cobrado de más convertido en un reclamo al
// SERNAC listo para pegar, con la norma citada y el monto, y el botón para abrir el Portal del Consumidor.
// El texto sale de los hallazgos del motor (lib/reclamo.ts); el documento formal lo arma el backend
// con POST /casos/{id}/documentos y se abre en otra pestaña.
import { useParams, useSearchParams } from "next/navigation";
import { MensajePropuesta } from "@/components/acuerdo/propuesta";
import { useDocumentos } from "@/components/estudio/documentos";
import { IconoDocumento, IconoExterno } from "@/components/iconos";
import { Antetitulo, Norma, PantallaPersona, PersonaCargando, PersonaError } from "@/components/quita";
import { Aviso, Boton, Cifra } from "@/components/ui";
import { mensajeHumano } from "@/lib/api";
import { useCaso } from "@/lib/caso";
import { excesoTotal, hallazgosReclamables, textoReclamo, URL_SERNAC } from "@/lib/reclamo";

export default function Reclamo() {
  const { id } = useParams<{ id: string }>();
  const deudaId = useSearchParams().get("deuda") ?? "";
  const { datos, error } = useCaso(id);
  const docs = useDocumentos(id);
  const plan = `/mi/${id}/plan`;

  if (error) return <PersonaError mensaje={error} accion={{ href: plan, texto: "Volver a mi plan" }} />;
  if (!datos) return <PersonaCargando texto="Armando tu reclamo con la ley…" forma="propuesta" paso={1} />;

  const deuda = datos.deudas.find((d) => d.id === deudaId);
  const hallazgos = deuda ? hallazgosReclamables(deuda.id, datos.hallazgos) : [];
  if (!deuda || hallazgos.length === 0)
    return (
      <PersonaError
        titulo="Esta deuda no tiene cobros que reclamar"
        mensaje="Tu plan muestra qué deudas tienen cobros de más o cobranza abusiva."
        accion={{ href: plan, texto: "Volver a mi plan" }}
      />
    );

  const exceso = excesoTotal(hallazgos);
  const texto = textoReclamo({ deuda, hallazgos, nombre: datos.caso.usuario.nombre, rut: datos.caso.usuario.rut });
  const normas = Array.from(new Map(hallazgos.map((h) => [`${h.articulo.norma}-${h.articulo.art}`, h.articulo])).values());

  const formal = docs.lista?.find((d) => d.deuda_id === deuda.id && d.tipo === "reclamo_sernac");
  const urlFormal = (docId: string) => `/api/backend/casos/${id}/documentos/${docId}`;
  async function abrirFormal() {
    // La pestaña se abre al tiro para que el navegador no la bloquee; si no hay documento, se cierra.
    const pestana = window.open("about:blank", "_blank");
    const lista = await docs.generar();
    const nuevo = lista?.find((d) => d.deuda_id === deuda!.id && d.tipo === "reclamo_sernac");
    if (pestana && nuevo) pestana.location.href = urlFormal(nuevo.id);
    else pestana?.close();
  }

  return (
    <PantallaPersona paso={1} atras={plan} className="gap-8">
      <div className="grid gap-5">
        <div className="grid gap-3">
          <Antetitulo>Reclamo al SERNAC</Antetitulo>
          <h1 className="titular max-w-[22ch]">Tu reclamo contra {deuda.acreedor}</h1>
        </div>
        {exceso > 0 ? (
          <div className="grid gap-2">
            <Cifra valor={exceso} className="cifra-hero text-defendida" />
            <p className="text-[17px] text-texto">
              <span className="font-medium">cobrados de más</span> según la ley. Pides que te los descuenten.
            </p>
          </div>
        ) : (
          <p className="text-[17px] text-texto">La cobranza no respetó lo que la ley permite. Pides que se detenga.</p>
        )}
        <div className="flex flex-wrap gap-2">
          {normas.map((n) => (
            <Norma key={`${n.norma}-${n.art}`} norma={n.norma} art={n.art} />
          ))}
        </div>
      </div>

      <MensajePropuesta titulo="El texto del reclamo" texto={texto} />

      <section aria-labelledby="como-reclamar" className="grid gap-4">
        <h2 id="como-reclamar" className="subtitulo">
          Cómo lo presentas
        </h2>
        <ol className="grid list-decimal gap-1.5 pl-5 text-[15px] text-texto marker:text-suave">
          <li>Copia el texto de arriba.</li>
          <li>Entra al Portal del Consumidor del SERNAC con tu ClaveÚnica.</li>
          <li>Elige “Ingresar reclamo”, busca a {deuda.acreedor} y pega el texto. Adjunta tu informe de la CMF.</li>
        </ol>
        <p className="text-sm text-suave">El SERNAC se lo envía a {deuda.acreedor}, y te avisa cuando responda. Tu número de reclamo queda en el portal.</p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Boton href={URL_SERNAC} externo tamano="lg" className="w-full sm:w-fit">
            Abrir el SERNAC
            <IconoExterno className="h-4 w-4" />
          </Boton>
          {formal ? (
            <Boton href={urlFormal(formal.id)} externo variante="secundario" tamano="lg" className="w-full sm:w-fit">
              <IconoDocumento className="h-4 w-4" />
              Ver el reclamo formal
            </Boton>
          ) : (
            <Boton
              variante="secundario"
              tamano="lg"
              onClick={abrirFormal}
              cargando={docs.generando}
              disabled={docs.generando || docs.lista === null}
              className="w-full sm:w-fit"
            >
              {!docs.generando && <IconoDocumento className="h-4 w-4" />}
              {docs.generando ? "Preparando el documento…" : "Ver el reclamo formal"}
            </Boton>
          )}
        </div>
        {docs.fallo != null && <Aviso tono="alerta" {...mensajeHumano(docs.fallo, "general")} />}
      </section>
    </PantallaPersona>
  );
}
