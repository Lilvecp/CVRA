# Conversación con un organizador de la hackatón · 5 de diciembre de 2026 (20:49)

Fuente: audio de WhatsApp de 5 min 15 s, grabado en la mesa del equipo. Transcrito con la API de Mistral (Voxtral mini, español): el audio se mandó a Mistral con autorización de Valentin porque no había modelo local disponible. Transcripción automática: se corrigieron errores obvios (picharla → pitchearla, IPT → PPT) y las frases dudosas quedan marcadas entre corchetes.

**Quién:** uno de los organizadores de Hack Infra Futuro, que sabe cómo será la evaluación. No usar su nombre en el pitch ni en el repo. Al comienzo cuenta que en su trabajo hacen algo parecido: negocian para que alguien que debe 10 millones termine debiendo 6 o 7, y se llevan "una tajada muy chica".

## Resumen: cómo se evalúa

1. **Evaluación mañana a las 13:30, mesa por mesa.** Pasan varios jueces. Cada uno escucha la idea en **uno o dos minutos**, mira el flujo funcionando y quizás hace un par de preguntas técnicas. El puntaje queda en la plataforma.
2. **Pitch de 1 a 2 minutos, máximo 3.** "Si lo hacen menos, mejor." En la final es lo mismo.
3. **Final:** pasan los **3 mejores de cada track**. Gana **uno por track** (5 ganadores) y después **uno entre todos**. "Literalmente es como un torneo Mortal Kombat": uno contra uno, en el escenario.
4. **Llevar tres cosas: una PPT, un diagrama técnico y la demo en vivo.** Dijo que lo va a publicar en la página para todos los equipos.
5. **Demo en vivo, no video.** "La demo en vivo tiene más impacto"; tiene que ser el flujo principal funcionando. El video sirve para redes sociales.
6. **Criterios que nombró:** impacto, creatividad, funcionalidad (que el flujo principal funcione) y complejidad técnica, que se muestra con el diagrama.
7. **Los jueces pueden no ser técnicos** (puso como ejemplo a un gerente de la Cámara Chilena de la Construcción), aunque también hay CTO. "Presentar pensando en que nadie sabe nada": a quien no es técnico, la complejidad le puede jugar en contra si no se explica bien.
8. **Para el impacto:** un caso real, un caso famoso o una cifra, o un grupo concreto al que más le afecta (dio el ejemplo de las madres solteras). "Apelen a lo sentimental del jurado para sacar más puntos en impacto."
9. **Las preguntas serán sobre todo en el escenario.**
10. **Nuestra idea no se repite.** A él le han pitcheado "la misma idea siete veces" otros equipos; la nuestra no.

## Qué cambia en lo que tenemos

| Lo que tenemos | Lo que dijo | Qué hacer |
| --- | --- | --- |
| Pitch de 3 minutos (docs/demo-y-pitch.md) | 1 a 2 minutos en la mesa; menos es mejor | Versión de **90 segundos** para las mesas y la de 3 minutos solo como máximo en la final |
| Deck de 7 láminas | PPT + diagrama + demo en vivo | Agregar una lámina de **diagrama técnico** simple (informe CMF → OCR → motor de reglas → agente → Payku), explicado para alguien no técnico |
| Demo con datos reales y simulados | Demo en vivo del flujo principal | Ensayar el flujo completo en vivo; el video solo como respaldo y para redes |
| Cifras de la CMF y de morosidad | Un caso real o un grupo concreto da más impacto | Abrir con un caso real de docs/casos-reales-pitch.md (La Polar, Scotiabank) o con una persona concreta; no inventar casos |
| Jueces de fintech | Pueden ser no técnicos | Cero jerga en el pitch: nada de "OCR", "R07" o "motor determinista" sin explicarlo |

## Frases textuales (no atribuir con nombre)

- "Díganme su idea, usted me escucha su idea en uno o dos minutos, me muestra el flujo funcionando y quizá yo le haga un par de preguntas técnicas."
- "Lo mejor es que usted haga un diagrama de las cosas técnicas."
- "Como máximo tres, pero si lo hacen menos, yo creo que es mejor."
- "La demo en vivo tiene más impacto."
- "Presentar pensando en que nadie sabe nada."
- "Prepárense para impresionar a cualquier persona."

## Transcripción completa

