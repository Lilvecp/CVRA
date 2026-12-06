/**
 * "Un agente que negocia en tu nombre": tarjeta partida. A la izquierda el cielo de la portada teñido de azul
 * con el titular; a la derecha, capa por capa, qué hace Quita y con qué (chips mono).
 */

const CAPAS = [
  { titulo: "Lee tu informe de la CMF", texto: "Del PDF o la foto a una lista de deudas con acreedor, RUT, tasa y mora.", chips: ["OCR", "Informe CMF", "Mistral"] },
  { titulo: "Revisa cada deuda con la ley", texto: "Reglas deterministas, no opiniones: cada hallazgo trae su artículo y su fuente.", chips: ["Ley 19.496", "Ley 18.010", "Código Civil"] },
  { titulo: "Negocia por voz", texto: "Un agente llama al acreedor con tu propuesta y tu tope. Tú escuchas en vivo.", chips: ["ElevenLabs", "Twilio", "Tope de cuota"] },
  { titulo: "Paga directo al acreedor", texto: "Solo al RUT de tu informe. El pago se confirma consultando a Payku, no por un aviso.", chips: ["Payku", "Webpay", "RUT verificado"] },
  { titulo: "Te cuida de las estafas", texto: "¿Te prometen borrarte de DICOM? Quita revisa el mensaje antes de que pagues.", chips: ["Guardia", "Fotos", "Reglas"] },
];

export function Agente() {
  return (
    <section aria-labelledby="agente-titulo" className="relative bg-white text-tinta">
      <div className="mx-auto max-w-[1180px] px-4 pb-28 sm:px-8">
        <div className="grid overflow-hidden rounded-[20px] border border-linea lg:grid-cols-[5fr_6fr]">
          <div className="relative isolate flex min-h-[380px] flex-col justify-between overflow-hidden bg-[url(/portada/cielo.jpg)] bg-cover bg-[center_bottom] p-8 text-white lg:p-10">
            <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[linear-gradient(165deg,rgba(1,72,246,0.92)_0%,rgba(1,72,246,0.55)_45%,rgba(1,72,246,0.05)_100%)]" />
            <h2 id="agente-titulo" className="max-w-[12ch] font-display text-[2.3rem] leading-[1.02] font-bold tracking-[-0.03em] sm:text-[2.8rem]">
              Un agente que negocia en tu nombre
            </h2>
            <p className="font-display text-[15px] font-semibold text-white/90">La IA redacta. La ley decide.</p>
          </div>
          <ul className="grid bg-white">
            {CAPAS.map((c, i) => (
              <li key={c.titulo} className={`group grid gap-2 px-7 py-6 transition-colors duration-200 hover:bg-fondo ${i > 0 ? "border-t border-linea" : ""}`}>
                <h3 className="text-[16px] font-semibold">{c.titulo}</h3>
                <p className="text-[14px] leading-relaxed text-suave">{c.texto}</p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {c.chips.map((chip) => (
                    <span key={chip} className="rounded-md bg-fondo px-2 py-0.5 font-mono text-[11px] text-suave ring-1 ring-linea transition-colors duration-200 group-hover:text-acento group-hover:ring-acento/30">
                      {chip}
                    </span>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
