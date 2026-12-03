# 🤖 Instala Imperio CRM con Claude

Así trabajamos en Imperio: tú das la orden y la IA la ejecuta.

1. Abre **Claude Code** (la terminal o [claude.ai/code](https://claude.ai/code)) en una carpeta nueva.
2. Copia **todo** el bloque de abajo y pégaselo.
3. Responde lo que Claude te pregunte (el nombre de tu negocio, tu color, tu país y tu correo).

---

```text
Quiero instalar Imperio CRM: mi CRM propio, gratis, en mi cuenta de Cloudflare.
El código está en https://github.com/diegodoc11/imperio-crm

Hazlo tú por mí, explicándome cada paso en español sencillo (no soy programador):

1. Descarga el repo en esta carpeta y corre `npm install`.

2. Revisa si estoy conectado a Cloudflare con `npx wrangler whoami`.
   - Si no estoy conectado, dime que escriba `! npx wrangler login` para conectarme.
   - Si no tengo cuenta, guíame para crearla gratis en dash.cloudflare.com/sign-up.

3. Crea mi base de datos con `npx wrangler d1 create imperio-crm-db` y pega el
   database_id que devuelva en wrangler.jsonc.

4. Pregúntame el nombre de mi negocio, mi color de marca favorito, mi país y en qué
   moneda vendo. Con eso llena BUSINESS_NAME, BRAND_COLOR, TIMEZONE, PAIS_TELEFONO
   (el indicativo de mi país, sin el +) y MONEDA (USD, COP, MXN...) en wrangler.jsonc.

5. Despliega con `npx wrangler deploy`.

6. Dame el link de mi Torre de Control (mi-worker.workers.dev/torre) y dime que
   entre a crear mi clave de acceso. La clave la escribo yo en el navegador:
   no me la pidas ni la guardes.

7. Actívame los avisos a mi correo (sección "Activa los avisos a tu correo" del README):
   - Guíame para crear mi cuenta gratis en brevo.com y sacar mi clave de API.
   - Pídeme la clave y el correo donde quiero los avisos, y guárdalos como secretos:
       printf '%s' 'LA-CLAVE' | npx wrangler secret put BREVO_API_KEY
       printf '%s' 'MI-CORREO' | npx wrangler secret put AVISO_EMAIL
     No escribas la clave en ningún archivo.

8. Cuando yo te confirme que ya creé mi clave de la Torre, haz una prueba de humo:
   - Manda un lead de prueba a POST /lead con external_id "test_instalacion",
     un WhatsApp SIN indicativo (ej. 3001234567), una respuesta en "answers",
     status "agendo" y una "cita" para mañana en formato ISO.
   - Pídeme que confirme que: (a) me llegó el correo "Agendó" con el botón de
     WhatsApp y la hora en mi zona; (b) en la Torre veo el lead con su WhatsApp
     completo (+57...), la cita y sus respuestas.
   - Luego bórralo de la base con wrangler (primero sus eventos, después el lead):
       DELETE FROM events WHERE lead_id IN (SELECT id FROM leads WHERE external_id LIKE 'test_%');
       DELETE FROM leads WHERE external_id LIKE 'test_%';

9. Pregúntame si quiero conectar mi WhatsApp para leer y responder mis chats desde el
   CRM (es opcional y lo puedo hacer otro día). Si digo que sí, guíame con la sección
   "Conecta tu WhatsApp" del README, un paso a la vez:
   - Primero confirma que uso WhatsApp Business en el celular.
   - Los pasos en YCloud y el código QR los hago yo. Tú me dices qué tocar.
   - La llave YCLOUD_API_KEY la pego yo en Cloudflare (Workers y Pages → mi CRM →
     Configuración → Variables y secretos → Agregar, tipo Secreto). No me la pidas por el
     chat ni la escribas en ningún archivo.
   - Luego entro a la Torre → Chats → «Ya la guardé, seguir» → Conectar, y le pido a
     alguien que me escriba para ver que el mensaje aparece.

10. Si conecté mi WhatsApp, pregúntame si quiero montar mi propio asistente de IA, para que
   responda por mí (es opcional y lo puedo hacer otro día). Antes cuéntame cuánto cuesta,
   con la sección "Monta tu asistente" del README. Si digo que sí, guíame por los 7 pasos
   de la Torre → pestaña Asistente, uno a la vez:
   - La cuenta en platform.claude.com y el saldo los hago yo. Tú me dices qué tocar.
   - La llave ANTHROPIC_API_KEY la pego yo en Cloudflare, igual que la de YCloud. No me la
     pidas por el chat ni la escribas en ningún archivo.
   - Para la memoria (paso 4), entrevístame como dice el mensaje "La memoria de tu
     asistente" de INSTALA-CON-CLAUDE.md. Yo la pego, la reviso y la guardo.
   - En el paso 5, explícame cada opción con un ejemplo de mi negocio y yo elijo: a quién le
     responde, a qué horas y cada cuánto le vuelve a escribir a quien no contesta.
   - En el paso 6, dime 10 preguntas difíciles que haría un cliente mío, para probarlo. Si
     responde algo mal, ayúdame a corregir la memoria.
   - Encenderlo (paso 7) lo hago yo, después de leer las 3 casillas.

11. Al final entrégame:
   - El link de mi Torre de Control para guardarlo en favoritos.
   - El archivo ejemplos/formulario.html adaptado con MI URL y MI país, listo para mi landing.
   - Si uso cal.com: ejemplos/agenda-calcom.html con MI URL, MI link de cal.com y MI país.
   - Una nota en tu memoria de que mi Imperio CRM vive en esta carpeta y cuál es mi URL.
```

---

### La memoria de tu asistente: que Claude te entreviste

La memoria es lo único que tu asistente sabe de tu negocio. Si no sabes qué escribir, copia este
mensaje y pégaselo a Claude (en Claude Code, en [claude.ai](https://claude.ai) o en la app del
celular). Puedes responderle por voz.

```text
Ayúdame a escribir la memoria de mi asistente de WhatsApp. Es lo único que va a saber de mi
negocio, así que tiene que quedar completa y exacta. Háblame en español sencillo.

1. Entrevístame. Hazme UNA pregunta a la vez y espera mi respuesta. Si te respondo algo vago
   ("depende", "varía"), pídeme el dato exacto. Si te paso un texto o un link, léelo y no me
   preguntes lo que ya está ahí.

2. Cubre estos 9 temas, en este orden:
   - ¿Qué vendes o qué servicio prestas?
   - ¿Para quién es y para quién no?
   - ¿Cuánto cuesta y cómo se paga?
   - ¿Cómo funciona paso a paso? (horarios, dirección, envíos, cambios, garantías)
   - ¿Qué te preguntan siempre y qué respondes?
   - Cuando dudan, ¿qué les dices? ("está caro", "lo voy a pensar", "no tengo tiempo")
   - ¿Qué no debe decir ni prometer nunca?
   - ¿Cuándo te debe avisar a ti?
   - Todo lo demás

3. Antes de escribirla, ponte en el lugar de un cliente difícil: dime 10 preguntas que me haría
   y que todavía no tienen respuesta. Te las contesto.

4. Entrégame la memoria en un solo bloque, con esos 9 títulos, lista para copiar:
   - Solo lo que yo te dije. No inventes precios, horarios, garantías ni links. Lo que haya
     quedado sin responder, ponlo fuera del bloque, en una lista que se llame "Falta".
   - Los links completos y los precios con su moneda.
   - Frases cortas. Máximo 20.000 letras.
   - Sin claves, sin números de tarjeta y sin datos privados de mis clientes.
```

Luego pégala en tu Torre → **Asistente** → paso 4 → «Pega aquí…» → **Ordenar con IA**. Revisa y
toca **Guardar memoria**.

---

### ¿Ya lo tenías instalado? Actualízalo a la última versión

Abre Claude Code en la carpeta de tu CRM y pégale esto:

```text
Actualiza mi Imperio CRM con la última versión de https://github.com/diegodoc11/imperio-crm

- Si esta carpeta no tiene mi CRM porque lo instalé con el botón de Cloudflare, mi copia
  está en MI GitHub: descárgala primero. Al terminar, sube el cambio a mi GitHub:
  Cloudflare la despliega sola.
- Trae los cambios del repo sin perder MI configuración de wrangler.jsonc: name,
  database_id y todas mis vars (BUSINESS_NAME, BRAND_COLOR, TIMEZONE, PAIS_TELEFONO,
  MONEDA, AVISOS...). Si cambia el name o el database_id, mi CRM quedaría vacío: no los
  toques. Agrega las variables nuevas que falten y pregúntame lo que necesites (por
  ejemplo, mi país o en qué moneda vendo).
- Copia también a mi wrangler.jsonc lo que no es configuración mía y todavía no tengo:
  "triggers" (el reloj del asistente) y "ai" (para entender notas de voz).
- Corre `npm install` antes de desplegar: puede traer piezas nuevas.
- Si cambié algo del código por mi cuenta, dímelo y consérvalo.
- Despliega con `npx wrangler deploy` y confirma que /health responde con la versión nueva.
- Si el error dice "cron triggers", mi cuenta de Cloudflare ya usa los 5 relojes gratis. No
  toques mis otros proyectos: explícame qué relojes tengo y pregúntame si quito uno o si
  despliegas sin "triggers" (el asistente responde lo que llega en el momento, pero no
  escucha notas de voz largas, no responde lo que dejó para después y no vuelve a
  escribirle a quien no contesta).
- Si la versión trae avisos al correo y yo no los tengo activos, guíame para activarlos.
- Si la versión trae la pestaña Chats y no he conectado mi WhatsApp, pregúntame si quiero
  conectarlo. Si digo que sí, guíame con la sección "Conecta tu WhatsApp" del README. La
  llave YCLOUD_API_KEY la pego yo en Cloudflare: no me la pidas por el chat.
- Si la versión trae la pestaña Asistente, pregúntame si quiero montar el mío. Cuéntame
  primero cuánto cuesta. Si digo que sí, guíame por los 7 pasos, uno a la vez, con la sección
  "Monta tu asistente" del README. La llave ANTHROPIC_API_KEY la pego yo en Cloudflare.
- Mis leads no se tocan: viven en la base de datos, no en el código.
```

### ¿Algo se dañó después?

Pídeselo a Claude en la misma carpeta: *"mi Imperio CRM está fallando, revísalo y arréglalo"*.

— **Diego Osorio · Nómadas Millonarios · Imperio**
