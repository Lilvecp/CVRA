"use client";

import { useParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState } from "react";
import { IconoCheck, IconoExterno } from "@/components/iconos";
import { Cambio } from "@/components/movimiento";
import { Aviso, Boton, Girando, Pagina, PantallaCargando, PantallaError, Tarjeta } from "@/components/ui";
import { api, clp, ErrorApi, type Suscripcion } from "@/lib/api";
import { useCaso } from "@/lib/caso";

// Lo que incluye la suscripción (docs/embudo.md). El diagnóstico y el semáforo son gratis siempre.
const INCLUYE = [
  "Plan de opciones ordenado, con la norma citada",
  "Negociación de la repactación con tu acreedor",
  "Reclamo SERNAC si te cobran de más",
  "Alerta si alguien te pide pagar a una cuenta que no es del acreedor",
];

export default function SuscripcionPage() {
  const { id } = useParams<{ id: string }>();
  const { datos, error, recargar } = useCaso(id);
  const [email, setEmail] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [errorSus, setErrorSus] = useState<string | null>(null);
  const sus = datos?.caso.suscripcion ?? null;
  const simulada = !!sus?.payku_id?.startsWith("mock_");
  const activa = sus?.estado === "active";

  // C10: en local Payku no puede llamar al webhook, así que se consulta el estado cada 3 s.
  useEffect(() => {
    if (!sus || sus.estado !== "pending" || simulada) return;
    const t = setInterval(async () => {
      try {
        const s = await api<Suscripcion>(`/casos/${id}/suscripcion/verificar`, { method: "POST" });
        if (s.estado !== "pending") recargar();
        setErrorSus(null);
      } catch (e) {
        setErrorSus((e as Error).message);
      }
    }, 3000);
    return () => clearInterval(t);
  }, [id, sus, simulada, recargar]);

  async function suscribir(e: React.FormEvent) {
    e.preventDefault();
    setOcupado(true);
    setErrorSus(null);
    try {
      await api<Suscripcion>(`/casos/${id}/suscripcion`, { method: "POST", body: { email } });
      await recargar();
    } catch (e) {
      const err = e as ErrorApi;
      setErrorSus(err.status === 422 ? "Revisa el correo." : err.message);
    } finally {
      setOcupado(false);
    }
  }

  async function simular() {
    setOcupado(true);
    try {
      await api(`/casos/${id}/suscripcion/simular-confirmacion`, { method: "POST" });
      await recargar();
    } catch (e) {
      setErrorSus((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  if (error) return <PantallaError mensaje={error} />;
  if (!datos) return <PantallaCargando texto="Cargando…" />;

  const { caso } = datos;
  const monto = sus?.monto_clp ?? 9990;

  return (
    <Pagina>
      <div className="mb-6">
        <Boton variante="texto" href={`/casos/${id}`} className="text-sm text-suave">
          ← Volver al caso
        </Boton>
        <h1 className="mt-2 text-[28px] font-semibold tracking-tight">Suscripción Quita</h1>
        <p className="text-suave">{caso.usuario.nombre ?? caso.id} · el diagnóstico y el semáforo siguen gratis</p>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[400px_minmax(0,1fr)]">
        <Tarjeta className="grid justify-items-center gap-5 p-6 text-center">
          <div aria-live="polite" className="grid w-full justify-items-center gap-1">
            <Cambio clave={sus?.estado ?? "nueva"} className="flex h-7 items-center">
              {!sus && <span className="text-sm font-medium text-suave">Mensual · se cobra con Payku</span>}
              {sus?.estado === "pending" && (
                <span className="inline-flex items-center gap-2 text-sm font-medium text-alerta">
                  <Girando /> Esperando que inscribas tu tarjeta
                </span>
              )}
              {activa && (
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-defendida">
                  <IconoCheck className="h-4 w-4" /> Suscripción activa
                </span>
              )}
              {sus?.estado === "cancelled" && <span className="text-sm font-semibold text-ilegal">Suscripción cancelada</span>}
            </Cambio>
            <div className={`cifra text-[40px] leading-tight font-semibold ${activa ? "text-defendida" : ""}`}>
              {clp(monto)}
              <span className="text-lg font-medium text-suave"> /mes</span>
            </div>
          </div>

          {(!sus || sus.estado === "cancelled") && (
            <form onSubmit={suscribir} className="grid w-full gap-3 text-left">
              <label className="grid gap-1 rounded-2xl bg-fondo px-4 py-3 ring-texto transition-shadow duration-150 focus-within:ring-2">
                <span className="text-sm text-suave">Tu correo</span>
                <input
                  type="email"
                  required
                  maxLength={50}
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nombre@correo.cl"
                  className="w-full bg-transparent text-[17px] outline-none"
                />
              </label>
              <Boton type="submit" disabled={ocupado}>
                {ocupado && <Girando />}
                {ocupado ? "Creando suscripción…" : `Suscribirme por ${clp(monto)} al mes`}
              </Boton>
            </form>
          )}

          {sus?.estado === "pending" &&
            (sus.url_registro ? (
              <>
                <a href={sus.url_registro} target="_blank" rel="noreferrer" className="rounded-3xl bg-fondo p-4" aria-label="Abrir la suscripción en Payku">
                  <QRCodeSVG value={sus.url_registro} size={200} marginSize={1} fgColor="#121826" bgColor="#f2f3f5" />
                </a>
                <Boton variante="secundario" href={sus.url_registro} externo className="w-full">
                  Inscribir tarjeta en Payku <IconoExterno className="h-4 w-4" />
                </Boton>
              </>
            ) : (
              <>
                <div className="grid h-[232px] w-[232px] place-items-center rounded-3xl bg-fondo p-6 text-sm text-suave">Suscripción simulada: la API corre sin plan de Payku</div>
                <Boton variante="secundario" onClick={simular} disabled={ocupado} className="w-full">
                  {ocupado && <Girando />}
                  Simular confirmación de Payku
                </Boton>
              </>
            ))}

          {activa && <Boton href={`/casos/${id}`} className="w-full">Volver al caso</Boton>}

          {errorSus && <Aviso tono="alerta" titulo="No pudimos hablar con Payku" motivos={[errorSus]} />}
          {sus && (
            <p className="text-xs text-tenue">
              {simulada ? "Simulada" : "Payku sandbox"} · <span className="num">{sus.payku_id}</span>
            </p>
          )}
        </Tarjeta>

        <div className="grid gap-6">
          {activa && (
            <Tarjeta className="bg-defendidabg p-5 sm:p-6">
              <h2 className="text-lg font-semibold text-defendida">Quita está trabajando en tu caso</h2>
              <p className="text-sm text-defendida">Confirmado consultando a Payku, no por un mensaje. Puedes cancelar cuando quieras.</p>
            </Tarjeta>
          )}
          <Tarjeta className="overflow-hidden">
            <h2 className="px-5 pt-5 pb-2 text-lg font-semibold tracking-tight sm:px-6">Qué incluye</h2>
            <ul className="divide-y divide-linea">
              {INCLUYE.map((t) => (
                <li key={t} className="flex items-center gap-3 px-5 py-4 text-[15px] sm:px-6">
                  <IconoCheck className="h-4 w-4 flex-none text-defendida" />
                  {t}
                </li>
              ))}
            </ul>
            <p className="border-t border-linea px-5 py-3 text-sm text-suave sm:px-6">
              Quita no vende créditos ni cobra a los acreedores: solo trabaja para ti. Los abogados a los que te derivamos no nos pagan por recibir casos.
            </p>
          </Tarjeta>
        </div>
      </div>
    </Pagina>
  );
}
