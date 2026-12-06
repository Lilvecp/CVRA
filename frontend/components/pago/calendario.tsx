"use client";

/**
 * Después de "Acuerdo cerrado" (spec 8.9): las cuotas que vienen y cómo le avisa Quita.
 *
 *   fechasCuotas(primera, cuotas)   fechas ISO de cada cuota: la 1ª es la del pago confirmado y las demás,
 *                                   el mismo día de cada mes siguiente (el último día si el mes es más corto).
 *   <CalendarioCuotas fechas cuota acreedor>
 *       Filas con filete: la cuota 1 hecha y las que vienen. Con más de 5, muestra las 3 próximas y la
 *       última; "Ver las N cuotas" despliega el resto.
 *   <AlertaEjemplo casoId nombre acreedor rut cuota numero total fecha>
 *       La persona elige el canal (WhatsApp, SMS o correo; queda en localStorage) y ve el aviso que le
 *       llega 3 días antes, con el RUT del acreedor del informe para que no le paguen a otro (R08).
 *       "Probarlo" abre el canal con el texto (wa.me, sms:, mailto:), sin API. Con
 *       NEXT_PUBLIC_WHATSAPP_PRUEBA (solo dígitos), el wa.me va a ese número de prueba.
 */
import { useEffect, useState } from "react";
import { IconoCheck, IconoMensaje, IconoReloj } from "@/components/iconos";
import { Boton } from "@/components/ui";
import { clp } from "@/lib/api";

const DIAS_ANTES = 3;

/** ISO yyyy-mm-dd de cada cuota, desde la fecha de la 1ª. */
export function fechasCuotas(primera: string, cuotas: number): string[] {
  const [a, m, d] = primera.slice(0, 10).split("-").map(Number);
  return Array.from({ length: Math.max(cuotas, 1) }, (_, i) => {
    const mes = m - 1 + i;
    const ultimo = new Date(Date.UTC(a, mes + 1, 0)).getUTCDate();
    return new Date(Date.UTC(a, mes, Math.min(d, ultimo))).toISOString().slice(0, 10);
  });
}

const formato = new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "long", timeZone: "UTC" });
const formatoAnio = new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const legible = (iso: string, anio = false) => (anio ? formatoAnio : formato).format(new Date(`${iso}T12:00:00Z`));
const menosDias = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);

function Fila({ n, total, fecha, cuota, hecha }: { n: number; total: number; fecha: string; cuota: number; hecha?: boolean }) {
  return (
    <li className="flex items-center justify-between gap-4 border-t border-linea px-6 py-3 first:border-t-0 sm:px-7">
      <span className="flex items-center gap-2.5 text-[15px]">
        {hecha ? (
          <IconoCheck className="h-4 w-4 flex-none text-defendida" />
        ) : (
          <span aria-hidden="true" className="ml-[5px] h-1.5 w-1.5 flex-none rounded-full bg-acento" />
        )}
        <span className={hecha ? "text-suave" : "font-medium text-texto"}>
          Cuota {n} de {total}
        </span>
        <span className="text-suave">· {hecha ? "pagada" : legible(fecha, n === total)}</span>
      </span>
      <span className={`cifra text-[15px] ${hecha ? "text-suave" : "font-medium text-texto"}`}>{clp(cuota)}</span>
    </li>
  );
}

export function CalendarioCuotas({ fechas, cuota }: { fechas: string[]; cuota: number }) {
  const [todas, setTodas] = useState(false);
  const total = fechas.length;
  const resto = fechas.slice(1).map((f, i) => ({ n: i + 2, fecha: f }));
  const corto = resto.length > 4 && !todas;
  const visibles = corto ? [...resto.slice(0, 3), resto[resto.length - 1]] : resto;

  return (
    <section aria-labelledby="cuotas-titulo" className="overflow-hidden rounded-xl bg-panel shadow-panel">
      <div className="grid gap-1 px-6 pt-6 pb-4 sm:px-7">
        <h2 id="cuotas-titulo" className="rotulo flex items-center gap-2">
          <IconoReloj className="h-3.5 w-3.5" />
          Tus cuotas
        </h2>
        <p className="text-[15px] text-suave">Quita te avisa {DIAS_ANTES} días antes de cada una.</p>
      </div>
      <ol className="border-t border-linea">
        <Fila n={1} total={total} fecha={fechas[0]} cuota={cuota} hecha />
        {visibles.flatMap((c, i) => [
          corto && i === 3 ? (
            <li key="salto" aria-hidden="true" className="border-t border-linea px-6 py-1 text-center text-suave sm:px-7">
              ⋯
            </li>
          ) : null,
          <Fila key={c.n} n={c.n} total={total} fecha={c.fecha} cuota={cuota} />,
        ])}
      </ol>
      {resto.length > 4 && (
        <div className="border-t border-linea px-4 py-2 sm:px-5">
          <Boton variante="texto" onClick={() => setTodas((v) => !v)} aria-expanded={todas} className="text-sm">
            {todas ? "Ver menos" : `Ver las ${total} cuotas`}
          </Boton>
        </div>
      )}
    </section>
  );
}

