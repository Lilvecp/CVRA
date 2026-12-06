# Voz: negociación con el agente desde el navegador

No hay telefonía: la "llamada" es una sesión de voz en el navegador con el agente de ElevenLabs.
Durante la conversación, el agente llama a nuestras tools (`/api/voz/*`) a través del túnel. El front solo abre la sesión y muestra la transcripción.

## 1. Pedir la sesión al backend

```
GET /api/voz/sesion-web?caso_id=cas_01&cuota_max_clp=20000
```

`cuota_max_clp` (opcional) es la cuota mensual de la opción "repactar" del plan (`POST /api/plan`). Queda guardada en el caso: la voz la recibe como techo de cuota y `validar_oferta` / `registrar_acuerdo` rechazan con la regla R11 cualquier repactación cuya cuota la supere. También se puede fijar antes con `POST /api/voz/plan/cuota-max?caso_id=..&cuota_max_clp=..`. Recorrido: semáforo → plan → llamada → pago.

```json
{
  "conversation_token": "eyJ...",          // WebRTC (recomendado)
  "signed_url": "wss://api.elevenlabs.io/...", // WebSocket (respaldo)
  "conversation_id": "conv_...",
  "demo": false,                            // true = sin claves: no hay sesión real, mostrar transcripción simulada
  "dynamic_variables": { "caso_id": "cas_01", "nombre_estudio": "...", "nombre_usuario": "...",
                         "acreedor": "...", "techo_clp": "803932", "cuota_max_clp": "20000", "deudas_resumen": "..." }
}
```

El token es de un solo uso y dura poco: pídelo justo al apretar "Iniciar negociación", no al cargar la página.
La API key de ElevenLabs nunca llega al front.

## 2. Iniciar la conversación (Next.js + `@elevenlabs/react`)

```bash
npm i @elevenlabs/react
```

```tsx
"use client";
import { useConversation } from "@elevenlabs/react";
import { useState } from "react";

type Linea = { de: "agente" | "contraparte"; texto: string };

export function Negociacion({ casoId }: { casoId: string }) {
  const [lineas, setLineas] = useState<Linea[]>([]);

  const conversation = useConversation({
    onMessage: ({ message, source }) =>
      setLineas((l) => [...l, { de: source === "ai" ? "agente" : "contraparte", texto: message }]),
    onError: (e) => console.error("voz", e),
  });

  async function iniciar() {
    await navigator.mediaDevices.getUserMedia({ audio: true }); // pide el micrófono
    const s = await fetch(`${process.env.NEXT_PUBLIC_API}/api/voz/sesion-web?caso_id=${casoId}`).then((r) => r.json());
    if (s.demo) return; // sin claves: usar la transcripción simulada del prototipo
    await conversation.startSession({
      conversationToken: s.conversation_token,
      connectionType: "webrtc",
      dynamicVariables: s.dynamic_variables,
    });
    // Respaldo si WebRTC falla en la red del evento:
    // await conversation.startSession({ signedUrl: s.signed_url, connectionType: "websocket", dynamicVariables: s.dynamic_variables });
  }

  return (
    <div>
      <button onClick={iniciar} disabled={conversation.status === "connected"}>Iniciar negociación</button>
      <button onClick={() => conversation.endSession()}>Terminar</button>
      <p>{conversation.status} {conversation.isSpeaking ? "· el agente está hablando" : ""}</p>
      <ul>{lineas.map((l, i) => <li key={i}><b>{l.de}:</b> {l.texto}</li>)}</ul>
    </div>
  );
}
```

Revisa los nombres de las opciones con la versión instalada del SDK: en versiones antiguas `startSession` solo aceptaba `signedUrl`/`agentId`.

## 3. Estado del caso durante y después de la llamada

- El acuerdo, los bloqueos de la guardia y las citas quedan en `GET /api/casos/{id}/timeline` (store de Renato, en main; en desarrollo local con dev_andy es `/api/agente/casos/{id}/timeline`). Consulta ese endpoint cada 2 s mientras la sesión esté abierta para pintar "acuerdo registrado" y "guardia bloqueó pago a cuenta personal" en vivo.
- Al terminar, ElevenLabs manda la transcripción a `POST /api/webhooks/elevenlabs`. Hay que configurarlo una vez en el workspace de ElevenLabs, en Settings → Webhooks (post-call), con la URL del túnel y `ELEVENLABS_WEBHOOK_SECRET`.

## En la demo

Quien hace de cobrador (el juez) habla por el micrófono del computador. El agente se presenta como Quita, en representación de la persona. Consulta el caso y su objetivo según la etapa (etapa 1: repactar antes de los 90 días de mora; etapa 2: rebajar cobros ilegales), cita la ley, valida cada oferta y registra el acuerdo. Si le piden pagar a otra cuenta, llama a `verificar_destino` y cierra la conversación.

`POST /api/voz/llamadas` (teléfono) sigue existiendo, pero responde 501 "telefonía no configurada" mientras no haya `ELEVENLABS_PHONE_NUMBER_ID`.

## 4. Desde el celular del juez: `/voz` (D87)

Sin número de teléfono, el juez prueba la voz con el QR de la mesa (`docs/andy/kit-valentin/qr-voz.png`), que abre `https://quita-api-7ier.onrender.com/voz`. Es una página pública del backend (como `/detector`), sin clave:

- **Hablar con Quita** pide el micrófono y después `POST /api/voz/demo/sesion`, que no recibe caso: crea una copia nueva del caso de ejemplo del front (Camila S., Comercial Valle Sur, $189.900) con cuota máxima fija de $40.000 y devuelve el token de ElevenLabs. Conecta por WebRTC y, si la red lo bloquea, por WebSocket con la URL firmada de la misma sesión.
- Tres tarjetas de qué decirle: amenaza de demanda (Quita responde con la norma), 3 cuotas de $63.300 (`validar_oferta` la rechaza por R11) y transferir a la cuenta RUT 18.765.432-1 (`verificar_destino` la bloquea, R08). Si el juez acepta la contraoferta, `registrar_acuerdo` lo registra.
- Abajo, **lo que hace el motor**: `GET /api/voz/demo/eventos?caso_id=…` cada 1,5 s, solo para casos creados por `/voz`, ya resumido (herramienta, resultado y motivo, sin transcripción ni RUT).
- Al colgar (T-11), `POST /api/voz/demo/resumen?caso_id=…`: 1 o 2 frases de lo que hizo el motor en esa llamada, bajo el título del panel. Inkling (Velum) las escribe desde los eventos (no desde la transcripción) y pasan por reglas (`app/voz/resumen.py`: sin cifras, RUT, reglas, normas ni eventos que no estén en los eventos, sin reconocer la deuda, máx. 240 caracteres). Si Inkling tarda más de 4 s, falla o no pasa, sale la plantilla fija armada con los mismos eventos ("Resumen de Quita"). El cierre no lo espera.
- Topes: 3 sesiones por IP por minuto y 30 por hora en total (`limites.VOZ_JUEZ`). Sin claves de ElevenLabs responde 503; sin `MODO_DEMO=1`, 404.

Las tools del agente llaman a `BACKEND_PUBLIC_URL` (Render): la página funciona de punta a punta solo en el mismo backend al que apuntan las tools. En local se puede abrir `/voz` y pedir el token, pero las tools irán a Render, donde ese caso no existe.
