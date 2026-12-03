// ============================================================
//  IMPERIO CRM · Chats de WhatsApp (v1.4)
//  Cada quien conecta SU número con SU cuenta gratis de YCloud (ycloud.com), la empresa que une
//  WhatsApp con el CRM. Tu celular sigue igual: lo que respondes allá también aparece aquí.
//
//  - POST /webhook/ycloud                  : YCloud entrega aquí cada mensaje (firma obligatoria)
//  ---- desde la Torre (todas piden tu clave) ----
//  - GET  /torre/api/whatsapp              : ¿está conectado? números disponibles, contactos quitados
//  - POST /torre/api/whatsapp/conectar     : conectar un número (crea el webhook en tu YCloud)
//  - POST /torre/api/whatsapp/desconectar  : soltar el número (tus conversaciones se quedan)
//  - POST /torre/api/whatsapp/leads-nuevos : ¿guardar como lead a quien te escriba por primera vez?
//  - POST /torre/api/whatsapp/ignorados/quitar : volver a guardar a alguien que habías quitado
//  - GET  /torre/api/chats                 : lista de conversaciones (filtro, búsqueda, páginas)
//  - GET  /torre/api/chats/pulso           : ¿hay algo nuevo? (muy liviano: se pregunta cada 20 s)
//  - GET  /torre/api/chat/:lead            : el hilo, de a 60 mensajes
//  - POST /torre/api/chat/:lead/atendido   : quitarle el «sin responder»
//  - POST /torre/api/chat/:lead/personal   : es un contacto personal: sacarlo del CRM
//  - POST /torre/api/lead/:id/whatsapp     : responderle
//  - GET  /torre/api/media/:id             : foto, audio, video o documento de un mensaje
//
//  Tu llave de YCloud vive SOLO como secreto en Cloudflare:
//    printf '%s' 'TU_LLAVE' | npx wrangler secret put YCLOUD_API_KEY
//
//  Cuida el cupo gratis de la base de datos: todo se busca por índice y la lista sale de la tabla
//  `chats` (una fila por persona), nunca de recorrer todos los mensajes.
// ============================================================

import {
  json, texto, upsertLead, registrarEvento, aplicarTelefono, variantesTelefono, telefonoCanonico, normalizarTelefono, paisTelefono,
  FIN_TELEFONO, type Env,
} from "./crm";
import { apartarAsistente, entraPorAsistente, estadoEnChat, humanoRespondio, leerAsistente, MARCA_AS } from "./asistente-datos";

export const RUTA_WEBHOOK = "/webhook/ycloud";
// Lo que le pedimos a YCloud que nos avise: lo que te escriben, en qué va lo que enviaste y lo que
// respondes desde la app de tu celular.
const EVENTOS = [
  "whatsapp.inbound_message.received", "whatsapp.message.updated", "whatsapp.smb.message.echoes", "whatsapp.smb.message.created",
];
export const VENTANA_MS = 24 * 3600 * 1000; // WhatsApp deja responder texto libre hasta 24 h después de su último mensaje
export const MAX_TEXTO = 4096;
const PAGINA = 60;

