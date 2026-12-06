"use client";

// Suscripción mensual de Quita con Payku (C23): correo → inscribir tarjeta en Payku → activa solo
// cuando GET /api/sususcription/{id} dice active. La usan el caso del estudio y el recorrido de la persona.
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState } from "react";
import { IconoCheck, IconoExterno } from "@/components/iconos";
import { Cambio } from "@/components/movimiento";
import { Aviso, Boton, Girando, Tarjeta } from "@/components/ui";
import { api, clp, ErrorApi, type Suscripcion } from "@/lib/api";

export const PRECIO_SUSCRIPCION = 9990;

export const INCLUYE_SUSCRIPCION = [
  "Plan de opciones ordenado, con la norma citada",
  "Negociación de la repactación con tu acreedor",
  "Reclamo SERNAC si te cobran de más",
  "Alerta si alguien te pide pagar a una cuenta que no es del acreedor",
];

export function TarjetaSuscripcion({
  casoId,
  suscripcion,
  recargar,
  continuar,
}: {
  casoId: string;
  suscripcion: Suscripcion | null;
  recargar: () => unknown;
  /** Botón que aparece cuando queda activa (a dónde sigue la persona). */
  continuar?: { href: string; texto: string };
}) {
  const [email, setEmail] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sus = suscripcion;
  const simulada = !!sus?.payku_id?.startsWith("mock_");
  const activa = sus?.estado === "active";
  const monto = sus?.monto_clp ?? PRECIO_SUSCRIPCION;

  // C10: en local Payku no puede llamar al webhook, así que se consulta el estado cada 3 s.
  useEffect(() => {
    if (!sus || sus.estado !== "pending" || simulada) return;
    const t = setInterval(async () => {
      try {
        const s = await api<Suscripcion>(`/casos/${casoId}/suscripcion/verificar`, { method: "POST" });
        if (s.estado !== "pending") recargar();
        setError(null);
      } catch (e) {
        setError((e as Error).message);
      }
    }, 3000);
    return () => clearInterval(t);
  }, [casoId, sus, simulada, recargar]);

  async function suscribir(e: React.FormEvent) {
    e.preventDefault();
    setOcupado(true);
    setError(null);
    try {
      await api<Suscripcion>(`/casos/${casoId}/suscripcion`, { method: "POST", body: { email } });
      await recargar();
    } catch (e) {
      const err = e as ErrorApi;
      setError(err.status === 422 ? "Revisa el correo." : err.message);
    } finally {
      setOcupado(false);
    }
  }

  async function simular() {
    setOcupado(true);
    try {
      await api(`/casos/${casoId}/suscripcion/simular-confirmacion`, { method: "POST" });
      await recargar();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  return (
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

      {activa && continuar && (
        <Boton href={continuar.href} className="w-full">
          {continuar.texto}
        </Boton>
      )}

      {error && <Aviso tono="alerta" titulo="No pudimos hablar con Payku" motivos={[error]} />}
      {sus && (
        <p className="text-xs text-tenue">
          {simulada ? "Simulada" : "Payku sandbox"} · <span className="num">{sus.payku_id}</span>
        </p>
      )}
    </Tarjeta>
  );
}

export function ListaIncluye() {
  return (
    <Tarjeta className="overflow-hidden">
      <h2 className="px-5 pt-5 pb-2 text-lg font-semibold tracking-tight sm:px-6">Qué incluye</h2>
      <ul className="divide-y divide-linea">
        {INCLUYE_SUSCRIPCION.map((t) => (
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
  );
}
