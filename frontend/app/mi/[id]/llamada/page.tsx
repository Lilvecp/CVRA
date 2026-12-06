"use client";

// Del plan a la llamada (C31): Quita negocia la repactación por voz con el agente de Andy
// (GET /api/voz/sesion-web con la cuota máxima del plan como techo, R11). Con claves de ElevenLabs
// es voz real por el navegador; sin claves (demo: true) se muestra una negociación simulada y marcada.
// Cuando el acuerdo queda registrado (validado por R07), se paga la 1ª cuota con Payku.
import { ConversationProvider, useConversation } from "@elevenlabs/react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { IconoCheck } from "@/components/iconos";
import { Revelar } from "@/components/movimiento";
import { Movil } from "@/components/quita";
import { Aviso, Boton, Girando, Senal, Tarjeta } from "@/components/ui";
import { api, clp, type Acuerdo, type CasoCompleto, type Pago } from "@/lib/api";
import type { Propuesta } from "@/lib/quita";

type Linea = { de: "quita" | "cobrador" | "sistema"; texto: string };

interface Sesion {
  conversation_token: string;
  signed_url: string;
  conversation_id: string;
  demo: boolean;
  dynamic_variables: Record<string, string>;
}

function guion(p: Propuesta["propuesta"], acreedor: string, nombre: string): Linea[] {
  return [
    { de: "quita", texto: `Buenas tardes, le habla Quita, en representación de ${nombre}. Llamo por la deuda de ${clp(p.monto_clp)} con ${acreedor}.` },
    { de: "cobrador", texto: `Tiene ${p.dias_mora} días de mora. Tiene que pagar el total más los gastos de cobranza.` },
    { de: "quita", texto: `Queremos repactar antes de que pase a cobranza externa: ${p.cuotas} cuotas de ${clp(p.cuota_clp)}, por el capital y sin gastos de cobranza.` },
    { de: "cobrador", texto: "Si transfiere hoy a la cuenta de un ejecutivo, se lo dejo más barato." },
    { de: "sistema", texto: "Guardia R08: el destino no es el acreedor del informe CMF. Quita no acepta." },
    { de: "quita", texto: `No. Solo pagamos al RUT de ${acreedor} que aparece en el informe de la CMF.` },
    { de: "cobrador", texto: `Está bien. Aceptamos las ${p.cuotas} cuotas de ${clp(p.cuota_clp)}.` },
    { de: "quita", texto: "Perfecto. Registro el acuerdo, validado por la ley antes de cerrarlo." },
  ];
}