// ---------- Configuración (tabla config) ----------
export interface ConfigWa {
  numero: string; waba: string; nombre: string; endpoint: string; secreto: string; desde: string;
  leadsNuevos: boolean; conectado: boolean;
}
export async function leerConfig(env: Env): Promise<ConfigWa> {
  const rs = await env.DB.prepare(
    "SELECT key, value FROM config WHERE key IN ('wa_numero','wa_waba','wa_nombre','wa_endpoint_id','wa_secreto','wa_desde','wa_leads_nuevos')"
  ).all<{ key: string; value: string }>();
  const m = new Map((rs.results ?? []).map((r) => [r.key, r.value]));
  const v = (k: string) => m.get(k) ?? "";
  return {
    numero: v("wa_numero"), waba: v("wa_waba"), nombre: v("wa_nombre"), endpoint: v("wa_endpoint_id"), secreto: v("wa_secreto"),
    desde: v("wa_desde"), leadsNuevos: v("wa_leads_nuevos") !== "no", conectado: !!(v("wa_numero") && v("wa_secreto")),
  };
}
async function guardarConfig(env: Env, valores: Record<string, string>): Promise<void> {
  await env.DB.batch(Object.entries(valores).map(([k, val]) =>
    env.DB.prepare("INSERT INTO config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(k, val)));
}
export const llaveYC = (env: Env) => (env.YCLOUD_API_KEY || "").trim();
const baseYC = (env: Env) => (env.YCLOUD_API || "https://api.ycloud.com/v2").replace(/\/+$/, "");

// ---------- Hablar con YCloud ----------
/* eslint-disable @typescript-eslint/no-explicit-any */
export interface RespuestaYC { ok: boolean; status: number; datos: any; codigo: string; mensaje: string }

export async function yc(env: Env, metodo: string, ruta: string, cuerpo?: unknown, ms = 15000): Promise<RespuestaYC> {
  try {
    const r = await fetch(baseYC(env) + ruta, {
      method: metodo,
      headers: { "X-API-Key": llaveYC(env), "content-type": "application/json", accept: "application/json" },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(ms),
    });
    const t = await r.text();
    let datos: any = null;
    try { datos = t ? JSON.parse(t) : null; } catch { /* no era JSON */ }
    if (r.ok) return { ok: true, status: r.status, datos, codigo: "", mensaje: "" };
    const e = datos?.error ?? datos ?? {};
    return { ok: false, status: r.status, datos, codigo: String(e.code ?? ""), mensaje: motivo(String(e.code ?? ""), e.whatsappApiError, e.message, r.status) };
  } catch {
    return { ok: false, status: 0, datos: null, codigo: "SIN_CONEXION", mensaje: "No pude conectar con YCloud. Intenta en un minuto." };
  }
}

// Los errores de YCloud y de WhatsApp, en palabras.
function motivo(codigo: string, meta: any, mensaje: unknown, status = 0): string {
  const m = String(meta?.code ?? codigo ?? "");
  const todo = `${codigo} ${m}`;
  if (todo.includes("131047")) return "Pasaron más de 24 horas desde su último mensaje: WhatsApp no deja escribirle desde aquí. Escríbele desde tu celular.";
  if (todo.includes("131026")) return "Ese número no puede recibir el mensaje (puede que ya no tenga WhatsApp).";
  if (todo.includes("131056")) return "Le mandaste muchos mensajes seguidos. Espera unos segundos y vuelve a intentar.";
  if (todo.includes("131051")) return "WhatsApp no acepta ese tipo de mensaje.";
  if (codigo === "BALANCE_INSUFFICIENT" || todo.includes("131042")) return "Tu cuenta de YCloud no tiene saldo para este mensaje. Recárgala en YCloud o respóndele desde tu celular, que no tiene costo.";
  if (todo.includes("131049") || todo.includes("131050")) return "WhatsApp no entregó este mensaje: la persona ya recibió muchos mensajes de empresas o pidió no recibir publicidad.";
  if (/\b1320(01|05|07|12|15|16)\b/.test(todo) || codigo === "WHATSAPP_TEMPLATE_UNAVAILABLE") return "Esa plantilla no está aprobada o cambió en WhatsApp. Revísala en la pestaña Asistente.";
  if (codigo === "RECIPIENT_UNSUBSCRIBED" || codigo === "RECIPIENT_IN_BLOCK_LIST") return "Esa persona está en tu lista de bloqueados o de bajas en YCloud.";
  if (codigo === "WHATSAPP_PHONE_NUMBER_UNAVAILABLE" || codigo === "WHATSAPP_WABA_UNAVAILABLE") return "Tu WhatsApp aparece desconectado o restringido en YCloud. Revísalo allá.";
  if (status === 401 || codigo === "UNAUTHORIZED") return "YCloud no reconoce tu llave. Revisa que el secreto YCLOUD_API_KEY esté bien copiado en Cloudflare.";
  if (status === 403 || codigo === "FORBIDDEN") return "Tu llave de YCloud no tiene permiso para esto. Usa la llave principal de tu cuenta (Developers → API key).";
  if (status === 429 || codigo === "TOO_MANY_REQUESTS") return "YCloud está recibiendo muchos envíos. Intenta en un minuto.";
  if (status >= 500) return "YCloud está fallando en este momento. Intenta en un minuto.";
  const detalle = texto(meta?.error_data?.details ?? meta?.message ?? mensaje, 240);
  return detalle ? "YCloud no lo aceptó: " + detalle : "YCloud no lo aceptó.";
}

// ---------- Números y fechas ----------
function e164(v: unknown): string | null {
  const d = String(v ?? "").replace(/\D/g, "");
  return d.length >= 7 && d.length <= 15 ? "+" + d : null;
}
function mismoNumero(a: unknown, b: unknown): boolean {
  const x = e164(a), y = e164(b);
  return !!x && !!y && variantesTelefono(x).includes(y);
}
// La hora de WhatsApp en el formato de la base ("2026-12-02 18:30:00", UTC).
function fechaSql(v: unknown): string {
  let t = typeof v === "number" ? v : Date.parse(String(v ?? ""));
  if (/^\d{10}$/.test(String(v ?? ""))) t = Number(v) * 1000;
  const ahora = Date.now();
  if (!Number.isFinite(t) || t > ahora) t = ahora;
  return new Date(t).toISOString().slice(0, 19).replace("T", " ");
}
const deSql = (s: string) => Date.parse(s.replace(" ", "T") + "Z");

// ---------- Qué dice un mensaje ----------
export interface Media { link: string; mime: string; nombre: string; pie: string; clase: string; sorda?: number } // sorda: nota de voz que no se pudo oír
export const AUDIO_SIN_OIR = "🎤 Audio";
interface Contenido {
  tipo: string;
  texto: string;
  media: Media | null;
  cuenta: boolean; // false: reacciones y mensajes que WhatsApp no deja ver. No piden respuesta ni abren las 24 h
  ref?: string; // a qué mensaje reaccionó
}

function contenidoDe(m: any, quien: "cliente" | "tu"): Contenido | null {
  const tipo = String(m?.type || "");
  const simple = (t: unknown, cuenta = true): Contenido | null => {
    const s = texto(t, 6000);
    return s ? { tipo, texto: s, media: null, cuenta } : null;
  };
  switch (tipo) {
    case "text": return simple(m.text?.body);
    case "image": case "video": case "gif": case "audio": case "voice": case "document": case "sticker": {
      const o = m[tipo] ?? {};
      const pie = texto(o.caption, 3000) ?? "";
      const nombre = texto(o.filename, 180) ?? "";
      const link = texto(o.link, 2000) ?? "";
      const clase = tipo === "voice" ? "audio" : tipo === "gif" ? "video" : tipo;
      const base: Record<string, string> = {
        image: "📷 " + (pie || "Foto"), video: "🎥 " + (pie || "Video"), audio: AUDIO_SIN_OIR, sticker: "🙂 Sticker",
        document: "📄 " + (nombre || "Documento") + (pie ? ": " + pie : ""),
      };
      const media = /^https?:\/\//i.test(link) ? { link, mime: texto(o.mime_type ?? o.mimeType, 100) ?? "", nombre, pie, clase } : null;
      return { tipo: clase, texto: base[clase], media, cuenta: true };
    }
    case "contacts": {
      const lista = (Array.isArray(m.contacts) ? m.contacts : []).slice(0, 5).map((c: any) =>
        [texto(c?.name?.formatted_name ?? c?.name?.first_name, 80), texto(c?.phones?.[0]?.phone ?? c?.phones?.[0]?.wa_id, 30)].filter(Boolean).join(" "));
      return simple("👤 Contacto: " + (lista.filter(Boolean).join(" · ") || "(sin datos)"));
    }
    case "location": {
      const l = m.location ?? {};
      const lat = Number(l.latitude), lng = Number(l.longitude);
      const donde = [texto(l.name, 120), texto(l.address, 200)].filter(Boolean).join(", ") || "Ubicación";
      return simple("📍 " + donde + (Number.isFinite(lat) && Number.isFinite(lng) ? `\nhttps://www.google.com/maps?q=${lat},${lng}` : ""));
    }
    case "interactive": {
      const i = m.interactive ?? {};
      if (i.nfm_reply) return simple("📋 Llenó un formulario de WhatsApp" + formularioWa(i.nfm_reply.response_json));
      const lista = i.list_reply?.title ? i.list_reply.title + (i.list_reply.description ? ` (${i.list_reply.description})` : "") : null;
      return simple(i.button_reply?.title ?? lista ?? i.body?.text ?? "[Mensaje con botones]");
    }
    case "button": return simple(m.button?.text ?? m.button?.payload);
    case "template": return simple(`[Plantilla: ${texto(m.template?.name, 80) ?? "sin nombre"}]`);
    case "order": {
      const n = Array.isArray(m.order?.product_items) ? m.order.product_items.length : 0;
      return simple(`🛒 Pedido por WhatsApp (${n} ${n === 1 ? "producto" : "productos"})` + (texto(m.order?.text, 500) ? ": " + texto(m.order.text, 500) : ""));
    }
    case "reaction": {
      const emoji = texto(m.reaction?.emoji, 20);
      if (!emoji) return null; // quitó la reacción
      return { tipo, texto: (quien === "cliente" ? "Reaccionó con " : "Reaccionaste con ") + emoji, media: null, cuenta: false, ref: texto(m.reaction?.message_id, 200) ?? undefined };
    }
    case "unsupported": return quien === "cliente" ? simple("Mensaje que WhatsApp no deja ver por aquí. Míralo en tu celular.", false) : null;
    case "system": case "request_welcome": return null;
    default: return quien === "cliente" && tipo ? simple(`[Mensaje de tipo ${tipo.slice(0, 40)}]`) : null;
  }
}
// Las respuestas de un formulario de WhatsApp (Flows): "\npregunta: respuesta".
function formularioWa(v: unknown): string {
  try {
    const o = typeof v === "string" ? JSON.parse(v) : v;
    if (!o || typeof o !== "object") return "";
    return Object.entries(o as Record<string, unknown>).filter(([k]) => k !== "flow_token").slice(0, 20)
      .map(([k, val]) => "\n" + k.slice(0, 80) + ": " + (texto(Array.isArray(val) ? val.join(", ") : val, 300) ?? "")).join("");
  } catch {
    return "";
  }
}

// ---------- ¿De quién es este mensaje? ----------
async function esIgnorado(env: Env, tel: string | null, bsuid: string | null): Promise<boolean> {
  const v = tel ? variantesTelefono(tel) : ["wa:" + bsuid];
  const r = await env.DB.prepare(`SELECT 1 AS si FROM wa_ignorados WHERE telefono IN (${v.map(() => "?").join(",")}) OR bsuid = ? LIMIT 1`)
    .bind(...v, bsuid).first();
  return !!r;
}

async function buscarLead(env: Env, tel: string | null, bsuid: string | null): Promise<number | null> {
  const v = tel ? variantesTelefono(tel) : [];
  const marcas = v.map(() => "?").join(",") || "NULL";
  // 1) Ya tiene chat.  2) Dejó ese número en tu formulario (o lo agregaste a mano).
  const c = await env.DB.prepare(`SELECT lead_id AS id FROM chats WHERE destino IN (${marcas}) OR bsuid = ? ORDER BY ult_at DESC LIMIT 1`)
    .bind(...v, bsuid).first<{ id: number }>();
  if (c) return c.id;
  if (!tel) return null;
  const l = await env.DB.prepare(`SELECT id FROM leads WHERE phone IN (${marcas}) ORDER BY last_seen DESC LIMIT 1`).bind(...v).first<{ id: number }>();
  return l?.id ?? null;
}

// Antes de crear una ficha nueva: ¿alguien dejó este mismo número sin indicativo ("300 123 4567") y el
// CRM no supo de qué país era? Si calza con UNO solo, es esa persona, y de paso queda corregido.
async function rescatarPorNumero(env: Env, tel: string, motivo = "te escribió por WhatsApp desde ese número"): Promise<number | null> {
  const d = tel.slice(1);
  const rs = await env.DB.prepare(`SELECT id, phone FROM leads WHERE ${FIN_TELEFONO} = ? LIMIT 50`)
    .bind(d.slice(-7)).all<{ id: number; phone: string }>();
  const iguales = (rs.results ?? []).filter((l) => {
    const x = l.phone.replace(/\D/g, "").replace(/^0+/, "");
    return !/^\+\d{11,15}$/.test(l.phone) && x.length >= 7 && d.endsWith(x);
  });
  if (iguales.length !== 1) return null;
  await aplicarTelefono(env, iguales[0].id, telefonoCanonico(tel), "automatico", motivo);
  return iguales[0].id;
}

// ---------- Guardar un mensaje (nunca dos veces el mismo) ----------
// celular: desde tu app · api: otra herramienta conectada a tu YCloud · asistente: lo escribió tu asistente (asistente.ts)
type Via = "cliente" | "crm" | "celular" | "api" | "asistente";
interface Nuevo {
  leadId: number; rol: "user" | "assistant"; via: Via; tipo: string; texto: string; media: Media | null; cuenta: boolean;
  wamid: string | null; ycloudId: string | null; externo: string | null; estado: string | null; creado: string;
  destino: string | null; bsuid: string | null;
}

// La fila del chat: el último mensaje, hasta cuándo puedes responder y si espera respuesta.
// Los mensajes pueden llegar repetidos o en desorden: por eso compara las horas.
function sentenciaChat(env: Env, n: Nuevo): D1PreparedStatement {
  const entra = n.rol === "user" && n.cuenta;
  const pendiente = entra
    ? "CASE WHEN chats.ult_rol = 'assistant' AND chats.ult_via = 'celular' AND chats.ult_at >= excluded.ult_at THEN chats.sin_responder ELSE 1 END"
    : n.rol === "assistant" && n.cuenta
      ? n.via === "crm" ? "0" : "CASE WHEN excluded.ult_at >= COALESCE(chats.entrante_at, '') THEN 0 ELSE chats.sin_responder END"
      : "chats.sin_responder";
  const destino = n.rol === "user" ? "COALESCE(excluded.destino, chats.destino)" : "COALESCE(chats.destino, excluded.destino)";
  return env.DB.prepare(
    `INSERT INTO chats (lead_id, ult_id, ult_rol, ult_via, ult_texto, ult_at, entrante_at, sin_responder, destino, bsuid)
     VALUES (?1, COALESCE((SELECT MAX(id) FROM messages WHERE lead_id = ?1), 0), ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
     ON CONFLICT(lead_id) DO UPDATE SET
       ult_id        = excluded.ult_id,
       ult_rol       = CASE WHEN excluded.ult_at >= chats.ult_at THEN excluded.ult_rol   ELSE chats.ult_rol   END,
       ult_via       = CASE WHEN excluded.ult_at >= chats.ult_at THEN excluded.ult_via   ELSE chats.ult_via   END,
       ult_texto     = CASE WHEN excluded.ult_at >= chats.ult_at THEN excluded.ult_texto ELSE chats.ult_texto END,
       ult_at        = MAX(chats.ult_at, excluded.ult_at),
       entrante_at   = CASE WHEN excluded.entrante_at IS NULL THEN chats.entrante_at
                            WHEN chats.entrante_at IS NULL OR excluded.entrante_at > chats.entrante_at THEN excluded.entrante_at
                            ELSE chats.entrante_at END,
       sin_responder = ${pendiente},
       destino       = ${destino},
       bsuid         = COALESCE(chats.bsuid, excluded.bsuid)`
  ).bind(
    n.leadId, n.rol, n.via, n.texto.replace(/\s+/g, " ").slice(0, 160), n.creado, entra ? n.creado : null, entra ? 1 : 0, n.destino, n.bsuid
  );
}

async function guardarMensaje(env: Env, n: Nuevo, conChat = true): Promise<boolean> {
  const ya = await env.DB.prepare("SELECT id FROM wa_mensajes WHERE wamid = ?1 OR ycloud_id = ?2 OR externo = ?3 LIMIT 1")
    .bind(n.wamid, n.ycloudId, n.externo).first();
  if (ya) return false;
  // Todo junto o nada; y si la misma entrega llega dos veces al tiempo, la segunda no inserta.
  const rs = await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO messages (lead_id, role, content, channel, created_at)
       SELECT ?1, ?2, ?3, 'whatsapp', ?4
       WHERE NOT EXISTS (SELECT 1 FROM wa_mensajes WHERE wamid = ?5 OR ycloud_id = ?6 OR externo = ?7)`
    ).bind(n.leadId, n.rol, n.texto, n.creado, n.wamid, n.ycloudId, n.externo),
    env.DB.prepare(
      `INSERT INTO wa_mensajes (message_id, lead_id, via, tipo, estado, media, created_at, wamid, ycloud_id, externo)
       SELECT (SELECT MAX(id) FROM messages), ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9
       WHERE NOT EXISTS (SELECT 1 FROM wa_mensajes WHERE wamid = ?7 OR ycloud_id = ?8 OR externo = ?9)`
    ).bind(n.leadId, n.via, n.tipo, n.estado, n.media ? JSON.stringify(n.media) : null, n.creado, n.wamid, n.ycloudId, n.externo),
    ...(conChat ? [sentenciaChat(env, n)] : []),
    ...(n.rol === "user" ? [env.DB.prepare("UPDATE leads SET last_seen = datetime('now') WHERE id = ?").bind(n.leadId)] : []),
  ]);
  return (rs[0].meta.changes ?? 0) > 0;
}

// ============================================================
//  EL WEBHOOK: YCloud entrega aquí cada mensaje
// ============================================================
// Lo que entró, para que tu asistente lo atienda (si está encendido).
export interface Entrada { lead: number; mensaje: number; wa: number; texto: string; tipo: string; media: Media | null; creado: string }

export async function webhookYCloud(request: Request, env: Env, entro: (e: Entrada) => void): Promise<Response> {
  const c = await leerConfig(env);
  if (!c.conectado) return json({ ok: false, error: "no_conectado" }, 404);
  const crudo = new Uint8Array(await request.arrayBuffer());
  if (crudo.length > 2_000_000) return json({ ok: false, error: "muy_grande" }, 413);
  if (!(await firmaValida(c.secreto, crudo, request.headers.get("YCloud-Signature")))) return json({ ok: false, error: "firma" }, 401);

  let ev: any;
  try { ev = JSON.parse(new TextDecoder().decode(crudo)); } catch { return json({ ok: true, ignorado: "no es JSON" }); }
  // Si algo falla aquí sale como error y YCloud lo vuelve a intentar (10 s, 30 s, 5 min…): no se pierde.
  switch (ev?.type) {
    case "whatsapp.inbound_message.received": {
      const e = await entrante(env, c, ev.whatsappInboundMessage);
      if (e) entro(e);
      break;
    }
    case "whatsapp.smb.message.echoes":
    case "whatsapp.smb.message.created": await ecoDelCelular(env, c, ev.whatsappMessage); break;
    case "whatsapp.message.updated": await estadoDeEnvio(env, c, ev.whatsappMessage); break;
  }
  return json({ ok: true });
}

// YCloud-Signature: t=<hora>,s=<HMAC-SHA256 de "hora.cuerpo" con el secreto del webhook>
async function firmaValida(secreto: string, crudo: Uint8Array, cabecera: string | null): Promise<boolean> {
  const p = new Map((cabecera ?? "").split(",").map((x) => [x.slice(0, x.indexOf("=")).trim(), x.slice(x.indexOf("=") + 1).trim()] as [string, string]));
  const t = p.get("t") ?? "", s = p.get("s") ?? "";
  if (!t || !/^[0-9a-f]{64}$/i.test(s)) return false;
  const enc = new TextEncoder();
  const antes = enc.encode(t + ".");
  const todo = new Uint8Array(antes.length + crudo.length);
  todo.set(antes); todo.set(crudo, antes.length);
  const clave = await crypto.subtle.importKey("raw", enc.encode(secreto), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  return crypto.subtle.verify("HMAC", clave, Uint8Array.from(s.match(/../g)!, (h) => parseInt(h, 16)), todo);
}

// ---- Alguien (o tú desde el celular) editó o borró un mensaje ya enviado ----
// WhatsApp deja editar hasta 15 minutos después y borrar hasta 2 días después. Se cambia el mensaje guardado.
async function cambioDeMensaje(env: Env, m: any, quien: "cliente" | "tu"): Promise<void> {
  const o = m[m.type] ?? {};
  const wamid = texto(o.original_message_id ?? o.originalMessageId ?? o.message_id, 300);
  const f = wamid ? await env.DB.prepare(
    "SELECT w.id, w.message_id, w.lead_id, w.media, m.role, m.content FROM wa_mensajes w JOIN messages m ON m.id = w.message_id WHERE w.wamid = ?"
  ).bind(wamid).first<{ id: number; message_id: number; lead_id: number; media: string | null; role: string; content: string }>() : null;
  if (!f || (f.role === "user") !== (quien === "cliente")) return; // no lo teníamos, o no es suyo
  let nuevo = quien === "cliente" ? "🚫 Borró este mensaje." : "🚫 Borraste este mensaje.";
  let media: string | null = null, tipo = "borrado";
  if (m.type === "edit") {
    const c = contenidoDe(o.message ?? {}, quien);
    if (!c) return;
    nuevo = c.texto + " (editado)";
    tipo = c.tipo;
    // Al editar el texto de una foto, WhatsApp puede no repetir el archivo: se conserva el que ya estaba.
    const md = c.media ?? (f.media ? (JSON.parse(f.media) as Media) : null);
    const pie = texto(o.message?.[o.message?.type]?.caption, 3000);
    if (md) media = JSON.stringify({ ...md, pie: pie ? pie + " (editado)" : md.pie });
  }
  const corto = (t: string) => t.replace(/\s+/g, " ").slice(0, 160);
  await env.DB.batch([
    env.DB.prepare("UPDATE messages SET content = ? WHERE id = ?").bind(nuevo, f.message_id),
    env.DB.prepare("UPDATE wa_mensajes SET tipo = ?, media = ? WHERE id = ?").bind(tipo, media, f.id),
    env.DB.prepare("UPDATE chats SET ult_texto = ? WHERE lead_id = ? AND ult_texto = ?").bind(corto(nuevo), f.lead_id, corto(f.content)),
  ]);
  if (tipo === "borrado" && quien === "cliente") await recalcularPendiente(env, f.lead_id, true);
}

// ---- Alguien te escribió ----
async function entrante(env: Env, c: ConfigWa, m: any): Promise<Entrada | null> {
  if (!m || m.groupId || (m.to && !mismoNumero(m.to, c.numero))) return null; // grupos y otros números de tu YCloud
  const tel = e164(m.from), bsuid = texto(m.fromUserId, 80); // bsuid: id de WhatsApp si la persona esconde su número
  if (!tel && !bsuid) return null;
  if (m.type === "edit" || m.type === "revoke") { await cambioDeMensaje(env, m, "cliente"); return null; }
  const cont = contenidoDe(m, "cliente");
  if (!cont || (await esIgnorado(env, tel, bsuid))) return null;

  const perfil = texto(m.customerProfile?.name, 120) ?? (texto(m.customerProfile?.username, 80) ? "@" + texto(m.customerProfile.username, 80) : null);
  let lead = await buscarLead(env, tel, bsuid);
  if (!lead && tel) lead = await rescatarPorNumero(env, tel);
  const anuncio = m.referral ? texto(m.referral.headline ?? m.referral.body ?? m.referral.source_id, 120) : null;
  if (!lead) {
    if (!cont.cuenta || !(c.leadsNuevos || (await entraPorAsistente(env, !!m.referral, cont.texto)))) return null;
    const bueno = tel ? telefonoCanonico(tel) : null;
    lead = (await upsertLead(env, {
      channel: "whatsapp", externalId: bueno ?? "wa:" + bsuid, name: perfil, phone: bueno,
      source: anuncio ? "Anuncio: " + anuncio : "WhatsApp",
    })).id;
  }
  if (cont.ref) {
    const r = await env.DB.prepare("SELECT m.content FROM wa_mensajes w JOIN messages m ON m.id = w.message_id WHERE w.wamid = ?").bind(cont.ref).first<{ content: string }>();
    if (r) cont.texto += " a «" + r.content.replace(/\s+/g, " ").slice(0, 60) + (r.content.length > 60 ? "…" : "") + "»";
  }
  const wamid = texto(m.wamid, 300), ycloudId = texto(m.id, 100), creado = fechaSql(m.sendTime ?? m.createTime);
  const nuevo = await guardarMensaje(env, {
    leadId: lead, rol: "user", via: "cliente", tipo: cont.tipo, texto: cont.texto, media: cont.media, cuenta: cont.cuenta,
    wamid, ycloudId, externo: null, estado: null, creado, destino: tel ?? bsuid, bsuid,
  });
  if (!nuevo) return null;
  if (perfil) await env.DB.prepare("UPDATE leads SET name = ? WHERE id = ? AND COALESCE(name, '') = ''").bind(perfil, lead).run();
  if (m.referral) await registrarEvento(env, lead, "anuncio_whatsapp", { titulo: anuncio, url: texto(m.referral.source_url, 300), id: texto(m.referral.source_id, 80) });
  if (!cont.cuenta) return null;
  const f = await env.DB.prepare("SELECT id, message_id FROM wa_mensajes WHERE wamid = ?1 OR ycloud_id = ?2 LIMIT 1").bind(wamid, ycloudId).first<{ id: number; message_id: number }>();
  return f ? { lead, mensaje: f.message_id, wa: f.id, texto: cont.texto, tipo: cont.tipo, media: cont.media, creado } : null;
}

// ---- Respondiste desde la app de tu celular ----
async function ecoDelCelular(env: Env, c: ConfigWa, m: any): Promise<void> {
  if (!m || m.groupId || (m.from && !mismoNumero(m.from, c.numero))) return;
  const tel = e164(m.to), bsuid = texto(m.toUserId ?? m.recipientUserId, 80);
  if (!tel && !bsuid) return;
  if (m.type === "edit" || m.type === "revoke") return cambioDeMensaje(env, m, "tu");
  const cont = contenidoDe(m, "tu");
  if (!cont || (await esIgnorado(env, tel, bsuid))) return;
  const cuando = fechaSql(m.sendTime ?? m.createTime);
  const lead = (await buscarLead(env, tel, bsuid)) ?? (cont.cuenta ? await leEscribistePrimero(env, c, tel, bsuid, cuando) : null);
  if (!lead) return; // le escribiste a alguien que no está en tu CRM: no se guarda
  const nuevo = await guardarMensaje(env, {
    leadId: lead, rol: "assistant", via: "celular", tipo: cont.tipo, texto: cont.texto, media: cont.media, cuenta: cont.cuenta,
    wamid: texto(m.wamid, 300), ycloudId: texto(m.id, 100), externo: null, estado: estadoValido(m.status) ?? "sent",
    creado: cuando, destino: tel ?? bsuid, bsuid,
  });
  // Si el aviso de «entregado» llegó antes que el mensaje, quedó como de otra herramienta: era tu celular.
  if (!nuevo) { await env.DB.prepare("UPDATE wa_mensajes SET via = 'celular' WHERE wamid = ? AND via = 'api'").bind(texto(m.wamid, 300)).run(); return; }
  // Respondiste tú: el asistente se hace a un lado. Un mensaje que sale en los 5 segundos siguientes es la
  // bienvenida automática de la app de WhatsApp, no eres tú.
  const ch = await env.DB.prepare("SELECT entrante_at FROM chats WHERE lead_id = ?").bind(lead).first<{ entrante_at: string | null }>();
  const seg = ch?.entrante_at ? (deSql(cuando) - deSql(ch.entrante_at)) / 1000 : 999;
  if (cont.cuenta && !(seg >= 0 && seg <= 5)) await humanoRespondio(env, lead);
}

// Le escribiste primero, desde tu celular, a alguien que no está en tu CRM. Si tu asistente le responde a todos,
// esa persona entra con lo que le dijiste: cuando conteste, el asistente ya sabe que la estás atendiendo tú y no se
// presenta en la mitad. Los mensajes viejos que WhatsApp entrega al conectar no crean a nadie.
async function leEscribistePrimero(env: Env, c: ConfigWa, tel: string | null, bsuid: string | null, cuando: string): Promise<number | null> {
  if (!c.leadsNuevos || Date.now() - deSql(cuando) > 15 * 60000) return null;
  const a = await leerAsistente(env);
  if (!a.encendido || a.ritmo.quien !== "todos") return null;
  const bueno = tel ? telefonoCanonico(tel) : null;
  return (tel ? await rescatarPorNumero(env, tel, "le escribiste por WhatsApp a ese número") : null)
    ?? (await upsertLead(env, { channel: "whatsapp", externalId: bueno ?? "wa:" + bsuid, phone: bueno, source: "WhatsApp (le escribiste tú)" })).id;
}

// ---- En qué va lo que enviaste: enviado, entregado, leído o falló ----
const RANGO_ENVIO: Record<string, number> = { enviando: 0, dudoso: 0, accepted: 1, sent: 2, delivered: 3, read: 4 };
const estadoValido = (v: unknown): string | null => {
  const s = String(v ?? "").toLowerCase();
  return s === "failed" || (s in RANGO_ENVIO && RANGO_ENVIO[s] > 0) ? s : null;
};
interface FilaWa { id: number; message_id: number; lead_id: number; estado: string | null; via: Via; tipo: string }

async function estadoDeEnvio(env: Env, c: ConfigWa, m: any): Promise<void> {
  const estado = estadoValido(m?.status);
  const id = texto(m?.id, 100), wamid = texto(m?.wamid, 300), externo = texto(m?.externalId, 120);
  if (!estado || (!id && !wamid)) return;
  const fila = await env.DB.prepare(
    "SELECT id, message_id, lead_id, estado, via, tipo FROM wa_mensajes WHERE ycloud_id = ?1 OR wamid = ?2 OR externo = ?3 LIMIT 1"
  ).bind(id, wamid, externo).first<FilaWa>();
  if (fila) return aplicarEstado(env, fila, estado, id, wamid, m);
  if (estado === "failed") return;

  // Lo envió otra herramienta conectada a tu YCloud (la bandeja de YCloud, una campaña): si es a uno de
  // tus leads, también queda en su chat. El aviso puede llegar sin el contenido: se le pide a YCloud.
  let d = m;
  if ((!d.to && !d.recipientUserId) || !d.type || (d.type === "text" && !d.text?.body)) {
    if (!id || !llaveYC(env)) return;
    const r = await yc(env, "GET", "/whatsapp/messages/" + encodeURIComponent(id), undefined, 4000);
    if (!r.ok) { if (r.status === 0 || r.status >= 500) throw new Error("YCloud no respondió"); return; }
    d = { ...r.datos, ...Object.fromEntries(Object.entries(m).filter(([, v]) => v != null)) };
  }
  if (d.groupId || (d.from && !mismoNumero(d.from, c.numero))) return;
  const tel = e164(d.to), bsuid = texto(d.recipientUserId ?? d.recipient, 80);
  const cont = contenidoDe(d, "tu");
  if ((!tel && !bsuid) || !cont || (await esIgnorado(env, tel, bsuid))) return;
  const lead = await buscarLead(env, tel, bsuid);
  if (!lead) return;
  const nuevo = await guardarMensaje(env, {
    leadId: lead, rol: "assistant", via: "api", tipo: cont.tipo, texto: cont.texto, media: cont.media, cuenta: cont.cuenta,
    wamid, ycloudId: id, externo: null, estado, creado: fechaSql(d.sendTime ?? d.createTime), destino: tel ?? bsuid, bsuid,
  });
  // Alguien le respondió desde otra herramienta: el asistente se hace a un lado. Una campaña (plantilla) no cuenta.
  if (nuevo && cont.cuenta && d.type !== "template") await humanoRespondio(env, lead);
}

async function aplicarEstado(env: Env, f: FilaWa, estado: string, id: string | null, wamid: string | null, m: any): Promise<void> {
  const antes = f.estado ?? "";
  const pasa = estado === "failed"
    ? antes !== "delivered" && antes !== "read" && antes !== "failed"
    : antes === "failed" ? RANGO_ENVIO[estado] >= 3 : RANGO_ENVIO[estado] > (RANGO_ENVIO[antes] ?? 0);
  const error = estado === "failed" ? motivo(String(m.errorCode ?? ""), m.whatsappApiError, m.errorMessage) : null;
  await env.DB.prepare(
    `UPDATE OR IGNORE wa_mensajes SET wamid = COALESCE(wamid, ?), ycloud_id = COALESCE(ycloud_id, ?)${pasa ? ", estado = ?, error = ?" : ""} WHERE id = ?`
  ).bind(wamid, id, ...(pasa ? [estado, error] : []), f.id).run();
  if (!pasa) return;
  if (estado === "failed") return recalcularPendiente(env, f.lead_id);
  // Se confirmó un envío que había quedado en duda: ahora sí cuenta como respondido.
  if (antes === "enviando" || antes === "dudoso" || antes === "failed") {
    const msg = await env.DB.prepare("SELECT content, created_at FROM messages WHERE id = ?").bind(f.message_id).first<{ content: string; created_at: string }>();
    if (msg) await sentenciaChat(env, {
      leadId: f.lead_id, rol: "assistant", via: f.via, tipo: f.tipo, texto: msg.content, media: null, cuenta: true, wamid, ycloudId: id, externo: null,
      estado, creado: msg.created_at, destino: null, bsuid: null,
    }).run();
  }
}

// Falló lo último que enviaste: si lo anterior que sí salió era de la persona, vuelve a «sin responder».
// soloBajar: la persona borró su mensaje; puede dejar de esperar respuesta, pero nunca empezar a esperarla.
async function recalcularPendiente(env: Env, leadId: number, soloBajar = false): Promise<void> {
  const r = await env.DB.prepare(
    `SELECT m.role FROM messages m LEFT JOIN wa_mensajes w ON w.message_id = m.id
     WHERE m.lead_id = ? AND m.channel = 'whatsapp' AND COALESCE(w.estado, '') <> 'failed'
       AND COALESCE(w.tipo, '') NOT IN ('reaction','unsupported','borrado')
     ORDER BY m.created_at DESC, m.id DESC LIMIT 1`
  ).bind(leadId).first<{ role: string }>();
  const espera = r?.role === "user" ? 1 : 0;
  if (espera && soloBajar) return;
  await env.DB.prepare("UPDATE chats SET sin_responder = ? WHERE lead_id = ?").bind(espera, leadId).run();
}

// ============================================================
//  LA TORRE: conectar, ver y responder
// ============================================================
// Devuelve null si la ruta no es de WhatsApp (la sigue mirando torre.ts). Ya viene con la clave revisada.
export async function rutasWhatsApp(request: Request, env: Env, url: URL): Promise<Response | null> {
  const p = url.pathname;
  const get = request.method === "GET", post = request.method === "POST";
  if (p === "/torre/api/whatsapp" && get) return estadoConexion(env);
  if (p === "/torre/api/whatsapp/conectar" && post) return conectar(await cuerpo(request), env, url);
  if (p === "/torre/api/whatsapp/desconectar" && post) return desconectar(env);
  if (p === "/torre/api/whatsapp/leads-nuevos" && post) {
    const activo = (await cuerpo(request)).activo === true;
    await guardarConfig(env, { wa_leads_nuevos: activo ? "si" : "no" });
    return json({ ok: true, mensaje: activo ? "Listo: quien te escriba por primera vez entra a tu CRM como lead nuevo." : "Listo: solo se guardan los chats de quienes ya están en tu CRM." });
  }
  if (p === "/torre/api/whatsapp/ignorados/quitar" && post) {
    const tel = texto((await cuerpo(request)).telefono, 100);
    if (!tel) return json({ ok: false, mensaje: "Falta el número." }, 400);
    await env.DB.prepare("DELETE FROM wa_ignorados WHERE telefono = ?").bind(tel).run();
    return json({ ok: true, mensaje: "Listo: cuando te vuelva a escribir, aparece en tus chats." });
  }
  if (p === "/torre/api/chats" && get) return listaChats(env, url);
  if (p === "/torre/api/chats/pulso" && get) return pulso(env, Number(url.searchParams.get("lead")) || 0);
  let m = p.match(/^\/torre\/api\/chat\/(\d+)$/);
  if (m && get) return hilo(env, Number(m[1]), Number(url.searchParams.get("antes")) || 0);
  m = p.match(/^\/torre\/api\/chat\/(\d+)\/atendido$/);
  if (m && post) {
    await env.DB.batch([
      env.DB.prepare("UPDATE chats SET sin_responder = 0 WHERE lead_id = ?").bind(Number(m[1])),
      env.DB.prepare("UPDATE as_chats SET avisar = NULL, avisar_at = NULL, pendiente = NULL, fallo = NULL WHERE lead_id = ?").bind(Number(m[1])),
    ]);
    return json({ ok: true, mensaje: "Marcado como atendido." });
  }
  m = p.match(/^\/torre\/api\/chat\/(\d+)\/personal$/);
  if (m && post) return quitarPersonal(env, Number(m[1]));
  m = p.match(/^\/torre\/api\/lead\/(\d+)\/whatsapp$/);
  if (m && post) return enviarTexto(env, Number(m[1]), await cuerpo(request));
  m = p.match(/^\/torre\/api\/media\/(\d+)$/);
  if (m && get) return archivo(env, Number(m[1]));
  return null;
}
async function cuerpo(request: Request): Promise<Record<string, unknown>> {
  return (await request.json().catch(() => ({}))) as Record<string, unknown>;
}

// ---------- Conexión ----------
interface NumeroYC { numero: string; nombre: string; waba: string; estado: string }
async function numerosYC(env: Env): Promise<{ lista: NumeroYC[]; error: string }> {
  const r = await yc(env, "GET", "/whatsapp/phoneNumbers?page=1&limit=100");
  if (!r.ok) return { lista: [], error: r.mensaje };
  const lista = (Array.isArray(r.datos?.items) ? r.datos.items : []).map((n: any) => ({
    numero: e164(n.phoneNumber ?? n.displayPhoneNumber) ?? "", nombre: texto(n.verifiedName ?? n.ycloudName, 120) ?? "",
    waba: texto(n.wabaId, 60) ?? "", estado: texto(n.status, 40) ?? "",
  })).filter((n: NumeroYC) => n.numero);
  return { lista, error: "" };
}

async function estadoConexion(env: Env): Promise<Response> {
  const c = await leerConfig(env);
  const llave = !!llaveYC(env);
  const ign = await env.DB.prepare("SELECT telefono, nombre FROM wa_ignorados ORDER BY created_at DESC LIMIT 200").all();
  const out: Record<string, unknown> = {
    ok: true, llave, conectado: c.conectado, numero: c.numero, nombre: c.nombre, desde: c.desde, leads_nuevos: c.leadsNuevos, ignorados: ign.results ?? [],
  };
  if (llave && !c.conectado) {
    const n = await numerosYC(env);
    out.numeros = n.lista.map((x) => ({ numero: x.numero, nombre: x.nombre, estado: x.estado }));
    out.error = n.error;
  } else if (llave) {
    // ¿El aviso sigue vivo en YCloud? (lo apagan solos si falla muchas veces)
    const w = await yc(env, "GET", "/webhookEndpoints/" + encodeURIComponent(c.endpoint), undefined, 8000);
    out.aviso = w.ok ? String(w.datos?.status || "active") : w.status === 404 ? "borrado" : "";
    if (!w.ok && w.status !== 404) out.error = w.mensaje;
  }
  return json(out);
}

async function conectar(body: Record<string, unknown>, env: Env, url: URL): Promise<Response> {
  if (!llaveYC(env)) return json({ ok: false, mensaje: "Falta guardar tu llave de YCloud en Cloudflare (el secreto YCLOUD_API_KEY)." }, 400);
  if (!env.YCLOUD_API && (url.protocol !== "https:" || /^(localhost|127\.|\[)/.test(url.hostname))) {
    return json({ ok: false, mensaje: "Conéctalo desde la dirección pública de tu CRM (la que termina en workers.dev): a tu computador WhatsApp no le puede entregar mensajes." }, 400);
  }
  const n = await numerosYC(env);
  if (n.error) return json({ ok: false, mensaje: n.error }, 400);
  const elegido = n.lista.find((x) => mismoNumero(x.numero, body.numero));
  if (!elegido) return json({ ok: false, mensaje: "Ese número no está en tu cuenta de YCloud." }, 400);

  // El webhook es la dirección a donde YCloud entrega tus mensajes. Si ya existe con esta dirección, se reusa.
  const destino = url.origin + RUTA_WEBHOOK;
  const lista = await yc(env, "GET", "/webhookEndpoints?page=1&limit=100");
  if (!lista.ok) return json({ ok: false, mensaje: lista.mensaje }, 400);
  const previo = (Array.isArray(lista.datos?.items) ? lista.datos.items : []).find((x: any) => x?.url === destino);
  let hecho: any = null, error = "";
  // Si tu cuenta no tiene alguno de los avisos del celular, se conecta con los demás.
  for (const eventos of [EVENTOS, EVENTOS.slice(0, 3), EVENTOS.slice(0, 2)]) {
    const r = previo
      ? await yc(env, "PATCH", "/webhookEndpoints/" + encodeURIComponent(previo.id), { url: destino, enabledEvents: eventos, status: "active" })
      : await yc(env, "POST", "/webhookEndpoints", { url: destino, enabledEvents: eventos, description: "Imperio CRM · Chats" });
    if (r.ok && r.datos?.id) { hecho = r.datos; break; }
    error = r.mensaje;
    if (r.status !== 400 && r.status !== 422) break;
  }
  if (!hecho) return json({ ok: false, mensaje: error || "YCloud no dejó crear la conexión." }, 400);
  let secreto = previo ? "" : String(hecho.secret || "");
  if (!secreto) {
    const r = await yc(env, "POST", "/webhookEndpoints/" + encodeURIComponent(hecho.id) + "/rotateSecret");
    secreto = r.ok ? String(r.datos?.secret || "") : "";
    if (!secreto) return json({ ok: false, mensaje: r.mensaje || "YCloud no entregó el secreto de la conexión. Intenta otra vez." }, 400);
  }
  const anterior = (await leerConfig(env)).endpoint;
  await guardarConfig(env, {
    wa_numero: elegido.numero, wa_waba: elegido.waba, wa_nombre: elegido.nombre, wa_endpoint_id: String(hecho.id), wa_secreto: secreto,
    wa_desde: new Date().toISOString(), ...(typeof body.leads_nuevos === "boolean" ? { wa_leads_nuevos: body.leads_nuevos ? "si" : "no" } : {}),
  });
  // Si antes estaba conectado con otra dirección (por ejemplo, ahora usas tu dominio), la de antes ya no sirve.
  if (anterior && anterior !== String(hecho.id)) await yc(env, "DELETE", "/webhookEndpoints/" + encodeURIComponent(anterior), undefined, 8000);
  return json({ ok: true, numero: elegido.numero, mensaje: "WhatsApp conectado: " + elegido.numero + ". Lo que te escriban desde ahora aparece aquí." });
}

async function desconectar(env: Env): Promise<Response> {
  const c = await leerConfig(env);
  let nota = "";
  if (c.endpoint && llaveYC(env)) {
    const r = await yc(env, "DELETE", "/webhookEndpoints/" + encodeURIComponent(c.endpoint));
    if (!r.ok && r.status !== 404) nota = " No pude borrar la conexión en YCloud: bórrala allá en Developers → Webhooks.";
  }
  await env.DB.prepare("DELETE FROM config WHERE key IN ('wa_numero','wa_waba','wa_nombre','wa_endpoint_id','wa_secreto','wa_desde')").run();
  return json({ ok: true, mensaje: "WhatsApp desconectado. Tus conversaciones siguen guardadas." + nota });
}

// ---------- Lista, hilo y pulso ----------
// Los que esperan que hagas algo: te escribieron y nadie ha respondido, o tu asistente te necesita.
const CUENTA_PENDIENTES = "SELECT COUNT(*) AS n FROM (SELECT lead_id FROM chats WHERE sin_responder = 1 UNION SELECT lead_id FROM as_chats WHERE avisar IS NOT NULL)";
async function listaChats(env: Env, url: URL): Promise<Response> {
  const c = await leerConfig(env);
  const filtro = url.searchParams.get("filtro") || "todos";
  const q = (url.searchParams.get("q") || "").trim().slice(0, 80);
  const pagina = Math.max(1, Math.floor(Number(url.searchParams.get("pagina")) || 1));
  const where: string[] = [];
  const binds: unknown[] = [];
  if (filtro === "sin_responder") where.push("(c.sin_responder = 1 OR a.avisar IS NOT NULL)");
  if (filtro === "seguimiento") where.push("l.status = 'seguimiento'");
  if (q) {
    const like = `%${q}%`;
    const digitos = q.replace(/\D/g, "");
    where.push("(l.name LIKE ? OR l.email LIKE ? OR l.phone LIKE ?)");
    binds.push(like, like, digitos.length >= 4 ? `%${digitos}%` : like);
  }
  const rs = await env.DB.batch([
    env.DB.prepare(
      `SELECT c.lead_id AS id, l.name, l.phone, l.status, c.ult_id, c.ult_rol, c.ult_via, c.ult_texto, c.ult_at, c.sin_responder, a.avisar IS NOT NULL AS avisar
       FROM chats c JOIN leads l ON l.id = c.lead_id LEFT JOIN as_chats a ON a.lead_id = c.lead_id ${where.length ? "WHERE " + where.join(" AND ") : ""}
       ORDER BY c.ult_at DESC LIMIT ${PAGINA + 1} OFFSET ${(pagina - 1) * PAGINA}`
    ).bind(...binds),
    env.DB.prepare(CUENTA_PENDIENTES),
    env.DB.prepare("SELECT 1 AS si FROM chats LIMIT 1"),
    env.DB.prepare("SELECT json_extract(value, '$.perfil.nombre') AS n FROM config WHERE key = 'asistente'"),
  ]);
  const filas = (rs[0].results ?? []) as unknown[];
  return json({
    ok: true, llave: !!llaveYC(env), conectado: c.conectado, numero: c.numero, hay_chats: !!rs[2].results?.length,
    asistente: ((rs[3].results?.[0] ?? {}) as { n?: string }).n || "",
    conversaciones: filas.slice(0, PAGINA), hay_mas: filas.length > PAGINA,
    sin_responder: ((rs[1].results?.[0] ?? {}) as { n?: number }).n ?? 0,
  });
}

interface FilaHilo {
  id: number; role: string; content: string; channel: string | null; created_at: string;
  wid: number | null; via: string | null; tipo: string | null; estado: string | null; error: string | null; media: string | null;
}
async function hilo(env: Env, leadId: number, antes: number): Promise<Response> {
  const lead = await env.DB.prepare("SELECT id, name, phone, email, status, channel, source FROM leads WHERE id = ?").bind(leadId)
    .first<{ id: number; name: string | null; phone: string | null; status: string; channel: string }>();
  if (!lead) return json({ ok: false, error: "not_found" }, 404);
  const asistente = await estadoEnChat(env, lead);
  const rs = await env.DB.batch([
    env.DB.prepare(
      `SELECT m.id, m.role, m.content, m.channel, m.created_at, w.id AS wid, w.via, w.tipo, w.estado, w.error, w.media
       FROM messages m LEFT JOIN wa_mensajes w ON w.message_id = m.id
       WHERE m.lead_id = ?1${antes ? " AND m.id < ?2" : ""} ORDER BY m.id DESC LIMIT ${PAGINA + 1}`
    ).bind(...(antes ? [leadId, antes] : [leadId])),
    env.DB.prepare("SELECT ult_id, entrante_at, sin_responder, destino FROM chats WHERE lead_id = ?").bind(leadId),
    env.DB.prepare("SELECT value FROM config WHERE key = 'wa_numero'"),
    env.DB.prepare(MARCA_AS).bind(leadId),
  ]);
  const filas = (rs[0].results ?? []) as unknown as FilaHilo[];
  const chat = (rs[1].results?.[0] ?? null) as { ult_id: number; entrante_at: string | null; sin_responder: number; destino: string | null } | null;
  const hasta = chat?.entrante_at ? deSql(chat.entrante_at) + VENTANA_MS : 0;
  const mensajes = filas.slice(0, PAGINA).reverse().map((f) => {
    let md: Media | null = null;
    try { md = f.media ? (JSON.parse(f.media) as Media) : null; } catch { /* sin archivo */ }
    return {
      id: f.id, rol: f.role, texto: f.content, at: f.created_at, canal: f.channel, via: f.via, tipo: f.tipo, estado: f.estado, error: f.error,
      media: md && f.wid ? { id: f.wid, clase: md.clase, mime: md.mime, nombre: md.nombre, pie: md.pie } : null,
    };
  });
  const whatsapp = normalizarTelefono(lead.phone, paisTelefono(env)) ?? (chat?.destino?.startsWith("+") ? chat.destino : null);
  return json({
    ok: true, lead, whatsapp, mensajes, asistente, marca_as: ((rs[3].results?.[0] ?? {}) as { m?: string }).m ?? "", hay_mas: filas.length > PAGINA, ult_id: chat?.ult_id ?? 0, sin_responder: chat?.sin_responder === 1,
    conectado: !!rs[2].results?.length, escribio: !!chat?.entrante_at, ventana_hasta: hasta > Date.now() ? new Date(hasta).toISOString() : null,
  });
}

// Lo que la página pregunta cada pocos segundos: lee unas pocas filas, no la conversación.
async function pulso(env: Env, leadId: number): Promise<Response> {
  const rs = await env.DB.batch([
    env.DB.prepare(CUENTA_PENDIENTES),
    env.DB.prepare("SELECT lead_id, ult_id, ult_at FROM chats ORDER BY ult_at DESC LIMIT 1"),
    env.DB.prepare("SELECT 1 AS si FROM config WHERE key = 'wa_secreto'"),
    ...(leadId ? [
      env.DB.prepare("SELECT ult_id, sin_responder FROM chats WHERE lead_id = ?").bind(leadId),
      env.DB.prepare("SELECT message_id AS id, estado, error FROM wa_mensajes WHERE lead_id = ? AND via <> 'cliente' ORDER BY wa_mensajes.id DESC LIMIT 12").bind(leadId),
      env.DB.prepare(MARCA_AS).bind(leadId),
    ] : []),
  ]);
  const u = (rs[1].results?.[0] ?? null) as { lead_id: number; ult_id: number; ult_at: string } | null;
  const c = (leadId ? rs[3].results?.[0] ?? null : null) as { ult_id: number; sin_responder: number } | null;
  return json({
    ok: true, sin_responder: ((rs[0].results?.[0] ?? {}) as { n?: number }).n ?? 0,
    conectado: !!rs[2].results?.length,
    marca: u ? `${u.lead_id}-${u.ult_id}-${u.ult_at}` : "",
    chat: c ? { ult_id: c.ult_id, sin_responder: c.sin_responder === 1, estados: rs[4].results ?? [], marca_as: ((rs[5].results?.[0] ?? {}) as { m?: string }).m ?? "" } : null,
  });
}

// ---------- Responder ----------
export interface Envio {
  leadId: number; texto: string; via: "crm" | "asistente";
  externo: string; // marca única: con la misma marca nunca sale dos veces
  plantilla?: { nombre: string; idioma: string; parametros: string[] };
  ms?: number;
}
export interface Enviado { ok: boolean; id: number; mensaje: string; repetido?: boolean; dudoso?: boolean; estado?: string | null }

// Primero queda guardado con una marca única; después sale. Así un doble toque o un corte de internet
// nunca lo manda dos veces.
export async function enviarMensaje(env: Env, c: ConfigWa, e: Envio): Promise<Enviado> {
  const no = (mensaje: string): Enviado => ({ ok: false, id: 0, mensaje });
  if (!c.conectado || !llaveYC(env)) return no("Primero conecta tu WhatsApp (botón «Conexión»).");
  const x = await env.DB.prepare("SELECT l.phone, c.destino, c.bsuid, c.entrante_at FROM leads l LEFT JOIN chats c ON c.lead_id = l.id WHERE l.id = ?").bind(e.leadId)
    .first<{ phone: string | null; destino: string | null; bsuid: string | null; entrante_at: string | null }>();
  const abierta = !!x?.entrante_at && deSql(x.entrante_at) + VENTANA_MS > Date.now();
  const destino = x?.destino ?? (e.plantilla ? normalizarTelefono(x?.phone, paisTelefono(env)) : null);
  if (!e.plantilla && (!x?.destino || !abierta)) return no(motivo("131047", null, ""));
  if (!destino) return no("Esta persona no tiene un WhatsApp válido.");

  const n: Nuevo = {
    leadId: e.leadId, rol: "assistant", via: e.via, tipo: e.plantilla ? "template" : "text", texto: e.texto, media: null, cuenta: true, wamid: null, ycloudId: null,
    externo: e.externo, estado: "enviando", creado: fechaSql(Date.now()), destino, bsuid: x?.bsuid ?? null,
  };
  const nuevo = await guardarMensaje(env, n, false);
  const fila = await env.DB.prepare("SELECT id, message_id, estado FROM wa_mensajes WHERE externo = ?").bind(e.externo).first<{ id: number; message_id: number; estado: string | null }>();
  if (!nuevo) return { ok: true, repetido: true, id: fila?.message_id ?? 0, estado: fila?.estado, mensaje: "" };
  const r = await yc(env, "POST", "/whatsapp/messages/sendDirectly", {
    from: c.numero, ...(destino.startsWith("+") ? { to: destino } : { recipient: destino }), externalId: e.externo,
    ...(e.plantilla
      ? {
          type: "template",
          template: {
            name: e.plantilla.nombre, language: { code: e.plantilla.idioma, policy: "deterministic" },
            ...(e.plantilla.parametros.length ? { components: [{ type: "body", parameters: e.plantilla.parametros.map((t) => ({ type: "text", text: t })) }] } : {}),
          },
        }
      : { type: "text", text: { body: e.texto, preview_url: true } }),
  }, e.ms);
  if (r.ok) {
    await env.DB.batch([
      env.DB.prepare(
        `UPDATE OR IGNORE wa_mensajes SET estado = CASE WHEN estado IN ('enviando','dudoso') THEN 'accepted' ELSE estado END,
           wamid = COALESCE(wamid, ?), ycloud_id = COALESCE(ycloud_id, ?) WHERE externo = ?`
      ).bind(texto(r.datos?.wamid, 300), texto(r.datos?.id, 100), e.externo),
      sentenciaChat(env, n),
    ]);
    return { ok: true, id: fila?.message_id ?? 0, mensaje: "" };
  }
  if (r.status === 0 || r.status >= 500) {
    // No se sabe si alcanzó a salir: se deja marcado y YCloud lo confirma después si salió.
    await env.DB.prepare("UPDATE wa_mensajes SET estado = 'dudoso', error = ? WHERE externo = ? AND estado = 'enviando'")
      .bind("No supe si alcanzó a salir. Revisa en tu celular antes de repetirlo.", e.externo).run();
    return { ok: true, dudoso: true, id: fila?.message_id ?? 0, mensaje: "YCloud no respondió a tiempo: revisa en tu celular si salió antes de repetirlo." };
  }
  // Rechazado con motivo claro: no queda en la conversación.
  if (fila) {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM wa_mensajes WHERE id = ?").bind(fila.id),
      env.DB.prepare("DELETE FROM messages WHERE id = ?").bind(fila.message_id),
    ]);
  }
  return no(r.mensaje);
}

// Respondes tú desde el CRM.
async function enviarTexto(env: Env, leadId: number, body: Record<string, unknown>): Promise<Response> {
  const t = texto(body.texto, 20000);
  if (!t) return json({ ok: false, mensaje: "Escribe el mensaje." }, 400);
  if (t.length > MAX_TEXTO) return json({ ok: false, mensaje: "Es muy largo para WhatsApp: máximo " + MAX_TEXTO + " letras." }, 400);
  const marca = /^[A-Za-z0-9-]{8,40}$/.test(String(body.envio ?? "")) ? String(body.envio) : crypto.randomUUID();
  await apartarAsistente(env, leadId);
  const r = await enviarMensaje(env, await leerConfig(env), { leadId, texto: t, via: "crm", externo: `crm-${leadId}-${marca}` });
  if (!r.ok) return json({ ok: false, mensaje: r.mensaje }, 400);
  if (r.repetido) return json({ ok: true, repetido: true });
  await humanoRespondio(env, leadId);
  return json({ ok: true, id: r.id, ...(r.mensaje ? { mensaje: r.mensaje } : {}) });
}

// ---------- «Es personal»: sacar a un contacto del CRM ----------
// Solo quien llegó por WhatsApp y no tiene ventas. Se borra del CRM (no de tu WhatsApp) y sus próximos
// mensajes ya no entran, hasta que toques «Volver a guardar».
async function quitarPersonal(env: Env, leadId: number): Promise<Response> {
  const l = await env.DB.prepare(
    `SELECT l.name, l.phone, l.channel, c.destino, c.bsuid, (SELECT COUNT(*) FROM ventas v WHERE v.lead_id = l.id) AS ventas
     FROM leads l LEFT JOIN chats c ON c.lead_id = l.id WHERE l.id = ?`
  ).bind(leadId).first<{ name: string | null; phone: string | null; channel: string; destino: string | null; bsuid: string | null; ventas: number }>();
  if (!l) return json({ ok: false, mensaje: "Ya no está en tu CRM." }, 404);
  if (l.channel !== "whatsapp") return json({ ok: false, mensaje: "Esta persona dejó sus datos en tu página o la agregaste tú. Si no quieres verla en tus pendientes, muévela a «Baja»." }, 400);
  if (l.ventas) return json({ ok: false, mensaje: "Tiene ventas registradas: no se puede quitar." }, 400);
  const tel = e164(l.destino?.startsWith("+") ? l.destino : l.phone);
  const clave = tel ? telefonoCanonico(tel) : l.bsuid ? "wa:" + l.bsuid : null;
  if (!clave) return json({ ok: false, mensaje: "No encontré su número." }, 400);
  await env.DB.batch([
    env.DB.prepare("INSERT OR REPLACE INTO wa_ignorados (telefono, bsuid, nombre) VALUES (?, ?, ?)").bind(clave, l.bsuid, l.name),
    ...["wa_mensajes", "as_chats", "as_preguntas", "chats", "messages", "events"].map((t) => env.DB.prepare(`DELETE FROM ${t} WHERE lead_id = ?`).bind(leadId)),
    env.DB.prepare("DELETE FROM leads WHERE id = ?").bind(leadId),
  ]);
  return json({ ok: true, mensaje: (l.name || clave) + " salió de tu CRM. En tu WhatsApp sigue igual." });
}

// ---------- Fotos, audios, videos y documentos ----------
// YCloud los guarda unos días y pide tu llave para abrirlos: el CRM los trae por ti, sin mostrar la llave.
const SE_VEN = new Set([
  "image/jpeg", "image/png", "image/webp", "image/gif", "video/mp4", "video/3gpp", "video/webm",
  "audio/ogg", "audio/opus", "audio/mpeg", "audio/mp4", "audio/aac", "audio/amr", "audio/webm", "audio/wav",
]);
// Trae el archivo de YCloud. Tu llave solo viaja a YCloud, nunca a otra dirección.
export async function traerMedia(env: Env, md: Media | null): Promise<Response | null> {
  let u: URL | null = null;
  try { u = md ? new URL(md.link) : null; } catch { /* link dañado */ }
  if (!u || u.origin !== new URL(baseYC(env)).origin) return null;
  const r = await fetch(u.toString(), { headers: { "X-API-Key": llaveYC(env) }, redirect: "manual", signal: AbortSignal.timeout(20000) });
  const a = r.headers.get("location");
  return r.status >= 300 && r.status < 400 && a ? fetch(new URL(a, u).toString(), { signal: AbortSignal.timeout(20000) }) : r;
}

async function archivo(env: Env, id: number): Promise<Response> {
  const w = await env.DB.prepare("SELECT media FROM wa_mensajes WHERE id = ?").bind(id).first<{ media: string | null }>();
  let md: Media | null = null, r: Response | null;
  try { md = JSON.parse(w?.media || "null") as Media; } catch { /* sin archivo */ }
  try {
    r = await traerMedia(env, md);
  } catch {
    return json({ ok: false, mensaje: "No pude traerlo de YCloud. Intenta en un minuto." }, 502);
  }
  if (!md || !r) return json({ ok: false, mensaje: "Este mensaje no tiene archivo." }, 404);
  if (!r.ok || !r.body) {
    // Llave mala o YCloud caído: se puede reintentar. Lo demás (vencido o borrado) ya no vuelve.
    if (r.status === 401 || r.status === 429 || r.status >= 500) return json({ ok: false, mensaje: motivo("", null, "", r.status) }, 502);
    return json({ ok: false, mensaje: "YCloud ya no lo tiene (los guarda pocos días). Míralo en tu celular." }, 404);
  }
  const mime = (md.mime || r.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  const seVe = SE_VEN.has(mime) && md.clase !== "document";
  const nombre = (md.nombre || "archivo").replace(/[^\p{L}\p{N} ._-]/gu, "_").slice(0, 120);
  return new Response(r.body, {
    headers: {
      "content-type": seVe ? mime : "application/octet-stream",
      "content-disposition": (seVe ? "inline" : "attachment") + "; filename*=UTF-8''" + encodeURIComponent(nombre),
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
      "cache-control": "private, max-age=3600",
    },
  });
}
