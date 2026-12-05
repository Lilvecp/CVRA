# Mentoría fintech · 5 de diciembre de 2026 (18:19)

Fuente: `~/Downloads/WhatsApp Audio 2026-12-05 at 18.19.35.mp4` (6 min 50 s). Transcrito localmente con whisper.cpp (modelo large-v3-turbo, español). Es una transcripción automática de audio ambiente: hay frases confusas o mal reconocidas, y no distingue hablantes (las preguntas del equipo y las respuestas del mentor están mezcladas).

## Resumen: puntos clave

1. **Nicho bien elegido, falta profundidad en el proceso real.** Le gusta que estén súper acotados en un nicho específico. Lo que falta es entender cómo ocurre realmente el proceso de cobranza y deuda: buscar asesoría de alguien que lo conozca (si tienen un contacto, este es el momento de usarlo). Las otras ideas sirven como "futuro" o expansión, no para el pitch central.
2. **Mapear la industria.** Buscar en Google abogados que defienden deudores (mencionó algo como "defensadeudores.cl" y servicios de cobranza online) y hacer un levantamiento de qué existe, para ver zonas grises y oportunidades.
3. **Vender al que ya lo hace, no competirle.** Es más fácil venderle la solución a alguien que ya atiende a deudores (ej. un estudio de abogados con 100 clientes) que ir a captar usuarios finales uno por uno diciendo "soy mejor que el que tienes contratado".
4. **Regulación CMF / Ley Fintech (si el pago va directo al agregador vía PayPal y no tocan la plata).** Estudien la Ley Fintech y sus verticales definidas. En la hackathon asuman que pueden hacerlo, pero sepan exactamente dónde está la línea, porque los jurados van a preguntar. Respuesta modelo: "lo revisamos, identificamos abogados que ven esto, mientras no hagamos X no estamos clasificados ahí; para escalar (ej. con 100 clientes) haremos Y".
5. **Es infraestructura: integren, no construyan todo.** Si hay empresas que hacen parte de la solución, intégrenlas. Si no alcanzan a integrar, simulen por API con datos simulados (ej. 100 casos) y digan que está en desarrollo o planificado. No se traben por eso.
6. **Alianzas: sí, todo el rato,** pero no digan "la conseguimos" si no es cierto. Digan "estamos en conversaciones y mientras tanto simulamos".
7. **¿Quién paga (deudor, acreedor o un tercero)?** No quiso responder: quiere que lo piensen ustedes. Hagan una matriz: ¿a quién le genera valor?, ¿quién hace el negocio?, ¿lo ayudo (le cobro a él) o le compito (le cobro al usuario final)? Un híbrido es posible, pero muchos precios confunden.
8. **Negociar en nombre del deudor.** Se puede si la persona los autoriza mediante un poder (simple u otro según el caso); ojo con qué tipo de poder se requiere.
9. **Ley de datos personales:** la van a tener que analizar sí o sí.
10. **Estudien al principio.** Repártanse lo que no saben, estúdienlo y enséñense entre ustedes. Si estudian al final, pueden haber perdido tiempo o ido por un camino sin salida.

## Consejos accionables (para hoy)

- [ ] Conseguir 15 minutos con alguien que conozca el proceso real de cobranza o repactación (abogado, ejecutivo de cobranza, contacto propio).
- [ ] Levantamiento rápido de la competencia: abogados defensores de deudores, plataformas de cobranza online, repactación. Anotar zonas grises.
- [ ] Decidir el cliente que paga con una matriz deudor / acreedor / estudio de abogados → valor, disposición a pagar, canal. Elegir **un** modelo de precio.
- [ ] Evaluar el canal B2B2C: vender la herramienta a estudios que ya defienden deudores.
- [ ] Escribir un párrafo de "dónde está la línea" regulatoria (Ley Fintech/CMF, no custodia de fondos, poder simple para negociar, Ley de datos personales) para responder al jurado.
- [ ] Mockear por API lo que no se alcance a integrar, con ~100 casos simulados, y presentarlo honestamente como simulado o en curso.
- [ ] En el pitch, hablar de alianzas como "en conversación", nunca como cerradas si no lo están.

## Transcripción completa

Con marcas de tiempo (minuto:segundo). Se quitaron un par de líneas repetidas que genera el reconocimiento.

