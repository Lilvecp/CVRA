"use client";

/**
 * "Armar mi reclamo" para la opción "reclamar_exceso" del plan (R02, R03, R09): un botón que despliega el texto
 * del reclamo listo para copiar, con "Copiar texto" y "Abrir SERNAC". Mismo patrón que la propuesta de repactación
 * (components/acuerdo/propuesta.tsx).
 *
 *   <ArmarReclamo opcion datos? claro? />   claro = sobre el panel azul del próximo paso
 *   textoReclamo(opcion, datos?, fecha)      el texto, plantilla determinista
 *
 * El reclamo SERNAC del backend (POST /casos/{id}/documentos) es del estudio: va firmado por el abogado mandatario y
 * pasa por Mistral. Aquí el texto se arma en el front, sin IA, solo con lo que ya trae el plan (acreedor, monto,
 * norma) y el caso (RUT del acreedor, cobrador, producto, texto del hallazgo del motor). Lo que no viene, se omite.
 * Los datos de la persona quedan entre corchetes para que los complete ella.
 */
import { useId, useState } from "react";
import { useCopiar } from "@/components/acuerdo/copiar";
import { IconoCheck, IconoCopiar, IconoDocumento, IconoExterno } from "@/components/iconos";
import { Revelar } from "@/components/movimiento";
import { Boton } from "@/components/ui";
import { type CasoCompleto, clp, TIPO_DEUDA } from "@/lib/api";
import { type Opcion, reglaHumana } from "@/lib/quita";

/** El repo no usa una URL de reclamos del SERNAC: va a la portada. */
export const URL_SERNAC = "https://www.sernac.cl";

/** Qué se cobra de más, por regla del motor (backend/app/reglas/reglas.yaml). */
const QUE_COBRA: Record<string, string> = {
  R02: "gastos de cobranza por sobre el tope legal",
  R03: "gastos de cobranza antes de cumplirse 20 días de atraso",
  R09: "intereses por sobre la tasa máxima convencional",
};

/** "Ley 19496" (como viene en el hallazgo) → "Ley 19.496" (como viene en el plan). */
const conPunto = (norma: string) => norma.replace(/^Ley (\d{2})(\d{3})$/, "Ley $1.$2");

function citaNormas(normas: { norma: string; art: string }[]): string {
  return normas.map((n) => `${conPunto(n.norma)}, art. ${n.art}`).join(" y ");
}

export function textoReclamo(opcion: Opcion, datos: CasoCompleto | null | undefined, fecha: string): string {
  const deuda = datos?.deudas.find((d) => d.id === opcion.deuda_id);
  const hallazgo = datos?.hallazgos.find((h) => h.deuda_id === opcion.deuda_id && opcion.reglas.includes(h.regla));
  const acreedor = opcion.acreedor || deuda?.acreedor || "";
  const monto = opcion.ahorro_estimado_clp || hallazgo?.exceso_clp || 0;
  const normas = opcion.normas.length ? opcion.normas : hallazgo ? [hallazgo.articulo] : [];
  const regla = opcion.reglas.find((r) => QUE_COBRA[r]) ?? opcion.reglas[0];
  const que = regla ? (QUE_COBRA[regla] ?? reglaHumana(regla).toLowerCase()) : "";
  const cobrador = deuda?.cobrador && deuda.cobrador !== acreedor ? deuda.cobrador : null;

  const para = ["SERNAC", acreedor && (deuda?.rut_acreedor ? `${acreedor} (RUT ${deuda.rut_acreedor})` : acreedor)].filter(Boolean).join(" / ");
  const quien = acreedor ? `${cobrador ? `${acreedor}, a través de ${cobrador},` : acreedor} me cobra` : "Me cobran";
  const hecho = `${quien} ${que || "un monto que no corresponde"}.`;
  const montoTexto = monto > 0 ? clp(monto) : "";

  const lineas = [
    "Reclamo por cobro de más",
    `Fecha: ${fecha}`,
    `Para: ${para}`,
    "",
    "Mis datos",
    "Nombre: [tu nombre]",
    "RUT: [tu RUT]",
    "Correo o teléfono: [tu correo o teléfono]",
    "",
    "Qué pasó",
    normas.length ? `${hecho} Ese cobro excede lo permitido por la ${citaNormas(normas)}.` : hecho,
    ...(deuda ? [`Producto: ${TIPO_DEUDA[deuda.tipo] ?? "Otra deuda"}.`] : []),
    ...(hallazgo?.texto ? [`Detalle: ${hallazgo.texto}`] : []),
    ...(montoTexto ? ["", `Monto cobrado de más: ${montoTexto}`] : []),
    "",
    "Qué pido",
    `1. Que se devuelva o se rebaje el monto cobrado de más${montoTexto ? ` (${montoTexto})` : ""}.`,
    "2. Que se corrija el cobro y se me informe por escrito el detalle del monto corregido.",
    "",
    "Saluda atentamente,",
    "[tu nombre]",
    "[tu RUT]",
  ];
  return lineas.join("\n");
}