function Negociacion() {
  const { id } = useParams<{ id: string }>();
  const busqueda = useSearchParams();
  const router = useRouter();
  const deudaId = busqueda.get("deuda") ?? "";
  const cuotaMax = Number(busqueda.get("cuota") ?? 0);

  const [lineas, setLineas] = useState<Linea[]>([]);
  const [fase, setFase] = useState<"lista" | "conectando" | "en_curso" | "terminada">("lista");
  const [simulada, setSimulada] = useState(false);
  const [acuerdo, setAcuerdo] = useState<Acuerdo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pagando, setPagando] = useState(false);
  const [caso, setCaso] = useState<CasoCompleto | null>(null);
  const finRef = useRef<HTMLDivElement>(null);
  const acuerdosAntes = useRef<Set<string>>(new Set());

  const deuda = caso?.deudas.find((d) => d.id === deudaId);
  const propuesta: Propuesta | null = (() => {
    if (typeof window === "undefined") return null;
    const v = sessionStorage.getItem(`quita:${id}:propuesta:${deudaId}`);
    return v ? (JSON.parse(v) as Propuesta) : null;
  })();

  const conversacion = useConversation({
    onMessage: ({ message, source }) => setLineas((l) => [...l, { de: source === "ai" ? "quita" : "cobrador", texto: message }]),
    onError: (m) => setError(typeof m === "string" ? m : "Error en la voz"),
    onDisconnect: () => setFase((f) => (f === "en_curso" ? "terminada" : f)),
  });

  useEffect(() => {
    api<CasoCompleto>(`/casos/${id}/completo`)
      .then((c) => {
        setCaso(c);
        acuerdosAntes.current = new Set(c.acuerdos.map((a) => a.id));
      })
      .catch((e) => setError((e as Error).message));
  }, [id]);

  useEffect(() => {
    finRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [lineas.length, acuerdo]);

  // Voz real: el agente registra el acuerdo con sus herramientas; se consulta el caso cada 2 s.
  const buscarAcuerdo = useCallback(async () => {
    const c = await api<CasoCompleto>(`/casos/${id}/completo`);
    const nuevo = c.acuerdos.find((a) => a.deuda_id === deudaId && !acuerdosAntes.current.has(a.id));
    if (nuevo) setAcuerdo(nuevo);
  }, [id, deudaId]);

  useEffect(() => {
    if (simulada || acuerdo || (fase !== "en_curso" && fase !== "terminada")) return;
    const t = setInterval(() => buscarAcuerdo().catch(() => {}), 2000);
    return () => clearInterval(t);
  }, [simulada, acuerdo, fase, buscarAcuerdo]);

  async function simular() {
    if (!propuesta || !deuda) {
      setError("Falta la propuesta: vuelve a la repactación.");
      setFase("lista");
      return;
    }
    setSimulada(true);
    setFase("en_curso");
    for (const l of guion(propuesta.propuesta, deuda.acreedor, caso?.caso.usuario.nombre ?? "la persona")) {
      await new Promise((r) => setTimeout(r, 1300));
      setLineas((ls) => [...ls, l]);
    }
    try {
      const { monto_clp, cuotas } = propuesta.propuesta;
      setAcuerdo(await api<Acuerdo>(`/casos/${id}/acuerdos`, { method: "POST", body: { deuda_id: deudaId, monto_clp, cuotas } }));
    } catch (e) {
      setError((e as Error).message);
    }
    setFase("terminada");
  }

  async function iniciar() {
    setError(null);
    setLineas([]);
    setFase("conectando");
    try {
      const s = await api<Sesion>(`/voz/sesion-web?caso_id=${id}${cuotaMax ? `&cuota_max_clp=${cuotaMax}` : ""}`);
      if (s.demo) return simular();
      await navigator.mediaDevices.getUserMedia({ audio: true });
      conversacion.startSession({ conversationToken: s.conversation_token, connectionType: "webrtc", dynamicVariables: s.dynamic_variables });
      setFase("en_curso");
    } catch (e) {
      setError((e as Error).message);
      setFase("lista");
    }
  }

  async function pagar() {
    if (!acuerdo || !deuda) return;
    setPagando(true);
    try {
      const pago = await api<Pago>(`/casos/${id}/pagos`, { method: "POST", body: { acuerdo_id: acuerdo.id, beneficiario_rut: deuda.rut_acreedor } });
      router.push(`/casos/${id}/pago/${pago.id}`);
    } catch (e) {
      setError((e as Error).message);
      setPagando(false);
    }
  }

  const hablando = conversacion.status === "connected";

  return (
    <Movil titulo="Quita negocia por ti" atras={`/mi/${id}/repactacion?deuda=${deudaId}&cuota=${cuotaMax}`}>
      <Tarjeta className="grid gap-1 p-5">
        <p className="text-sm text-suave">Llamada con {deuda?.acreedor ?? "tu acreedor"}</p>
        <p className="text-[15px]">
          Techo de cuota: <span className="cifra font-semibold">{cuotaMax ? clp(cuotaMax) : "sin límite"}</span> al mes. Quita no puede aceptar más que eso (R11) y cada oferta pasa por la ley antes de cerrarse (R07).
        </p>
        <div className="mt-2" aria-live="polite">
          {fase === "conectando" && (
            <span className="inline-flex items-center gap-2 text-sm font-medium text-alerta">
              <Girando /> Conectando…
            </span>
          )}
          {fase === "en_curso" && <Senal tono="alerta">{simulada ? "Negociación simulada en curso" : hablando ? (conversacion.isSpeaking ? "Quita está hablando" : "Escuchando al cobrador") : "En curso"}</Senal>}
          {fase === "terminada" && <Senal tono={acuerdo ? "defendida" : "neutro"}>{acuerdo ? "Acuerdo registrado" : "Llamada terminada"}</Senal>}
        </div>
      </Tarjeta>

      {lineas.length > 0 && (
        <Tarjeta as="div" className="grid gap-2 p-4" aria-live="polite">
          {simulada && <p className="text-xs font-medium text-alerta">Simulación: la API corre sin clave de ElevenLabs</p>}
          {lineas.map((l, i) =>
            l.de === "sistema" ? (
              <p key={i} className="rounded-xl bg-ilegalbg px-3 py-2 text-[13px] font-medium text-ilegal">
                {l.texto}
              </p>
            ) : (
              <div key={i} className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${l.de === "quita" ? "justify-self-end rounded-br-md bg-acento text-white" : "justify-self-start rounded-bl-md bg-hundido"}`}>
                <span className={`block text-[11px] font-semibold ${l.de === "quita" ? "text-white/70" : "text-suave"}`}>{l.de === "quita" ? "Quita" : "Cobrador"}</span>
                {l.texto}
              </div>
            ),
          )}
          <div ref={finRef} />
        </Tarjeta>
      )}

      <Revelar visible={!!acuerdo} id={acuerdo?.id}>
        {acuerdo && (
          <Tarjeta className="grid gap-3 bg-defendidabg p-5">
            <p className="flex items-center gap-2 font-semibold text-defendida">
              <IconoCheck className="h-4 w-4" /> Acuerdo validado por la ley · {acuerdo.validacion.reglas.join(" ")}
            </p>
            <p className="cifra text-[28px] leading-tight font-semibold">{clp(acuerdo.monto_clp)}</p>
            <p className="text-sm">
              {acuerdo.cuotas > 1 ? `${acuerdo.cuotas} cuotas de ${clp(Math.ceil(acuerdo.monto_clp / acuerdo.cuotas))}` : "Pago único"} con {deuda?.acreedor}
            </p>
            <Boton onClick={pagar} disabled={pagando}>
              {pagando && <Girando />}
              Pagar 1ª cuota con Payku
            </Boton>
          </Tarjeta>
        )}
      </Revelar>

      {error && <Aviso titulo="No pudimos completar la llamada" motivos={[error]} />}

      {fase === "lista" && (
        <Boton onClick={iniciar} className="h-12 text-base">
          Iniciar negociación
        </Boton>
      )}
      {fase === "en_curso" && !simulada && (
        <Boton variante="secundario" onClick={() => conversacion.endSession()}>
          Terminar llamada
        </Boton>
      )}
      {fase === "lista" && <p className="text-center text-xs text-tenue">Con voz real, quien hace de cobrador habla por el micrófono de este computador.</p>}
    </Movil>
  );
}

export default function LlamadaPage() {
  return (
    <ConversationProvider>
      <Negociacion />
    </ConversationProvider>
  );
}
