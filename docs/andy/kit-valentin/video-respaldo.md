# Video de respaldo (60 s): shot list

Plan B del pitch: si la demo en vivo falla, se dice "esto es una grabación" y se pone este video. Mismo recorrido que la demo (`docs/demo-y-pitch.md`) más la voz y el detector.

## Antes de grabar

- **Front:** el de Camilo (`frontend/`, origin/main). En local: `make api` y `make front-next`, y abrir `http://localhost:3000`. Si ya está en Vercel, usar esa URL (todavía no existe en el repo).
- **Voz:** la página `/probar-voz` del backend de Andy (`dev_andy:app`): `http://127.0.0.1:8000/probar-voz`. El micrófono funciona en localhost o https.
- **Detector:** `https://quita-api-7ier.onrender.com/detector` cuando Render responda; hoy, la URL del túnel (temporal, ver `lamina-8.md`).
- Grabar en celular vertical o ventana de 390 px de ancho (el front es móvil), con QuickTime > Nueva grabación de pantalla, o Cmd+Shift+5.
- Antes de cada toma, caso limpio: en local, reiniciar `make api` (vuelve a sembrar el caso de la demo). En Render, `make reiniciar-demo` de Renato (planificado, todavía no está en main).
- Voz en off grabada aparte (mejor audio) y montada encima. Subtítulos con el mismo texto: el jurado puede verlo sin sonido.
- Los montos que se ven salen del motor. Si el caso cambia, el texto en off lee lo que muestra la pantalla, no estos números.

## Tomas

| # | Tiempo | Pantalla y URL | Qué se hace | Qué se dice (voz en off) |
| --- | --- | --- | --- | --- |
| 1 | 0:00–0:05 | Inicio · `/` | Se ve el título "¿Cuánto de tu sueldo se va en deudas?" | "Datos simulados. Esta persona tiene deudas y la llaman cobradores." |
| 2 | 0:05–0:12 | Inicio · `/` (3 preguntas) | Sube el informe de ejemplo, escribe ingreso $900.000 y cuotas $520.000, marca "¿Te están llamando cobradores?": Sí. Toca continuar | "Sube su informe de deudas y responde tres preguntas." |
| 3 | 0:12–0:20 | Semáforo · `/mi/{id}/semaforo` | Zoom suave al porcentaje en rojo y luego a "Plata que la ley te protege" | "Rojo: más de la mitad del sueldo se va en cuotas. Y esto es lo que la ley le protege." |
| 4 | 0:20–0:28 | Plan · `/mi/{id}/plan` | Bajar por las opciones, cada una con su norma | "Su plan, cada opción con su ley: no pagar la deuda posiblemente prescrita, reclamar el exceso y repactar." |
| 5 | 0:28–0:35 | Repactación · `/mi/{id}/repactacion?deuda=…&cuota=…` (botón del plan) | Se ve la propuesta y se toca "El acreedor aceptó · pagar 1ª cuota con Payku" | "Quita arma la propuesta dentro de lo que corresponde por ley. El acreedor acepta, simulado." |
| 6 | 0:35–0:42 | Pago · `/casos/{id}/pago/{pagoId}` | QR de Payku sandbox, luego "Simular confirmación de Payku" y "El acreedor recibió el pago" | "La primera cuota se paga con Payku, directo al acreedor. Quita no toca la plata." |
| 7 | 0:42–0:51 | Voz · `http://127.0.0.1:8000/probar-voz` | Clip de 8 s de la llamada: el cobrador pide más y el agente se queda en la cuota máxima | "Y si el cobrador llama, el agente negocia por ella, sin pasarse de lo que puede pagar." |
| 8 | 0:51–0:57 | Detector · `/detector` | Tocar el ejemplo "¡Te limpiamos DICOM en 48 horas!…" y "Revisar mensaje": sale "Posible abogado chanta" con su ley | "Y si le llega un aviso que promete borrarle el DICOM por plata, Quita lo marca como posible estafa." |
| 9 | 0:57–1:00 | Lámina de cierre con el QR | Logo, $9.990 y el QR del detector | "Quita. Los cobradores ya tienen IA. Ahora los deudores también." |

Texto en off total: ~140 palabras, unos 56 s a 150 palabras por minuto. Si se pasa, se acorta la toma 7 (la voz) a 5 s antes que cortar el detector.

## Fuera del video (para preguntas)

- La bandeja del abogado (`/estudio`) y la demanda de prescripción.
- La llamada completa: Andy tiene el guion de los tres cobradores; el video de 30 s de la voz va aparte.

## Checklist

- [ ] Ninguna toma muestra "te borramos/eliminamos la deuda" como promesa de Quita (solo el aviso falso del detector, marcado como estafa).
- [ ] "Posiblemente prescrita" se ve y se dice así.
- [ ] Se ve "simulado" o se dice en la toma 1.
- [ ] Sin claves, tokens ni URL del túnel visibles en la barra del navegador (usar la ventana sin barra o recortar).
- [ ] Exportar en 1080p, MP4, menos de 50 MB, y dejarlo en el escritorio del computador del pitch y en el Drive del equipo.