**[00:00]** No sé, vos tratas de empagar pre-REP, tratas de empagar si es un coste interno, o tenés la duda, chuta, no me alcanza para, me puedo atrasar, que conviene, de repente puede ser un poquito más, como para que tengan más nociones del problema.  
**[00:16]** Pero sí me gusta que estén súper definidos en un nicho, que es súper acotado y específico, lo otro les puede servir para decir, pero otro más futuro, otra parte en las cuales pueden moverse después, pero bacán que estén como ya.  
**[00:30]** Este caso, este es nuestro nicho, este es nuestra cuestión, ahora veo que les falta profundizar, tienen definido el nicho, el caso, pero les falta asesoría de cómo ocurre realmente ese proceso.  
**[00:40]** Si se la supiera, se la diría, pero no la manejo exactamente tal vez, entonces si tú decís que has tenido una relación con tal y que te puede contactar, este es tu momento de usar, ir para un regalo de Navidad entre todos.  
**[00:51]** Ya, sí.  
**[00:54]** Tenemos un par de preguntas preparadas.  
**[00:56]** Ya.  
**[00:57]** Ah, y busquen en Google abogados que se dedican a defender, en defensadeautores.cl, creo que hubo una cobranza online, otra.  
**[01:04]** Hagan un adelantamiento de qué es lo que hay en la industria, para que vean dónde están las zonas grises y las oportunidades que ustedes pueden ir a buscar.  
**[01:13]** Y como tip, es más fácil vender la solución a alguien que ya se dedica a lo que ustedes quieran ayudar, que ir a competirle a los que ya se dedican.  
**[01:22]** Y el que ya se dedica puede que tenga ya 100 clientes, y con un esfuerzo comercial captar 100 usuarios finales, versus ir a buscar a los 100 uno a uno y decirle, soy mejor que el que ya tenéis contratado.  
**[01:32]** Soy mejor que el que ya tenéis contratado.  
**[01:34]** Preguntas, disparo nomás.  
**[01:40]** No sé, la segunda.  
**[01:42]** Si a un agente le paga directo al agregador con Paypal y no se toca la plata, ¿qué regulación de la CMF nos aplica?  
**[01:50]** Hay una regulación, que es la Ley Fintech.  
**[01:53]** Y esa regulación define ciertas verticales de negocio financiero que ya están predefinidos y que dicen que les suelen, etc.  
**[02:00]** Estudienlo y pásenselo por lo largo que sea.  
**[02:03]** Asuman que tienen todas las leyes a su favor, que dijeron que hacía todo, que están simplificadas en la cuestión.  
**[02:08]** Mientras no le estén, buscan financiamiento.  
**[02:11]** No se complica en la vida esta cuestión.  
**[02:13]** Aquí el que pide perdón, no se va a pasar más rápido.  
**[02:17]** Aquí asuman que se las tienen y entendimiento muchas veces eso.  
**[02:21]** ¿Dónde está la línea? No la vi.  
**[02:24]** Ah, chuta, me pasé. Ya, dale, ya.  
**[02:27]** Pero hay que saber dónde está.  
**[02:28]** Porque te van a preguntar.  
**[02:30]** Y te van a decir, ¿qué es eso financiamiento?  
**[02:33]** ¿Qué es lo financiero vaya a hacer?  
**[02:34]** ¿Cómo así?  
**[02:35]** No, pues van a decir, no, mira, la verdad, tenemos visto esto, la cuestión.  
**[02:38]** Ya identificamos un par de abogados que se dedican a estos temas, cachai.  
**[02:42]** Estuvimos averiguando y después entre esta y esta.  
**[02:44]** Pero mientras que no hagamos esto, no estamos clasificados dentro de eso.  
**[02:48]** Pero para escalar a la tercera etapa, porque tengamos 100 clientes, ya queremos hacer eso.  
**[02:52]** Porque desarrollar lo mismo y esto.  
**[02:53]** Claro, bien.  
**[02:54]** Pero asuman que se puede, asuman que se puede, que lo pueden hacer.  
**[02:59]** Y si ya está hecho, que se integraron.  
**[03:01]** Que no son problemas que el acceso, que está visto y todo, pero que ya lo vamos a hacer.  
**[03:05]** Sí.  
**[03:05]** Y acuerdan si que esto es infra, es decir, el mercado está a su disposición.  
**[03:10]** Si hay empresas que hacen parte de lo que ustedes quieran hacer, se pueden integrar.  
**[03:14]** No es necesario que desarrollen todo lo que hay que hacer.  
**[03:16]** Si no lo alcanzan a desarrollar, si no se alcanzan a integrar, lo inventan.  
**[03:20]** Y lo conectan por API, simulan datos y dicen que está hecho.  
**[03:23]** O que lo van a hacer.  
**[03:24]** Pero no se tranquen porque no les salgan, no alcanzan a estimar el resultado.  
**[03:28]** ¿Alguna como alianza?  
**[03:30]** Todo el rato.  
**[03:33]** Bueno, no digan la conseguimos.  
**[03:34]** Me pueden decir, estamos comunicaciones, pa, pero mientras simulamos, porque le dimos la comentación,  
**[03:38]** y dentro responde así, simulamos 100 casos y con eso estamos trabajando.  
**[03:42]** Porque salía a 20 lucas a inscribirse.  
**[03:44]** No, no, no, no, no, no.  
**[03:47]** Tenemos la segunda que es...  
**[03:49]** ¿Quién debería pagar?  
**[03:50]** ¿El deudor, el acreedor que recupera antes o una fina?  
**[03:55]** ¿Qué modo de no haber visto?  
**[03:58]** Me encantaría no responderles esa pregunta porque lo piensen ustedes.  
**[04:01]** Me encantaría no responderles porque lo piensen ustedes.  
**[04:04]** Llegan a la tablita, lláganme a la matriz y le digan,  
**[04:07]** ¿Dónde está la oportunidad?  
**[04:09]** ¿A quién realmente le ayuda?  
**[04:10]** ¿A quién le genera valor?  
**[04:11]** Tú tienes que cobrarle.  
**[04:12]** ¿Quién está haciendo el negocio?  
**[04:14]** Ya, ok, el negocio sube y yo le ayudo.  
**[04:16]** O, no, yo le voy a competir, entonces le quiero cobrar al final.  
**[04:19]** Claro.  
**[04:19]** O vamos a hacer una alianza o un híbrido, pero si son muchos pricing es confuso.  
**[04:26]** No los quiero asustar.  
**[04:29]** Pasa palabra.  
**[04:31]** Negociar en nombre de alguien choca con la ley de cobranza o con el ejercicio de la abogación.  
**[04:37]** Negociar en nombre de alguien.  
**[04:38]** En nombre de alguien.  
**[04:39]** Tú puedes hacer todo lo que tú quieras hacer en nombre de alguien si sea alguien te autorizan.  
**[04:43]** Esa autorización es un poder simple.  
**[04:46]** Depende la tipo de autorización, el tipo de poder que tienen que asignarte.  
**[04:49]** Y hay algunos poderes ilegales.  
**[04:51]** Que igual se hacen.  
**[04:53]** Así que bueno.  
**[04:55]** Sí van a tener que analizar ley de datos personales.  
**[04:59]** Porque eso te va a llegar.  
**[05:01]** Entonces, distribuyanse todo lo que no saben.  
**[05:05]** Estudienlo.  
**[05:07]** Enseñense lo entre ustedes.  
**[05:08]** Y vayan de ahí armando las cuestiones.  
**[05:10]** No se apuren.  
**[05:12]** La noche es larga.  
**[05:12]** Son las seis recién.  
**[05:14]** Queda todo rato.  
**[05:14]** Pero si no estudian en el principio.  
**[05:17]** Y va a estudiar en el final.  
**[05:19]** Quizás ya ha perdido un tiempo.  
**[05:21]** O se fue por un camino que no tiene salida.  
**[05:24]** Yo soy fan de estudiar al primero.  
**[05:28]** Llama a tu familia.  
**[05:29]** Y diles que si ganan.  
**[05:30]** Le regalan un premio para Navidad.  
**[05:32]** Con el premio.  
**[05:32]** Que se van a ganar.  
**[05:33]** Con esta actividad.  
**[05:34]** Va a tener que hacer eso.  
**[05:36]** Sí, bueno.  
**[05:36]** Nada, que los planes están aquí.  
**[05:38]** Bueno, bueno.  
**[05:39]** Hay 500 personas competidas en esta web.  
**[05:40]** Ahí hubo, bueno.  
**[05:41]** Por favor, por favor.  
**[05:42]** Tengo que hacer las seis.  
**[05:43]** Que pesado, pico.  
**[05:45]** Si viene acá cerca.  
**[05:46]** Vayan a verlo.  
**[05:47]** Bueno, no sé.  
**[05:48]** Pero hay que moverse.  
**[05:50]** Sí.  
**[05:50]** Sí, no están solos.  
**[05:52]** Saben que la gente está afuera.  
**[05:53]** Y todo el mercado que ya hizo la pega.  
**[05:55]** Entonces...  
**[05:55]** Les dejo mi número por si tienen otra duda.  
**[06:03]** En el camino.  
**[06:04]** Vamos por otro caso.  
**[06:34]** Si hay alguna duda, mándame nada.  
**[06:37]** Si no se ve una cuestión.  
**[06:37]** Pero no te no voy a estar acá.  
**[06:39]** Voy a fiesta.  
**[06:40]** Lo vuelvo.  
**[06:41]** Volveré.  
**[06:42]** Lo sé que estaba, pero volveré.  
**[06:43]** Gracias.  
**[06:44]** Dale, dale.  
**[06:45]** Mándame como una web para preguntarle a mi mamá.  
**[06:47]** ¿Quiere mandarme?  
**[06:48]** Para preguntar.  
