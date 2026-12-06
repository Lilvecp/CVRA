"use client";

/**
 * Historial del caso para el estudio: cada evento en castellano, con la regla como chip mono y su
 * nombre (reglaHumana), quién lo hizo (rótulo mono) y la hora tabular. El color de estado va solo en
 * el punto y en el chip. Nunca muestra el tipo crudo del evento ni ids.
 *
 *   <Historial datos limite? />   limite: muestra solo los últimos N (en orden)
 */
import { CodigoRegla } from "@/components/estudio/reglas";
import { textoMotivo, type ResultadoSinAcuerdo } from "@/components/estudio/sin-acuerdo";
import { TONO } from "@/components/ui";
import { clp, fecha, hora, SALIDA, type CasoCompleto, type Evento, type Tono } from "@/lib/api";
import { reglaHumana } from "@/lib/quita";

const ACTOR: Record<string, string> = {
  sistema: "Motor de reglas",
  agente_llm: "Asistente",
  agente_voz: "Agente de voz",
  usuario: "Usuario",
};

const cuotas = (n: number) => (n > 1 ? `${n} cuotas` : "un pago");

type Linea = { texto: string; regla?: string; tono: Tono };

type Contexto = {
  acreedor: (deudaId: unknown) => string | null;
  tonoHallazgo: (hallazgoId: unknown) => Tono | null;
  pagoDePrueba: (pagoId: unknown) => boolean;
};

/** Traduce un evento a una línea en castellano. El contexto resuelve ids a nombres y tonos. */
export function describir(e: Evento, { acreedor, tonoHallazgo, pagoDePrueba }: Contexto): Linea {
  const p = e.payload as Record<string, unknown>;
  const regla = typeof p.regla === "string" ? p.regla : undefined;
  const de = (id: unknown) => {
    const a = acreedor(id);
    return a ? ` en ${a}` : "";
  };
  switch (e.tipo) {
    case "caso_creado":
      return { texto: "Caso creado", tono: "neutro" };
    case "ocr_ok": {
      const n = Array.isArray(p.deudas) ? p.deudas.length : typeof p.deudas === "number" ? p.deudas : 0;
      return { texto: `Informe CMF leído: ${n} ${n === 1 ? "deuda" : "deudas"}`, tono: "neutro" };
    }
    case "regla_disparada":
      return { texto: `${regla ? reglaHumana(regla) : "Regla de protección"}${de(p.deuda_id)}`, regla, tono: tonoHallazgo(p.hallazgo_id) ?? "alerta" };
    case "cita_obtenida": {
      const normas = Array.isArray(p.normas) ? (p.normas as string[]) : p.norma ? [`${p.norma} art. ${p.articulo ?? ""}`.trim()] : [];
      return { texto: normas.length ? `Norma citada: ${normas.join(", ")}` : "Norma citada", tono: "neutro" };
    }
    case "carta_generada":
      return { texto: `Documento generado${de(p.deuda_id)}`, tono: "neutro" };
    case "llamada_iniciada":
      return { texto: "Llamada de negociación iniciada", tono: "neutro" };
    case "tool_call":
      return { texto: "El agente consultó el caso", tono: "neutro" };
    case "oferta_validada": {
      const ok = p.ok !== false;
      const monto = typeof p.monto_clp === "number" ? `: ${clp(p.monto_clp)}` : "";
      return { texto: `Oferta revisada con la ley, ${ok ? "cumple" : "no cumple"}${monto}`, regla: "R07", tono: ok ? "defendida" : "ilegal" };
    }
    case "acuerdo_registrado":
      return { texto: `Acuerdo registrado: ${clp(Number(p.monto_clp ?? 0))} en ${cuotas(Number(p.cuotas ?? 1))}`, tono: "defendida" };
    case "negociacion_sin_acuerdo": {
      const r = p as unknown as ResultadoSinAcuerdo;
      return { texto: `Sin acuerdo con ${r.acreedor ?? "el acreedor"}. ${textoMotivo(r)}`, tono: "alerta" };
    }
    case "guardia_bloqueo": {
      if (regla === "R08") {
        const rut = typeof p.beneficiario_rut === "string" ? ` a ${p.beneficiario_rut}` : "";
        return { texto: `Se bloqueó un pago${rut}: no es el acreedor del informe`, regla, tono: "ilegal" };
      }
      if (regla === "R07") return { texto: "Se bloqueó un acuerdo que la ley no permite", regla, tono: "ilegal" };
      return { texto: "La guardia bloqueó una acción", regla, tono: "ilegal" };
    }
    case "pago_creado": {
      const prueba = typeof p.payku_tx === "string" && p.payku_tx.startsWith("mock_");
      return { texto: prueba ? "Cobro de prueba creado" : "Cobro creado en Payku", tono: "neutro" };
    }
    case "webhook_recibido":
      return { texto: "Payku avisó del pago; se confirmó consultando a Payku", tono: "neutro" };
    case "pago_error":
      return { texto: "Payku no respondió al crear el cobro", tono: "ilegal" };
    case "pago_confirmado":
      if (p.estado !== "success") return { texto: "Pago rechazado por Payku", tono: "ilegal" };
      return { texto: pagoDePrueba(p.pago_id) ? "Pago de prueba confirmado" : "Pago confirmado por Payku", tono: "defendida" };
    case "suscripcion_creada":
      return { texto: "La persona inició su suscripción", tono: "neutro" };
    case "suscripcion_confirmada":
      return p.estado === "active" ? { texto: "Suscripción activa", tono: "defendida" } : { texto: "La suscripción cambió de estado", tono: "neutro" };
    case "suscripcion_error":
      return { texto: "Payku no respondió al crear la suscripción", tono: "ilegal" };
    default:
      return { texto: "Movimiento del caso", tono: "neutro" };
  }
}

