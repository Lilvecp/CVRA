"use client";

/**
 * Piezas del diagnóstico (semáforo y plan), con el lenguaje de la portada.
 *
 *   <Etapa revelar retraso? as? className?>   con revelar, entra una vez con Aparecer tras `retraso` (s);
 *                                             sin revelar, se pinta quieta (sin opacidad inicial).
 *   <CifraDiferida valor formato? retraso? className?>   Cifra que empieza a contar después de `retraso` (ms).
 *   <CieloSemaforo nivel tamano? className?>   el semáforo en su poste contra el cielo de la portada (prende directo la luz del nivel)
 *                          (CieloMosaico, WebGL: uno por pantalla) con el umbral de cada lámpara en chips mono.
 *                          tamano "auto" (por defecto) = md, y lg cuando el contenedor (@container) mide 36rem o más.
 *   <GrillaSenal>          grilla fina blanca, decorativa, para el fondo de un PanelSenal (la hoja técnica).
 *   <MorphProximoPaso>     ViewTransition "proximo-paso" (share "morph") que une la señal del semáforo
 *                          con la del plan. Trae su propio CSS del morph.
 *   <FormNumeros casoId inicial onListo lectura? ...>   edita los números del mismo caso (no crea uno nuevo).
 *                          Con `lectura`, va en una tarjeta con el CieloSemaforo arriba, que se enciende al escribir.
 *   <TusNumeros casoId respuestas onCambio>   lateral de escritorio: ingreso, cuotas, cobradores; se editan ahí.
 *   <ErrorDiagnostico casoId fallo sinRespuestas onListo paso>   "Nos faltan tus números" (con el
 *                          formulario en la misma pantalla) o el error traducido.
 *   <Desglose plan>        "$850.000 en una deuda posiblemente prescrita y $123.090 en cobros de más..."
 *   colorAccion(accion)    clase de texto del tono de la acción.
 */
import { useState, ViewTransition } from "react";
import { IconoFlechaDerecha } from "@/components/iconos";
import { EJEMPLO_NUMEROS, frasePct, PlacasNumeros } from "@/components/inicio/placas";
import { CieloMosaico } from "@/components/landing/mosaico";
import { Aparecer } from "@/components/movimiento";
import { Antetitulo, PantallaPersona, PersonaError } from "@/components/quita";
import { type NivelLuz, SenalSemaforo } from "@/components/senal";
import { Aviso, Boton, Cifra, TONO } from "@/components/ui";
import { clp, mensajeHumano } from "@/lib/api";
import { accionDe, guardarRespuestas, nivelLocal, type Plan, precargarPlan, type Respuestas } from "@/lib/quita";
import { useTras } from "./datos";

/* ---------- Tiempos ---------- */

export function Etapa({
  revelar,
  retraso = 0,
  as = "div",
  className,
  children,
}: {
  revelar: boolean;
  retraso?: number;
  as?: "div" | "section" | "p";
  className?: string;
  children: React.ReactNode;
}) {
  if (revelar)
    return (
      <Aparecer as={as} retraso={retraso} className={className}>
        {children}
      </Aparecer>
    );
  const Tag = as;
  return <Tag className={className}>{children}</Tag>;
}

export function CifraDiferida({
  valor,
  formato = "clp",
  retraso = 0,
  className = "",
}: {
  valor: number;
  formato?: "clp" | "pct";
  retraso?: number;
  className?: string;
}) {
  const listo = useTras(retraso);
  // Mismo texto inicial que Cifra ("$0" / "0%"): el cambio a Cifra no mueve nada.
  if (!listo)
    return (
      <span className={`cifra ${className}`}>
        <span aria-hidden="true">{formato === "pct" ? "0%" : clp(0)}</span>
        {/* C-19: el lector de pantalla oye el valor final desde el primer cuadro, nunca el "$0" de espera. */}
        <span className="sr-only">{formato === "pct" ? `${valor.toLocaleString("es-CL", { maximumFractionDigits: 1 })}%` : clp(valor)}</span>
      </span>
    );
  return <Cifra valor={valor} formato={formato} className={className} animar={retraso > 0} />;
}

