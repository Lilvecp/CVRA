"use client";

/**
 * Piezas del diagnóstico (semáforo y plan).
 *
 *   <Etapa revelar retraso? as? className?>   con revelar, entra una vez con Aparecer tras `retraso` (s);
 *                                             sin revelar, se pinta quieta (sin opacidad inicial).
 *   <CifraDiferida valor formato? retraso? className?>   Cifra que empieza a contar después de `retraso` (ms).
 *   <MorphProximoPaso>     ViewTransition "proximo-paso" (share "morph") que une la señal del semáforo
 *                          con la del plan. Trae su propio CSS del morph.
 *   <FormNumeros casoId inicial onListo ...>   edita los números del mismo caso (no crea uno nuevo).
 *   <TusNumeros casoId respuestas onCambio>   lateral de escritorio: ingreso, cuotas, cobradores; se editan ahí.
 *   <ErrorDiagnostico casoId fallo sinRespuestas onListo paso>   "Nos faltan tus números" (con el
 *                          formulario en la misma pantalla) o el error traducido.
 *   <Desglose plan>        "$850.000 en una deuda posiblemente prescrita y $123.090 en cobros de más..."
 *   colorAccion(accion)    clase de texto del tono de la acción.
 */
import { useState, ViewTransition } from "react";
import { IconoFlechaDerecha } from "@/components/iconos";
import { EJEMPLO_NUMEROS, PlacasNumeros } from "@/components/inicio/placas";
import { Aparecer } from "@/components/movimiento";
import { PantallaPersona, PersonaError } from "@/components/quita";
import { Aviso, Boton, Cifra, TONO } from "@/components/ui";
import { clp, mensajeHumano } from "@/lib/api";
import { accionDe, guardarRespuestas, type Plan, precargarPlan, type Respuestas } from "@/lib/quita";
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
      </span>
    );
  return <Cifra valor={valor} formato={formato} className={className} animar={retraso > 0} />;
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

/**
 * Formulario de ingreso, cuotas y cobradores para un caso que ya existe. Reescribe
 * quita:{id}:respuestas, vuelve a calcular el plan del mismo caso y llama a onListo. No crea un caso
 * nuevo (volver a /empezar sí lo haría y se perderían acuerdos, suscripción y pagos).
 */
export function FormNumeros({
  casoId,
  inicial,
  onListo,
  onCancelar,
  apiladas = false,
  conEjemplo = false,
  texto = "Recalcular",
}: {
  casoId: string;
  inicial: Respuestas | null;
  onListo: () => void;
  onCancelar?: () => void;
  apiladas?: boolean;
  conEjemplo?: boolean;
  texto?: string;
}) {
  const [ingreso, setIngreso] = useState<number | null>(inicial?.ingreso_mensual_clp ?? null);
  const [cuotas, setCuotas] = useState<number | null>(inicial?.cuotas_mensuales_clp ?? null);
  const [loLlaman, setLoLlaman] = useState<boolean>(inicial?.lo_llaman ?? false);
  const [error, setError] = useState<string | null>(null);
  const [fallo, setFallo] = useState<{ titulo: string; motivos: string[] } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const idBase = `numeros-${apiladas ? "lateral" : "principal"}`;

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

  return (
    <form onSubmit={enviar} noValidate className="grid gap-5" aria-busy={enviando || undefined}>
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
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm text-suave">¿Te llaman cobradores?</legend>
        <div className="flex gap-2">
          {[
            { si: true, texto: "Sí" },
            { si: false, texto: "No" },
          ].map((o) => (
            <button
              key={o.texto}
              type="button"
              aria-pressed={loLlaman === o.si}
              onClick={() => setLoLlaman(o.si)}
              className={`h-10 min-w-16 rounded-full px-4 text-[15px] font-semibold transition-colors duration-150 active:scale-[0.98] ${
                loLlaman === o.si ? "bg-acentosuave text-texto ring-2 ring-acento ring-inset" : "bg-panel text-suave ring-1 ring-linea ring-inset hover:bg-hover hover:text-texto"
              }`}
            >
              {o.texto}
            </button>
          ))}
        </div>
      </fieldset>
      {fallo && <Aviso tono="alerta" titulo={fallo.titulo} motivos={fallo.motivos} />}
      <div className={`flex flex-wrap items-center gap-x-5 gap-y-3 ${apiladas ? "" : "sm:flex-nowrap"}`}>
        <Boton type="submit" tamano={apiladas ? "md" : "lg"} cargando={enviando} className={apiladas ? "w-full" : "w-full sm:w-auto"}>
          {texto}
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
            className="rounded-md px-1 py-1 text-[15px] font-medium text-acento underline decoration-2 underline-offset-4 hover:text-acentohondo"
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
    <section aria-labelledby="tus-numeros" className="grid gap-4 rounded-[20px] bg-panel p-6 shadow-panel">
      <h2 id="tus-numeros" className="text-[12px] font-semibold tracking-[0.08em] text-tenue uppercase">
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
          <dl className="grid gap-3">
            {filas.map(([nombre, valor]) => (
              <div key={nombre} className="grid gap-0.5">
                <dt className="text-[13px] text-tenue">{nombre}</dt>
                <dd className="cifra font-display text-xl font-bold tracking-[-0.02em]">{valor}</dd>
              </div>
            ))}
            <div className="grid gap-0.5">
              <dt className="text-[13px] text-tenue">Te llaman cobradores</dt>
              <dd className="text-[15px] font-medium">{respuestas.lo_llaman ? "Sí" : "No"}</dd>
            </div>
          </dl>
          <button
            type="button"
            onClick={() => setEditando(true)}
            className="w-fit text-left text-sm font-medium text-suave underline decoration-linea underline-offset-4 transition-colors duration-150 hover:text-texto hover:decoration-texto"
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
        <div className="grid gap-2">
          <h1 className="titular">Nos faltan tus números</h1>
          <p className="max-w-[56ch] text-suave">Para medir tu carga necesitamos tu ingreso y lo que pagas en cuotas cada mes. Tu informe ya lo tenemos.</p>
        </div>
        <FormNumeros casoId={casoId} inicial={null} onListo={onListo} conEjemplo texto="Calcular mi semáforo" />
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
