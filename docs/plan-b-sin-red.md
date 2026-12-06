# Plan B sin red (C-10)

Si el wifi del evento falla o Render no responde, la demo corre completa en un computador, sin internet. Probado el 6 dic con la red bloqueada para la API y el front: `make humo` pasa los 11 pasos y el recorrido de la persona (semáforo → plan → suscripción → propuesta → negociación → pago → listo) y la vista del estudio funcionan.

## Antes del evento (con internet, una vez)

1. `git pull` en `main`.
2. `make setup` si el computador no tiene el entorno del backend.
3. `make front-build`: compila el front. Las fuentes quedan dentro de la compilación, así que después no necesita red.
4. Ensayar una vez los dos comandos de abajo.

## En la mesa

En dos terminales, desde la raíz del repo:

```
make api-sin-red      # API en http://localhost:8000
make front-sin-red    # front en http://localhost:3000
```

Abrir http://localhost:3000 y entrar con "Entrar con la cuenta demo". Si ya hay algo usando los puertos 8000 o 3000 (por ejemplo `make api` o `npm run dev`), cerrarlo primero, o usar otros: `make api-sin-red PUERTO_API=8010` y `make front-sin-red PUERTO_API=8010 PUERTO_FRONT=3010`.

Para reiniciar la demo, basta con detener `make api-sin-red` (Ctrl+C) y volver a lanzarlo: el estado vive solo en memoria.

## Qué cambia sin red

| Parte | Sin red |
| --- | --- |
| Semáforo, plan, alertas, abogado, simulador, estudio | Igual: los calcula el motor de reglas |
| "En simple" del plan | Sale de la caché en disco si ese plan ya se explicó; si no, queda el resumen del motor |
| Llamada | Usar **"Ver la negociación simulada"**: la voz de ElevenLabs necesita internet |
| Pago y suscripción | Pago de prueba simulado ("Confirmar pago de prueba"), sin QR de Payku |
| Borrador de demanda | Igual, con las citas guardadas |
| Detector | Texto y foto de ejemplo funcionan; "Pegar link" (Firecrawl) no |
| Informe | El informe de ejemplo; un PDF real necesita Mistral |

Primera opción si falla el wifi: compartir internet desde un celular. Si tampoco hay, este plan B.
