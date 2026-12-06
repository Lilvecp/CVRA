# Camilo y Renato: de 08:00 a 10:30

**Objetivo:** llegar a la mesa sabiendo el proyecto de memoria y habiéndolo probado con datos reales, para responder cualquier pregunta con algo que vieron ustedes mismos. **Corte de la demo: 10:30.** Cualquier error que encuentren se avisa por WhatsApp a Valentin y Andy **apenas lo vean, antes de las 10:15**. Después de las 10:30 ya no se cambia código.

**Reglas de datos reales:** usen solo sus propios datos, o los de alguien que les dé permiso en ese momento. Nada personal (RUT, nombre, montos, capturas) va al repo, al deck ni al grupo. En el grupo se cuenta el error, no el dato: "mi informe tenía 3 deudas y la app leyó 2".

## Horario

| Hora | Camilo | Renato |
| --- | --- | --- |
| 08:00–08:30 | **Conocer el proyecto.** Leer [estudio-pitch.md](estudio-pitch.md) completo y el [README](../README.md) (qué es real y qué es simulado). Recorrer la app como persona: https://quitainfra.vercel.app/empezar | Igual: [estudio-pitch.md](estudio-pitch.md) y el [README](../README.md). Recorrer la app como estudio: https://quitainfra.vercel.app/entrar → estudio → bandeja → un caso → borrador de demanda |
| 08:30–09:00 | **Tu informe real de la CMF.** Descárgalo gratis con tu ClaveÚnica desde la CMF (pasos en https://www.chileatiende.gob.cl/fichas/2614-informe-de-deudas, PDF "Informe de Deudas"). En /empezar súbelo con "Subir informe" (no uses el ejemplo). Revisa: ¿leyó todas tus deudas? ¿El acreedor, el monto y la mora calzan con el PDF? ¿El semáforo tiene sentido? Anota lo que no calce | **Tu informe real de la CMF**, igual que Camilo. Tu foco son las reglas: ¿la carga financiera (R10) y la mora (R11) dan lo esperable? ¿Aparece algo "posiblemente prescrito" que no corresponda? ¿Alguna alerta falsa? Anota cada caso raro con la regla que lo disparó |
| 09:00–09:20 | **Mensajes reales de cobranza.** Busca en tu celular SMS, WhatsApp o correos de cobranza (tuyos o de la familia, con permiso). Pásalos por https://quita-api-7ier.onrender.com/detector (texto o captura). ¿Detecta lo ilegal? ¿Alguna falsa alarma? | Lo mismo. Además, prueba uno inventado de "abogado chanta" ("pague hoy 50.000 para que no lo embarguen, transfiera a esta cuenta") y confirma que lo marca |
| 09:20–09:50 | **Datos del evento.** Recorre las mesas con el QR del [sondeo](https://forms.gle/N61zix5voakkyT15A) ([QR](entrega/qr-sondeo.png)). Pide a 3 a 5 personas que pasen un mensaje de cobranza suyo por el detector y anota una frase anónima ("me llegan 4 al día"). Meta: 20+ respuestas del sondeo | Igual, en otra zona del salón. Anota cuántas personas probaron el detector y cuántas encontraron algo. Ese número va al pitch: «hoy, X personas en este edificio lo probaron» |
| 09:50–10:15 | **Ensayo con la voz.** Guion completo con cronómetro (meta 2:45), con los 20 s del juez de cobrador en https://quita-api-7ier.onrender.com/voz ([guion](demo-y-pitch.md)). Máximo 2 llamadas de voz: tienen tope | Haz de juez de Camilo y después cambien. Usa las preguntas difíciles de [estudio-pitch.md](estudio-pitch.md): respuesta en menos de 20 s y con el número |
| 10:15–10:30 | **Reporte a Valentin:** qué falló con datos reales (sin datos personales), cuántas personas probaron el detector y cuántas respuestas tiene el sondeo | **Reporte a Valentin:** reglas que dispararon mal o no dispararon, con el número de regla |

Después de las 10:30 siguen P-1 a P-4 de [tareas-domingo.md](tareas-domingo.md): ensayos, clics sin mirar, checklist de mesas desde las 13:00 y ensayo final a las 12:30.

## Si algo falla

- **La app no carga:** abre https://quita-api-7ier.onrender.com/api/salud, espera 30 s y reintenta. Render se duerme.
- **Tu informe no se lee:** anota el tipo de PDF (¿descargado o foto?) y avisa. No lo mandes por el grupo.
- **La voz no responde:** recarga una vez. Si sigue sin responder, avisa a Andy.
