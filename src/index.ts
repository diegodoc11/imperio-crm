// ============================================================
//  IMPERIO CRM · El Worker (Cloudflare)
//  Tu CRM propio: sin mensualidades, tus datos son tuyos.
//
//  - POST /lead      : captura un lead (desde tu landing, formulario o agenda)
//  - GET  /lead/:id  : ficha completa de un lead (requiere tu clave)
//  - /torre          : Torre de Control — el panel visual (torre.ts):
//                      Hoy · Chats · Asistente · Resumen · Tablero, la ficha de cada lead, ventas y cobros
//  - Avisos a tu correo cuando llega un lead o agenda (avisos.ts)
//  - POST /webhook/ycloud : tus mensajes de WhatsApp, si lo conectas (whatsapp.ts)
//  - Tu asistente: responde tus WhatsApp por ti, si lo enciendes (asistente.ts). Cada 5 minutos corre
//    su reloj (wrangler.jsonc → triggers) para volver a escribirle a quien no contestó.
//
//  Las tablas de la base de datos se crean SOLAS la primera vez.
//  No hay que correr migraciones ni pegar SQL en ningún lado.
// ============================================================

import {
  json, texto, escapeHtml, upsertLead, adoptarLeadDeWhatsApp, getLeadContext, registrarEvento, ultimaCita, normalizarTelefono, paisTelefono,
  ESTADOS_VALIDOS, FIN_TELEFONO, RANGO, VERSION, type Cita, type Env,
} from "./crm";
import { handleTorre, torreAuthorized } from "./torre";
import { webhookYCloud, RUTA_WEBHOOK } from "./whatsapp";
import { alEntrar, alLlegarLead, correrAsistente } from "./asistente";
import { enviarAviso, avisoActivo, suscribirEnLista, type TipoAviso } from "./avisos";

// ---------- Las tablas se crean solas (una vez por arranque) ----------
let tablasListas: Promise<void> | null = null;

// Cámbialo cuando agregues una tabla o un índice: así se crean en la próxima visita (y no se revisan
// todas en cada arranque, que gasta consultas del cupo gratis).
const ESQUEMA = "1.5";

