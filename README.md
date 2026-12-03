# 👑 Imperio CRM

**Tu CRM propio, gratis para siempre, en tu propia cuenta de Cloudflare. Y con tu propio asistente de IA para responder tu WhatsApp.**

Deja de pagarle mensualidad a un CRM. Este es el mismo CRM que usamos en [Imperio](https://www.instagram.com/soydiegoosorio): captura los leads de tu landing, te avisa al correo con el WhatsApp de cada uno, te deja leer y responder sus chats, te muestra todo en una Torre de Control visual y vive en TU cuenta.

Si quieres, le montas un asistente: le pones el nombre que te guste, le enseñas tu negocio y conversa por ti. Tus datos son tuyos y el CRM no tiene mensualidad.

![Torre de Control](docs/torre.png)

## Qué incluye

- 📥 **Captura de leads** desde cualquier landing, formulario o agenda (`POST /lead`), con atribución UTM: sabrás qué anuncio trajo a cada persona.
- 📧 **Aviso a tu correo al instante** cuando llega un lead o cuando agenda: nombre, WhatsApp, correo, de qué anuncio vino, sus respuestas y un botón verde para escribirle por WhatsApp.
- 💬 **WhatsApp a un clic**: el número queda con el indicativo de su país (+57...) aunque lo hayan escrito sin él, y la ficha tiene el botón para escribirle con el saludo ya escrito.
- 🗨️ **Chats** (opcional): conectas tu WhatsApp Business y lees y respondes a tus leads sin salir del CRM, con tu mismo número. Tu celular sigue funcionando igual. [Así se conecta](#-conecta-tu-whatsapp-opcional).
- 🤖 **Tu asistente** (opcional): le pones nombre, le cargas la memoria de tu negocio y responde tus WhatsApp por ti. Tú decides a quién le escribe y cada cuánto. Si no sabe algo, no lo inventa: te avisa. [Así se monta](#-monta-tu-asistente-opcional).
- 📅 **Citas en TU hora**: si un lead de Venezuela agenda a las 4 p. m. de allá, tú lo ves a las 3 p. m. de Bogotá.
- 🗼 **Torre de Control** con 5 pestañas: **Hoy** (lo que tienes que hacer hoy), **Chats** (tus conversaciones de WhatsApp), **Asistente** (tu asistente: su memoria, sus horarios y su gasto), **Resumen** (leads por día, embudo por temperatura, canales, campañas y ventas) y **Tablero** (el embudo en columnas, arrastrando tarjetas).
- ☀️ **Hoy**: tus citas del día, los chats sin responder, a quién le toca mensaje de seguimiento, los calificados que no agendan, los que no asistieron, las citas que pasaron sin que marcaras qué pasó y los cobros atrasados. Cada uno con su botón de WhatsApp.
- 🗂️ **Tablero**: Curiosos → Calificados → Agendó → Seguimiento → Compró → Fuera. Arrastras la tarjeta (también con el dedo en el celular) y, si te equivocas, «Deshacer».
- 📞 **Después de la llamada**: marcas qué pasó (compró, seguimiento, no calificado, no asistió) y dejas tu nota. Si queda en seguimiento, la ficha te arma el **plan de 6 toques en 14 días** con las fechas de cada mensaje.
- 💰 **Ventas y cobros**: precio, comisiones y cuotas de cada venta; registras cada pago y ves cuánto te falta cobrar.
- ✍️ **Gestión manual**: agrega leads a mano, cambia su estado, guarda notas de cada uno.
- 🔐 **Tu clave, tus datos**: la primera vez que abres la Torre creas tu clave. Nadie más entra.
- 🎨 **Tu marca**: pon el nombre de tu negocio y tu color en 2 líneas de configuración y el panel entero cambia solo.
- 💸 **Costo del CRM: $0/mes.** El plan gratis de Cloudflare aguanta 100.000 visitas al día y Brevo manda 300 correos al día gratis. A un negocio que arranca le sobra por años. Ni tarjeta de crédito piden. Solo pagas si usas dos cosas opcionales: **WhatsApp** (Meta regala 1.000 respuestas al mes por número y después cobra cada una) y **el asistente** (unos US$2 a US$3 por cada 100 respuestas con la IA más inteligente, y menos de US$0,10 con la más barata). Tú le pones un tope por día.

## 🆕 Novedades v1.5 · tu propio asistente

Ahora tus chats se responden solos, si tú quieres. Cada quien monta **su propio asistente**, con su nombre y su memoria, dentro de su CRM.

| Lo que pasaba | Cómo quedó |
|---|---|
| Te escribían a las 11 de la noche y respondías al otro día, cuando la persona ya se había enfriado. | **Tu asistente responde en menos de un minuto**, a la hora que sea, con tu mismo número. |
| Montar un bot era cosa de programadores. | **7 pasos dentro del CRM**: conectas tu WhatsApp, le cargas la memoria, decides cada cuánto escribe, lo pruebas y lo enciendes. Cada paso te dice qué hacer. |
| Un bot que no sabe, inventa. | Solo usa **lo que escribiste en su memoria**. Si no sabe algo, dice que lo confirma contigo y te avisa. Le respondes una vez y queda aprendido. |
| La gente deja de contestar y nadie le vuelve a escribir. | El CRM te pregunta **cada cuánto quieres escribirle** a quien llega y no contesta: nunca, suave, normal, insistente o a tu manera. |
| Da miedo que le responda a tu familia, o que se meta cuando tú estás hablando. | Tú eliges **a quién le responde**. Si contestas tú, se hace a un lado. Y en cualquier chat tocas **«Lo atiendo yo»**. |
| No sabes cuánto vas a gastar. | Ves **el gasto de hoy y el del mes**, y le pones un tope por día. Si llega ahí, para y te avisa. |

> **¿Ya lo tenías instalado y no ves «Asistente»?** Es que tienes una versión anterior. [Actualízalo](INSTALA-CON-CLAUDE.md#ya-lo-tenías-instalado-actualízalo-a-la-última-versión) y la pestaña aparece sola. Llega apagado: no le escribe a nadie hasta que tú lo enciendas.

<p>
  <img src="docs/asistente.png" alt="Pestaña Asistente: el asistente encendido, sus respuestas de hoy, su gasto y los 7 pasos" width="100%">
</p>
<p>
  <img src="docs/asistente-chat.png" alt="Un chat que atiende el asistente: conversa, manda el link y avisa cuando te necesita" width="100%">
</p>
<p>
  <img src="docs/asistente-memoria.png" alt="Paso 4: la memoria del asistente" width="49%">
  <img src="docs/asistente-ritmo.png" alt="Paso 5: a quién le escribe y cada cuánto" width="49%">
</p>
<p>
  <img src="docs/asistente-prueba.png" alt="Paso 6: lo pruebas antes de encenderlo" width="66%">
  <img src="docs/asistente-celular.png" alt="El mismo chat desde el celular" width="30%">
</p>

<details>
<summary><b>Novedades anteriores (v1.1 a v1.4)</b>: avisos al correo, Hoy, Tablero, ventas y cobros, Chats</summary>

### 🆕 Novedades v1.1 · lo que aprendimos con leads reales

Cuando empezaron a entrar leads de verdad desde los anuncios, salieron estos huecos. Ya vienen resueltos:

| Lo que pasaba | Cómo quedó |
|---|---|
| El correo de cal.com no trae el WhatsApp del lead. Tenías la cita pero no sabías a qué número escribirle. | El CRM te manda **su propio aviso** con WhatsApp, correo, respuestas y botón verde para escribirle. Y en el ejemplo de agenda, el WhatsApp va escrito en las notas de la cita (lo ves en tu calendario). |
| La gente escribe su WhatsApp **sin el +57** aunque se lo pidas, y así no le puedes escribir desde un link. | El CRM completa el indicativo cuando no hay duda (`PAIS_TELEFONO`). Si no se puede saber el país, la ficha y el correo te avisan: *"confírmalo antes de escribirle"*. Los formularios de ejemplo traen selector de país. |
| La hora de la cita se guardaba en la hora del país del lead: te podías equivocar por una hora. | La cita se guarda exacta y siempre la ves en **tu** zona horaria. |
| Las respuestas del formulario no se veían en ningún lado. | Salen en la ficha del lead y en el aviso a tu correo. |
| No sabías si el aviso te había llegado. | La historia del lead dice "Te avisé por correo" o por qué no salió. Y el botón **📧 Enviarme este lead al correo** te deja probarlo cuando quieras. |
| Un formulario viejo podía devolver a "nuevo" a alguien que ya había agendado. | El formulario solo sube al lead en el embudo, nunca lo baja. |

<p>
  <img src="docs/aviso.png" alt="Aviso a tu correo: Agendó" width="440">
  <img src="docs/ficha.png" alt="Ficha del lead con botón de WhatsApp" width="260">
</p>

### 🆕 Novedades v1.2 · lo que pasa después de la llamada

La venta casi nunca se cierra en la primera llamada. Esto es lo que aprendimos haciéndole seguimiento a leads reales:

| Lo que pasaba | Cómo quedó |
|---|---|
| Después de la llamada el lead quedaba en «agendó» y nadie sabía qué había pasado. | En la ficha marcas el **resultado de la llamada**: ✅ Compró · ⏳ Seguimiento · ❌ No calificado · 🚫 No asistió, y dejas tu nota. El embudo y el filtro los muestran. |
| Se te quedaban cosas por fuera de la nota (lo que le mostraste, su objeción, un argumento) y no había cómo sumarlas. | Botón **«Agregar a la nota»**: lo nuevo se pega a la nota con la fecha, sin perder lo anterior. |
| ¿Cuándo le escribo? ¿Qué le digo? El seguimiento se hacía de memoria y se perdían ventas. | Si lo dejas en seguimiento, la ficha te muestra el **plan de 6 toques en 14 días** (días 0, 2, 4, 7, 10 y 14) con la fecha y el propósito de cada mensaje: resumen, la objeción de frente, lo que le gustó, su propia urgencia, otra prueba y cierre de ciclo. Le escribes con el botón verde de WhatsApp. |
| La lista de eventos crecía y había que scrollear mucho para llegar a la conversación. | La **historia** pasó al final de la ficha, cerrada, con un botón «+ ver». |
| «Hola JHON» no se ve bien. | Los nombres salen con mayúscula inicial en el saludo de WhatsApp y en los avisos. |

> Con el agente de seguimiento del arsenal de Imperio, esos 6 mensajes se redactan y se mandan solos a partir de tu nota. Aquí los mandas tú; el plan te dice cuándo y qué.

<p><img src="docs/seguimiento.png" alt="Ficha del lead: resultado de la llamada, nota y plan de seguimiento" width="300"></p>

### 🆕 Novedades v1.3 · tu día, tu embudo y tu plata

Con más leads entrando cada semana, el problema dejó de ser capturarlos: era saber a quién atender hoy y no dejar plata sobre la mesa.

| Lo que pasaba | Cómo quedó |
|---|---|
| Abrías la Torre y no sabías por dónde empezar: a quién escribirle hoy, quién se estaba enfriando. | Pestaña **Hoy** (la primera que abre): tus citas del día en tu hora, a quién le toca hoy el mensaje de seguimiento (con el propósito del mensaje y tu nota de la llamada), calificados que llevan 2 días sin agendar, los que no asistieron, citas que ya pasaron sin resultado, cobros con más de 30 días sin pago y los WhatsApp por confirmar. Cada uno con su botón de WhatsApp y su ficha. |
| La lista de leads no te dejaba ver el embudo de un vistazo. | **Tablero** en columnas: Curiosos · Calificados · Agendó · Seguimiento · Compró · Fuera. Cada tarjeta te dice lo importante (la cita, qué mensaje del plan le toca, cuánto falta por cobrar). Arrastras y listo; en el celular la dejas quieta un instante y la arrastras. |
| Mover a alguien a Seguimiento o a Compró sin contar qué pasó dejaba el plan vacío. | Al soltar en **Seguimiento** te pide la nota de la llamada; en **Compró** te abre la venta; en **Fuera** te pregunta por qué (no asistió, no calificó o baja). Lo demás se mueve con «Deshacer» por si te equivocas. |
| Marcabas «Compró» pero no sabías cuánto te faltaba por cobrar. | **Ventas y cobros** en la ficha: precio, comisiones (pasarela, vendedor o closer) y cuotas. Registras cada pago, ves la barra de lo cobrado y corriges errores con doble toque. En el Resumen: **Vendido · Te queda · Cobrado · Por cobrar**. La moneda la pones tú (`MONEDA`). |
| Gente que escribe «+3001234567»: pone el + pero no el 57. Se guardaba así y no le llegaba ningún WhatsApp. | Si es un celular de tu país, se corrige solo, **también en los leads que ya tenías** (queda en su historia). Si el número puede ser de varios países, la pestaña Hoy y la ficha te muestran los posibles y eliges con un toque. |
| Con miles de eventos guardados, una consulta podía gastarse el cupo diario gratis de la base de datos (nos pasó). | Índices nuevos en la base de datos. No tienes que hacer nada: se crean solos al desplegar. |

> ¿Ya lo tenías instalado? Actualízalo (abajo está cómo): las tablas nuevas de ventas y pagos se crean solas y tus leads no se tocan.

<p>
  <img src="docs/hoy.png" alt="Pestaña Hoy: agenda del día, mensajes de seguimiento que tocan y pendientes" width="100%">
</p>
<p>
  <img src="docs/tablero.png" alt="Tablero: el embudo en columnas, con tarjetas que se arrastran" width="100%">
</p>
<p><img src="docs/venta.png" alt="Ficha del lead: venta en 3 cuotas con lo cobrado y lo que falta" width="300"></p>

### 🆕 Novedades v1.4 · tus chats, junto a tus leads

Los leads estaban en el CRM y las conversaciones en el celular. Ahora están en el mismo lugar.

| Lo que pasaba | Cómo quedó |
|---|---|
| Para saber en qué ibas con un lead, tenías que buscar su chat en el celular. | Pestaña **Chats**: lees y respondes tu WhatsApp Business desde el CRM, con tu mismo número. Ves fotos, audios y documentos, y cada chat queda pegado a la ficha del lead. |
| Se te quedaban mensajes sin responder. | Un **punto rojo** marca a quien te escribió y nadie le ha respondido. Si pasan 30 minutos, también sale de primero en **Hoy**, con las horas que te quedan para responderle. |
| Lo que respondías desde el celular no quedaba en el CRM. | Lo que escribes en tu celular **también aparece aquí**, y lo que escribes aquí aparece en tu celular. |
| La misma persona quedaba dos veces: una por el formulario y otra por WhatsApp. | El CRM las **junta por el número**, aunque una vez lo haya escrito sin el indicativo. |
| Con ese número también hablas con tu familia. | Tú decides si se guarda a quien te escribe por primera vez. Y con **«Es personal»** sacas a alguien del CRM. |

> **¿Ya lo tenías instalado y no ves «Chats»?** Es que tienes una versión anterior. [Actualízalo](INSTALA-CON-CLAUDE.md#ya-lo-tenías-instalado-actualízalo-a-la-última-versión) y la pestaña aparece sola. Tus leads no se tocan.

<p>
  <img src="docs/chats.png" alt="Pestaña Chats: tus conversaciones de WhatsApp dentro del CRM" width="100%">
</p>
<p><img src="docs/chats-celular.png" alt="El mismo chat desde el celular" width="300"></p>

</details>

## Instalación

> Solo necesitas una cuenta gratis de Cloudflare: [dash.cloudflare.com/sign-up](https://dash.cloudflare.com/sign-up) (2 minutos, sin tarjeta).

### Opción 1 · El botón mágico (un clic)

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/diegodoc11/imperio-crm)

1. Haz clic en el botón y conecta tu cuenta de Cloudflare (y GitHub).
2. Cloudflare crea tu copia del CRM **con tu propia base de datos**, todo solo.
3. Al terminar, abre `https://imperio-crm.TU-SUBDOMINIO.workers.dev/torre` y **crea tu clave de acceso**.
4. (Recomendado) Activa los [avisos a tu correo](#-activa-los-avisos-a-tu-correo-5-minutos-gratis).
5. (Opcional) [Conecta tu WhatsApp](#-conecta-tu-whatsapp-opcional) para responder desde el CRM.
6. (Opcional) [Monta tu asistente](#-monta-tu-asistente-opcional) para que responda por ti.

Listo. Ya tienes CRM propio.

### Opción 2 · Con Claude, tu mano derecha (el método Imperio)

Abre Claude Code y pégale el mensaje que está en [`INSTALA-CON-CLAUDE.md`](INSTALA-CON-CLAUDE.md). Claude descarga el CRM, lo conecta a tu cuenta, le pone el nombre, el color y el país de TU negocio, te activa los avisos al correo, lo despliega y lo prueba contigo. También te entrevista para escribir la memoria de tu asistente. Así trabajamos en Imperio: tú das la orden y la IA la ejecuta.

### Opción 3 · A mano (terminal)

```bash
git clone https://github.com/diegodoc11/imperio-crm.git
cd imperio-crm
npm install
npx wrangler login                        # conecta tu cuenta de Cloudflare
npx wrangler d1 create imperio-crm-db     # crea tu base de datos
# 👉 pega el database_id que te devuelve en wrangler.jsonc
# 👉 pon tu negocio, color, zona horaria y país en las "vars" de wrangler.jsonc
npx wrangler deploy
```

Abre la URL que te da (termina en `.workers.dev`), entra a `/torre` y crea tu clave.

## 📧 Activa los avisos a tu correo (5 minutos, gratis)

El CRM te escribe por [Brevo](https://www.brevo.com) (gratis hasta 300 correos al día).

1. **Crea tu cuenta en Brevo** con el correo donde quieres recibir los avisos.
2. **Saca tu clave de API**: en Brevo, menú de tu cuenta (arriba a la derecha) → **SMTP y API** → **Claves API** → **Generar una nueva clave**. Cópiala.
3. **Guárdala en tu CRM** junto con tu correo (son secretos: no quedan en GitHub):
   ```bash
   npx wrangler secret put BREVO_API_KEY    # pega la clave de Brevo
   npx wrangler secret put AVISO_EMAIL      # el correo donde quieres los avisos
   ```
   Si instalaste con el botón: en [dash.cloudflare.com](https://dash.cloudflare.com) → **Workers** → `imperio-crm` → **Configuración** → **Variables y secretos** → **Agregar**, tipo **Secreto**, con esos dos nombres.
4. **Pruébalo**: abre cualquier lead en la Torre y toca **📧 Enviarme este lead al correo**.

Tres cosas que aprendimos:
- **La primera vez puede caer en spam.** Márcalo como "No es spam" y desde ahí llega a tu bandeja principal.
- **No toques "Darse de baja"** en esos correos: Brevo te bloquearía y dejarías de recibir los avisos.
- Por defecto el aviso sale desde tu mismo correo. Si tienes un dominio propio verificado en Brevo (ej. `contacto@tunegocio.com`), ponlo en `AVISO_REMITENTE` y llega todavía mejor.

¿Muchos leads al día? Pon `AVISOS` en `"agendo"` y solo te llega correo cuando alguien agenda.

## 💬 Conecta tu WhatsApp (opcional)

Lees y respondes tus chats desde el CRM, con tu mismo número. Tu celular sigue funcionando igual. Se hace una sola vez, con [YCloud](https://www.ycloud.com), la empresa que une tu WhatsApp con el CRM (crear la cuenta es gratis).

1. **Ten WhatsApp Business en tu celular.** Es la app gratis para negocios (versión 2.24.17 o más nueva). Con el WhatsApp normal no funciona.
2. **Crea tu cuenta** en [ycloud.com](https://www.ycloud.com).
3. **Conecta tu número en YCloud**: WhatsApp → WhatsApp accounts → Create Channel → **WhatsApp Business APP Coexistence** → **Connect by QR code**. Escribe el nombre legal de tu negocio (Meta puede pedirte papeles para verificarlo). Si no tienes página web, marca *My business does not have a website or profile page*. Luego escanea el código con tu celular.
4. **Copia tu llave** en YCloud: Developers → API key. Toca el ojo para verla (te pide activar la verificación en dos pasos).
5. **Guárdala en Cloudflare**: [dash.cloudflare.com](https://dash.cloudflare.com) → **Workers y Pages** → tu CRM → **Configuración** → **Variables y secretos** → **Agregar**, tipo **Secreto**, nombre `YCLOUD_API_KEY`. O por consola: `npx wrangler secret put YCLOUD_API_KEY`. No se la mandes a nadie ni la subas a GitHub.
6. **Elige tu número**: abre tu Torre → **Chats** → «Ya la guardé, seguir» → **Conectar**. Pídele a alguien que te escriba y mira cómo aparece.

Lo que debes saber:
- **24 horas.** WhatsApp deja responder desde el CRM hasta 24 horas después del último mensaje de esa persona. El chat te dice hasta qué hora. Después le escribes desde tu celular: el botón **Abrir en WhatsApp** te lleva.
- **Costo.** Meta regala 1.000 respuestas al mes por número. Después cobra cada una por tu cuenta de YCloud ([precios](https://www.ycloud.com/price)). Lo que escribes desde tu celular es gratis.
- **Los chats empiezan el día que conectas.** Los de antes siguen en tu celular. Los grupos no entran.
- **Las fotos y los audios** se ven hasta 7 días. Después quedan en tu celular.
- **Nadie responde por ti**, a menos que montes [tu asistente](#-monta-tu-asistente-opcional).
- **¿YCloud no te deja conectar el número?** Si es nuevo, úsalo unos días y vuelve a intentar. Si estaba en otra plataforma, pídeles que lo suelten.
- **No dejes de usar la app** en tu celular: si pasa mucho tiempo sin abrirse, o cambias de celular, Meta puede soltar el número y te toca conectarlo otra vez.

## 🤖 Monta tu asistente (opcional)

Tu propio asistente de IA, dentro de tu CRM. Tú le pones el nombre. Responde tus WhatsApp con tu mismo número, usa solo lo que le enseñes y te avisa cuando te necesita. Lo apagas con un toque.

Abre tu Torre → pestaña **Asistente**. Ahí están los 7 pasos, uno debajo del otro:

| Paso | Qué haces |
|---|---|
| **1. Conecta tu WhatsApp** | La guía está ahí mismo. Si ya te funciona la pestaña Chats, este paso ya está listo. |
| **2. Dale inteligencia** | Creas tu cuenta en [platform.claude.com](https://platform.claude.com), le cargas saldo (con 5 o 10 dólares empiezas) y guardas tu llave en Cloudflare. Eliges qué tan inteligente lo quieres y cuánto puede gastar por día. |
| **3. Preséntalo** | Su nombre, el de tu negocio y qué debe lograr: que agenden, que compren, que te dejen todo listo para que tú cierres, o resolver dudas. |
| **4. Llénale la memoria** | Pegas lo que tengas (el texto de tu página, tu catálogo, tus respuestas) y la IA lo ordena. Revisas, corriges y guardas. |
| **5. ¿A quién le escribe y cada cuánto?** | Te pregunta a quién le responde, a qué horas y cada cuánto le vuelve a escribir a quien no contesta. |
| **6. Pruébalo** | Conversas con él como si fueras un cliente. No le llega nada a nadie. |
| **7. Enciéndelo** | Desde ahí responde los mensajes que lleguen. Lo pausas cuando quieras. |

### ¿Cuánto cuesta?

El CRM sigue siendo gratis. La IA la pagas tú, con tu cuenta de Claude y solo por lo que uses. No es una mensualidad.

| Inteligencia | 100 respuestas | 1.000 respuestas | Para qué |
|---|---|---|---|
| **Opus 5.5** (recomendado) | US$2 a US$3 | US$20 a US$30 | El que mejor conversa |
| **Sonnet 5.5** | US$1 a US$1,50 | US$10 a US$15 | Conversa bien y cuesta la mitad |
| **Haiku 5.5** | menos de US$0,10 | menos de US$1 | El más barato. Para preguntas sencillas |

Es un estimado con una memoria de hasta 12.000 letras (unas 4 páginas). Con la memoria llena (60.000 letras) sale al doble. El gasto real lo ves en la pestaña Asistente.

El tope viene en **US$3 por día** y lo cambias en el paso 2. WhatsApp se cobra aparte: Meta regala 1.000 respuestas al mes por número.

### Cómo escribirle la memoria

Es lo único que tu asistente sabe de tu negocio. Escríbela como se lo explicarías a un empleado nuevo el primer día.

1. **Pega lo que ya tienes** y toca **«Ordenar con IA»**. ¿Está en Word o PDF? Ábrelo, selecciona todo, cópialo y pégalo.
2. **Revisa los datos exactos**: precios, horarios, dirección y links. Los dice tal como los escribas. Un link que no esté en la memoria no lo manda.
3. **Escribe también lo que NO**: lo que no haces, lo que no prometes y a quién no le sirve.
4. **Toca «¿Qué le falta?»**. Te dice qué preguntaría un cliente y todavía no sabe. Lo respondes ahí mismo.
5. **Sigue enseñándole.** Cuando un cliente le pregunte algo que no sabe, te aparece arriba, en la pestaña Asistente. Lo respondes una vez y queda guardado.

No pongas claves ni datos privados de tus clientes.

**¿No sabes qué escribir?** Que Claude te entreviste y la escriba por ti: [copia este mensaje](INSTALA-CON-CLAUDE.md#la-memoria-de-tu-asistente-que-claude-te-entreviste).

<details>
<summary><b>Ver una memoria de ejemplo</b> (un taller de pastelería inventado)</summary>

```text
¿Qué vendes o qué servicio prestas?
Cursos de pastelería presenciales. Grupos de 8 personas, con todos los ingredientes incluidos.
Hay dos: Desde cero (para quien nunca ha horneado) y Vende por encargo (para quien ya hornea
y quiere vender).

¿Para quién es y para quién no?
Para adultos. No damos clases a menores de 14 años ni clases virtuales.

¿Cuánto cuesta y cómo se paga?
Desde cero: 180.000 pesos (4 clases). Vende por encargo: 240.000 pesos (4 clases).
Se separa el cupo con la mitad y el resto se paga el primer día.
Por transferencia o con tarjeta. No hay descuentos.

¿Cómo funciona paso a paso?
1. Escoges el curso y el horario.
2. Separas tu cupo en https://cal.com/dulce-taller/cupo
3. Vienes a tu primera clase. Solo traes tu delantal.
Horarios: sábados de 9 a 12, o martes y jueves de 7 a 9 p. m.
Si faltas, repones la clase en el otro horario.

¿Qué te preguntan siempre y qué respondes?
¿Tengo que llevar ingredientes? No, todo está incluido.
¿Dan certificado? Sí, al terminar las 4 clases.
¿Hay parqueadero? Sí, gratis por 2 horas.

Cuando dudan, ¿qué les dices?
«Está caro»: cada clase sale en 45.000 y te llevas lo que hiciste.
«No tengo tiempo»: son 4 clases y puedes reponer.
«Lo voy a pensar»: claro. ¿Qué te gustaría saber para decidir?

¿Qué no debe decir ni prometer nunca?
No prometer cuánto van a ganar vendiendo. No ofrecer descuentos.
No hablar mal de otros cursos.

¿Cuándo te debe avisar a ti?
Si quieren pagar, si piden una clase para una empresa o si están molestos.

Todo lo demás
Laura es la profesora y fundadora. Hornea desde 2015.
El taller queda a una cuadra del parque principal.
```

</details>

### ¿Cada cuánto escribe si no le contestan?

Lo eliges en el paso 5. El tiempo se cuenta desde el último mensaje de la persona. Si responde, se cancela y sigue la conversación. Y si tu asistente le respondió tarde, espera más para no escribirle dos veces seguidas.

| Opción | Cuándo le vuelve a escribir |
|---|---|
| **Nunca** | Espera a que la persona escriba |
| **Suave** | A las 3 horas |
| **Normal** (recomendado) | A la hora, a las 21 horas, a los 3 días y a los 7 días |
| **Insistente** | A los 30 minutos, 4 horas, 21 horas, 2 días, 4 días, 7 días y 14 días |
| **A mi manera** | Tú pones los tiempos: hasta 10 mensajes, de 10 minutos a 60 días |

- **Horario.** Por su cuenta solo escribe de 8 a. m. a 8 p. m., sin domingos. Lo cambias ahí mismo.
- **Después de 24 horas, WhatsApp pide una plantilla**: un mensaje que Meta aprueba antes. La creas en el paso 5 y la aprueban casi siempre en minutos. Meta cobra cada una (depende del país) y se paga con saldo en YCloud. Sin plantilla, esos mensajes no salen.
- **¿Que le escriba primero a quien llena tu formulario?** También se puede, con una plantilla. Tu formulario debe avisar que le vas a escribir por WhatsApp. Los [formularios de ejemplo](#conecta-tu-landing) ya lo dicen.

### Qué hace en cada caso

| Si pasa esto | Tu asistente |
|---|---|
| Le preguntan algo que no está en su memoria | Dice que lo confirma contigo y te avisa |
| Piden hablar con una persona, o están molestos | Te pasa el chat y deja de escribir por 12 horas |
| Dicen «ya pagué» o «ya agendé» | Agradece, no confirma nada y te avisa para que lo revises |
| Respondes tú, desde el CRM o el celular | Se hace a un lado una hora (lo cambias en el paso 5) |
| Le escribes tú primero a alguien, desde el celular | También se hace a un lado una hora. Si les responde a todos, esa persona queda en tu CRM con lo que le dijiste |
| Tocas «Lo atiendo yo» en un chat | No vuelve a escribir en ese chat |
| Piden que no les escriban más | Se despide, no les vuelve a escribir y te avisa. Si entendió mal, tocas «No pidió eso» |
| Mandan una nota de voz | La escucha y responde. Si pasa de 2 minutos, se demora un poco más. Si pasa de 5, puede pedir que se la escriban |
| Mandan una foto, un video o un documento | No los ve: pide que le cuenten. Si puede ser un comprobante, te avisa |
| Preguntan si es un robot | Dice la verdad |
| Se acaba tu saldo o llega al tope del día | Deja de responder y te avisa |

Los avisos salen en la pestaña **Hoy**, en el chat y en [tu correo](#-activa-los-avisos-a-tu-correo-5-minutos-gratis), si lo activaste.

### Antes de encenderlo

- **Es una IA y se puede equivocar.** Lo que diga lo dice en nombre de tu negocio. Revisa sus chats, sobre todo los primeros días.
- **Apaga los mensajes automáticos** de la app WhatsApp Business (bienvenida y ausencia). Si no, responden los dos.
- **Reglas de WhatsApp.** Deja usar asistentes que atienden un negocio, pero hay negocios que no permite: armas, alcohol, tabaco, apuestas, criptomonedas, citas, contenido para adultos, préstamos rápidos, multinivel. [Míralas](https://whatsappbusiness.com/es-la/policy/): si las rompes, te pueden bloquear el número.
- **Privacidad.** Los mensajes de los chats que atiende van a Claude (Anthropic) para escribir la respuesta, y las notas de voz a Cloudflare para pasarlas a texto. Cuéntalo en la política de privacidad de tu negocio.
- **Topes.** 600 respuestas al día. 25 por hora y 50 al día con una misma persona. 150 mensajes con plantilla al día. Y 40 primeros mensajes al día: si ese día llega más gente por tu formulario, te avisa para que les escribas tú.

## Conecta tu landing

Tu CRM recibe leads con un simple `POST /lead`:

```js
fetch('https://TU-CRM.workers.dev/lead', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({
    channel: 'web',
    name: 'Nombre del lead',
    email: 'correo@ejemplo.com',
    phone: '+57 300 123 4567',
    source: 'web:instagram · campaña · anuncio',     // ¿de dónde vino?
    answers: { '¿Qué te interesa?': 'Corte + barba' } // opcional: tus preguntas
  })
})
```

| Campo | Qué es |
|---|---|
| `name`, `email`, `phone` | Sus datos. Necesitas al menos el correo o el WhatsApp. |
| `source` | De dónde vino (anuncio, campaña, página). |
| `answers` | Opcional. `{ "pregunta": "respuesta" }` de tu formulario. Salen en su ficha y en tu aviso. |
| `status` | Opcional. A qué etapa pasa: `calificado`, `agendo`, `comprador`... Solo sube en el embudo, nunca baja. |
| `cita` | Opcional. La fecha exacta de la cita (formato ISO, la que te da tu agenda). La ves en tu hora. |

Puedes mandar el mismo lead varias veces (primero sus datos, luego sus respuestas, luego la cita): el CRM lo reconoce por su correo y va completando la ficha. No te llegan correos repetidos.

**Ejemplos listos para usar** (cámbiales la URL y súbelos a tu landing):
- [`ejemplos/formulario.html`](ejemplos/formulario.html): nombre, correo, WhatsApp con selector de país y una pregunta. Guarda de qué anuncio vino cada lead (UTM de primer toque).
- [`ejemplos/agenda-calcom.html`](ejemplos/agenda-calcom.html): datos → calendario de [cal.com](https://cal.com) → cita. El lead queda guardado aunque no agende, el WhatsApp va en las notas de la cita y, al agendar, te llega el aviso "Agendó" con la hora en tu zona.

## Personalízalo (sin tocar código)

En `wrangler.jsonc`, sección `vars`:

| Variable | Qué hace | Ejemplo |
|---|---|---|
| `BUSINESS_NAME` | El nombre de tu negocio (Torre, avisos y saludo de WhatsApp) | `"Barbería El Patrón"` |
| `BRAND_COLOR` | El color de todo el panel (hex) | `"#5da2e8"` |
| `TIMEZONE` | Tu zona horaria ("hoy" y las citas en TU hora) | `"America/Mexico_City"` |
| `PAIS_TELEFONO` | Indicativo de tu país, para completar los WhatsApp sin él | `"52"` |
| `MONEDA` | En qué moneda vendes (sale en ventas y cobros) | `"COP"`, `"MXN"`, `"USD"` |
| `AVISOS` | Cuándo te aviso: `"nuevo,agendo"`, `"agendo"` o `"no"` | `"agendo"` |
| `AVISO_REMITENTE` | Remitente verificado en Brevo (vacío = tu mismo correo) | `"contacto@tunegocio.com"` |
| `BREVO_LISTA_ID` | Opcional: cada lead con correo entra a esa lista de Brevo (tu secuencia de bienvenida) | `"3"` |

Cambias, corres `npx wrangler deploy`, y la Torre se actualiza sola.

## Preguntas frecuentes

**¿Se lo puedo pasar a alguien más?** Sí, para eso está. Mándale el link de este repo: cada persona lo instala en SU propia cuenta de Cloudflare, con su propia base de datos y su propia clave. Nadie ve los leads de nadie.

**¿De verdad es gratis?** Sí. Workers gratis: 100.000 visitas/día. Base de datos D1 gratis: 5 millones de lecturas/día. Brevo gratis: 300 correos/día. Para un CRM personal, eso es prácticamente infinito. Lo que puede costar es opcional: el WhatsApp (Meta regala 1.000 respuestas al mes por número y después cobra cada una) y [el asistente](#cuánto-cuesta) (pagas la IA que use).

**No me aparece la pestaña Chats o la pestaña Asistente.** Tienes una versión anterior. Abre `https://TU-CRM.workers.dev/health` y mira el número: Chats sale desde la `1.4.0` y Asistente desde la `1.5.0`. Si el tuyo es menor, [actualízalo](INSTALA-CON-CLAUDE.md#ya-lo-tenías-instalado-actualízalo-a-la-última-versión).

**Ya tenía leads guardados sin el +57, ¿qué pasa con ellos?** Desde la v1.3, cada vez que abres la pestaña **Hoy** el CRM revisa la base: los celulares de tu país se corrigen solos (queda en la historia de cada lead) y los que pueden ser de otro país te aparecen con un botón por país para que elijas.

**¿La pestaña Hoy le escribe a mis leads?** No. Solo te muestra a quién escribirle y por qué; tú le escribes con el botón verde. El único que escribe solo es tu asistente, y solo si lo enciendes.

**No me llegan los avisos, ¿qué reviso?** Abre el lead en la Torre y mira su **Historia**: dice "Te avisé por correo" o por qué no salió (casi siempre es la clave de Brevo mal copiada o el remitente sin verificar). Revisa también la carpeta de spam.

**¿Se me olvidó la clave, qué hago?** Corre esto y vuelve a entrar a `/torre` para crear una nueva:
```bash
npx wrangler d1 execute imperio-crm-db --remote --command "DELETE FROM config WHERE key IN ('torre_key_hash','torre_key_salt')"
```

**¿Puedo cambiar el plan de seguimiento?** Sí: es la lista `PLAN` al principio de `src/torre.ts`, con el día y el propósito de cada toque. Cámbiala y despliega: la ficha, el tablero y la pestaña Hoy usan esa misma lista.

**¿Cómo lo actualizo cuando salga versión nueva?** Pídele a Claude: *"actualiza mi Imperio CRM con la última versión del repo"* (el prompt completo está al final de [`INSTALA-CON-CLAUDE.md`](INSTALA-CON-CLAUDE.md)). O a mano: `git pull`, `npm install` y `npx wrangler deploy`. Tus leads no se tocan: viven en tu base de datos, no en el código.

**¿Puedo conectarle WhatsApp?** Sí, desde la v1.4: [así se conecta](#-conecta-tu-whatsapp-opcional). Cada quien conecta su propio número con su propia cuenta de YCloud.

**¿Y Instagram?** Todavía no viene. Ese conector es una app del arsenal de Imperio.

**¿El CRM responde solo los chats?** Solo si montas [tu asistente](#-monta-tu-asistente-opcional) y lo enciendes. Si no, tú lees y tú respondes.

**¿Mi asistente tiene que llamarse de alguna forma?** No. Cada quien le pone el nombre que quiera, y su memoria vive en su propia base de datos. Nadie ve la de nadie.

**¿Tengo que dejar el computador prendido?** No. Vive en tu cuenta de Cloudflare y responde aunque tengas todo apagado.

**¿Sirve mi suscripción de Claude (Pro o Max)?** No. Necesitas una cuenta en [platform.claude.com](https://platform.claude.com), que es aparte y se paga por uso.

**Mi asistente no responde, ¿qué reviso?** Abre la pestaña **Asistente**: arriba dice si está en pausa o qué está fallando (casi siempre es el saldo de Claude o el tope del día). Si solo pasa con una persona, abre su chat: la franja de arriba dice por qué no le responde ahí.

**Responde, pero no le vuelve a escribir a quien no contesta, o deja notas de voz sin responder.** Si la pestaña dice que el reloj no está corriendo, tu cuenta de Cloudflare ya usa los 5 relojes que da gratis. Borra uno que no uses en otro proyecto y vuelve a desplegar.

**Al desplegar me sale un error que dice «cron triggers».** Es lo mismo: ya usas los 5 relojes gratis. Borra la línea `triggers` de `wrangler.jsonc` y despliega. Tu asistente responde lo que llega en el momento. Lo que no hace sin reloj: escuchar notas de voz largas, responder lo que dejó para después y volver a escribirle a quien no contesta.

**¿Los chats gastan el cupo gratis de Cloudflare?** Muy poco. Lo medimos con 5.000 leads y 60.000 mensajes guardados: cada mensaje nuevo lee unas 24 filas, y el plan gratis da 5 millones al día. Además, cada quien gasta el cupo de su propia cuenta.

**Con ese número también hablo con mi familia, ¿se guardan todos?** Tú decides. Al conectar, quítale la marca a «Guardar como lead a quien me escriba por primera vez» y solo se guardan los chats de quienes ya están en tu CRM. Si en el paso 5 eliges que tu asistente atienda a quienes lleguen por un anuncio o con tus palabras, esos también entran. Y si alguien se cuela, abre su chat → **⋯** → **Es personal**: sale del CRM y sus mensajes ya no entran. En tu WhatsApp todo sigue igual.

**¿Es mío de verdad?** Sí: licencia MIT. Úsalo, modifícalo, úsalo con tus clientes.

---

Hecho con 🤖 e IA por **Diego Osorio · Nómadas Millonarios**, parte del arsenal de **Imperio**.
[Instagram @soydiegoosorio](https://www.instagram.com/soydiegoosorio)