Varias voces (organizador y equipo) sin separar por hablante.

**[00:02]** Nosotros sacamos una tajada muy chica y en vez de deber 10 millones, ahora debes 10, debes 6, debes 7.  
**[00:08]** Eso es lo que hacemos nosotros.  
**[00:11]** Entonces me recuerda un poco a eso.  
**[00:12]** Sí, no sabía.  
**[00:14]** Pero no te preocupes, ¿cómo funcionan en Chile las prescripciones [¿prescripciones? audio poco claro]?  
**[00:16]** Sí, igual creo que es muy distinto en Chile.  
**[00:20]** Igual nuestra idea es como lo que tú dices, ayudar a las personas porque el tema financiero tiene un poco de...  
**[00:25]** No sé si tienen deuda y que se pueden, no sé, negociar y ellos no saben.  
**[00:28]** Sí, de hecho hay una ley acá en Chile que si te declaras en quiebra te ayudan como a subvencionar, porque nosotros también decíamos, ¿cómo le vamos a cobrar a la gente si no tiene plata para pagar?  
**[00:42]** Entonces encontramos la ley que te puedes declarar en quiebra.  
**[00:46]** Ahora lo que me pregunto yo es cómo lo van a presentar al frente para sacar como impacto.  
**[00:50]** Como si conocen algún caso de algo o pueden nombrar un caso famoso o lo que sea, o una cifra.  
**[00:56]** O así como a las personas, oh, justo a las mamás solteras es a las que más le afecta esto.  
**[01:01]** Y así como que apelen a lo sentimental del jurado para sacar más puntos en impacto.  
**[01:05]** Sí, esa es la idea también.  
**[01:06]** Y aprovechando que hablaste de eso, yo tengo una duda de cómo va a funcionar, porque yo entendí que venían como 10 personas para venir o van a ser...  
**[01:14]** ¿Una persona?  
**[01:15]** Sí.  
**[01:16]** ¿Y eso a qué hora vamos?  
**[01:18]** Eso es mañana a las 1 y media.  
**[01:21]** La primera fase es, no sé, por ejemplo, acá, acá, acá, acá, va a pasar yo, le voy a preguntar cómo...  
**[01:30]** Díganme su idea, usted me escucha su idea en uno o dos minutos, me muestra en el flujo que estoy funcionando y quizá yo le haga un par de preguntas técnicas.  
**[01:37]** Lo mejor es que usted haga un diagrama de las cosas técnicas, así me lo muestra y no me ayuda.  
**[01:42]** Después pasa el siguiente paso.  
**[01:44]** Después digo, ustedes son mejores que ellos, pero ellos en el caso de los gobiernos.  
**[01:49]** Aunque sean de distintos...  
**[01:51]** Y la pregunta es eso también.  
**[01:52]** Sí, es que eso va a quedar todo en la plataforma y después vamos a sacar un puntaje.  
**[01:57]** Sí, entonces van a pasar varios jueces.  
**[01:59]** Oye, y preguntando para el tema del pitch, por ejemplo, cuando viene, es como uno o dos minutos.  
**[02:05]** Pero si llegáramos a la fase final, ¿cuánto es el pitch?  
**[02:08]** Lo mismo, yo creo.  
**[02:09]** Uno o dos minutos, ya.  
**[02:11]** Y...  
**[02:12]** Yo creo que como máximo tres, pero si lo hacías menos, yo creo que es mejor.  
**[02:15]** Gracias.  
**[02:16]** Si tú pasas de tres, yo creo que...  
**[02:19]** ¿Y se sacan X cantidad por track o da lo mismo?  
**[02:22]** Vamos a sacar...  
**[02:23]** Las personas que van a pasar al podio al frente a participar en el torneo son los mejores tres de cada track.  
**[02:28]** Entonces, si ustedes llegaron al final, se tienen que estar en el top tres.  
**[02:32]** ¿Y de ahí se cogen?  
**[02:33]** ¿Y de ahí cuánto se coge?  
**[02:35]** Uno por cada track y después uno entre todos los que ganaron.  
**[02:39]** Entonces van a ganar cinco y después uno solo gana todo.  
**[02:42]** ¿Va a pasar tú también corrigiendo?  
**[02:45]** No lo sé.  
**[02:46]** Si faltan manos, lo hago.  
**[02:49]** Sí, esa parte va a ser brutal porque es básicamente uno contra uno [audio poco claro].  
**[02:52]** ¿Cuántos van a pasar?  
**[02:53]** ¿Uno o dos?  
**[02:57]** Eso va a ser como una casita.  
**[02:58]** Es todo nada.  
**[02:59]** Literalmente es como un torneo Mortal Kombat.  
**[03:00]** Sí, literalmente.  
**[03:01]** Así que prepárense para tener las mejores historias que puedan, una PPT, algo que sea explicativo.  
**[03:07]** Pero nos recomienda en ese momento mostrarle la demo al tiro, tener una PPT, tener los dos.  
**[03:12]** La demo en vivo o un video grabado, si acaso.  
**[03:14]** Porque igual van a revisar la demo en vivo.  
**[03:16]** La demo en vivo tiene más impacto.  
**[03:17]** Sí, bien.  
**[03:18]** Demo en vivo tiene que ser porque es flujo funcional funcionando.  
**[03:22]** Yo creo que pueden grabar un video, pero eso lo pueden tener en redes sociales, pueden postear una foto, lo que sea.  
**[03:26]** ¿Y ahora podemos hacer una PPT de la fecha? [audio poco claro]  
**[03:28]** No, no.  
**[03:32]** Oye, y lo de...  
**[03:34]** Entonces nos recomiendo tener una PPT, un diagrama, y la demo obviamente [inaudible].  
**[03:38]** Esas tres cosas.  
**[03:38]** De hecho, las voy a publicar, las voy a poner en la página, que todos tengan eso.  
**[03:42]** Porque necesitan mostrar la idea, pitchearla en uno o dos minutos, para sacar el impacto, creatividad, todas estas cosas.  
**[03:48]** La demo funciona, la demo porque hay una lista que es funcionalidad, que está funcionando el flujo principal, y hay una parte que es...  
**[03:54]** Complejidad técnica, no se muestra en el diagrama, hay personas que no son técnicas, entonces eso después jugar a bien o en contra.  
**[04:02]** Depende de que nos toque o no.  
**[04:03]** Sí, y eso, y a bien o en contra, depende de cómo lo vendan ustedes, ¿cachai?  
**[04:07]** Y si llega una persona como el gerente máximo de la Cámara Chilena de la Construcción, no cacha nada de programación, entonces como que igual lo pueden hacer un poco tonto, diciendo, diciendo con palabras bonitas.  
**[04:16]** O sea, yo creo que siempre, o sea, yo creo que lo mejor es como presentar pensando en que nadie sabe nada.  
**[04:20]** Sí, yo creo que hagan eso, 100%.  
**[04:23]** Y después quizá les toque, hay algunas personas que son CTO también.  
**[04:27]** Habiendo el balón no es para todo tipo de preguntas, pero como presentar como para...  
**[04:29]** Sí, yo creo que no les va a dar para hacer preguntas.  
**[04:31]** Preguntas yo creo que van a ser en el escenario.  
**[04:32]** Ya.  
**[04:34]** Entonces prepárense para impresionar a cualquier persona.  
**[04:36]** Exacto.  
**[04:37]** O sea, muy técnica.  
**[04:38]** ¿Vas a estar acá durante la noche?  
**[04:42]** ¿Vas a hacer tu pregunta?  
**[04:44]** Sí, yo creo que me voy a pasar por aquí.  
**[04:49]** Si no estoy acá, estoy allá y es porque estoy solucionando alguna cuestión.  
**[04:53]** Entonces, no sé, ¿no te crees?  
**[04:55]** No.  
**[04:55]** Y eso es bueno porque no se nos repite.  
**[04:57]** Hay algunos cracks en los que me han pitcheado la idea.  
**[04:59]** La misma idea siete veces.  
**[05:01]** Ya, ya.  
**[05:01]** ¿Y de nosotros te han pitcheado algo para decir?  
**[05:04]** Nada, era mal.  
**[05:05]** Qué bueno.  
**[05:06]** Buenísimo.  
**[05:06]** Sí, bueno.  
**[05:07]** Gracias.  
**[05:08]** Gracias.  
**[05:09]** Oye, ya llegó lo de [nombre].  
**[05:11]** Ah, está bien.  
**[05:13]** Mira, quedó mucho mejor.  
**[05:14]** Ahora que te dije que...  
