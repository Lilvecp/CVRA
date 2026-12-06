// Enlaces de WhatsApp (wa.me): abren el chat con el mensaje escrito, en el celular o en WhatsApp Web.
// Quita no manda nada: la persona o el estudio aprietan enviar. Sin API ni cuenta de WhatsApp Business.

/** Número de prueba para la demo de la persona ("Usar número de prueba"). */
export const TELEFONO_DEMO = "+56950155569";

/** "+56 9 5015 5569" → "+56950155569"; null si no es un celular chileno (mismo criterio que el backend). */
export function celularChileno(v: string): string | null {
  const m = v.replace(/[\s().-]/g, "").match(/^(?:\+?56)?(9\d{8})$/);
  return m ? `+56${m[1]}` : null;
}

/** "+56950155569" → "+56 9 5015 5569", para mostrarlo. */
export function telefonoLegible(t: string): string {
  const m = t.match(/^\+56(9)(\d{4})(\d{4})$/);
  return m ? `+56 ${m[1]} ${m[2]} ${m[3]}` : t;
}

/** https://wa.me/56950155569?text=…; sin teléfono (null), WhatsApp abre con el mensaje y la persona elige el chat. */
export function enlaceWhatsApp(telefono: string | null, texto: string): string {
  return `https://wa.me/${(telefono ?? "").replace(/\D/g, "")}?text=${encodeURIComponent(texto)}`;
}