function fechaHoy(): string {
  return new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Santiago" }).format(new Date());
}

export function ArmarReclamo({ opcion, datos, claro = false }: { opcion: Opcion; datos?: CasoCompleto | null; claro?: boolean }) {
  const id = useId();
  const idPanel = `${id}-reclamo`;
  const idTitulo = `${id}-titulo`;
  // La fecha se toma al abrir (no en render): el texto queda fijo mientras el panel está abierto.
  const [fecha, setFecha] = useState<string | null>(null);
  const { copiado, fallo, copiar } = useCopiar();
  const abierto = fecha !== null;
  const listo = copiado === "reclamo";
  const texto = abierto ? textoReclamo(opcion, datos, fecha) : "";
  const acreedor = opcion.acreedor || "el acreedor";

  return (
    <div className="grid gap-3">
      <Boton
        variante={claro ? "invertido" : "secundario"}
        tamano={claro ? "lg" : "md"}
        aria-expanded={abierto}
        aria-controls={idPanel}
        onClick={() => setFecha(abierto ? null : fechaHoy())}
        className="w-full sm:w-fit"
      >
        <IconoDocumento className={claro ? "h-5 w-5" : "h-4 w-4"} />
        {abierto ? "Ocultar mi reclamo" : "Armar mi reclamo"}
      </Boton>

      <Revelar visible={abierto} id={idPanel}>
        {/* Sobre el panel azul, el foco vuelve al azul: foco-claro lo pinta blanco y aquí el fondo es blanco. */}
        <section
          id={idPanel}
          aria-labelledby={idTitulo}
          className="grid gap-4 rounded-xl bg-panel p-4 text-texto shadow-panel ring-1 ring-linea ring-inset sm:p-6 [&_:focus-visible]:outline-acento!"
        >
          <div className="grid gap-1">
            <p id={idTitulo} className="text-[16px] leading-snug font-medium tracking-[-0.015em]">
              Tu reclamo, listo para copiar
            </p>
            <p className="max-w-[60ch] text-sm leading-relaxed text-suave">
              Completa lo que está entre corchetes con tus datos. Puedes pegarlo en el reclamo del SERNAC o enviárselo a {acreedor}.
            </p>
          </div>

          <div className="rounded-[10px] bg-hundido px-4 py-3.5 text-[14.5px] leading-relaxed break-words whitespace-pre-wrap text-texto ring-1 ring-linea ring-inset sm:px-5">
            {texto}
          </div>

          <div className="flex flex-wrap gap-2">
            <Boton onClick={() => copiar(texto, "reclamo")} aria-label={listo ? "Reclamo copiado" : "Copiar el texto del reclamo"} className="w-full sm:w-fit">
              {listo ? <IconoCheck className="h-4 w-4" /> : <IconoCopiar className="h-4 w-4" />}
              {listo ? "Copiado" : "Copiar texto"}
            </Boton>
            {/* Boton externo abre en otra pestaña con rel="noreferrer", que también implica noopener. */}
            <Boton variante="secundario" href={URL_SERNAC} externo className="w-full sm:w-fit">
              Abrir SERNAC
              <IconoExterno className="h-4 w-4" />
              <span className="sr-only">(se abre en otra pestaña)</span>
            </Boton>
          </div>

          {fallo && <p className="text-sm text-alerta">No pudimos copiar. Selecciona el texto y cópialo a mano.</p>}
          <p className="text-[13px] leading-snug text-tenue">Armado con los datos de tu plan: ninguna cifra ni norma sale de una IA. Revísalo antes de enviarlo.</p>
          <span className="sr-only" aria-live="polite">
            {listo ? "Reclamo copiado" : ""}
          </span>
        </section>
      </Revelar>
    </div>
  );
}
