# Checklist de mesas (Renato, 13:00–15:45)

Tareas R-12, R-5 y R-9 de `docs/tareas-domingo.md`. Todo desde la raíz del repo. La clave de Render (`KEY`) se pone al escribir el comando y nunca se pega en el chat ni en un archivo.

- API: https://quita-api-7ier.onrender.com
- Front: https://quitainfra.vercel.app/empezar
- Caso pagado de respaldo: `https://quitainfra.vercel.app/mi/<id>/listo` (Camilo, C-18). **Hay que rehacerlo después de cada `reiniciar-demo`** (ver el paso 3).

## Antes de las 13:00

- [ ] Plan B listo en el computador de la mesa: `make front-build` ya corrido con internet y `make api-sin-red` + `make front-sin-red` probados una vez (`docs/plan-b-sin-red.md`).
- [ ] Avisar en el grupo: **cero pushes a `main` entre 13:00 y 15:45**. Se trabaja en ramas. Cada push redespliega Render, borra todos los casos (también el pagado del respaldo) y deja la API un par de minutos abajo.

## 13:15: Render despierto

- [ ] En una terminal que quede abierta toda la tarde:
  ```
  make despertar URL=https://quita-api-7ier.onrender.com
  ```
  Hace un ping a `/api/salud` cada 10 minutos y muestra hora, código y latencia. Si un ping falla, sigue. Si fallan dos seguidos, aparece **¡OJO!**: ir a "Si Render se cae".
- [ ] El primer ping puede tardar cerca de 1 minuto si Render estaba dormido. Desde el segundo tiene que estar bajo 1 s.

## 5 minutos antes de cada mesa

1. [ ] Avisar en el grupo: "reinicio la demo" (borra los casos de todos).
2. [ ] En otra terminal:
   ```
   make reiniciar-demo URL=https://quita-api-7ier.onrender.com KEY=<API_KEY>
   ```
   Tiene que terminar con `✓ [3]` y "las cifras calzan con el guion": queda solo `cas_01` y el plan del ejemplo da 57,8%, $95.181, Tienda Rubí $78.090 y $850.000 posiblemente prescrito aparte. Si dice `FALLÓ [n] ...`, el número indica el paso que falló. En ese caso, avisar en el grupo y no presentar con esa URL hasta aclararlo.
3. [ ] Rehacer el caso pagado de respaldo: correr el guion una vez en https://quitainfra.vercel.app/empezar hasta "pago confirmado" y dejar esa pestaña abierta. Esto también calienta el front.
4. [ ] Abrir una pestaña nueva en `/empezar` para el juez.

## Durante la mesa

- Si el análisis tarda o algo no carga, pasar a la pestaña del caso pagado. No recargar ni volver a intentar frente al juez.
- El QR del detector apunta a Render (`/detector`). `make despertar` también lo mantiene despierto.

## Si Render se cae

1. Abrir https://quita-api-7ier.onrender.com/api/salud en el navegador. Si responde dentro de 1 minuto, estaba dormido: seguir y revisar que `make despertar` siga corriendo.
2. Si no responde, o si alguien hizo push y está desplegando: usar el **plan B sin red** (`docs/plan-b-sin-red.md`). En dos terminales:
   ```
   make api-sin-red
   make front-sin-red
   ```
   Abrir http://localhost:3000 → "Entrar con la cuenta demo" → `/empezar` → "Usar un ejemplo". En el plan B, para reiniciar basta con detener `make api-sin-red` con Ctrl+C y volver a lanzarlo.
3. Si tampoco hay computador para el plan B: mostrar el video de respaldo (`docs/entrega/quita-demo-respaldo.mp4`, 60 s con voz). Hay otro sin audio grabado en la URL pública el 6 dic a las 04:31, con el flujo completo hasta el pago y el estudio, subtitulado (`docs/entrega/quita-demo-url-publica.mp4`, 78 s).
4. Cuando Render vuelva, correr `make reiniciar-demo` y rehacer el caso pagado antes de la próxima mesa (el despliegue borró todo).

## Al terminar (15:45)

- [ ] Ctrl+C en `make despertar`.
- [ ] Avisar en el grupo que ya se puede hacer push a `main`.