type Canal = "whatsapp" | "sms" | "correo";
const CANALES: { id: Canal; texto: string }[] = [
  { id: "whatsapp", texto: "WhatsApp" },
  { id: "sms", texto: "SMS" },
  { id: "correo", texto: "Correo" },
];

export function AlertaEjemplo({
  casoId,
  nombre,
  acreedor,
  rut,
  cuota,
  numero,
  total,
  fecha,
}: {
  casoId: string;
  nombre: string | null;
  acreedor: string;
  rut: string;
  cuota: number;
  numero: number;
  total: number;
  fecha: string;
}) {
  const clave = `quita:${casoId}:canal`;
  const [canal, setCanal] = useState<Canal>("whatsapp");

  useEffect(() => {
    const guardado = localStorage.getItem(clave) as Canal | null;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (guardado && CANALES.some((c) => c.id === guardado)) setCanal(guardado);
  }, [clave]);

  function elegir(c: Canal) {
    setCanal(c);
    localStorage.setItem(clave, c);
  }

  const saludo = nombre ? `Hola ${nombre.split(" ")[0]}` : "Hola";
  const texto =
    `${saludo}, soy Quita. En ${DIAS_ANTES} días, el ${legible(fecha)}, vence tu cuota ${numero} de ${total} con ${acreedor}: ${clp(cuota)}. ` +
    `Págala solo al RUT ${rut}, el del acreedor en tu informe CMF. Si alguien te pide pagar a otra cuenta, avísanos antes.`;
  const prueba = (process.env.NEXT_PUBLIC_WHATSAPP_PRUEBA ?? "").replace(/\D/g, "");
  const enlace =
    canal === "whatsapp"
      ? `https://wa.me/${prueba}?text=${encodeURIComponent(texto)}`
      : canal === "sms"
        ? `sms:?&body=${encodeURIComponent(texto)}`
        : `mailto:?subject=${encodeURIComponent(`Tu cuota ${numero} de ${total} vence el ${legible(fecha)}`)}&body=${encodeURIComponent(texto)}`;
  const nombreCanal = CANALES.find((c) => c.id === canal)!.texto;

  return (
    <section aria-labelledby="aviso-titulo" className="grid gap-4 overflow-hidden rounded-xl bg-panel p-6 shadow-panel sm:p-7">
      <div className="grid gap-1">
        <h2 id="aviso-titulo" className="rotulo flex items-center gap-2">
          <IconoMensaje className="h-3.5 w-3.5" />
          Así te avisamos
        </h2>
        <p className="text-[15px] text-suave">Elige por dónde. Te llega {DIAS_ANTES} días antes de cada cuota.</p>
      </div>
      <div role="radiogroup" aria-label="Canal del aviso" className="flex w-fit gap-1 rounded-full bg-hundido p-1">
        {CANALES.map((c) => (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={canal === c.id}
            onClick={() => elegir(c.id)}
            className={`h-9 rounded-full px-4 text-sm font-medium transition-colors duration-150 ${canal === c.id ? "bg-panel text-texto shadow-panel" : "text-suave hover:text-texto"}`}
          >
            {c.texto}
          </button>
        ))}
      </div>
      <div className="grid gap-1.5">
        <p className="font-mono text-[10.5px] tracking-[0.1em] text-tenue uppercase">
          {nombreCanal} · {legible(menosDias(fecha, DIAS_ANTES))}, 10:00
        </p>
        <blockquote className="max-w-[min(100%,34rem)] rounded-xl rounded-bl-[4px] bg-hundido px-4 py-3.5 text-[15px] leading-relaxed text-texto ring-1 ring-linea">
          {texto}
        </blockquote>
      </div>
      <Boton variante="secundario" href={enlace} externo className="w-full sm:w-fit">
        Probarlo por {nombreCanal}
      </Boton>
    </section>
  );
}