export function Historial({ datos, limite }: { datos: CasoCompleto; limite?: number }) {
  const ctx: Contexto = {
    acreedor: (id) => datos.deudas.find((d) => d.id === id)?.acreedor ?? null,
    tonoHallazgo: (id) => {
      const h = datos.hallazgos.find((x) => x.id === id);
      return h ? SALIDA[h.salida].tono : null;
    },
    pagoDePrueba: (id) => {
      const tx = datos.pagos.find((x) => x.id === id)?.payku_tx;
      return !tx || tx.startsWith("mock_");
    },
  };
  const eventos = limite ? datos.eventos.slice(-limite) : datos.eventos;
  if (!eventos.length) return <p className="text-sm text-suave">Todavía no hay movimientos en este caso.</p>;
  return (
    <ol className="grid">
      {eventos.map((e, i) => {
        const l = describir(e, ctx);
        const ultimo = i === eventos.length - 1;
        return (
          <li key={e.id} className="grid grid-cols-[44px_12px_minmax(0,1fr)] gap-3 sm:grid-cols-[52px_12px_minmax(0,1fr)]">
            <time dateTime={e.ts} title={`${fecha(e.ts)} ${hora(e.ts)}`} className="num pt-px text-xs text-tenue tabular-nums">
              {hora(e.ts).slice(0, 5)}
            </time>
            <span className="relative flex justify-center" aria-hidden="true">
              <span className={`relative z-10 mt-1.5 h-2 w-2 rounded-full ring-4 ring-panel ${TONO[l.tono].punto}`} />
              {!ultimo && <span className="absolute top-4 -bottom-0.5 w-px bg-linea" />}
            </span>
            <div className={`grid gap-1.5 ${ultimo ? "" : "pb-5"}`}>
              <p className="text-sm leading-snug">{l.texto}</p>
              <p className="flex flex-wrap items-center gap-2">
                {l.regla && <CodigoRegla codigo={l.regla} tono={l.tono} />}
                <span className="rotulo">{ACTOR[e.actor] ?? "Sistema"}</span>
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
