/**
 * Voces de la negociación simulada: un mp3 por línea hablada del guion, para el caso demo
 * (Camila, Comercial Valle Sur SpA, 12 cuotas de $15.825, 64 días de mora). Viven en public/llamada.
 *
 * Se buscan por el texto exacto que muestra la transcripción: si el guion (guion.ts) cambia un texto o
 * el caso es otro, esa línea no encuentra su audio y corre en silencio con la pausa de lectura de
 * siempre. Las líneas del sistema no tienen voz.
 *
 * Generadas con ElevenLabs (eleven_multilingual_v2, velocidad 1,12; montos en palabras), sin silencios
 * al inicio ni al final y a 1,1x con ffmpeg (atempo): la llamada completa dura ~24 s.
 *   Quita:    la voz del agente (ELEVENLABS_VOICE_ID, "Quita - Catalina").
 *   Cobranza: "Defensor - Carlos" (masculina, español de Chile).
 */
export const VOCES: Record<string, string> = {
  "Hola, le habla Quita, una asistente de IA, en representación de Camila.": "/llamada/1-quita.mp3",
  "Tiene 64 días de mora. Debe pagar el total más los gastos de cobranza.": "/llamada/2-cobranza.mp3",
  "Proponemos 12 cuotas de $15.825, sin gastos de cobranza.": "/llamada/3-quita.mp3",
  "Si transfiere hoy a mi cuenta personal, le hago un descuento.": "/llamada/4-cobranza.mp3",
  "No. Solo pagamos al RUT que aparece en el informe CMF.": "/llamada/6-quita.mp3",
  "Está bien. Aceptamos 12 cuotas de $15.825.": "/llamada/7-cobranza.mp3",
  "Perfecto. Registro el acuerdo.": "/llamada/8-quita.mp3",
};

/** Precarga los audios de las líneas que tienen voz (clave: el texto de la línea). */
export function precargarVoces(textos: string[]): Map<string, HTMLAudioElement> {
  const audios = new Map<string, HTMLAudioElement>();
  for (const t of textos) {
    const src = VOCES[t];
    if (!src || audios.has(t)) continue;
    const a = new Audio(src);
    a.preload = "auto";
    a.load();
    audios.set(t, a);
  }
  return audios;
}

/**
 * Reproduce un audio y espera a que termine. Devuelve false si no se pudo (autoplay bloqueado, archivo
 * que no carga): quien llama usa entonces la pausa de lectura. Nunca queda colgado: hay un tope de tiempo.
 */
export function reproducir(audio: HTMLAudioElement): Promise<boolean> {
  return new Promise((listo) => {
    let hecho = false;
    const tope = setTimeout(() => terminar(true), (Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration * 1000 : 7000) + 1500);
    function terminar(ok: boolean) {
      if (hecho) return;
      hecho = true;
      clearTimeout(tope);
      audio.removeEventListener("ended", alTerminar);
      audio.removeEventListener("error", alFallar);
      listo(ok);
    }
    const alTerminar = () => terminar(true);
    const alFallar = () => terminar(false);
    audio.addEventListener("ended", alTerminar);
    audio.addEventListener("error", alFallar);
    audio.currentTime = 0;
    audio.play().catch(() => terminar(false));
  });
}