async function crearTablas(env: Env): Promise<void> {
  try {
    const r = await env.DB.prepare("SELECT value FROM config WHERE key = 'esquema'").first<{ value: string }>();
    if (r?.value === ESQUEMA) return;
  } catch {
    // Primera vez: todavía no existe la tabla config.
  }
  await env.DB.batch([
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS leads (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        channel     TEXT NOT NULL,
        external_id TEXT,
        name        TEXT,
        phone       TEXT,
        email       TEXT,
        status      TEXT NOT NULL DEFAULT 'nuevo',
        source      TEXT,
        notes       TEXT,
        created_at  TEXT NOT NULL DEFAULT (datetime('now')),
        last_seen   TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE (channel, external_id)
      )`
    ),
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS messages (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        lead_id    INTEGER NOT NULL,
        role       TEXT NOT NULL,
        content    TEXT NOT NULL,
        channel    TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (lead_id) REFERENCES leads(id)
      )`
    ),
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS events (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        lead_id    INTEGER NOT NULL,
        type       TEXT NOT NULL,
        payload    TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (lead_id) REFERENCES leads(id)
      )`
    ),
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS config (
        key        TEXT PRIMARY KEY,
        value      TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    ),
    // v1.3: ventas y cobros. Una venta puede pagarse de contado o en cuotas (cada pago es una fila).
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS ventas (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        lead_id    INTEGER NOT NULL,
        total      REAL NOT NULL,
        comision   REAL NOT NULL DEFAULT 0,
        cuotas     INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (lead_id) REFERENCES leads(id)
      )`
    ),
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS pagos (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        venta_id   INTEGER NOT NULL,
        monto      REAL NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (venta_id) REFERENCES ventas(id)
      )`
    ),
    // v1.4: los chats de WhatsApp. `chats` tiene una fila por persona (su último mensaje y hasta cuándo
    // puedes responderle); el texto de cada mensaje va en `messages` y sus datos de WhatsApp en `wa_mensajes`.
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS chats (
        lead_id       INTEGER PRIMARY KEY,
        ult_id        INTEGER NOT NULL DEFAULT 0,
        ult_rol       TEXT NOT NULL,
        ult_via       TEXT,
        ult_texto     TEXT,
        ult_at        TEXT NOT NULL,
        entrante_at   TEXT,
        sin_responder INTEGER NOT NULL DEFAULT 0,
        destino       TEXT,
        bsuid         TEXT,
        FOREIGN KEY (lead_id) REFERENCES leads(id)
      )`
    ),
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS wa_mensajes (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        message_id INTEGER NOT NULL,
        lead_id    INTEGER NOT NULL,
        wamid      TEXT,
        ycloud_id  TEXT,
        externo    TEXT,
        via        TEXT NOT NULL,
        tipo       TEXT NOT NULL DEFAULT 'text',
        estado     TEXT,
        error      TEXT,
        media      TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (message_id) REFERENCES messages(id),
        FOREIGN KEY (lead_id) REFERENCES leads(id)
      )`
    ),
    // Contactos personales que sacaste del CRM con «Es personal».
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS wa_ignorados (
        telefono   TEXT PRIMARY KEY,
        bsuid      TEXT,
        nombre     TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    ),
    // v1.5: tu asistente. `as_chats` dice cómo va en cada chat (si lo atiende, qué tiene pendiente y cuándo
    // vuelve a escribir), `as_uso` cuánto hizo y gastó cada día, y `as_preguntas` lo que no supo responder.
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS as_chats (
        lead_id   INTEGER PRIMARY KEY,
        modo      TEXT,
        baja      INTEGER NOT NULL DEFAULT 0,
        pausa     TEXT,
        avisar    TEXT,
        avisar_at TEXT,
        pendiente TEXT,
        intentos  INTEGER NOT NULL DEFAULT 0,
        borrador  TEXT,
        fallo     TEXT,
        ancla     TEXT,
        paso      INTEGER NOT NULL DEFAULT 0,
        proximo   TEXT,
        resumen   TEXT,
        FOREIGN KEY (lead_id) REFERENCES leads(id)
      )`
    ),
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS as_uso (
        dia          TEXT PRIMARY KEY,
        respuestas   INTEGER NOT NULL DEFAULT 0,
        seguimientos INTEGER NOT NULL DEFAULT 0,
        primeros     INTEGER NOT NULL DEFAULT 0,
        pruebas      INTEGER NOT NULL DEFAULT 0,
        usd          REAL NOT NULL DEFAULT 0
      )`
    ),
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS as_preguntas (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        lead_id    INTEGER,
        pregunta   TEXT NOT NULL,
        origen     TEXT NOT NULL DEFAULT 'chat',
        estado     TEXT NOT NULL DEFAULT 'pendiente',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    ),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_messages_lead ON messages(lead_id)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_events_lead   ON events(lead_id)`),
    // v1.3: con muchos eventos, buscar "el último resultado de este lead" o "lo de hoy" sin
    // estos índices recorre toda la tabla y gasta el cupo diario gratis de la base de datos.
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_events_lead_type    ON events(lead_id, type)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_events_type_created ON events(type, created_at)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_leads_status  ON leads(status)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_leads_channel ON leads(channel, external_id)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_ventas_lead   ON ventas(lead_id)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_pagos_venta   ON pagos(venta_id)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_leads_phone   ON leads(phone)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_leads_tel_fin ON leads(${FIN_TELEFONO})`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_chats_ult     ON chats(ult_at)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_chats_pend    ON chats(entrante_at) WHERE sin_responder = 1`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_chats_destino ON chats(destino)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_chats_bsuid   ON chats(bsuid) WHERE bsuid IS NOT NULL`),
    // Únicos y solo con los que tienen dato: un mensaje nunca se guarda dos veces, y saber si ya está lee
    // 3 filas y no toda la tabla.
    env.DB.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS idx_wa_wamid   ON wa_mensajes(wamid)     WHERE wamid IS NOT NULL`),
    env.DB.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS idx_wa_ycloud  ON wa_mensajes(ycloud_id) WHERE ycloud_id IS NOT NULL`),
    env.DB.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS idx_wa_externo ON wa_mensajes(externo)   WHERE externo IS NOT NULL`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_wa_msg        ON wa_mensajes(message_id)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_wa_lead       ON wa_mensajes(lead_id)`),
    // v1.5: cuántos mensajes le ha mandado el asistente a cada persona.
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_wa_asis       ON wa_mensajes(lead_id, created_at) WHERE via = 'asistente'`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_wa_ign_bsuid  ON wa_ignorados(bsuid) WHERE bsuid IS NOT NULL`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_as_pend   ON as_chats(pendiente) WHERE pendiente IS NOT NULL`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_as_prox   ON as_chats(proximo)   WHERE proximo IS NOT NULL`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_as_avisar ON as_chats(avisar_at) WHERE avisar IS NOT NULL`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_as_preg   ON as_preguntas(created_at) WHERE estado = 'pendiente'`),
    env.DB.prepare(`INSERT INTO config (key, value) VALUES ('esquema', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`).bind(ESQUEMA),
  ]);
}

// Primera vez que arranca: crea sus tablas. Si algo falla, reintenta en la próxima visita.
async function tablas(env: Env): Promise<void> {
  if (!tablasListas) tablasListas = crearTablas(env);
  try {
    await tablasListas;
  } catch (e) {
    tablasListas = null;
    throw e;
  }
}

export default {
  // El reloj de tu asistente: cada 5 minutos.
  async scheduled(_reloj: ScheduledController, env: Env, _ctx: ExecutionContext): Promise<void> {
    await tablas(env);
    await correrAsistente(env);
  },

  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    if (request.method === "OPTIONS") {
      return new Response(null, {
        headers: {
          "access-control-allow-origin": "*",
          "access-control-allow-methods": "GET,POST,OPTIONS",
          "access-control-allow-headers": "content-type,x-torre-key",
        },
      });
    }

    try {
      await tablas(env);

      if (pathname === "/" && request.method === "GET") {
        return new Response(paginaInicio(env), {
          headers: { "content-type": "text/html; charset=utf-8" },
        });
      }
      if (pathname === "/health") {
        return json({ ok: true, service: "imperio-crm", version: VERSION, time: new Date().toISOString() });
      }

      // ---- Torre de Control (el panel visual) ----
      if (pathname === "/torre" || pathname.startsWith("/torre/")) {
        return await handleTorre(request, env, ctx, pathname);
      }

      // ---- Tus mensajes de WhatsApp (los entrega YCloud) ----
      if (pathname === RUTA_WEBHOOK && request.method === "POST") {
        return await webhookYCloud(request, env, (e) => ctx.waitUntil(alEntrar(env, e).catch((err) => console.error("Asistente:", err))));
      }

      // ---- Captura de leads ----
      if (pathname === "/lead" && request.method === "POST") {
        return await handleLeadCapture(request, env, ctx);
      }
      const leadMatch = pathname.match(/^\/lead\/(\d+)$/);
      if (leadMatch && request.method === "GET") {
        if (!(await torreAuthorized(request, env))) return json({ ok: false, error: "unauthorized" }, 401);
        return await handleGetLead(Number(leadMatch[1]), env);
      }

      return json({ ok: false, error: "not_found" }, 404);
    } catch (err) {
      console.error("Worker error:", err);
      return json({ ok: false, error: "internal_error" }, 500);
    }
  },
};

// ---------- POST /lead : captura desde tu landing ----------
// Además de nombre / correo / WhatsApp / origen, acepta (todo opcional):
//   status  : a qué etapa pasa ("calificado", "agendo"...). Solo SUBE en el embudo.
//   answers : { "pregunta": "respuesta" } de tu formulario → quedan en su ficha y en tu aviso.
//   cita    : fecha de la cita en ISO (la que te da cal.com al agendar) → se muestra en TU hora.
async function handleLeadCapture(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const channel = texto(body.channel, 40) ?? "web";
  const email = texto(body.email)?.toLowerCase() ?? null;
  // El WhatsApp se guarda con indicativo (+57...) cuando se puede deducir; si no, tal cual.
  const phoneRaw = texto(body.phone, 40);
  const phone = normalizarTelefono(phoneRaw, paisTelefono(env)) ?? phoneRaw;
  const externalId = texto(body.external_id) ?? email ?? phone;
  if (!externalId) return json({ ok: false, error: "missing_identifier" }, 400);

  const previo = await env.DB.prepare("SELECT id, status FROM leads WHERE channel = ? AND external_id = ?")
    .bind(channel, externalId)
    .first<{ id: number; status: string }>();
  // ¿Ya te había escrito por WhatsApp? Es la misma persona: conserva su chat y no se duplica.
  await adoptarLeadDeWhatsApp(env, channel, externalId, phone, previo?.id ?? null);
  const lead = await upsertLead(env, {
    channel,
    externalId,
    name: texto(body.name, 120),
    source: texto(body.source),
    phone,
    email,
  });

  // Estado que manda el formulario: solo avanza (un comprador no vuelve a "nuevo").
  const pedido = texto(body.status, 20);
  if (pedido && pedido !== "baja" && ESTADOS_VALIDOS.includes(pedido)) {
    const sube = lead.status === "baja" || (RANGO[pedido] ?? 0) > (RANGO[lead.status] ?? 0);
    if (sube) {
      await env.DB.prepare("UPDATE leads SET status = ? WHERE id = ?").bind(pedido, lead.id).run();
      await registrarEvento(env, lead.id, `estado: ${pedido}`);
    }
  }

  // Respuestas del formulario: el historial completo queda como evento.
  const respuestas = limpiarRespuestas(body.answers);
  if (respuestas) await registrarEvento(env, lead.id, "respuestas", respuestas);

  // La cita: con la fecha exacta (ISO) para mostrarla en TU hora, no en la del lead.
  const cita = leerCita(body.cita);
  let citaNueva = false;
  if (cita) {
    const antes = await ultimaCita(env, lead.id);
    citaNueva = JSON.stringify(antes) !== JSON.stringify(cita);
    if (citaNueva) await registrarEvento(env, lead.id, "cita", cita);
  }

  // Avisos en segundo plano: no retrasan ni rompen la captura.
  // Agendó (o cambió la fecha) → "Agendó". Si no, y es la primera vez que llega → "Nuevo lead".
  let aviso: TipoAviso | null = null;
  if (pedido === "agendo" && (previo?.status !== "agendo" || citaNueva)) aviso = "agendo";
  else if (!previo) aviso = "nuevo";
  const torreUrl = new URL(request.url).origin + "/torre";
  if (aviso && avisoActivo(env, aviso)) {
    ctx.waitUntil(enviarAviso(env, lead.id, aviso, torreUrl).catch((e) => console.error("Aviso:", e)));
  }
  if (email) ctx.waitUntil(suscribirEnLista(env, email));
  if (!previo) ctx.waitUntil(alLlegarLead(env, lead.id).catch((e) => console.error("Asistente:", e)));

  return json({ ok: true, lead_id: lead.id });
}

// { "pregunta": "respuesta" } → textos limpios (las listas se unen con comas).
function limpiarRespuestas(v: unknown): Record<string, string> | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const out: Record<string, string> = {};
  for (const [k, val] of Object.entries(v as Record<string, unknown>).slice(0, 40)) {
    const clave = texto(k, 120);
    const valor = texto(Array.isArray(val) ? val.join(", ") : val, 1000);
    if (clave && valor) out[clave] = valor;
  }
  return Object.keys(out).length ? out : null;
}

// La fecha de la cita: ISO → exacta; cualquier otro texto → se guarda tal cual.
function leerCita(v: unknown): Cita | null {
  const s = texto(v, 120);
  if (!s) return null;
  const d = new Date(/^\d{10,13}$/.test(s) ? Number(s) : s);
  const t = d.getTime();
  if (Number.isFinite(t) && d.getUTCFullYear() >= 2020 && d.getUTCFullYear() <= 2100 && /\d{4}-\d{2}-\d{2}|^\d{10,13}$/.test(s)) {
    return { inicio: d.toISOString() };
  }
  return { texto: s };
}

// ---------- GET /lead/:id : ficha completa (requiere tu clave) ----------
async function handleGetLead(id: number, env: Env): Promise<Response> {
  const ctx = await getLeadContext(env, id);
  if (!ctx) return json({ ok: false, error: "not_found" }, 404);
  return json({ ok: true, ...ctx });
}

// ---------- GET / : página de bienvenida ----------
function paginaInicio(env: Env): string {
  const negocio = escapeHtml(env.BUSINESS_NAME || "Mi Negocio");
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Imperio CRM · ${negocio}</title>
<style>
  body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#09090a;color:#f4f2ee;font-family:system-ui,sans-serif;padding:20px;box-sizing:border-box;}
  .card{max-width:460px;text-align:center;}
  .ok{font-size:44px;margin-bottom:6px;}
  h1{font-size:22px;margin:0 0 6px;}
  p{color:#8f8d88;font-size:14.5px;line-height:1.6;margin:0 0 22px;}
  a.btn{display:inline-block;padding:13px 26px;border-radius:999px;background:linear-gradient(180deg,#f6edd6,#cdb68c 60%,#b89b64);color:#0b0b0c;font-weight:700;text-decoration:none;font-size:15px;}
  .foot{margin-top:26px;font-size:11.5px;color:#5c5a55;}
  code{background:rgba(255,255,255,0.07);padding:2px 7px;border-radius:6px;font-size:12px;color:#cdb68c;}
</style>
</head>
<body>
  <div class="card">
    <div class="ok">✅</div>
    <h1>Tu Imperio CRM está vivo</h1>
    <p>${negocio} ya tiene CRM propio. Los leads que capture tu landing con <code>POST /lead</code> aparecen en tu Torre de Control.</p>
    <a class="btn" href="/torre">Abrir la Torre de Control →</a>
    <div class="foot">Imperio CRM · hecho con IA · Nómadas Millonarios</div>
  </div>
</body>
</html>`;
}