/* ---------- El semáforo contra el cielo ---------- */

/** Umbral de cada lámpara, en el orden real del semáforo (roja arriba), como en la portada. */
const UMBRALES: { nivel: NivelLuz; texto: string }[] = [
  { nivel: "rojo", texto: "50% o más" },
  { nivel: "amarillo", texto: "30-50%" },
  { nivel: "verde", texto: "Bajo 30%" },
];

const TORRE = {
  md: { fila: "h-7", gap: "gap-2", pad: "py-2.5", guia: "w-3", poste: "w-1.5" },
  lg: { fila: "h-16", gap: "gap-3.5", pad: "py-4", guia: "w-5", poste: "w-2.5" },
} as const;

function Torre({ nivel, tamano }: { nivel: NivelLuz | null; tamano: "md" | "lg" }) {
  const m = TORRE[tamano];
  return (
    <div className="relative flex flex-none items-start">
      <div className="relative">
        {/* Poste: baja hasta el borde del panel (lo corta el overflow), como un semáforo de calle. */}
        <span aria-hidden="true" className={`absolute top-[calc(100%-6px)] left-1/2 h-[480px] -translate-x-1/2 bg-tinta ${m.poste}`} />
        {/* Sin prueba de luces: se enciende directo la del nivel (antes verde y ámbar alcanzaban a verse antes del rojo). */}
        <SenalSemaforo nivel={nivel} tamano={tamano} className="relative shadow-[0_18px_30px_-16px_rgb(11_16_32/0.55)]" />
      </div>
      <ul aria-hidden="true" className={`relative flex flex-col ${m.gap} ${m.pad}`}>
        {UMBRALES.map((u) => {
          const activo = u.nivel === nivel;
          return (
            <li key={u.nivel} className={`flex ${m.fila} items-center`}>
              <span className={`h-px ${m.guia} border-t border-dashed ${activo ? "border-white" : "border-white/55"}`} />
              <span
                className={`rounded-[4px] px-1.5 py-[3px] font-mono text-[10px] leading-none tracking-[0.04em] whitespace-nowrap uppercase ring-1 transition-colors duration-300 ${
                  activo ? "bg-tinta text-white ring-tinta" : "bg-white/90 text-suave ring-white/60"
                }`}
              >
                {u.texto}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * El semáforo en su poste, contra el cielo en mosaico de la portada: el único objeto oscuro del panel.
 * Con tamano "auto" necesita un ancestro @container (md angosto, lg desde 36rem).
 */
export function CieloSemaforo({
  nivel,
  tamano = "auto",
  className = "",
}: {
  nivel: NivelLuz | null;
  tamano?: "md" | "lg" | "auto";
  className?: string;
}) {
  return (
    <div className={`relative isolate flex justify-center overflow-hidden bg-[#6f8fae] pt-8 sm:pt-10 ${className}`}>
      <CieloMosaico tono="color" celda={4} posicion={[0.8, 1]} zoom={1.25} className="-z-20" />
      {/* Velo apenas más oscuro arriba (como el héroe) para que el semáforo se recorte. */}
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgba(38,58,82,0.32)_0%,rgba(38,58,82,0.08)_45%,transparent_70%)]" />
      {tamano === "auto" ? (
        <>
          <div className="@xl:hidden">
            <Torre nivel={nivel} tamano="md" />
          </div>
          <div className="hidden @xl:block">
            <Torre nivel={nivel} tamano="lg" />
          </div>
        </>
      ) : (
        <Torre nivel={nivel} tamano={tamano} />
      )}
    </div>
  );
}

/** Grilla fina blanca que se desvanece hacia la izquierda: textura de hoja técnica dentro de un PanelSenal. */
export function GrillaSenal() {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-10 rounded-[inherit] bg-[linear-gradient(rgb(255_255_255/0.09)_1px,transparent_1px),linear-gradient(90deg,rgb(255_255_255/0.09)_1px,transparent_1px)] [mask-image:radial-gradient(90%_120%_at_100%_0%,#000_10%,transparent_70%)] [background-position:-1px_-1px] [background-size:24px_24px]"
    />
  );
}

/* ---------- Morph de la señal "Tu próximo paso" ---------- */

// El grupo crece de una señal a la otra; las dos imágenes quedan ancladas arriba a la izquierda
// (sin estirar el texto). El bloque global de reduced motion apaga todo esto.
const CSS_MORPH = `
::view-transition-group(.morph){animation-duration:360ms;animation-timing-function:cubic-bezier(0.16,1,0.3,1)}
::view-transition-old(.morph),::view-transition-new(.morph){height:100%;object-fit:none;object-position:left top;animation-duration:240ms}
`;

export function MorphProximoPaso({ children }: { children: React.ReactNode }) {
  return (
    <>
      <style href="quita-morph-proximo-paso" precedence="default">
        {CSS_MORPH}
      </style>
      <ViewTransition name="proximo-paso" share="morph" default="none">
        {children}
      </ViewTransition>
    </>
  );
}

/* ---------- Tus números (se editan en la misma pantalla) ---------- */

/** Sí / No como barra segmentada (pista hundida y pastilla blanca), igual que el resto de la app. */
function SiNo({ valor, onCambio }: { valor: boolean; onCambio: (v: boolean) => void }) {
  return (
    <div role="group" aria-label="¿Te llaman cobradores?" className="flex w-fit gap-0.5 rounded-full bg-hundido p-1">
      {[
        { si: true, texto: "Sí" },
        { si: false, texto: "No" },
      ].map((o) => (
        <button
          key={o.texto}
          type="button"
          aria-pressed={valor === o.si}
          onClick={() => onCambio(o.si)}
          className={`h-9 min-w-16 rounded-full px-4 text-[15px] font-medium transition-[background-color,color,box-shadow] duration-150 active:scale-[0.98] ${
            valor === o.si ? "bg-panel text-texto shadow-panel" : "text-suave hover:text-texto"
          }`}
        >
          {o.texto}
        </button>
      ))}
    </div>
  );
}

/**
 * Formulario de ingreso, cuotas y cobradores para un caso que ya existe. Reescribe
 * quita:{id}:respuestas, vuelve a calcular el plan del mismo caso y llama a onListo. No crea un caso
 * nuevo (volver a /empezar sí lo haría y se perderían acuerdos, suscripción y pagos).
 * Con `lectura`, el formulario va en una tarjeta con el semáforo contra el cielo, que se enciende al escribir.
 */
export function FormNumeros({
  casoId,
  inicial,
  onListo,
  onCancelar,
  apiladas = false,
  conEjemplo = false,
  lectura = false,
  texto = "Recalcular",
}: {
  casoId: string;
  inicial: Respuestas | null;
  onListo: () => void;
  onCancelar?: () => void;
  apiladas?: boolean;
  conEjemplo?: boolean;
  /** Tarjeta con el semáforo en vivo (pantalla "Nos faltan tus números"). */
  lectura?: boolean;
  texto?: string;
}) {
  const [ingreso, setIngreso] = useState<number | null>(inicial?.ingreso_mensual_clp ?? null);
  const [cuotas, setCuotas] = useState<number | null>(inicial?.cuotas_mensuales_clp ?? null);
  const [loLlaman, setLoLlaman] = useState<boolean>(inicial?.lo_llaman ?? false);
  const [error, setError] = useState<string | null>(null);
  const [fallo, setFallo] = useState<{ titulo: string; motivos: string[] } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const idBase = `numeros-${apiladas ? "lateral" : "principal"}`;
  const calculo = ingreso != null && cuotas != null ? nivelLocal(ingreso, cuotas) : null;

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!ingreso) {
      setError("Escribe cuánto ganas al mes.");
      document.getElementById(`${idBase}-ingreso`)?.focus();
      return;
    }
    setEnviando(true);
    setFallo(null);
    guardarRespuestas(casoId, { ingreso_mensual_clp: ingreso, cuotas_mensuales_clp: cuotas ?? 0, lo_llaman: loLlaman });
    try {
      await precargarPlan(casoId);
      onListo();
    } catch (err) {
      setFallo(mensajeHumano(err, "plan"));
      setEnviando(false);
    }
  }

  const campos = (
    <>
      <PlacasNumeros
        idBase={idBase}
        apiladas={apiladas}
        ingreso={ingreso}
        cuotas={cuotas}
        onIngreso={(n) => {
          setIngreso(n);
          if (n) setError(null);
        }}
        onCuotas={setCuotas}
        error={error}
      />
      {lectura && (
        <p className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 border-b border-linea pb-5" aria-live="polite">
          <span className="rotulo">Parte de tu sueldo en cuotas</span>
          <span className={`cifra text-[1.375rem] leading-none font-medium tracking-[-0.04em] ${calculo ? "text-texto" : "text-tenue/70"}`}>
            {calculo ? `${calculo.pct.toLocaleString("es-CL", { maximumFractionDigits: 1 })}%` : "—"}
          </span>
          <span className={`text-sm ${calculo ? "text-suave" : "text-tenue"}`}>{frasePct(calculo?.nivel)}</span>
        </p>
      )}
      <fieldset className="grid gap-2.5">
        <legend className="mb-2.5 text-sm text-suave">¿Te llaman cobradores?</legend>
        <SiNo valor={loLlaman} onCambio={setLoLlaman} />
      </fieldset>
      {fallo && <Aviso tono="alerta" titulo={fallo.titulo} motivos={fallo.motivos} />}
      <div className={`flex flex-wrap items-center gap-x-6 gap-y-3 ${apiladas ? "" : "sm:flex-nowrap"}`}>
        <Boton type="submit" tamano={apiladas ? "md" : "lg"} cargando={enviando} className={apiladas ? "w-full" : "w-full sm:w-auto"}>
          {texto}
          {!enviando && !apiladas && <IconoFlechaDerecha className="h-[18px] w-[18px]" />}
        </Boton>
        {conEjemplo && !enviando && (
          <button
            type="button"
            onClick={() => {
              setIngreso(EJEMPLO_NUMEROS.ingreso);
              setCuotas(EJEMPLO_NUMEROS.cuotas);
              setLoLlaman(true);
              setError(null);
            }}
            className="rounded-md px-1 py-1 text-[15px] font-medium text-acento underline decoration-acento/30 underline-offset-4 transition-colors duration-150 hover:decoration-acento"
          >
            Usar un ejemplo
          </button>
        )}
        {onCancelar && !enviando && (
          <button
            type="button"
            onClick={onCancelar}
            className="rounded-md px-1 py-1 text-sm font-medium text-suave underline decoration-linea underline-offset-4 hover:text-texto hover:decoration-texto"
          >
            Cancelar
          </button>
        )}
      </div>
    </>
  );

  if (lectura)
    return (
      <form onSubmit={enviar} noValidate aria-busy={enviando || undefined} className="@container overflow-hidden rounded-xl bg-panel shadow-panel">
        <CieloSemaforo nivel={calculo?.nivel ?? null} tamano="md" className="h-[188px] border-b border-linea sm:h-[204px]" />
        <div className="grid gap-5 p-5 sm:p-7">{campos}</div>
      </form>
    );

  return (
    <form onSubmit={enviar} noValidate className="grid gap-5" aria-busy={enviando || undefined}>
      {campos}
    </form>
  );
}

/* ---------- Lateral ---------- */

export function TusNumeros({ casoId, respuestas, onCambio }: { casoId: string; respuestas: Respuestas | null; onCambio: () => void }) {
  const [editando, setEditando] = useState(false);
  if (!respuestas) return null;
  const filas: [string, string][] = [
    ["Ingreso al mes", clp(respuestas.ingreso_mensual_clp)],
    ["Cuotas al mes", clp(respuestas.cuotas_mensuales_clp)],
  ];
  return (
    <section aria-labelledby="tus-numeros" className="grid gap-4 rounded-xl bg-panel p-6 shadow-panel">
      <h2 id="tus-numeros" className="rotulo">
        Tus números
      </h2>
      {editando ? (
        <FormNumeros
          casoId={casoId}
          inicial={respuestas}
          apiladas
          onListo={() => {
            setEditando(false);
            onCambio();
          }}
          onCancelar={() => setEditando(false)}
        />
      ) : (
        <>
          <dl className="grid divide-y divide-linea">
            {filas.map(([nombre, valor]) => (
              <div key={nombre} className="flex items-baseline justify-between gap-4 py-2.5 first:pt-0">
                <dt className="text-[13px] text-suave">{nombre}</dt>
                <dd className="cifra text-[19px] leading-none font-medium tracking-[-0.035em]">{valor}</dd>
              </div>
            ))}
            <div className="flex items-baseline justify-between gap-4 py-2.5 pb-0">
              <dt className="text-[13px] text-suave">Te llaman cobradores</dt>
              <dd className="text-[15px] font-medium">{respuestas.lo_llaman ? "Sí" : "No"}</dd>
            </div>
          </dl>
          <button
            type="button"
            onClick={() => setEditando(true)}
            className="w-fit text-left text-sm font-medium text-acento underline decoration-acento/30 underline-offset-4 transition-colors duration-150 hover:decoration-acento"
          >
            Cambiar mis números
          </button>
        </>
      )}
    </section>
  );
}

/* ---------- Errores ---------- */

export function ErrorDiagnostico({
  casoId,
  fallo,
  sinRespuestas,
  onListo,
  paso,
}: {
  casoId: string;
  fallo: unknown;
  sinRespuestas: boolean;
  onListo: () => void;
  paso: 0 | 1;
}) {
  if (sinRespuestas)
    return (
      <PantallaPersona paso={paso} className="gap-8">
        <Aparecer className="grid gap-3">
          <Antetitulo>Tu semáforo</Antetitulo>
          <h1 className="titular">Nos faltan tus números</h1>
          <p className="max-w-[56ch] text-[15px] leading-relaxed text-suave">
            Para medir tu carga necesitamos tu ingreso y lo que pagas en cuotas cada mes. Tu informe ya lo tenemos.
          </p>
        </Aparecer>
        <Aparecer retraso={0.08}>
          <FormNumeros casoId={casoId} inicial={null} onListo={onListo} conEjemplo lectura texto="Calcular mi semáforo" />
        </Aparecer>
      </PantallaPersona>
    );
  const { titulo, motivos } = mensajeHumano(fallo, "plan");
  return <PersonaError titulo={titulo} mensaje={motivos.join(" ")} />;
}

/* ---------- Textos ---------- */

export function colorAccion(accion: string): string {
  const t = accionDe(accion).tono;
  return t === "acento" ? "text-acento" : TONO[t].texto;
}

/**
 * Texto bajo la cifra grande (D89): la cifra son los cobros de más; lo posiblemente prescrito va como
 * dato aparte, porque solo un tribunal lo declara. Null si no hay nada que decir.
 */
export function desglose(plan: Plan): string | null {
  const prescrito = plan.total_posiblemente_prescrito_clp ?? 0;
  const protegido = plan.total_protegido_clp ?? 0;
  const partes: string[] = [];
  if (protegido > 0) partes.push("En cobros de más y gastos que puedes evitar.");
  if (prescrito > 0) {
    const varias = plan.opciones.filter((o) => o.accion === "no_pagar_derivar").length > 1;
    partes.push(`Aparte, ${clp(prescrito)} en ${varias ? "deudas posiblemente prescritas" : "una deuda posiblemente prescrita"}: eso lo revisa un abogado.`);
  }
  return partes.length ? partes.join(" ") : null;
}

export function FlechaSenal() {
  return <IconoFlechaDerecha className="h-5 w-5" />;
}
