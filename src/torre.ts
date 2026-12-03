// ============================================================
//  IMPERIO CRM · Torre de Control (el panel visual)
//  - GET  /torre                      : la página (setup + login + panel)
//  - GET  /torre/api/estado           : ¿ya se creó la clave? (público)
//  - POST /torre/api/setup            : crea la clave (solo la primera vez)
//  - GET  /torre/api/stats            : métricas y series para los gráficos
//  - GET  /torre/api/leads            : lista con filtros, búsqueda y paginación
//  - GET  /torre/api/lead/:id         : ficha completa (datos + conversación + eventos)
//  - POST /torre/api/lead/:id/estado  : cambiar la temperatura del lead
//  - POST /torre/api/lead/:id/notas   : guardar tus notas del lead
//  - POST /torre/api/lead/:id/resultado : resultado de la llamada (compró / seguimiento / no calificado / no asistió) + nota
//  - POST /torre/api/lead/:id/nota    : agregar texto a la nota de ese resultado (sin reiniciar nada)
//  - POST /torre/api/lead/nuevo       : agregar un lead a mano
//  - POST /torre/api/lead/:id/aviso   : mandarte a tu correo la ficha del lead (prueba tus avisos)
//  ---- v1.3 ----
//  - GET  /torre/api/hoy              : lo que tienes que hacer hoy (citas, seguimientos, lo que se cae, teléfonos)
//  - GET  /torre/api/tablero          : el embudo en columnas (curiosos → calificados → agendó → seguimiento → compró → fuera)
//  - POST /torre/api/lead/:id/telefono  : guardar el WhatsApp corregido (eliges el país o lo escribes)
//  - POST /torre/api/lead/:id/venta   : registrar una venta (total, comisiones, cuotas, primer pago)
//  - POST /torre/api/venta/:id/pago   : registrar el pago de una cuota
//  - POST /torre/api/venta/:id/borrar y /torre/api/pago/:id/borrar : corregir errores
//  ---- v1.4 ----
//  - Chats de WhatsApp: las rutas están en whatsapp.ts y la pestaña en chats-ui.ts
//  ---- v1.5 ----
//  - Tu asistente: las rutas están en asistente-rutas.ts y la pestaña en asistente-ui.ts
//
//  Auth: cabecera x-torre-key. La clave se crea en la PRIMERA visita a /torre
//  (se guarda con hash en la tabla config; nunca en texto plano) o, si
//  prefieres, por secreto: printf '%s' 'CLAVE' | npx wrangler secret put TORRE_KEY
// ============================================================

import {
  json, texto, escapeHtml, upsertLead, adoptarLeadDeWhatsApp, getLeadContext, normalizarTelefono, diagnosticarTelefono, aplicarTelefono, corregirTelefonos,
  paisTelefono, zonaHoraria, moneda, primerNombre, linkWhatsApp, fechaLegible,
  ultimasRespuestas, ultimaCita, citaLegible, colorValido, canal, haciaBlanco, haciaNegro, ESTADOS_VALIDOS, ESTADOS_DE_LLAMADA,
  type Cita, type Env,
} from "./crm";
import { enviarAviso, avisosConfigurados } from "./avisos";
import { rutasWhatsApp } from "./whatsapp";
import { CHATS_CSS, CHATS_CSS_MOVIL, CHATS_HTML, CHATS_JS } from "./chats-ui";
import { rutasAsistente } from "./asistente-rutas";
import { pendientesAsistente } from "./asistente";
import { ASIS_CSS, ASIS_CSS_MOVIL, ASIS_HTML, ASIS_JS } from "./asistente-ui";

// ---------- Plan de seguimiento después de la llamada: 6 toques en 14 días ----------
// Cada toque tiene un propósito. Lo usan la ficha, el tablero y la pestaña «Hoy».
// Cámbialo a tu gusto (día y propósito) y despliega.
// (Con el agente de seguimiento del arsenal de Imperio estos mensajes salen solos; aquí los mandas tú.)
const PLAN = [
  { dia: 0, t: "Resumen y canal abierto", d: "Recuérdale lo que quedó acordado o pendiente y dile que por aquí le resuelves cualquier duda." },
  { dia: 2, t: "La objeción de frente", d: "Responde su objeción principal con un argumento concreto y un caso parecido al suyo (con video si tienes)." },
  { dia: 4, t: "Lo que le gustó", d: "Vuelve a lo que vio y le gustó, y aterrízalo: qué tendría funcionando en 30 días." },
  { dia: 7, t: "Su propia urgencia", d: "Usa la fecha o el dolor que mencionó. Pregunta de decisión: ¿ahora o después?" },
  { dia: 10, t: "Otra prueba", d: "Otro caso de éxito distinto. Pregúntale qué le falta para decidir." },
  { dia: 14, t: "Cierre de ciclo", d: "Sin presión: si no es el momento, está bien; si sigue en pie, qué falta para destrabarlo." },
];

// ---------- Fechas en la zona horaria del negocio ----------
const diaLocal = (d: Date, tz: string) => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(d); // "2026-11-18"
const diasEntre = (desde: Date, hasta: Date, tz: string) =>
  Math.round((Date.parse(diaLocal(hasta, tz)) - Date.parse(diaLocal(desde, tz))) / 86400000);
const deSqlite = (s: string) => new Date(String(s).replace(" ", "T") + "Z"); // created_at de SQLite (UTC)
const horaLocal = (iso: string, tz: string) =>
  new Intl.DateTimeFormat("es", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: tz }).format(new Date(iso));
const fechaCorta = (d: Date, tz: string) =>
  new Intl.DateTimeFormat("es", { weekday: "short", day: "numeric", month: "short", timeZone: tz }).format(d);
function leerJson<T>(s: string | null | undefined): T | null {
  if (!s) return null;
  try { return JSON.parse(s) as T; } catch { return null; }
}

// En qué toque del plan va alguien en seguimiento (contando desde tu nota de la llamada).
export interface PasoPlan { n: number; de: number; dia: number; t: string; d: string; fecha: string; estado: "hoy" | "proximo" | "terminado"; dias: number }
function pasoDelPlan(notaAt: string, tz: string, ahora = new Date()): PasoPlan {
  const base = deSqlite(notaAt);
  const dias = diasEntre(base, ahora, tz);
  const i = PLAN.findIndex((p) => p.dia >= dias);
  if (i < 0) {
    const u = PLAN[PLAN.length - 1];
    return { n: PLAN.length, de: PLAN.length, dia: u.dia, t: u.t, d: u.d, fecha: fechaCorta(new Date(base.getTime() + u.dia * 86400000), tz), estado: "terminado", dias };
  }
  const p = PLAN[i];
  return { n: i + 1, de: PLAN.length, dia: p.dia, t: p.t, d: p.d, fecha: fechaCorta(new Date(base.getTime() + p.dia * 86400000), tz), estado: p.dia === dias ? "hoy" : "proximo", dias };
}

// ---------- Clave de la Torre ----------
async function sha256Hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function claveGuardada(env: Env): Promise<{ hash: string; salt: string } | null> {
  const rs = await env.DB.prepare(
    "SELECT key, value FROM config WHERE key IN ('torre_key_hash','torre_key_salt')"
  ).all<{ key: string; value: string }>();
  const m = new Map((rs.results ?? []).map((r) => [r.key, r.value]));
  const hash = m.get("torre_key_hash");
  const salt = m.get("torre_key_salt");
  return hash && salt ? { hash, salt } : null;
}

export async function torreAuthorized(request: Request, env: Env): Promise<boolean> {
  const key = request.headers.get("x-torre-key") || "";
  if (!key) return false;
  if (env.TORRE_KEY && key === env.TORRE_KEY) return true;
  const g = await claveGuardada(env);
  if (!g) return false;
  return (await sha256Hex(g.salt + key)) === g.hash;
}

// ---------- Router de la Torre ----------
export async function handleTorre(request: Request, env: Env, ctx: ExecutionContext, pathname: string): Promise<Response> {
  if (pathname === "/torre" || pathname === "/torre/") {
    return new Response(torreHtml(env), {
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
    });
  }
  if (!pathname.startsWith("/torre/api/")) return json({ ok: false, error: "not_found" }, 404);

  // Públicos (necesarios antes de tener clave):
  if (pathname === "/torre/api/estado" && request.method === "GET") return torreEstado(env);
  if (pathname === "/torre/api/setup" && request.method === "POST") return torreSetup(request, env);

  // Todo lo demás requiere la clave:
  if (!(await torreAuthorized(request, env))) return json({ ok: false, error: "unauthorized" }, 401);

  const url = new URL(request.url);
  // Chats de WhatsApp (v1.4)
  const wa = await rutasWhatsApp(request, env, url);
  if (wa) return wa;
  // Tu asistente (v1.5)
  const as = await rutasAsistente(request, env, ctx, url);
  if (as) return as;

  if (pathname === "/torre/api/stats" && request.method === "GET") return torreStats(env);
  if (pathname === "/torre/api/leads" && request.method === "GET") return torreLeads(env, url);
  if (pathname === "/torre/api/hoy" && request.method === "GET") return torreHoy(env);
  if (pathname === "/torre/api/tablero" && request.method === "GET") return torreTablero(env);
  if (pathname === "/torre/api/lead/nuevo" && request.method === "POST") return torreLeadNuevo(request, env);
  if (request.method === "POST") {
    let mv = pathname.match(/^\/torre\/api\/lead\/(\d+)\/venta$/);
    if (mv) return torreVenta(request, env, Number(mv[1]));
    mv = pathname.match(/^\/torre\/api\/lead\/(\d+)\/telefono$/);
    if (mv) return torreTelefono(request, env, Number(mv[1]));
    mv = pathname.match(/^\/torre\/api\/venta\/(\d+)\/pago$/);
    if (mv) return torrePago(request, env, Number(mv[1]));
    const mb = pathname.match(/^\/torre\/api\/(venta|pago)\/(\d+)\/borrar$/);
    if (mb) return torreBorrar(env, mb[1] as "venta" | "pago", Number(mb[2]));
  }

  let m = pathname.match(/^\/torre\/api\/lead\/(\d+)$/);
  if (m && request.method === "GET") return torreLead(env, Number(m[1]));
  m = pathname.match(/^\/torre\/api\/lead\/(\d+)\/estado$/);
  if (m && request.method === "POST") return torreCambiarEstado(request, env, Number(m[1]));
  m = pathname.match(/^\/torre\/api\/lead\/(\d+)\/notas$/);
  if (m && request.method === "POST") return torreGuardarNotas(request, env, Number(m[1]));
  m = pathname.match(/^\/torre\/api\/lead\/(\d+)\/aviso$/);
  if (m && request.method === "POST") return torreAviso(env, Number(m[1]), url.origin + "/torre");
  m = pathname.match(/^\/torre\/api\/lead\/(\d+)\/resultado$/);
  if (m && request.method === "POST") return torreResultado(request, env, Number(m[1]));
  m = pathname.match(/^\/torre\/api\/lead\/(\d+)\/nota$/);
  if (m && request.method === "POST") return torreNota(request, env, Number(m[1]));

  return json({ ok: false, error: "not_found" }, 404);
}

// ---------- /torre/api/estado : ¿ya hay clave? ----------
async function torreEstado(env: Env): Promise<Response> {
  const configurada = !!env.TORRE_KEY || !!(await claveGuardada(env));
  return json({ ok: true, configurada });
}

// ---------- /torre/api/setup : crear la clave (una sola vez) ----------
async function torreSetup(request: Request, env: Env): Promise<Response> {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const clave = typeof body.key === "string" ? body.key.trim() : "";
  if (clave.length < 6) return json({ ok: false, error: "clave_corta" }, 400);
  if (env.TORRE_KEY || (await claveGuardada(env))) return json({ ok: false, error: "ya_configurada" }, 409);

  const salt = crypto.randomUUID();
  const hash = await sha256Hex(salt + clave);
  await env.DB.batch([
    env.DB.prepare("INSERT OR IGNORE INTO config (key, value) VALUES ('torre_key_salt', ?)").bind(salt),
    env.DB.prepare("INSERT OR IGNORE INTO config (key, value) VALUES ('torre_key_hash', ?)").bind(hash),
  ]);
  // Si dos pestañas intentaron crear clave al tiempo, gana la primera.
  const g = await claveGuardada(env);
  if (!g || g.hash !== hash) return json({ ok: false, error: "ya_configurada" }, 409);
  return json({ ok: true });
}

// ---------- Zona horaria: "hoy" debe ser TU hoy ----------
function offsetMinutos(tz: string): number {
  try {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "longOffset" }).formatToParts(
      new Date()
    );
    const s = parts.find((p) => p.type === "timeZoneName")?.value ?? "";
    if (/^(GMT|UTC)$/.test(s)) return 0;
    const m = s.match(/GMT([+-])(\d{2}):(\d{2})/);
    if (!m) return -300;
    const min = Number(m[2]) * 60 + Number(m[3]);
    return (m[1] === "-" ? -1 : 1) * min;
  } catch {
    return -300; // si la zona está mal escrita, usamos hora de Colombia
  }
}

// ---------- /torre/api/stats ----------
async function torreStats(env: Env): Promise<Response> {
  const db = env.DB;
  let off = offsetMinutos(zonaHoraria(env));
  if (!Number.isFinite(off)) off = -300;
  const mod = `${off} minutes`;
  const rs = await db.batch([
    db.prepare("SELECT COUNT(*) AS n FROM leads"),
    db.prepare(`SELECT COUNT(*) AS n FROM leads WHERE date(created_at, '${mod}') = date('now', '${mod}')`),
    db.prepare("SELECT COUNT(*) AS n FROM leads WHERE created_at >= datetime('now','-7 days')"),
    db.prepare("SELECT COUNT(*) AS n FROM leads WHERE status = 'comprador'"),
    db.prepare("SELECT status, COUNT(*) AS n FROM leads GROUP BY status"),
    db.prepare("SELECT channel, COUNT(*) AS n FROM leads GROUP BY channel ORDER BY n DESC"),
    db.prepare(
      `SELECT date(created_at, '${mod}') AS d, COUNT(*) AS n FROM leads WHERE created_at >= datetime('now','-31 days') GROUP BY d ORDER BY d`
    ),
    db.prepare(
      "SELECT COALESCE(NULLIF(source,''),'(sin origen)') AS s, COUNT(*) AS n FROM leads GROUP BY s ORDER BY n DESC LIMIT 8"
    ),
    db.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(total),0) AS total, COALESCE(SUM(comision),0) AS comision FROM ventas"),
    db.prepare("SELECT COALESCE(SUM(monto),0) AS cobrado FROM pagos"),
  ]);
  const first = (i: number) => (rs[i].results?.[0] as { n: number } | undefined)?.n ?? 0;
  const v = (rs[8].results?.[0] ?? {}) as { n?: number; total?: number; comision?: number };
  const cobrado = ((rs[9].results?.[0] ?? {}) as { cobrado?: number }).cobrado ?? 0;
  const r2 = (n: number) => Math.round(n * 100) / 100;
  return json({
    ok: true,
    total: first(0),
    hoy: first(1),
    semana: first(2),
    compradores: first(3),
    por_estado: rs[4].results ?? [],
    por_canal: rs[5].results ?? [],
    por_dia: rs[6].results ?? [],
    origenes: rs[7].results ?? [],
    // v1.3: lo que vendiste, lo que te queda después de comisiones, lo cobrado y lo que falta por cobrar.
    ventas: {
      n: v.n ?? 0,
      total: r2(v.total ?? 0),
      neto: r2((v.total ?? 0) - (v.comision ?? 0)),
      cobrado: r2(cobrado),
      por_cobrar: r2(Math.max(0, (v.total ?? 0) - cobrado)),
    },
  });
}

// ---------- /torre/api/leads ----------
async function torreLeads(env: Env, url: URL): Promise<Response> {
  const db = env.DB;
  const status = url.searchParams.get("status") || "";
  const channel = url.searchParams.get("channel") || "";
  const q = (url.searchParams.get("q") || "").trim();
  const page = Math.max(1, Number(url.searchParams.get("page") || "1") || 1);
  const LIMIT = 50;
  const offset = (page - 1) * LIMIT;

  const where: string[] = [];
  const binds: unknown[] = [];
  if (status) { where.push("status = ?"); binds.push(status); }
  if (channel) { where.push("channel = ?"); binds.push(channel); }
  if (q) {
    where.push("(name LIKE ? OR email LIKE ? OR phone LIKE ? OR external_id LIKE ? OR source LIKE ?)");
    const like = `%${q}%`;
    binds.push(like, like, like, like, like);
  }
  const W = where.length ? " WHERE " + where.join(" AND ") : "";

  const rs = await db.batch([
    db
      .prepare(
        `SELECT id, channel, external_id, name, phone, email, status, source, created_at, last_seen
         FROM leads${W} ORDER BY last_seen DESC LIMIT ${LIMIT} OFFSET ${offset}`
      )
      .bind(...binds),
    db.prepare(`SELECT COUNT(*) AS n FROM leads${W}`).bind(...binds),
  ]);
  const total = (rs[1].results?.[0] as { n: number } | undefined)?.n ?? 0;
  return json({ ok: true, leads: rs[0].results ?? [], total, page, limit: LIMIT });
}

// ---------- /torre/api/lead/:id : la ficha ----------
async function torreLead(env: Env, id: number): Promise<Response> {
  const ctx = await getLeadContext(env, id);
  if (!ctx) return json({ ok: false, error: "not_found" }, 404);
  const [ev, respuestas, cita, vs, ps, chat] = await Promise.all([
    env.DB.prepare("SELECT type, payload, created_at FROM events WHERE lead_id = ? ORDER BY id DESC LIMIT 200")
      .bind(id)
      .all(),
    ultimasRespuestas(env, id),
    ultimaCita(env, id),
    env.DB.prepare("SELECT id, total, comision, cuotas, created_at FROM ventas WHERE lead_id = ? ORDER BY id").bind(id).all<{ id: number }>(),
    env.DB.prepare(
      "SELECT p.id, p.venta_id, p.monto, p.created_at FROM pagos p JOIN ventas v ON v.id = p.venta_id WHERE v.lead_id = ? ORDER BY p.id"
    ).bind(id).all<{ venta_id: number }>(),
    env.DB.prepare("SELECT sin_responder FROM chats WHERE lead_id = ?").bind(id).first<{ sin_responder: number }>(),
  ]);
  const pagos = ps.results ?? [];
  const ventas = (vs.results ?? []).map((v) => ({ ...v, pagos: pagos.filter((p) => p.venta_id === v.id) }));
  // Lo que la ficha necesita ya masticado: WhatsApp con indicativo, sus respuestas y la cita en TU hora.
  const phone = (ctx.lead as { phone?: string }).phone;
  const tel = diagnosticarTelefono(phone, paisTelefono(env));
  const extra = {
    whatsapp: tel.telefono,
    telefono: phone ? { estado: tel.estado, opciones: tel.opciones, motivo: tel.motivo } : null,
    respuestas,
    cita: citaLegible(cita, zonaHoraria(env)),
    avisos: avisosConfigurados(env),
    moneda: moneda(env),
    chat: chat ? { sin_responder: chat.sin_responder === 1 } : null,
  };
  return json({ ok: true, ...ctx, events: ev.results ?? [], ventas, extra });
}

// ---------- /torre/api/lead/:id/aviso : mándame este lead al correo ----------
// Sirve para tener la ficha en el celular y para probar que tus avisos funcionan.
async function torreAviso(env: Env, id: number, torreUrl: string): Promise<Response> {
  if (!avisosConfigurados(env)) {
    return json({ ok: false, mensaje: "Los avisos por correo todavía no están configurados (falta la clave de Brevo o tu correo). Mira «Avisos a tu correo» en el README." });
  }
  const lead = await env.DB.prepare("SELECT status FROM leads WHERE id = ?").bind(id).first<{ status: string }>();
  if (!lead) return json({ ok: false, error: "not_found" }, 404);
  const r = await enviarAviso(env, id, lead.status === "agendo" ? "agendo" : "nuevo", torreUrl);
  return json(r.ok
    ? { ok: true, mensaje: "Listo: revisa tu correo. La primera vez puede caer en spam; márcalo como «No es spam»." }
    : { ok: false, mensaje: "Brevo no lo envió. " + (r.error || "") });
}

// ---------- /torre/api/lead/:id/estado : mover en el embudo ----------
// Desde la ficha o arrastrando la tarjeta en el tablero. Devuelve de dónde venía para el «Deshacer».
async function torreCambiarEstado(request: Request, env: Env, id: number): Promise<Response> {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const pedido = body.status ?? body.estado;
  const estado = typeof pedido === "string" ? pedido.trim() : "";
  if (!ESTADOS_VALIDOS.includes(estado)) return json({ ok: false, error: "estado_invalido", mensaje: "Estado no válido." }, 400);
  const lead = await env.DB.prepare("SELECT status FROM leads WHERE id = ?").bind(id).first<{ status: string }>();
  if (!lead) return json({ ok: false, error: "not_found", mensaje: "No encontré ese lead." }, 404);
  if (lead.status === estado) return json({ ok: true, de: lead.status, mensaje: "ya estaba ahí." });
  await env.DB.batch([
    env.DB.prepare("UPDATE leads SET status = ?, last_seen = datetime('now') WHERE id = ?").bind(estado, id),
    env.DB.prepare("INSERT INTO events (lead_id, type, payload) VALUES (?, ?, ?)")
      .bind(id, `estado: ${estado}`, JSON.stringify({ de: lead.status, por: "torre" })),
  ]);
  const MSG: Record<string, string> = {
    curioso: "volvió a Curiosos.",
    calificado: "pasó a Calificados. El siguiente paso es que agende.",
    agendo: "pasó a Agendó. Si tu agenda manda la fecha al CRM, la ves en tu hora en su ficha.",
    baja: "quedó en baja: sale de tus pendientes.",
    seguimiento: "volvió a Seguimiento.",
    comprador: "volvió a Compró.",
  };
  return json({ ok: true, de: lead.status, mensaje: MSG[estado] || "listo." });
}

// ---------- /torre/api/lead/:id/telefono : el WhatsApp corregido ----------
async function torreTelefono(request: Request, env: Env, id: number): Promise<Response> {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const tel = texto(body.telefono, 40);
  if (!tel) return json({ ok: false, mensaje: "Escribe el número con el indicativo del país." }, 400);
  const r = await aplicarTelefono(env, id, tel, "torre", "lo corregiste en la Torre");
  return json(r.ok ? { ok: true, telefono: r.telefono, mensaje: "Número guardado: " + r.telefono } : { ok: false, mensaje: r.mensaje }, r.ok ? 200 : 400);
}

// ---------- Ventas y cobros (v1.3) ----------
// Montos en tu moneda. La página ya los interpreta ("1.800" = 1800, "666,67" = 666.67); aquí se validan.
function monto(v: unknown, min: number, max: number): number | null {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return Math.round(n * 100) / 100;
}
const dinero = (env: Env, n: number) => moneda(env) + " " + n.toLocaleString("es-CO", { maximumFractionDigits: 2 });

async function torreVenta(request: Request, env: Env, leadId: number): Promise<Response> {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const total = monto(body.total, 0.01, 1_000_000_000);
  if (total === null) return json({ ok: false, mensaje: "Escribe el precio total de la venta." }, 400);
  const comision = monto(body.comision ?? 0, 0, total);
  if (comision === null) return json({ ok: false, mensaje: "Las comisiones no pueden ser más que el precio total." }, 400);
  const cuotas = Math.round(Number(body.cuotas ?? 1));
  if (!(cuotas >= 1 && cuotas <= 24)) return json({ ok: false, mensaje: "Las cuotas van de 1 (contado) a 24." }, 400);
  const primerPago = monto(body.pago ?? 0, 0, total);
  if (primerPago === null) return json({ ok: false, mensaje: "El primer pago no puede ser más que el precio total." }, 400);
  const lead = await env.DB.prepare("SELECT id FROM leads WHERE id = ?").bind(leadId).first();
  if (!lead) return json({ ok: false, mensaje: "No encontré ese lead." }, 404);

  const r = await env.DB.prepare("INSERT INTO ventas (lead_id, total, comision, cuotas) VALUES (?, ?, ?, ?)")
    .bind(leadId, total, comision, cuotas)
    .run();
  const ventaId = Number(r.meta.last_row_id);
  const neto = Math.round((total - comision) * 100) / 100;
  await env.DB.batch([
    ...(primerPago > 0 ? [env.DB.prepare("INSERT INTO pagos (venta_id, monto) VALUES (?, ?)").bind(ventaId, primerPago)] : []),
    env.DB.prepare("UPDATE leads SET status = 'comprador', last_seen = datetime('now') WHERE id = ?").bind(leadId),
    env.DB.prepare("INSERT INTO events (lead_id, type, payload) VALUES (?, 'venta', ?)")
      .bind(leadId, JSON.stringify({ venta_id: ventaId, total, comision, neto, cuotas, primer_pago: primerPago })),
  ]);
  return json({ ok: true, venta_id: ventaId, mensaje: "Venta guardada: te quedan " + dinero(env, neto) + "." });
}

async function torrePago(request: Request, env: Env, ventaId: number): Promise<Response> {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const venta = await env.DB.prepare(
    "SELECT v.lead_id, v.total, COALESCE((SELECT SUM(monto) FROM pagos WHERE venta_id = v.id), 0) AS pagado FROM ventas v WHERE v.id = ?"
  ).bind(ventaId).first<{ lead_id: number; total: number; pagado: number }>();
  if (!venta) return json({ ok: false, mensaje: "No encontré esa venta." }, 404);
  const falta = Math.round((venta.total - venta.pagado) * 100) / 100;
  if (falta <= 0) return json({ ok: false, mensaje: "Esta venta ya está pagada completa." }, 400);
  const m = monto(body.monto, 0.01, falta);
  if (m === null) return json({ ok: false, mensaje: "Escribe un pago de máximo lo que falta (" + dinero(env, falta) + ")." }, 400);
  await env.DB.batch([
    env.DB.prepare("INSERT INTO pagos (venta_id, monto) VALUES (?, ?)").bind(ventaId, m),
    env.DB.prepare("INSERT INTO events (lead_id, type, payload) VALUES (?, 'pago', ?)")
      .bind(venta.lead_id, JSON.stringify({ venta_id: ventaId, monto: m })),
  ]);
  return json({ ok: true, mensaje: m >= falta ? "Pago guardado: venta pagada completa." : "Pago guardado." });
}

// Corregir un error: borrar un pago o una venta completa (con sus pagos). Queda en la historia.
async function torreBorrar(env: Env, que: "venta" | "pago", id: number): Promise<Response> {
  if (que === "pago") {
    const p = await env.DB.prepare("SELECT v.lead_id, p.monto FROM pagos p JOIN ventas v ON v.id = p.venta_id WHERE p.id = ?")
      .bind(id).first<{ lead_id: number; monto: number }>();
    if (!p) return json({ ok: false, mensaje: "Ese pago ya no existe." }, 404);
    await env.DB.batch([
      env.DB.prepare("DELETE FROM pagos WHERE id = ?").bind(id),
      env.DB.prepare("INSERT INTO events (lead_id, type, payload) VALUES (?, 'pago_borrado', ?)")
        .bind(p.lead_id, JSON.stringify({ pago_id: id, monto: p.monto })),
    ]);
    return json({ ok: true, mensaje: "Pago borrado." });
  }
  const v = await env.DB.prepare("SELECT lead_id, total FROM ventas WHERE id = ?").bind(id).first<{ lead_id: number; total: number }>();
  if (!v) return json({ ok: false, mensaje: "Esa venta ya no existe." }, 404);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM pagos WHERE venta_id = ?").bind(id),
    env.DB.prepare("DELETE FROM ventas WHERE id = ?").bind(id),
    env.DB.prepare("INSERT INTO events (lead_id, type, payload) VALUES (?, 'venta_borrada', ?)")
      .bind(v.lead_id, JSON.stringify({ venta_id: id, total: v.total })),
  ]);
  return json({ ok: true, mensaje: "Venta borrada." });
}

// ---------- /torre/api/tablero : el embudo en columnas (v1.3) ----------
// Cada lead cae en una columna según su estado. Curiosos junta las temperaturas y Fuera junta las salidas.
const COLUMNAS: Record<string, string[]> = {
  curiosos: ["nuevo", "curioso", "tibio", "caliente"],
  calificados: ["calificado"],
  agendo: ["agendo"],
  seguimiento: ["seguimiento"],
  compro: ["comprador"],
  fuera: ["no_asistio", "no_calificado", "baja"],
};
function columnaDe(status: string): string {
  for (const [col, estados] of Object.entries(COLUMNAS)) if (estados.includes(status)) return col;
  return "curiosos";
}
interface FilaTablero {
  id: number; channel: string; name: string | null; status: string; source: string | null;
  created_at: string; last_seen: string; ult_msg: string | null; ult_rol: string | null; ult_via: string | null;
  resultado: string | null; resultado_at: string | null; cita: string | null; vendido: number; cobrado: number;
}
async function torreTablero(env: Env): Promise<Response> {
  const tz = zonaHoraria(env);
  const rs = await env.DB.prepare(
    `SELECT l.id, l.channel, l.name, l.status, l.source, l.created_at, l.last_seen,
            (SELECT content FROM messages m WHERE m.lead_id = l.id ORDER BY m.id DESC LIMIT 1) AS ult_msg,
            (SELECT role FROM messages m WHERE m.lead_id = l.id ORDER BY m.id DESC LIMIT 1) AS ult_rol,
            (SELECT via FROM wa_mensajes w WHERE w.message_id = (SELECT MAX(m.id) FROM messages m WHERE m.lead_id = l.id)) AS ult_via,
            (SELECT payload FROM events e WHERE e.lead_id = l.id AND e.type = 'resultado_llamada' ORDER BY e.id DESC LIMIT 1) AS resultado,
            (SELECT created_at FROM events e WHERE e.lead_id = l.id AND e.type = 'resultado_llamada' ORDER BY e.id DESC LIMIT 1) AS resultado_at,
            (SELECT payload FROM events e WHERE e.lead_id = l.id AND e.type = 'cita' ORDER BY e.id DESC LIMIT 1) AS cita,
            (SELECT COALESCE(SUM(v.total), 0) FROM ventas v WHERE v.lead_id = l.id) AS vendido,
            (SELECT COALESCE(SUM(p.monto), 0) FROM pagos p JOIN ventas v ON v.id = p.venta_id WHERE v.lead_id = l.id) AS cobrado
     FROM leads l ORDER BY l.last_seen DESC LIMIT 800`
  ).all<FilaTablero>();
  const filas = rs.results ?? [];
  const columnas: Record<string, Record<string, unknown>[]> = {};
  for (const c of Object.keys(COLUMNAS)) columnas[c] = [];
  const ahora = Date.now();
  for (const f of filas) {
    const res = leerJson<{ resultado?: string; nota?: string }>(f.resultado);
    const cita = leerJson<Cita>(f.cita);
    const nota = String(res?.nota || "").replace(/\s+/g, " ").slice(0, 70);
    const seg = f.status === "seguimiento" && res?.resultado === "seguimiento" && res.nota && f.resultado_at ? pasoDelPlan(f.resultado_at, tz) : null;
    columnas[columnaDe(f.status)].push({
      id: f.id, channel: f.channel, name: f.name, status: f.status, source: f.source, last_seen: f.last_seen,
      ult_msg: String(f.ult_msg || "").replace(/\s+/g, " ").slice(0, 120), ult_rol: f.ult_rol, ult_via: f.ult_via,
      cita: citaLegible(cita, tz), cita_pasada: !!(cita?.inicio && Date.parse(cita.inicio) < ahora),
      nota, seg, vendido: f.vendido, cobrado: f.cobrado,
    });
  }
  return json({ ok: true, columnas, total: filas.length, moneda: moneda(env) });
}

// ---------- /torre/api/hoy : lo que tienes que hacer hoy (v1.3) ----------
// Se arma cada vez que abres la pestaña (no hay que programar nada). Solo avisa: tú decides.
// De paso corrige los WhatsApp que llegaron sin indicativo cuando no hay duda.
type Accion =
  | { tipo: "ficha"; texto: string; lead: number }
  | { tipo: "whatsapp"; texto: string; url: string }
  | { tipo: "telefono"; texto: string; lead: number; telefono?: string }
  | { tipo: "chat"; texto: string; lead: number }
  | { tipo: "tab"; texto: string; tab: string };
interface Pendiente {
  tipo: string; nivel: "alto" | "medio" | "bajo"; titulo: string; detalle?: string;
  lead: { id: number; name: string | null; status: string }; acciones: Accion[]; // lead.id = 0: no es de una persona
}
interface LeadHoy { id: number; name: string | null; phone: string | null; status: string; created_at: string; last_seen: string }

async function torreHoy(env: Env): Promise<Response> {
  const tz = zonaHoraria(env);
  const pais = paisTelefono(env);
  const negocio = env.BUSINESS_NAME || "Mi Negocio";
  const ahora = new Date();
  const hoy = diaLocal(ahora, tz);

  // 1) Teléfonos: corrige solos los que no tienen duda; los demás quedan para tu toque.
  const tels = await corregirTelefonos(env);

  const db = env.DB;
  const rs = await db.batch([
    // Leads que pueden tener algo pendiente.
    db.prepare(
      `SELECT id, name, phone, status, created_at, last_seen FROM leads
       WHERE status IN ('calificado','agendo','seguimiento','no_asistio') ORDER BY last_seen DESC LIMIT 400`
    ),
    // La última cita de cada lead (agendadas en los últimos 90 días).
    db.prepare(
      `SELECT e.lead_id, e.payload FROM events e
       WHERE e.type = 'cita' AND e.created_at >= datetime('now','-90 days')
         AND e.id = (SELECT MAX(id) FROM events x WHERE x.lead_id = e.lead_id AND x.type = 'cita')`
    ),
    // El último resultado de llamada de cada lead.
    db.prepare(
      `SELECT e.lead_id, e.payload, e.created_at FROM events e
       WHERE e.type = 'resultado_llamada'
         AND e.id = (SELECT MAX(id) FROM events x WHERE x.lead_id = e.lead_id AND x.type = 'resultado_llamada')`
    ),
    // Cuándo pasó cada uno a «calificado» por última vez.
    db.prepare("SELECT lead_id, MAX(created_at) AS at FROM events WHERE type = 'estado: calificado' GROUP BY lead_id"),
    // Ventas con saldo pendiente.
    db.prepare(
      `SELECT v.id, v.lead_id, v.total, v.cuotas, v.created_at, l.name, l.phone, l.status,
              COALESCE((SELECT SUM(monto) FROM pagos p WHERE p.venta_id = v.id), 0) AS pagado,
              (SELECT COUNT(*) FROM pagos p WHERE p.venta_id = v.id) AS n_pagos,
              COALESCE((SELECT MAX(created_at) FROM pagos p WHERE p.venta_id = v.id), v.created_at) AS ultimo
       FROM ventas v JOIN leads l ON l.id = v.lead_id`
    ),
    // Leads nuevos de las últimas 24 horas.
    db.prepare(
      "SELECT id, name, status, source, created_at FROM leads WHERE created_at >= datetime('now','-1 day') ORDER BY id DESC LIMIT 50"
    ),
    // Teléfonos corregidos en la última semana.
    db.prepare(
      `SELECT e.lead_id, e.payload, e.created_at, l.name FROM events e JOIN leads l ON l.id = e.lead_id
       WHERE e.type = 'telefono_corregido' AND e.created_at >= datetime('now','-7 days') ORDER BY e.id DESC LIMIT 30`
    ),
    // Te escribieron por WhatsApp hace más de 30 minutos y nadie ha respondido (última semana).
    db.prepare(
      `SELECT c.lead_id, c.entrante_at, c.ult_rol, c.ult_texto, l.name, l.phone, l.status FROM chats c JOIN leads l ON l.id = c.lead_id
       LEFT JOIN as_chats a ON a.lead_id = c.lead_id
       WHERE c.sin_responder = 1 AND c.entrante_at BETWEEN datetime('now','-7 days') AND datetime('now','-30 minutes')
         AND l.status <> 'baja' AND a.avisar IS NULL
         AND (a.pendiente IS NULL OR a.intentos >= 3 OR a.pendiente < datetime('now','-15 minutes')) ORDER BY c.entrante_at LIMIT 40`
    ),
  ]);
  const asis = await pendientesAsistente(env);
  const leads = (rs[0].results ?? []) as LeadHoy[];
  const citas = new Map(((rs[1].results ?? []) as { lead_id: number; payload: string }[]).map((r) => [r.lead_id, leerJson<Cita>(r.payload)]));
  const resultados = new Map(((rs[2].results ?? []) as { lead_id: number; payload: string; created_at: string }[])
    .map((r) => [r.lead_id, { ...(leerJson<{ resultado?: string; nota?: string }>(r.payload) ?? {}), at: r.created_at }]));
  const calificadoEn = new Map(((rs[3].results ?? []) as { lead_id: number; at: string }[]).map((r) => [r.lead_id, r.at]));

  const wa = (phone: string | null, name: string | null): Accion[] => {
    const tel = normalizarTelefono(phone, pais);
    const n = primerNombre(name);
    const url = linkWhatsApp(tel, "Hola" + (n ? " " + n : "") + ", te escribo de " + negocio + ".");
    return url ? [{ tipo: "whatsapp", texto: "Escribirle por WhatsApp", url }] : [];
  };
  const ficha = (id: number): Accion => ({ tipo: "ficha", texto: "Abrir ficha", lead: id });
  const quien = (l: { id: number; name: string | null; status: string }) => ({ id: l.id, name: l.name, status: l.status });
  const dias = (s: string) => diasEntre(deSqlite(s), ahora, tz);
  const plural = (n: number, uno: string, varios: string) => n + " " + (n === 1 ? uno : varios);

  // 2) La agenda de hoy: citas cuya fecha cae hoy en TU zona horaria.
  const agenda: Record<string, unknown>[] = [];
  const pendientes: Pendiente[] = [];
  const porId = new Map(leads.map((l) => [l.id, l]));
  for (const [leadId, c] of citas) {
    if (!c?.inicio) continue;
    const l = porId.get(leadId);
    if (!l || diaLocal(new Date(c.inicio), tz) !== hoy) continue;
    agenda.push({
      lead: quien(l), hora: horaLocal(c.inicio, tz), inicio: c.inicio, pasada: Date.parse(c.inicio) < ahora.getTime(),
      acciones: [...wa(l.phone, l.name), ficha(l.id)],
    });
  }
  agenda.sort((a, b) => String(a.inicio).localeCompare(String(b.inicio)));

  // 3) Tu asistente: lo que necesita de ti (v1.5). Los chats que ya te avisó no se repiten más abajo.
  if (asis) {
    const general = { id: 0, name: null, status: "" };
    const ir = (texto: string): Accion => ({ tipo: "tab", texto, tab: "asistente" });
    if (asis.error) pendientes.push({ tipo: "asistente_error", nivel: "alto", lead: general, titulo: asis.nombre + " tiene un problema", detalle: asis.error, acciones: [ir("Abrir Asistente")] });
    for (const c of asis.chats) {
      pendientes.push({
        tipo: "asistente_avisa", nivel: "alto", lead: { id: c.id, name: c.name, status: c.status },
        titulo: (c.name || "(sin nombre)") + ": " + asis.nombre + " te necesita", detalle: c.motivo,
        acciones: [{ tipo: "chat", texto: "Ver chat", lead: c.id }, ficha(c.id)],
      });
    }
    if (asis.preguntas) {
      pendientes.push({
        tipo: "asistente_preguntas", nivel: "medio", lead: general, titulo: asis.nombre + " no supo " + plural(asis.preguntas, "respuesta", "respuestas"),
        detalle: "Escríbelas una vez y quedan en su memoria para siempre.", acciones: [ir("Enseñarle")],
      });
    }
  }

  // 4) Chats sin responder: WhatsApp solo deja responder desde el CRM hasta 24 horas después de su último mensaje.
  for (const c of (rs[7].results ?? []) as { lead_id: number; entrante_at: string; ult_rol: string; ult_texto: string | null; name: string | null; phone: string | null; status: string }[]) {
    const horas = (ahora.getTime() - deSqlite(c.entrante_at).getTime()) / 3600000;
    const espera = horas < 1 ? plural(Math.round(horas * 60), "minuto", "minutos") : horas < 48 ? plural(Math.floor(horas), "hora", "horas") : plural(Math.floor(horas / 24), "día", "días");
    const queda = Math.floor(24 - horas);
    const dijo = c.ult_rol === "user" && c.ult_texto ? "Dijo: «" + c.ult_texto.slice(0, 120) + (c.ult_texto.length > 120 ? "…" : "") + "». " : "";
    pendientes.push({
      tipo: "chat_sin_responder", nivel: horas < 72 ? "alto" : "medio", lead: { id: c.lead_id, name: c.name, status: c.status },
      titulo: (c.name || c.phone || "(sin nombre)") + " te escribió hace " + espera + " y no le has respondido",
      detalle: dijo + (horas >= 24 ? "Ya pasaron 24 horas: respóndele desde tu celular." : queda >= 1 ? "Te " + (queda === 1 ? "queda 1 hora" : "quedan " + queda + " horas") + " para responderle desde aquí." : "Queda menos de 1 hora para responderle desde aquí."),
      acciones: [...(horas >= 24 ? wa(c.phone, c.name) : []), { tipo: "chat", texto: horas >= 24 ? "Ver chat" : "Responder", lead: c.lead_id }, ficha(c.lead_id)],
    });
  }

  // 5) Lo que se está cayendo.
  for (const l of leads) {
    const c = citas.get(l.id);
    const r = resultados.get(l.id);
    if (l.status === "agendo") {
      if (c?.inicio) {
        const t = Date.parse(c.inicio);
        // La cita ya pasó (hace más de 1 hora, en las últimas 2 semanas) y no marcaste qué pasó.
        if (t < ahora.getTime() - 3600000 && t > ahora.getTime() - 14 * 86400000) {
          pendientes.push({
            tipo: "cita_sin_resultado", nivel: "alto", lead: quien(l),
            titulo: (l.name || "(sin nombre)") + ": la cita fue el " + fechaLegible(c.inicio, tz) + " y no marcaste qué pasó",
            detalle: "Abre la ficha y toca Compró, Seguimiento, No calificado o No asistió. Si queda en seguimiento, te arma el plan de 6 toques.",
            acciones: [ficha(l.id)],
          });
        }
      } else if (!c && dias(l.last_seen) >= 1) {
        pendientes.push({
          tipo: "agendo_sin_cita", nivel: "medio", lead: quien(l),
          titulo: (l.name || "(sin nombre)") + " está en Agendó pero no sé cuándo es la cita",
          detalle: "Confírmale el día y la hora por WhatsApp. Si usas una agenda (cal.com), mándale la fecha al CRM para verla aquí.",
          acciones: [...wa(l.phone, l.name), ficha(l.id)],
        });
      }
    }
    if (l.status === "calificado") {
      const desde = calificadoEn.get(l.id) || l.last_seen;
      const n = dias(desde);
      if (n >= 2 && n <= 30) {
        pendientes.push({
          tipo: "calificado_sin_cita", nivel: "alto", lead: quien(l),
          titulo: (l.name || "(sin nombre)") + " calificó hace " + plural(n, "día", "días") + " y no ha agendado",
          detalle: "Es de los que sí pueden comprar. Escríbele hoy con el link de tu agenda.",
          acciones: [...wa(l.phone, l.name), ficha(l.id)],
        });
      }
    }
    if (l.status === "no_asistio") {
      const desde = r?.resultado === "no_asistio" ? r.at : l.last_seen;
      const n = dias(desde);
      if (n <= 14) {
        pendientes.push({
          tipo: "no_asistio", nivel: n <= 3 ? "alto" : "medio", lead: quien(l),
          titulo: (l.name || "(sin nombre)") + " no entró a la llamada" + (n === 0 ? " de hoy" : n === 1 ? " de ayer" : " (hace " + n + " días)"),
          detalle: "Escríbele sin regaño para reagendar: la mitad de los que no asisten sí quieren la llamada.",
          acciones: [...wa(l.phone, l.name), ficha(l.id)],
        });
      }
    }
    if (l.status === "seguimiento") {
      if (!r || r.resultado !== "seguimiento" || !r.nota) {
        pendientes.push({
          tipo: "seguimiento_sin_nota", nivel: "medio", lead: quien(l),
          titulo: (l.name || "(sin nombre)") + " está en Seguimiento sin nota",
          detalle: "Sin la nota de la llamada no hay plan. Abre la ficha, toca Seguimiento y cuenta qué pasó.",
          acciones: [ficha(l.id)],
        });
      } else {
        const p = pasoDelPlan(r.at, tz, ahora);
        if (p.estado === "hoy") {
          pendientes.push({
            tipo: "seguimiento_hoy", nivel: "alto", lead: quien(l),
            titulo: (l.name || "(sin nombre)") + ": hoy le toca el mensaje " + p.n + " de " + p.de + " · " + p.t,
            detalle: p.d + (r.nota ? " Tu nota: «" + String(r.nota).replace(/\s+/g, " ").slice(0, 140) + (String(r.nota).length > 140 ? "…" : "") + "»" : ""),
            acciones: [...wa(l.phone, l.name), ficha(l.id)],
          });
        } else if (p.estado === "terminado" && p.dias <= 30) {
          pendientes.push({
            tipo: "seguimiento_terminado", nivel: "bajo", lead: quien(l),
            titulo: (l.name || "(sin nombre)") + " terminó el plan de 6 toques sin comprar",
            detalle: "Decide: si respondió y sigue interesado, renueva el seguimiento con una nota nueva; si no, muévelo a Fuera en el tablero.",
            acciones: [ficha(l.id)],
          });
        }
      }
    }
  }

  // Cobros: ventas con saldo y más de 30 días sin pago.
  for (const v of (rs[4].results ?? []) as { id: number; lead_id: number; total: number; cuotas: number; name: string | null; phone: string | null; status: string; pagado: number; n_pagos: number; ultimo: string }[]) {
    const falta = Math.round((v.total - v.pagado) * 100) / 100;
    const n = dias(v.ultimo);
    if (falta <= 0 || n < 30) continue;
    pendientes.push({
      tipo: "por_cobrar", nivel: "medio", lead: { id: v.lead_id, name: v.name, status: v.status },
      titulo: (v.name || "(sin nombre)") + " te debe " + dinero(env, falta),
      detalle: (v.cuotas > 1 ? "Lleva " + v.n_pagos + " de " + v.cuotas + " cuotas. " : "") + "El último pago fue hace " + plural(n, "día", "días") + ".",
      acciones: [...wa(v.phone, v.name), ficha(v.lead_id)],
    });
  }

  // Teléfonos que necesitan tu toque (eliges el país o escribes el número).
  const importantes = ["calificado", "agendo", "seguimiento", "comprador"];
  for (const t of tels.dudosos) {
    pendientes.push({
      tipo: "telefono", nivel: importantes.includes(t.status) ? "alto" : "medio", lead: { id: t.lead, name: t.nombre, status: t.status },
      titulo: (t.nombre || "(sin nombre)") + " escribió " + t.antes + ": ¿de qué país es?",
      detalle: "Así no le llega ningún WhatsApp. " + t.motivo.charAt(0).toUpperCase() + t.motivo.slice(1) + ". Toca el país correcto o escribe el número completo.",
      acciones: [...(t.opciones || []).map((o): Accion => ({ tipo: "telefono", texto: o.pais + " " + o.telefono, lead: t.lead, telefono: o.telefono })), { tipo: "telefono", texto: "Guardar el que escribí", lead: t.lead }],
    });
  }
  for (const t of tels.invalidos) {
    pendientes.push({
      tipo: "telefono", nivel: importantes.includes(t.status) ? "alto" : "medio", lead: { id: t.lead, name: t.nombre, status: t.status },
      titulo: (t.nombre || "(sin nombre)") + " escribió " + t.antes + " y ese número no sirve",
      detalle: t.motivo.charAt(0).toUpperCase() + t.motivo.slice(1) + ". Pídeselo de nuevo (por correo, si lo dejó) y escríbelo aquí con el indicativo.",
      acciones: [{ tipo: "telefono", texto: "Guardar el que escribí", lead: t.lead }, ficha(t.lead)],
    });
  }
  const ORDEN = { alto: 0, medio: 1, bajo: 2 };
  pendientes.sort((a, b) => ORDEN[a.nivel] - ORDEN[b.nivel]);

  const corregidos = ((rs[6].results ?? []) as { lead_id: number; payload: string; created_at: string; name: string | null }[]).map((r) => {
    const p = leerJson<{ antes?: string; despues?: string; motivo?: string; por?: string }>(r.payload) ?? {};
    return { lead: r.lead_id, nombre: r.name, antes: p.antes || "", despues: p.despues || "", motivo: p.motivo || "", por: p.por || "", cuando: r.created_at };
  });

  return json({
    ok: true,
    hora: horaLocal(ahora.toISOString(), tz),
    fecha: fechaCorta(ahora, tz),
    agenda,
    pendientes: pendientes.slice(0, 120),
    n_pendientes: pendientes.length,
    telefonos: { corregidos },
    nuevos: rs[5].results ?? [],
  });
}

// ---------- /torre/api/lead/:id/resultado : qué pasó en la llamada ----------
// Cambia el estado y guarda tu nota en la historia (evento `resultado_llamada`). Esa nota es
// la guía del seguimiento: qué objetó, qué le gustó, qué quedó pendiente y las fechas que dijo.
async function torreResultado(request: Request, env: Env, id: number): Promise<Response> {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const resultado = typeof body.resultado === "string" ? body.resultado.trim() : "";
  if (!ESTADOS_DE_LLAMADA.includes(resultado)) return json({ ok: false, mensaje: "Resultado no válido." }, 400);
  const nota = texto(body.nota, 6000) ?? "";
  const r = await env.DB.prepare("UPDATE leads SET status = ?, last_seen = datetime('now') WHERE id = ?").bind(resultado, id).run();
  if (!r.meta.changes) return json({ ok: false, error: "not_found" }, 404);
  await env.DB.prepare("INSERT INTO events (lead_id, type, payload) VALUES (?, 'resultado_llamada', ?)")
    .bind(id, JSON.stringify({ resultado, nota }))
    .run();
  const mensaje = resultado === "seguimiento"
    ? (nota ? "Guardado. Abajo tienes el plan de seguimiento con las fechas de cada toque." : "Guardado. Escribe una nota con lo que pasó: es la guía de tu seguimiento.")
    : resultado === "comprador"
      ? "Guardado. Registra la venta abajo (precio, comisiones y cuotas) para llevar la cuenta de lo que te falta cobrar."
      : "Guardado.";
  return json({ ok: true, mensaje });
}

// ---------- /torre/api/lead/:id/nota : agregar a la nota del resultado ----------
// Se te quedó algo por fuera (lo que le mostraste, una objeción, un argumento): se pega a la
// última nota con la fecha. No crea un resultado nuevo ni mueve las fechas del seguimiento.
async function torreNota(request: Request, env: Env, id: number): Promise<Response> {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const agregado = texto(body.texto, 6000);
  if (!agregado) return json({ ok: false, mensaje: "Escribe lo que quieres agregar." }, 400);
  const ult = await env.DB.prepare(
    "SELECT id, payload FROM events WHERE lead_id = ? AND type = 'resultado_llamada' ORDER BY id DESC LIMIT 1"
  ).bind(id).first<{ id: number; payload: string | null }>();
  if (!ult) return json({ ok: false, mensaje: "Primero marca el resultado de la llamada; después puedes agregar." }, 400);
  let p: { resultado?: string; nota?: string } = {};
  try { p = JSON.parse(ult.payload || "{}") as { resultado?: string; nota?: string }; } catch { /* vacío */ }
  const fecha = new Intl.DateTimeFormat("es", { day: "numeric", month: "long", timeZone: zonaHoraria(env) }).format(new Date());
  const nota = ((p.nota || "").trim() + `\n\n[Agregado el ${fecha}] ${agregado}`).trim().slice(0, 12000);
  await env.DB.prepare("UPDATE events SET payload = ? WHERE id = ?").bind(JSON.stringify({ ...p, nota }), ult.id).run();
  await env.DB.prepare("INSERT INTO events (lead_id, type, payload) VALUES (?, 'nota_agregada', ?)")
    .bind(id, JSON.stringify({ texto: agregado.slice(0, 500) }))
    .run();
  return json({ ok: true, mensaje: "Agregado a la nota." });
}

// ---------- /torre/api/lead/:id/notas ----------
async function torreGuardarNotas(request: Request, env: Env, id: number): Promise<Response> {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const notas = texto(body.notes, 5000) ?? "";
  const r = await env.DB.prepare("UPDATE leads SET notes = ? WHERE id = ?").bind(notas, id).run();
  if (!r.meta.changes) return json({ ok: false, error: "not_found" }, 404);
  return json({ ok: true });
}

// ---------- /torre/api/lead/nuevo : agregar a mano ----------
async function torreLeadNuevo(request: Request, env: Env): Promise<Response> {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const email = texto(body.email)?.toLowerCase() ?? null;
  const phoneRaw = texto(body.phone, 40);
  const phone = normalizarTelefono(phoneRaw, paisTelefono(env)) ?? phoneRaw;
  const externalId = email ?? phone;
  if (!externalId) return json({ ok: false, error: "falta_contacto" }, 400);
  const previo = await env.DB.prepare("SELECT id FROM leads WHERE channel = 'manual' AND external_id = ?").bind(externalId).first<{ id: number }>();
  await adoptarLeadDeWhatsApp(env, "manual", externalId, phone, previo?.id ?? null); // si ya te escribió por WhatsApp, no se duplica
  const lead = await upsertLead(env, {
    channel: "manual",
    externalId,
    name: texto(body.name, 120),
    source: texto(body.source),
    phone,
    email,
  });
  return json({ ok: true, lead_id: lead.id });
}

// ============================================================
//  LA PÁGINA (un solo archivo, sin dependencias)
//  Ojo: el JS de la página usa concatenación (nada de backticks)
//  para convivir dentro de este template literal de TypeScript.
// ============================================================

function torreHtml(env: Env): string {
  const negocio = escapeHtml(env.BUSINESS_NAME || "Mi Negocio");
  const color = colorValido(env.BRAND_COLOR);
  const rgb = `${canal(color, 0)},${canal(color, 1)},${canal(color, 2)}`;
  const colorClaro = haciaBlanco(color, 0.55);
  const colorOscuro = haciaNegro(color, 0.18);
  const tz = zonaHoraria(env);
  const negocioJs = JSON.stringify(env.BUSINESS_NAME || "Mi Negocio").replace(/</g, "\\u003c");
  const planJs = JSON.stringify(PLAN).replace(/</g, "\\u003c");
  const mon = moneda(env);

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Torre de Control · ${negocio}</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%2309090a'/%3E%3Ctext x='32' y='44' font-family='Archivo,sans-serif' font-size='34' font-weight='900' fill='%23${color.slice(1)}' text-anchor='middle'%3ET%3C/text%3E%3C/svg%3E">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Archivo:wght@400;500;600;700;800;900&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
<style>
  :root{
    --bg:#09090a; --card:#121215; --card2:#0d0d10; --line:rgba(255,255,255,0.08);
    --gold:${color}; --gold-rgb:${rgb}; --gold-soft:rgba(${rgb},0.16);
    --ink:#f4f2ee; --ink2:#cfcdc7; --muted:#8f8d88;
  }
  *{box-sizing:border-box;}
  html,body{margin:0;padding:0;background:var(--bg);color:var(--ink);font-family:'Archivo',system-ui,sans-serif;-webkit-font-smoothing:antialiased;}
  [hidden]{display:none !important;}
  .mono{font-family:'JetBrains Mono',monospace;}
  .wrap{max-width:1180px;margin:0 auto;padding:22px 20px 70px;}
  /* ---------- login / setup ---------- */
  .login{min-height:100vh;display:flex;align-items:center;justify-content:center;padding:20px;}
  .login-card{width:100%;max-width:380px;background:linear-gradient(180deg,#131316,#0d0d10);border:1px solid rgba(var(--gold-rgb),0.28);border-radius:20px;padding:34px 28px;box-shadow:0 40px 110px -20px rgba(0,0,0,0.9);}
  .login-card h1{margin:0 0 4px;font-size:21px;font-weight:800;}
  .login-card p{margin:0 0 20px;font-size:13.5px;color:var(--muted);line-height:1.55;}
  .login-card input{width:100%;padding:14px 16px;border-radius:12px;border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.05);color:var(--ink);font-family:'JetBrains Mono',monospace;font-size:15px;outline:none;margin-bottom:10px;}
  .login-card input:focus{border-color:rgba(var(--gold-rgb),0.65);box-shadow:0 0 0 3px rgba(var(--gold-rgb),0.13);}
  .login-err{color:#e6a99a;font-size:13px;margin:4px 0 8px;min-height:16px;}
  .login-logo{width:40px;height:40px;border-radius:11px;background:#09090a;border:1px solid rgba(var(--gold-rgb),0.4);display:flex;align-items:center;justify-content:center;font-weight:900;font-size:21px;color:var(--gold);}
  /* ---------- header ---------- */
  .top{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:22px;}
  .brand{display:flex;align-items:center;gap:12px;margin-right:auto;}
  .brand .logo{width:38px;height:38px;border-radius:10px;background:#0d0d10;border:1px solid rgba(var(--gold-rgb),0.4);display:flex;align-items:center;justify-content:center;font-weight:900;font-size:20px;color:var(--gold);}
  .brand h1{margin:0;font-size:17px;font-weight:800;letter-spacing:-0.01em;}
  .brand .sub{font-size:11px;letter-spacing:0.14em;color:var(--muted);text-transform:uppercase;font-family:'JetBrains Mono',monospace;}
  /* ---------- botones ---------- */
  .btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:11px 18px;border:0;cursor:pointer;border-radius:999px;font-size:14px;font-weight:700;font-family:'Archivo',sans-serif;color:#0b0b0c;background:linear-gradient(180deg,${colorClaro},${color} 60%,${colorOscuro});}
  .btn.full{width:100%;padding:14px;font-size:15px;}
  .btn.ghost{background:none;color:var(--ink2);border:1px solid var(--line);font-weight:600;}
  .btn.ghost:hover{border-color:rgba(var(--gold-rgb),0.5);color:var(--ink);}
  /* ---------- tiles ---------- */
  .tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-bottom:14px;}
  .tile{background:linear-gradient(180deg,var(--card),var(--card2));border:1px solid var(--line);border-radius:16px;padding:18px 20px 16px;position:relative;overflow:hidden;}
  .tile::before{content:'';position:absolute;top:0;left:20px;right:20px;height:2px;background:linear-gradient(90deg,var(--gold),transparent);opacity:0.7;}
  .tile .k{font-family:'JetBrains Mono',monospace;font-size:10.5px;letter-spacing:0.12em;text-transform:uppercase;color:var(--muted);margin-bottom:8px;}
  .tile .v{font-size:34px;font-weight:800;letter-spacing:-0.02em;line-height:1;font-variant-numeric:tabular-nums;}
  .tile .s{font-size:12px;color:var(--muted);margin-top:7px;}
  /* ---------- cards / gráficos ---------- */
  .grid{display:grid;grid-template-columns:1.6fr 1fr;gap:14px;margin-bottom:14px;}
  .grid2{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:14px;}
  .card{background:linear-gradient(180deg,var(--card),var(--card2));border:1px solid var(--line);border-radius:16px;padding:18px 20px;}
  .card h2{margin:0 0 14px;font-size:13px;font-weight:700;letter-spacing:0.02em;color:var(--ink2);display:flex;align-items:center;gap:8px;}
  .card h2 .dot{width:7px;height:7px;border-radius:50%;background:var(--gold);}
  .hbar-row{display:grid;grid-template-columns:96px 1fr 44px;align-items:center;gap:10px;margin:9px 0;}
  .hbar-row .lbl{font-size:12.5px;color:var(--ink2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
  .hbar-row .track{height:13px;background:rgba(255,255,255,0.045);border-radius:0 4px 4px 0;position:relative;}
  .hbar-row .fill{position:absolute;inset:0 auto 0 0;background:var(--gold);border-radius:0 4px 4px 0;min-width:2px;}
  .hbar-row .fill.zero{background:rgba(255,255,255,0.10);}
  .hbar-row .num{font-family:'JetBrains Mono',monospace;font-size:12.5px;color:var(--ink);text-align:right;font-variant-numeric:tabular-nums;}
  .src-row{display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid rgba(255,255,255,0.05);}
  .src-row:last-child{border-bottom:0;}
  .src-row .s{flex:1;font-size:12.5px;color:var(--ink2);font-family:'JetBrains Mono',monospace;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
  .src-row .n{font-family:'JetBrains Mono',monospace;font-size:12.5px;color:var(--ink);}
  /* ---------- chips de estado ---------- */
  .chip{display:inline-flex;align-items:center;gap:6px;padding:3px 10px 4px;border-radius:999px;font-size:11.5px;font-weight:600;letter-spacing:0.02em;white-space:nowrap;border:1px solid;}
  .chip::before{content:'';width:6px;height:6px;border-radius:50%;background:currentColor;}
  .st-nuevo{color:#a8c4e0;background:rgba(127,167,207,0.12);border-color:rgba(127,167,207,0.35);}
  .st-curioso{color:#8fc1f2;background:rgba(93,162,232,0.12);border-color:rgba(93,162,232,0.35);}
  .st-tibio{color:#ecd28a;background:rgba(227,192,105,0.12);border-color:rgba(227,192,105,0.35);}
  .st-caliente{color:#f2a97f;background:rgba(232,139,90,0.13);border-color:rgba(232,139,90,0.38);}
  .st-calificado{color:#cbaae6;background:rgba(180,143,217,0.13);border-color:rgba(180,143,217,0.36);}
  .st-agendo{color:#93d6c9;background:rgba(114,198,184,0.12);border-color:rgba(114,198,184,0.36);}
  .st-comprador{color:#9fd8ab;background:rgba(127,196,143,0.13);border-color:rgba(127,196,143,0.4);}
  .st-baja{color:#9a988f;background:rgba(143,141,136,0.10);border-color:rgba(143,141,136,0.3);}
  .st-seguimiento{color:#f0b3d6;background:rgba(224,140,190,0.12);border-color:rgba(224,140,190,0.36);}
  .st-no_calificado{color:#f2a3a3;background:rgba(232,110,110,0.12);border-color:rgba(232,110,110,0.38);}
  .st-no_asistio{color:#c9bfa8;background:rgba(190,178,150,0.10);border-color:rgba(190,178,150,0.32);}
  /* ---------- resultado de la llamada + seguimiento (v1.2) ---------- */
  .resultados{display:grid;grid-template-columns:1fr 1fr;gap:8px;}
  .res{padding:11px 10px;border-radius:11px;border:1px solid var(--line);background:rgba(255,255,255,0.03);color:var(--ink2);font-family:'Archivo',sans-serif;font-size:13.5px;font-weight:600;cursor:pointer;text-align:center;}
  .res:hover{border-color:rgba(var(--gold-rgb),0.5);color:var(--ink);}
  .res.activo{border-color:var(--gold);background:var(--gold-soft);color:var(--ink);}
  .res-actual{font-size:12.5px;color:var(--ink2);margin:0 0 10px;line-height:1.5;}
  .res-actual .nota{display:block;color:var(--muted);margin-top:3px;white-space:pre-wrap;}
  .res-form{background:rgba(var(--gold-rgb),0.05);border:1px solid rgba(var(--gold-rgb),0.25);border-radius:12px;padding:14px;margin:8px 0;}
  .campo{display:block;font-size:12px;color:var(--muted);margin:0 0 9px;}
  .campo textarea{display:block;width:100%;margin-top:4px;padding:10px 12px;border-radius:10px;border:1px solid rgba(255,255,255,0.14);background:#0d0d10;color:var(--ink);font-family:'Archivo',sans-serif;font-size:14px;outline:none;min-height:70px;resize:vertical;}
  .campo textarea:focus{border-color:rgba(var(--gold-rgb),0.6);}
  .btn.full{width:100%;}
  .mail-msg.err{color:#e6a99a;}
  .plan{margin:6px 0 0;padding:0;list-style:none;}
  .plan li{display:flex;gap:10px;align-items:baseline;padding:7px 0;border-bottom:1px solid rgba(255,255,255,0.05);font-size:12.5px;color:var(--ink2);line-height:1.45;}
  .plan li .d{font-family:'JetBrains Mono',monospace;font-size:11px;color:var(--muted);white-space:nowrap;min-width:98px;}
  .plan li.paso{opacity:0.55;}
  .plan li.hoy .d{color:var(--gold);}
  .plan li b{color:var(--ink);}
  /* Historia: al final de la ficha y cerrada por defecto (se abre con el botón) */
  .eventos{margin-top:22px;border-top:1px solid rgba(255,255,255,0.07);padding-top:6px;}
  .eventos summary{list-style:none;cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:10px;}
  .eventos summary::-webkit-details-marker{display:none;}
  .eventos summary .sec{margin:10px 0;}
  .eventos summary .abrir,.eventos summary .cerrar{font-family:'JetBrains Mono',monospace;font-size:11px;color:var(--ink2);border:1px solid rgba(255,255,255,0.14);border-radius:999px;padding:4px 10px;}
  .eventos summary .cerrar{display:none;}
  .eventos[open] summary .abrir{display:none;}
  .eventos[open] summary .cerrar{display:inline;}
  .ch{display:inline-block;padding:2px 7px 3px;border-radius:6px;font-family:'JetBrains Mono',monospace;font-size:10px;letter-spacing:0.08em;color:var(--muted);border:1px solid var(--line);text-transform:uppercase;}
  /* ---------- filtros + tabla ---------- */
  .filters{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px;}
  .filters select,.filters input{padding:10px 13px;border-radius:10px;border:1px solid rgba(255,255,255,0.13);background:#0d0d10;color:var(--ink);font-family:'Archivo',sans-serif;font-size:13.5px;outline:none;}
  .filters input{flex:1;min-width:180px;}
  .filters select:focus,.filters input:focus{border-color:rgba(var(--gold-rgb),0.6);}
  table{width:100%;border-collapse:collapse;}
  th{font-family:'JetBrains Mono',monospace;font-size:10px;letter-spacing:0.12em;text-transform:uppercase;color:var(--muted);text-align:left;padding:8px 10px;border-bottom:1px solid var(--line);font-weight:500;}
  td{padding:11px 10px;border-bottom:1px solid rgba(255,255,255,0.05);font-size:13.5px;vertical-align:middle;}
  tbody tr{cursor:pointer;}
  tbody tr:hover{background:rgba(var(--gold-rgb),0.05);}
  td .nm{font-weight:600;color:var(--ink);}
  td .em{font-size:12px;color:var(--muted);font-family:'JetBrains Mono',monospace;}
  td .src{font-size:11.5px;color:var(--muted);font-family:'JetBrains Mono',monospace;max-width:210px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block;}
  td .tm{font-size:12px;color:var(--muted);white-space:nowrap;}
  .pager{display:flex;align-items:center;gap:12px;justify-content:flex-end;margin-top:14px;}
  .pager .info{font-family:'JetBrains Mono',monospace;font-size:12px;color:var(--muted);}
  .empty{padding:34px 10px;text-align:center;color:var(--muted);font-size:14px;}
  /* ---------- ficha (drawer) ---------- */
  .drawer-bg{position:fixed;inset:0;background:rgba(5,5,7,0.6);backdrop-filter:blur(3px);z-index:40;}
  .drawer{position:fixed;top:0;right:0;bottom:0;width:min(440px,100%);background:#0f0f12;border-left:1px solid rgba(var(--gold-rgb),0.25);z-index:41;padding:24px 22px;overflow-y:auto;}
  .drawer h3{margin:0 0 2px;font-size:19px;font-weight:800;}
  .drawer .close{position:absolute;top:14px;right:16px;background:none;border:0;color:var(--muted);font-size:24px;cursor:pointer;padding:4px;}
  .fgrid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:16px 0;}
  .fitem{background:rgba(255,255,255,0.03);border:1px solid var(--line);border-radius:10px;padding:10px 12px;}
  .fitem .k{font-family:'JetBrains Mono',monospace;font-size:9.5px;letter-spacing:0.12em;text-transform:uppercase;color:var(--muted);margin-bottom:4px;}
  .fitem .v{font-size:13px;color:var(--ink2);word-break:break-word;}
  .sec{font-family:'JetBrains Mono',monospace;font-size:10.5px;letter-spacing:0.14em;text-transform:uppercase;color:var(--gold);margin:20px 0 10px;}
  .dsel{padding:10px 13px;border-radius:10px;border:1px solid rgba(255,255,255,0.13);background:#0d0d10;color:var(--ink);font-family:'Archivo',sans-serif;font-size:13.5px;outline:none;flex:1;}
  .dsel:focus{border-color:rgba(var(--gold-rgb),0.6);}
  .dnotas{width:100%;min-height:92px;padding:11px 13px;border-radius:10px;border:1px solid rgba(255,255,255,0.13);background:rgba(255,255,255,0.04);color:var(--ink);font-family:'Archivo',sans-serif;font-size:13.5px;line-height:1.5;outline:none;resize:vertical;}
  .dnotas:focus{border-color:rgba(var(--gold-rgb),0.6);}
  .msg{max-width:88%;padding:10px 13px;border-radius:13px;font-size:13.5px;line-height:1.5;margin:7px 0;white-space:pre-wrap;word-break:break-word;}
  .msg.user{background:rgba(255,255,255,0.06);color:var(--ink2);border-bottom-left-radius:4px;}
  .msg.assistant{background:rgba(var(--gold-rgb),0.13);border:1px solid rgba(var(--gold-rgb),0.2);color:var(--ink);margin-left:auto;border-bottom-right-radius:4px;}
  .msg .t{display:block;font-family:'JetBrains Mono',monospace;font-size:9.5px;color:var(--muted);margin-top:6px;}
  .ev{display:flex;gap:10px;align-items:baseline;padding:7px 0;border-bottom:1px solid rgba(255,255,255,0.05);font-size:12.5px;color:var(--ink2);}
  .ev .t{font-family:'JetBrains Mono',monospace;font-size:11px;color:var(--muted);white-space:nowrap;}
  .ev .x{display:block;font-size:11.5px;color:var(--muted);margin-top:2px;}
  .ev.mal{color:#e6a99a;}
  .fitem .v a{color:var(--gold);text-decoration:none;}
  .fitem.ancho{grid-column:1 / -1;}
  .aviso-tel{font-size:11.5px;color:#e8b86b;margin-top:4px;}
  .wa-btn{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;padding:13px;border-radius:999px;background:#25D366;color:#06260f;font-weight:800;font-size:14.5px;text-decoration:none;margin:14px 0 4px;}
  .wa-btn:hover{filter:brightness(1.06);}
  .resp{width:100%;border-collapse:collapse;}
  .resp td{padding:7px 0;border-bottom:1px solid rgba(255,255,255,0.05);font-size:13px;vertical-align:top;cursor:default;}
  .resp td.k{color:var(--muted);padding-right:12px;width:42%;}
  .resp td.v{color:var(--ink2);}
  .mail-msg{font-size:12px;color:var(--muted);margin-top:8px;line-height:1.5;}
  /* ---------- modal agregar lead ---------- */
  .modal{position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:min(420px,92%);background:#0f0f12;border:1px solid rgba(var(--gold-rgb),0.3);border-radius:18px;padding:26px 24px;z-index:45;box-shadow:0 40px 110px -20px rgba(0,0,0,0.9);}
  .modal h3{margin:0 0 4px;font-size:18px;font-weight:800;}
  .modal .mhint{margin:0 0 16px;font-size:12.5px;color:var(--muted);line-height:1.5;}
  .modal input{width:100%;padding:12px 14px;border-radius:11px;border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.05);color:var(--ink);font-family:'Archivo',sans-serif;font-size:14px;outline:none;margin-bottom:10px;}
  .modal input:focus{border-color:rgba(var(--gold-rgb),0.65);}
  /* ---------- pie ---------- */
  .foot{margin-top:36px;text-align:center;font-size:11.5px;color:#5c5a55;font-family:'JetBrains Mono',monospace;letter-spacing:0.06em;}
  .foot b{color:var(--gold);font-weight:600;}
  /* ---------- tooltip ---------- */
  #tt{position:fixed;z-index:60;pointer-events:none;background:#1a1a1e;border:1px solid rgba(var(--gold-rgb),0.35);border-radius:9px;padding:7px 11px;font-size:12px;color:var(--ink);box-shadow:0 14px 40px -8px rgba(0,0,0,0.8);white-space:nowrap;}
  #tt .b{font-family:'JetBrains Mono',monospace;font-weight:600;}
  #tt .m{color:var(--muted);}
  .bar-hit:hover .bar{opacity:0.72;}
  /* ---------- menú lateral + pestañas (Hoy · Chats · Asistente · Resumen · Tablero) ---------- */
  .app{display:grid;grid-template-columns:222px minmax(0,1fr);min-height:100vh;}
  .side{background:var(--card2);border-right:1px solid var(--line);padding:18px 14px;display:flex;flex-direction:column;gap:6px;position:sticky;top:0;height:100vh;align-self:start;z-index:30;}
  .side .brand{margin:0 0 16px;padding:4px 6px;}
  .nav{display:flex;flex-direction:column;gap:3px;}
  .nav button{display:flex;align-items:center;gap:10px;width:100%;text-align:left;padding:10px 12px;border-radius:10px;border:1px solid transparent;background:none;color:var(--ink2);font-family:'Archivo',sans-serif;font-size:13.5px;font-weight:600;cursor:pointer;position:relative;}
  .nav button:hover{background:rgba(255,255,255,0.04);color:var(--ink);}
  .nav button.on{background:var(--gold-soft);border-color:rgba(var(--gold-rgb),0.3);color:var(--ink);}
  .nav .ic{width:20px;text-align:center;font-size:15px;}
  .nav .badge{margin-left:auto;font-family:'JetBrains Mono',monospace;font-size:10.5px;padding:2px 7px;border-radius:999px;background:rgba(224,122,122,0.18);color:#f0a3a3;}
  .side .sfoot{margin-top:auto;display:flex;flex-direction:column;gap:6px;text-align:left;letter-spacing:0;font-family:'Archivo',sans-serif;}
  .side .sfoot .btn{width:100%;padding:9px 13px;font-size:13px;}
  .main{min-width:0;padding:22px 22px 70px;max-width:1240px;}
  .head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:16px;}
  .head h2{margin:0;font-size:19px;font-weight:800;}
  .head p{margin:4px 0 0;font-size:12.5px;color:var(--muted);max-width:72ch;line-height:1.5;}
  .head .info{font-family:'JetBrains Mono',monospace;font-size:11.5px;color:var(--muted);}
  .tiles.ventas .tile::before{background:linear-gradient(90deg,#7fc48f,transparent);}
  .tiles.ventas .v{font-size:28px;}
  /* ---------- tablero ---------- */
  .board{display:grid;grid-auto-flow:column;grid-auto-columns:252px;gap:12px;overflow-x:auto;padding-bottom:14px;scroll-snap-type:x proximity;}
  .col{background:linear-gradient(180deg,var(--card),var(--card2));border:1px solid var(--line);border-radius:14px;display:flex;flex-direction:column;max-height:calc(100vh - 150px);scroll-snap-align:start;min-width:0;}
  .col.over{border-color:var(--gold);box-shadow:0 0 0 1px var(--gold) inset;}
  .colh{padding:12px 12px 10px;border-bottom:1px solid var(--line);display:flex;align-items:center;gap:8px;}
  .colh .nm{font-size:12.5px;font-weight:800;letter-spacing:0.02em;}
  .colh .ct{margin-left:auto;font-family:'JetBrains Mono',monospace;font-size:11.5px;color:var(--muted);font-variant-numeric:tabular-nums;}
  .colh .dot{width:8px;height:8px;border-radius:50%;background:var(--c,var(--muted));}
  .col .hint{padding:8px 12px;font-size:11px;color:var(--muted);line-height:1.35;border-bottom:1px solid var(--line);}
  .cards{padding:8px;display:flex;flex-direction:column;gap:8px;overflow-y:auto;overflow-x:hidden;min-height:80px;flex:1;}
  .board,.cards,.drawer,.sheet{scrollbar-width:thin;scrollbar-color:rgba(255,255,255,0.18) transparent;}
  .cards .vacio{font-size:12px;color:var(--muted);text-align:center;padding:18px 6px;}
  .tcard{background:#16161a;border:1px solid rgba(255,255,255,0.1);border-radius:11px;padding:10px 11px;cursor:grab;user-select:none;-webkit-user-select:none;touch-action:none;}
  .tcard:hover{border-color:rgba(var(--gold-rgb),0.35);}
  .tcard:active{cursor:grabbing;}
  .tcard.drag{opacity:0.35;}
  .tcard .t{display:flex;align-items:center;gap:6px;}
  .tcard .n{font-weight:700;font-size:13.5px;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
  .tcard .h{margin-top:5px;font-size:12px;color:var(--ink2);line-height:1.35;overflow-wrap:anywhere;}
  .tcard .h.hoy{color:var(--gold);}
  .tcard .f{margin-top:7px;display:flex;align-items:center;gap:6px;font-size:11px;color:var(--muted);}
  .tcard .f .chip{font-size:10.5px;padding:2px 8px 3px;}
  .tcard .f .tm{margin-left:auto;white-space:nowrap;}
  .tghost{position:fixed;pointer-events:none;z-index:60;opacity:0.95;transform:rotate(-2deg);box-shadow:0 14px 34px rgba(0,0,0,0.55);}
  /* ---------- Hoy ---------- */
  .hoy{display:grid;gap:20px;}
  .hoy .bloque h3{margin:0 0 9px;font-family:'JetBrains Mono',monospace;font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:var(--gold);font-weight:500;}
  .hgrupo{margin-bottom:12px;} .hg{font-size:13px;color:var(--ink2);font-weight:700;margin:6px 0;}
  .hitem{display:grid;gap:5px;padding:11px 13px;border:1px solid var(--line);border-radius:12px;background:linear-gradient(180deg,var(--card),var(--card2));margin-bottom:8px;}
  .hitem.alto{border-color:rgba(var(--gold-rgb),0.55);}
  .hitem .htt{font-weight:700;font-size:14px;line-height:1.4;}
  .hitem .hdt{color:var(--ink2);font-size:13px;line-height:1.5;}
  .hitem .acc,.hcita .acc{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px;align-items:center;}
  .btn.mini{padding:6px 11px;font-size:12.5px;white-space:nowrap;}
  .btn.wa{background:#25D366;color:#06260f;}
  .hinp{background:#0d0d10;border:1px solid rgba(255,255,255,0.14);color:var(--ink);border-radius:9px;padding:7px 10px;font-size:13px;min-width:180px;font-family:'JetBrains Mono',monospace;outline:none;}
  .hinp:focus{border-color:rgba(var(--gold-rgb),0.6);}
  .hagenda{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(350px,100%),1fr));gap:10px;}
  .hcita{display:flex;gap:12px;padding:12px 14px;border:1px solid var(--line);border-radius:12px;background:linear-gradient(180deg,var(--card),var(--card2));}
  .hcita.pasada{opacity:.6;}
  .hcita .hora{font-family:'JetBrains Mono',monospace;font-size:15px;color:var(--gold);font-weight:600;white-space:nowrap;}
  .hcita .hqn{display:grid;gap:4px;min-width:0;}
  .hcita .hn{font-weight:700;font-size:14.5px;}
  .hlead{cursor:pointer;}
  .chip.nv-alto{color:var(--gold);border-color:rgba(var(--gold-rgb),0.5);background:var(--gold-soft);}
  .chip.nv-medio{color:var(--ink2);border-color:var(--line);background:none;}
  .chip.nv-bajo{color:var(--muted);border-color:var(--line);background:none;}
  .htiles{grid-template-columns:repeat(3,1fr);margin:0;}
  /* ---------- ventas y cobros (ficha) ---------- */
  .venta{background:rgba(127,196,143,0.06);border:1px solid rgba(127,196,143,0.28);border-radius:12px;padding:13px 14px;margin:8px 0 10px;}
  .venta-h{display:flex;justify-content:space-between;align-items:center;gap:8px;font-weight:700;font-size:13.5px;margin-bottom:10px;flex-wrap:wrap;}
  .venta-nums{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:10px;}
  .venta-nums .k{font-family:'JetBrains Mono',monospace;font-size:9.5px;letter-spacing:0.1em;text-transform:uppercase;color:var(--muted);margin-bottom:3px;}
  .venta-nums .v{font-size:14px;font-weight:700;font-variant-numeric:tabular-nums;}
  .venta-nums .v.gold{color:var(--gold);}
  .barra{height:8px;border-radius:4px;background:rgba(255,255,255,0.07);overflow:hidden;}
  .barra .relleno{height:100%;background:#7fc48f;border-radius:4px;}
  .venta-sub{font-size:12.5px;color:var(--ink2);margin:7px 0 4px;}
  .pago{display:flex;align-items:center;gap:10px;padding:6px 0;border-bottom:1px solid rgba(255,255,255,0.05);font-size:13px;}
  .pago .t{font-family:'JetBrains Mono',monospace;font-size:11px;color:var(--muted);min-width:56px;}
  .pago .m{flex:1;font-variant-numeric:tabular-nums;}
  .mini{background:none;border:1px solid var(--line);color:var(--muted);border-radius:8px;padding:4px 9px;font-size:11.5px;cursor:pointer;font-family:'Archivo',sans-serif;}
  .mini:hover{color:var(--ink);border-color:rgba(248,113,113,0.5);}
  .btn.mini:not(.ghost):not(.wa){color:#0b0b0c;background:linear-gradient(180deg,${colorClaro},${color} 60%,${colorOscuro});border:0;font-weight:700;}
  .mini.confirmar{color:#f87171;border-color:rgba(248,113,113,0.6);}
  .campo input,.campo select{display:block;width:100%;margin-top:4px;padding:10px 12px;border-radius:10px;border:1px solid rgba(255,255,255,0.14);background:#0d0d10;color:var(--ink);font-family:'Archivo',sans-serif;font-size:15px;outline:none;}
  .campo input:focus,.campo select:focus{border-color:rgba(var(--gold-rgb),0.6);}
  .campos2{display:grid;grid-template-columns:1fr 1fr;gap:10px;}
  .resumen{font-size:13px;color:var(--ink);margin:2px 0 12px;line-height:1.5;}
  .pago-form{display:flex;gap:8px;margin-top:10px;}
  .pago-form input{flex:1;min-width:0;padding:9px 11px;border-radius:10px;border:1px solid rgba(255,255,255,0.14);background:#0d0d10;color:var(--ink);font-family:'Archivo',sans-serif;font-size:14px;outline:none;}
  .pago-form .btn{padding:9px 14px;font-size:13px;white-space:nowrap;}
  /* teléfono por confirmar (ficha) */
  .tel-fix{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;}
  .tel-fix .hinp{flex:1;min-width:150px;}
  /* ---------- aviso flotante (con «Deshacer») + hoja (mini formulario al soltar una tarjeta) ---------- */
  .toast{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);background:#1a1a1f;border:1px solid rgba(var(--gold-rgb),0.4);color:var(--ink);padding:12px 14px;border-radius:12px;font-size:13px;z-index:70;display:flex;align-items:center;gap:12px;max-width:min(92vw,560px);box-shadow:0 14px 34px rgba(0,0,0,0.5);line-height:1.4;}
  .toast button{background:none;border:none;color:var(--gold);font-weight:700;cursor:pointer;font-size:13px;font-family:'Archivo',sans-serif;white-space:nowrap;}
  .sheet-bg{position:fixed;inset:0;background:rgba(5,5,7,0.6);backdrop-filter:blur(3px);z-index:80;}
  .sheet{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(92vw,440px);max-height:90vh;overflow-y:auto;background:#0f0f12;border:1px solid rgba(var(--gold-rgb),0.3);border-radius:16px;padding:20px;z-index:81;}
  .sheet h3{margin:0 0 6px;font-size:15.5px;}
  .sheet p{margin:0 0 12px;font-size:12.5px;color:var(--muted);line-height:1.5;}
  .sheet textarea{width:100%;min-height:90px;padding:10px;border-radius:10px;border:1px solid rgba(255,255,255,0.14);background:#0d0d10;color:var(--ink);font-family:'Archivo',sans-serif;font-size:14px;resize:vertical;outline:none;}
  .sheet textarea:focus{border-color:rgba(var(--gold-rgb),0.6);}
  .sheet .row{display:flex;gap:8px;justify-content:flex-end;margin-top:12px;flex-wrap:wrap;}
  .sheet .opts{display:flex;flex-direction:column;gap:6px;}
  .sheet .opts .btn{justify-content:flex-start;}
  .btn.confirmar{color:#f87171;border-color:rgba(248,113,113,0.6);}
${CHATS_CSS}${ASIS_CSS}
  @media (max-width:900px){ .tiles{grid-template-columns:repeat(2,1fr);} .grid,.grid2{grid-template-columns:1fr;} .htiles{grid-template-columns:repeat(3,1fr);} }
  /* Celular: el menú baja al pie de la pantalla y el tablero se desliza columna por columna. */
  @media (max-width:760px){
    html,body{overflow-x:hidden;}
    .app{grid-template-columns:1fr;min-height:0;}
    .side{position:fixed;left:0;right:0;bottom:0;top:auto;height:auto;flex-direction:row;align-items:center;gap:0;padding:6px 4px calc(6px + env(safe-area-inset-bottom,0px));border-right:none;border-top:1px solid var(--line);}
    .side .brand{display:none;}
    .nav{flex-direction:row;flex:1;justify-content:space-around;}
    .nav button{flex-direction:column;gap:3px;padding:6px 4px;font-size:10px;width:auto;}
    .nav .badge{margin-left:0;position:absolute;top:-4px;right:-4px;background:#c25353;color:#fff;font-weight:700;padding:1px 6px;}
    .side .sfoot{margin:0;flex-direction:row;gap:4px;}
    .side .sfoot .btn{width:auto;padding:8px 10px;font-size:12px;}
    .side .sfoot .lb{display:none;}
    .main{padding:14px 12px 96px;}
    .board{grid-auto-columns:84vw;}
    .col{max-height:calc(100vh - 210px);}
    .tile .v{font-size:26px;}
    .tiles.ventas .v{font-size:22px;}
    .htiles .tile{padding:12px 12px 10px;}
    table th:nth-child(2),table td:nth-child(2),table th:nth-child(4),table td:nth-child(4){display:none;}
    .filters select,.filters input{font-size:16px;}
${CHATS_CSS_MOVIL}${ASIS_CSS_MOVIL}
  }
</style>
</head>
<body>

<!-- PRIMERA VEZ: CREAR CLAVE -->
<div id="setup" class="login" hidden>
  <div class="login-card">
    <div style="display:flex;align-items:center;gap:12px;margin-bottom:18px;">
      <div class="login-logo">T</div>
      <div>
        <h1>Bienvenido 👋</h1>
        <div class="mono" style="font-size:10.5px;letter-spacing:0.14em;color:#8f8d88;">${negocio.toUpperCase()} · IMPERIO CRM</div>
      </div>
    </div>
    <p>Este es tu CRM. Antes de empezar, crea tu clave de acceso: es la llave de tu Torre de Control. Guárdala en un lugar seguro.</p>
    <form id="setupForm">
      <input id="setupKey1" type="password" autocomplete="new-password" placeholder="Crea tu clave (mínimo 6 caracteres)">
      <input id="setupKey2" type="password" autocomplete="new-password" placeholder="Repítela">
      <div id="setupErr" class="login-err"></div>
      <button class="btn full" type="submit">Crear mi clave y entrar →</button>
    </form>
  </div>
</div>

<!-- LOGIN -->
<div id="login" class="login" hidden>
  <div class="login-card">
    <div style="display:flex;align-items:center;gap:12px;margin-bottom:18px;">
      <div class="login-logo">T</div>
      <div>
        <h1>Torre de Control</h1>
        <div class="mono" style="font-size:10.5px;letter-spacing:0.14em;color:#8f8d88;">${negocio.toUpperCase()} · IMPERIO CRM</div>
      </div>
    </div>
    <p>Escribe tu clave de acceso para entrar al panel.</p>
    <form id="loginForm">
      <input id="keyInput" type="password" autocomplete="current-password" placeholder="Clave de acceso">
      <div id="loginErr" class="login-err"></div>
      <button class="btn full" type="submit">Entrar →</button>
    </form>
  </div>
</div>

<!-- PANEL -->
<div id="app" class="app" hidden>
  <aside class="side">
    <div class="brand">
      <div class="logo">T</div>
      <div>
        <h1>Torre de Control</h1>
        <div class="sub">${negocio}</div>
      </div>
    </div>
    <nav class="nav" id="nav">
      <button type="button" data-tab="hoy"><span class="ic">☀️</span><span>Hoy</span><span class="badge" id="badgeHoy" hidden>0</span></button>
      <button type="button" data-tab="chats"><span class="ic">💬</span><span>Chats</span><span class="badge" id="badgeChats" hidden>0</span></button>
      <button type="button" data-tab="asistente"><span class="ic">🤖</span><span>Asistente</span></button>
      <button type="button" data-tab="resumen"><span class="ic">📊</span><span>Resumen</span></button>
      <button type="button" data-tab="tablero"><span class="ic">🗂️</span><span>Tablero</span></button>
    </nav>
    <div class="sfoot">
      <button id="btnNuevo" class="btn" type="button"><span>＋</span><span class="lb">Agregar lead</span></button>
      <button id="btnRefresh" class="btn ghost" type="button"><span>↻</span><span class="lb">Actualizar</span></button>
      <button id="btnLogout" class="btn ghost" type="button">Salir</button>
    </div>
  </aside>

  <main class="main">
  <!-- HOY (v1.3): lo que tienes que hacer hoy -->
  <section class="tab" id="tab-hoy" hidden>
    <div class="head">
      <div><h2>Hoy</h2><p>Tus citas de hoy, los chats sin responder, a quién le toca mensaje de seguimiento, lo que se está cayendo y los WhatsApp por confirmar. Se arma cada vez que entras: solo te avisa, tú decides.</p></div>
      <span class="info" id="hoyInfo"></span>
    </div>
    <div class="hoy" id="hoyRoot"><div class="empty">Cargando…</div></div>
  </section>

${CHATS_HTML}${ASIS_HTML}
  <!-- TABLERO (v1.3): el embudo en columnas -->
  <section class="tab" id="tab-tablero" hidden>
    <div class="head">
      <div><h2>Tablero</h2><p>Arrastra cada tarjeta a la columna donde va (con el dedo: déjala quieta un instante y arrástrala). Tócala para abrir su ficha.</p></div>
      <span class="info" id="tableroInfo"></span>
    </div>
    <div class="board" id="board"><div class="empty">Cargando…</div></div>
  </section>

  <!-- RESUMEN: números, gráficas y la lista de leads -->
  <section class="tab" id="tab-resumen" hidden>
  <div class="head">
    <div><h2>Resumen</h2><p>Cuántos leads te llegan, de dónde vienen, en qué etapa van y cuánto has vendido.</p></div>
  </div>
  <div class="tiles">
    <div class="tile"><div class="k">Total de leads</div><div class="v" id="tTotal">—</div><div class="s">en toda la base</div></div>
    <div class="tile"><div class="k">Hoy</div><div class="v" id="tHoy">—</div><div class="s">nuevos hoy</div></div>
    <div class="tile"><div class="k">Últimos 7 días</div><div class="v" id="tSemana">—</div><div class="s">nuevos esta semana</div></div>
    <div class="tile"><div class="k">Compradores</div><div class="v" id="tComp">—</div><div class="s">estado «comprador»</div></div>
  </div>
  <div class="tiles ventas">
    <div class="tile"><div class="k">Vendido</div><div class="v" id="tVendido">—</div><div class="s" id="tVentasN">ventas registradas</div></div>
    <div class="tile"><div class="k">Te queda</div><div class="v" id="tNeto">—</div><div class="s">después de comisiones</div></div>
    <div class="tile"><div class="k">Cobrado</div><div class="v" id="tCobrado">—</div><div class="s">lo que ya entró</div></div>
    <div class="tile"><div class="k">Por cobrar</div><div class="v" id="tPorCobrar">—</div><div class="s">cuotas pendientes</div></div>
  </div>

  <div class="grid">
    <div class="card">
      <h2><span class="dot"></span>Leads por día · últimos 30 días</h2>
      <div id="chartDias"></div>
    </div>
    <div class="card">
      <h2><span class="dot"></span>Embudo por temperatura</h2>
      <div id="chartEmbudo"></div>
    </div>
  </div>

  <div class="grid2">
    <div class="card">
      <h2><span class="dot"></span>Leads por canal</h2>
      <div id="chartCanal"></div>
    </div>
    <div class="card">
      <h2><span class="dot"></span>Origen (campañas) · top 8</h2>
      <div id="listaOrigen"></div>
    </div>
  </div>

  <div class="card">
    <h2><span class="dot"></span>Leads</h2>
    <div class="filters">
      <select id="fEstado">
        <option value="">Estado: todos</option>
        <option value="nuevo">Nuevo</option><option value="curioso">Curioso</option>
        <option value="tibio">Tibio</option><option value="caliente">Caliente</option>
        <option value="calificado">Calificado</option><option value="agendo">Agendó</option>
        <option value="comprador">Comprador</option><option value="baja">Baja</option>
        <option value="seguimiento">Seguimiento</option><option value="no_calificado">No calificado</option><option value="no_asistio">No asistió</option>
      </select>
      <select id="fCanal">
        <option value="">Canal: todos</option>
        <option value="web">Web</option>
        <option value="instagram">Instagram</option>
        <option value="whatsapp">WhatsApp</option>
        <option value="manual">Manual</option>
      </select>
      <input id="fBuscar" type="search" placeholder="Buscar por nombre, correo, teléfono u origen…">
      <button id="fLimpiar" class="btn ghost" type="button">Limpiar</button>
    </div>
    <div style="overflow-x:auto;">
      <table>
        <thead><tr><th>Lead</th><th>Canal</th><th>Estado</th><th>Origen</th><th>Último visto</th></tr></thead>
        <tbody id="tbody"></tbody>
      </table>
    </div>
    <div id="emptyMsg" class="empty" hidden>Aún no hay leads con estos filtros.</div>
    <div class="pager">
      <span class="info" id="pagerInfo"></span>
      <button id="pgPrev" class="btn ghost" type="button">← Anterior</button>
      <button id="pgNext" class="btn ghost" type="button">Siguiente →</button>
    </div>
  </div>

  </section>

  <div class="foot">Hecho con <b>Imperio CRM</b> · tu CRM propio, sin mensualidades · Nómadas Millonarios</div>
  </main>
</div>

<!-- AGREGAR LEAD A MANO -->
<div id="modalBg" class="drawer-bg" hidden></div>
<div id="modal" class="modal" hidden>
  <h3>Agregar lead</h3>
  <p class="mhint">Para ese cliente que te escribió por fuera: anótalo aquí y no se te pierde. Necesitas al menos su correo o su WhatsApp.</p>
  <input id="nNombre" type="text" placeholder="Nombre">
  <input id="nCorreo" type="email" placeholder="Correo">
  <input id="nTel" type="text" placeholder="WhatsApp (con código de país)">
  <input id="nOrigen" type="text" placeholder="¿De dónde salió? (ej: referido, feria, DM)">
  <div id="nErr" class="login-err"></div>
  <div style="display:flex;gap:10px;">
    <button id="nGuardar" class="btn" type="button" style="flex:1;">Guardar lead</button>
    <button id="nCancelar" class="btn ghost" type="button">Cancelar</button>
  </div>
</div>

<!-- FICHA DE LEAD -->
<div id="drawerBg" class="drawer-bg" hidden></div>
<div id="drawer" class="drawer" hidden></div>
<div id="tt" hidden></div>
<div id="toast" class="toast" hidden><span id="toastTxt"></span><button type="button" id="toastUndo">Deshacer</button></div>
<div id="sheetBg" class="sheet-bg" hidden></div>
<div id="sheet" class="sheet" hidden></div>

<script>
(function(){
  var KEY_LS = 'imperio_crm_key';
  var TZ = '${tz}';
  var BRAND = '${color}';
  var NEGOCIO = ${negocioJs};
  var ESTADOS = ['nuevo','curioso','tibio','caliente','calificado','agendo','seguimiento','comprador','no_calificado','no_asistio','baja'];
  var NOMBRES = {nuevo:'Nuevo',curioso:'Curioso',tibio:'Tibio',caliente:'Caliente',calificado:'Calificado',agendo:'Agendó',seguimiento:'Seguimiento',comprador:'Comprador',no_calificado:'No calificado',no_asistio:'No asistió',baja:'Baja'};
  var RESULTADOS = [
    { v: 'comprador', t: '✅ Compró' },
    { v: 'seguimiento', t: '⏳ Seguimiento' },
    { v: 'no_calificado', t: '❌ No calificado' },
    { v: 'no_asistio', t: '🚫 No asistió' }
  ];
  /* Plan de seguimiento después de la llamada (6 toques en 14 días): se define arriba en torre.ts (PLAN). */
  var PLAN = ${planJs};
  var MONEDA = '${mon}';
  var CANALES = {instagram:'IG',whatsapp:'WA',web:'WEB',manual:'MANUAL'};
  var page = 1, lastTotal = 0, LIMIT = 50;

  function $(id){ return document.getElementById(id); }
  /* ---------- dinero ---------- */
  /* es-CO: separa los miles con punto también en 4 cifras (1.200), igual que lo escribe la gente. */
  function num(n){ return Number(n || 0).toLocaleString('es-CO', { maximumFractionDigits: 2 }); }
  function dinero(n){ return MONEDA + ' ' + num(n); }
  function r2(n){ return Math.round(n * 100) / 100; }
  /* Entiende "2.000", "2000", "1,800", "666,67" y "666.67": un punto o una coma seguidos de 3 cifras son de miles. */
  function leerMonto(txt){
    var t = String(txt || '').replace(/[^0-9.,]/g, '');
    if(!t) return NaN;
    var ult = Math.max(t.lastIndexOf('.'), t.lastIndexOf(','));
    if(ult === -1) return Number(t);
    var ent = t.slice(0, ult).replace(/[.,]/g, ''), dec = t.slice(ult + 1);
    return dec.length === 3 ? Number(ent + dec) : Number((ent || '0') + '.' + dec);
  }
  function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g, function(c){ return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]; }); }
  function getKey(){ try{ return localStorage.getItem(KEY_LS) || ''; }catch(e){ return ''; } }
  function setKey(k){ try{ if(k) localStorage.setItem(KEY_LS,k); else localStorage.removeItem(KEY_LS); }catch(e){} }

  function api(path, opts){
    opts = opts || {};
    var headers = { 'x-torre-key': getKey() };
    if(opts.body) headers['content-type'] = 'application/json';
    return fetch(path, {
      method: opts.method || 'GET',
      headers: headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined
    }).then(function(r){
      if(r.status === 401){ showLogin('Clave incorrecta o vencida.'); throw new Error('401'); }
      return r.json();
    });
  }
  function post(path, body){ return api(path, { method: 'POST', body: body || {} }); }

  /* ---------- aviso flotante (con «Deshacer») y hoja (mini formulario) ---------- */
  var toastTimer = null, toastDeshacer = null;
  function aviso(txt, deshacer){
    $('toastTxt').textContent = txt; toastDeshacer = deshacer || null; $('toastUndo').hidden = !deshacer;
    $('toast').hidden = false; clearTimeout(toastTimer);
    toastTimer = setTimeout(function(){ $('toast').hidden = true; }, deshacer ? 8000 : 5000);
  }
  $('toastUndo').addEventListener('click', function(){ var f = toastDeshacer; toastDeshacer = null; $('toast').hidden = true; if(f) f(); });
  function hoja(html, listo){ var s = $('sheet'); s.innerHTML = html; s.hidden = false; $('sheetBg').hidden = false; if(listo) listo(s); }
  function cerrarHoja(){ $('sheet').hidden = true; $('sheetBg').hidden = true; }
  $('sheetBg').addEventListener('click', cerrarHoja);

  /* ---------- fechas (en TU zona horaria) ---------- */
  function parseUTC(s){ return new Date(String(s).replace(' ','T') + 'Z'); }
  function fmtFecha(s){
    if(!s) return '—';
    try{ return parseUTC(s).toLocaleString('es',{ timeZone:TZ, day:'2-digit', month:'short', hour:'2-digit', minute:'2-digit' }); }catch(e){ return s; }
  }
  function rel(s){
    if(!s) return '—';
    var ms = Date.now() - parseUTC(s).getTime();
    var m = Math.floor(ms/60000);
    if(m < 1) return 'ahora';
    if(m < 60) return 'hace ' + m + ' min';
    var h = Math.floor(m/60);
    if(h < 24) return 'hace ' + h + ' h';
    var d = Math.floor(h/24);
    if(d === 1) return 'ayer';
    if(d < 30) return 'hace ' + d + ' días';
    try{ return parseUTC(s).toLocaleDateString('es',{ timeZone:TZ, day:'2-digit', month:'short' }); }catch(e){ return s; }
  }
  function diaLocal(offsetDias){
    return new Date(Date.now() - offsetDias*86400000).toLocaleDateString('en-CA',{ timeZone:TZ });
  }
  function etiquetaDia(iso){
    try{ return new Date(iso + 'T12:00:00Z').toLocaleDateString('es',{ timeZone:TZ, day:'2-digit', month:'short' }); }catch(e){ return iso; }
  }

  /* ---------- tooltip ---------- */
  var tt = $('tt');
  function ttShow(html, x, y){
    tt.innerHTML = html; tt.hidden = false;
    var W = tt.offsetWidth, H = tt.offsetHeight;
    var px = Math.min(x + 14, window.innerWidth - W - 10);
    var py = y - H - 12; if(py < 8) py = y + 16;
    tt.style.left = px + 'px'; tt.style.top = py + 'px';
  }
  function ttHide(){ tt.hidden = true; }

  /* ---------- pantallas: setup / login / panel ---------- */
  function showSetup(){
    $('app').hidden = true; $('login').hidden = true; $('setup').hidden = false;
    setTimeout(function(){ $('setupKey1').focus(); }, 60);
  }
  function showLogin(msg){
    $('app').hidden = true; $('setup').hidden = true; $('login').hidden = false;
    $('loginErr').textContent = msg || '';
    setTimeout(function(){ $('keyInput').focus(); }, 60);
  }
  function showApp(){ $('login').hidden = true; $('setup').hidden = true; $('app').hidden = false; }

  $('setupForm').addEventListener('submit', function(ev){
    ev.preventDefault();
    var k1 = $('setupKey1').value.trim(), k2 = $('setupKey2').value.trim();
    if(k1.length < 6){ $('setupErr').textContent = 'La clave debe tener al menos 6 caracteres.'; return; }
    if(k1 !== k2){ $('setupErr').textContent = 'Las claves no coinciden.'; return; }
    fetch('/torre/api/setup', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ key: k1 })
    }).then(function(r){ return r.json(); }).then(function(d){
      if(d.ok){ setKey(k1); entrar(); }
      else if(d.error === 'ya_configurada'){ showLogin('Ya había una clave creada. Escríbela para entrar.'); }
      else { $('setupErr').textContent = 'No pude crear la clave. Intenta de nuevo.'; }
    }).catch(function(){ $('setupErr').textContent = 'No pude conectar. Revisa tu internet.'; });
  });

  $('loginForm').addEventListener('submit', function(ev){
    ev.preventDefault();
    var k = $('keyInput').value.trim();
    if(!k){ $('loginErr').textContent = 'Escribe la clave.'; return; }
    setKey(k);
    entrar();
  });
  $('btnLogout').addEventListener('click', function(){ setKey(''); showLogin(''); });
  $('btnRefresh').addEventListener('click', function(){ recargarTodo(); });

  /* ---------- pestañas: Hoy · Chats · Asistente · Resumen · Tablero. El link guarda la pestaña (/torre#tablero). ---------- */
  var TABS = ['hoy', 'chats', 'asistente', 'resumen', 'tablero'];
  var tabActual = 'hoy';
  function irA(tab){
    if(TABS.indexOf(tab) < 0) tab = 'hoy';
    tabActual = tab;
    var bs = $('nav').querySelectorAll('[data-tab]');
    for(var i = 0; i < bs.length; i++) bs[i].classList.toggle('on', bs[i].getAttribute('data-tab') === tab);
    TABS.forEach(function(t){ $('tab-' + t).hidden = (t !== tab); });
    document.body.classList.toggle('en-chats', tab === 'chats');
    try { history.replaceState(null, '', '#' + tab); } catch(e){}
    if(tab === 'hoy') cargarHoy();
    if(tab === 'chats') cargarChats();
    if(tab === 'asistente') cargarAsistente();
    if(tab === 'tablero') cargarTablero();
    if(tab === 'resumen'){ cargarStats(); cargarLeads(); }
    window.scrollTo(0, 0);
  }
  $('nav').addEventListener('click', function(e){ var b = e.target.closest('[data-tab]'); if(b) irA(b.getAttribute('data-tab')); });
  /* Recarga lo que se ve (y lo demás queda listo para cuando cambies de pestaña). */
  function recargarTodo(){
    if(tabActual === 'hoy') cargarHoy();
    if(tabActual === 'chats'){ cargarChats(); if(chatId) abrirChat(chatId); }
    if(tabActual === 'asistente') cargarAsistente();
    if(tabActual === 'tablero') cargarTablero();
    cargarStats(); cargarLeads();
  }

  /* ---------- stats + gráficos ---------- */
  function cargarStats(){
    api('/torre/api/stats').then(function(d){
      if(!d.ok) return;
      pintarStats(d);
    }).catch(function(){});
  }
  function pintarStats(d){
    $('tTotal').textContent = d.total;
    $('tHoy').textContent = d.hoy;
    $('tSemana').textContent = d.semana;
    $('tComp').textContent = d.compradores;
    var v = d.ventas || {};
    $('tVendido').textContent = num(v.total);
    $('tVentasN').textContent = MONEDA + ' · ' + (v.n || 0) + (v.n === 1 ? ' venta' : ' ventas');
    $('tNeto').textContent = num(v.neto);
    $('tCobrado').textContent = num(v.cobrado);
    $('tPorCobrar').textContent = num(v.por_cobrar);
    pintarDias(d.por_dia || []);
    pintarEmbudo(d.por_estado || []);
    pintarCanal(d.por_canal || []);
    pintarOrigen(d.origenes || []);
  }

  /* ---------- HOY (v1.3): lo que tienes que hacer hoy. Solo avisa; lo único que guarda es un teléfono. ---------- */
  var HOY = null;
  var NIVEL_TXT = { alto: 'Hoy', medio: 'Esta semana', bajo: 'Cuando puedas' };
  var TIPO_TXT = {
    asistente_error: 'Tu asistente tiene un problema',
    asistente_avisa: 'Tu asistente te necesita',
    asistente_preguntas: 'Lo que tu asistente no supo',
    chat_sin_responder: 'Chats sin responder',
    seguimiento_hoy: 'Mensajes de seguimiento que tocan hoy',
    cita_sin_resultado: 'Citas que ya pasaron sin resultado',
    calificado_sin_cita: 'Calificados que no han agendado',
    no_asistio: 'No asistieron: escríbeles para reagendar',
    agendo_sin_cita: 'En «Agendó» sin fecha de cita',
    seguimiento_sin_nota: 'En seguimiento sin nota',
    por_cobrar: 'Cobros pendientes',
    telefono: 'WhatsApp por confirmar',
    seguimiento_terminado: 'Terminaron el plan de seguimiento'
  };
  function hoyBtn(a, i, j){
    var cls = a.tipo === 'whatsapp' ? 'btn mini wa' : ((a.tipo === 'telefono' && a.telefono) || a.tipo === 'chat' || a.tipo === 'tab' ? 'btn mini' : 'btn ghost mini');
    return '<button type="button" class="' + cls + '" data-hi="' + i + '" data-ha="' + j + '">' + esc(a.texto) + '</button>';
  }
  function hoyItem(it, i){
    var h = '<div class="hitem ' + esc(it.nivel) + '">';
    h += '<div class="htt"><span class="chip nv-' + esc(it.nivel) + '">' + esc(NIVEL_TXT[it.nivel] || it.nivel) + '</span> ' + esc(it.titulo) + '</div>';
    if(it.detalle) h += '<div class="hdt">' + esc(it.detalle) + '</div>';
    var acc = (it.acciones || []).map(function(a, j){ return hoyBtn(a, 'p' + i, j); }).join('');
    var pideNumero = (it.acciones || []).some(function(a){ return a.tipo === 'telefono' && !a.telefono; });
    if(pideNumero) acc = '<input type="tel" class="hinp" id="htel-' + it.lead.id + '" placeholder="+57 300 123 4567">' + acc;
    if(acc) h += '<div class="acc">' + acc + '</div>';
    return h + '</div>';
  }
  function hoyCita(c, i){
    var h = '<div class="hcita' + (c.pasada ? ' pasada' : '') + '"><div class="hora">' + esc(c.hora) + '</div><div class="hqn">';
    h += '<div class="hn">' + esc(c.lead.name || '(sin nombre)') + '</div>';
    h += '<div><span class="chip st-' + esc(c.lead.status) + '">' + esc(NOMBRES[c.lead.status] || c.lead.status) + '</span>' + (c.pasada ? ' <span class="chip st-baja">ya pasó</span>' : '') + '</div>';
    var acc = (c.acciones || []).map(function(a, j){ return hoyBtn(a, 'a' + i, j); }).join('');
    if(acc) h += '<div class="acc">' + acc + '</div>';
    return h + '</div></div>';
  }
  function pintarHoy(r){
    HOY = r;
    var pend = r.pendientes || [], ag = r.agenda || [];
    $('hoyInfo').textContent = r.fecha + ' · revisado a las ' + r.hora;
    var b = $('badgeHoy'), urgentes = pend.filter(function(p){ return p.nivel === 'alto'; }).length;
    b.textContent = urgentes; b.hidden = !urgentes;
    var h = '';
    h += '<div class="tiles htiles">' +
      '<div class="tile"><div class="k">Citas hoy</div><div class="v">' + ag.length + '</div></div>' +
      '<div class="tile"><div class="k">Para hoy</div><div class="v">' + urgentes + '</div></div>' +
      '<div class="tile"><div class="k">Leads nuevos 24 h</div><div class="v">' + (r.nuevos || []).length + '</div></div></div>';
    h += '<div class="bloque"><h3>Tu agenda de hoy · ' + ag.length + '</h3>' + (ag.length ? '<div class="hagenda">' + ag.map(hoyCita).join('') + '</div>' : '<div class="empty" style="padding:14px 0;text-align:left;">Hoy no tienes citas registradas.</div>') + '</div>';
    var grupos = {}, orden = [];
    pend.forEach(function(it, i){ if(!grupos[it.tipo]){ grupos[it.tipo] = []; orden.push(it.tipo); } grupos[it.tipo].push(hoyItem(it, i)); });
    h += '<div class="bloque"><h3>Pendientes · ' + pend.length + '</h3>';
    if(!orden.length) h += '<div class="empty" style="padding:14px 0;text-align:left;">Nada pendiente: no se te está cayendo nadie.</div>';
    orden.forEach(function(t){ h += '<div class="hgrupo"><div class="hg">' + esc(TIPO_TXT[t] || t) + ' · ' + grupos[t].length + '</div>' + grupos[t].join('') + '</div>'; });
    h += '</div>';
    var tc = (r.telefonos && r.telefonos.corregidos) || [];
    if(tc.length) h += '<div class="bloque"><h3>WhatsApp corregidos (últimos 7 días) · ' + tc.length + '</h3>' + tc.map(function(t){ return '<div class="hitem bajo hlead" data-lead="' + t.lead + '"><div class="hdt"><b>' + esc(t.nombre || '(sin nombre)') + '</b>: ' + esc(t.antes || '—') + ' → ' + esc(t.despues) + ' · ' + esc(t.motivo) + (t.por === 'torre' ? '' : ' (solo)') + '</div></div>'; }).join('') + '</div>';
    var nv = r.nuevos || [];
    h += '<div class="bloque"><h3>Leads nuevos (24 h) · ' + nv.length + '</h3>' + (nv.length ? nv.map(function(l){ return '<div class="hitem bajo hlead" data-lead="' + l.id + '"><div class="hdt"><b>' + esc(l.name || '(sin nombre)') + '</b> <span class="chip st-' + esc(l.status) + '">' + esc(NOMBRES[l.status] || l.status) + '</span> ' + esc(rel(l.created_at)) + (l.source ? ' · ' + esc(l.source) : '') + '</div></div>'; }).join('') : '<div class="empty" style="padding:14px 0;text-align:left;">Sin leads nuevos en las últimas 24 horas.</div>') + '</div>';
    $('hoyRoot').innerHTML = h;
  }
  function cargarHoy(){
    if(!HOY) $('hoyRoot').innerHTML = '<div class="empty">Revisando tu CRM…</div>';
    api('/torre/api/hoy').then(function(d){
      if(d.ok) pintarHoy(d); else $('hoyRoot').innerHTML = '<div class="empty">No pude armar tu día. Toca Actualizar.</div>';
    }).catch(function(){ $('hoyRoot').innerHTML = '<div class="empty">No pude armar tu día. Revisa tu internet.</div>'; });
  }
  function hoyAccion(ref, j){
    if(!HOY) return;
    var it = ref.charAt(0) === 'a' ? (HOY.agenda || [])[Number(ref.slice(1))] : (HOY.pendientes || [])[Number(ref.slice(1))];
    var a = it && (it.acciones || [])[j]; if(!a) return;
    if(a.tipo === 'ficha'){ abrirFicha(a.lead); return; }
    if(a.tipo === 'chat'){ irAlChat(a.lead); return; }
    if(a.tipo === 'tab'){ irA(a.tab); return; }
    if(a.tipo === 'whatsapp'){ window.open(a.url, '_blank', 'noopener'); return; }
    if(a.tipo === 'telefono'){
      var tel = a.telefono || '';
      if(!tel){ var inp = $('htel-' + a.lead); tel = inp ? inp.value.trim() : ''; if(!tel){ if(inp) inp.focus(); return; } }
      post('/torre/api/lead/' + a.lead + '/telefono', { telefono: tel }).then(function(r){
        aviso(r.mensaje || (r.ok ? 'Número guardado.' : 'Ese número no sirve.'));
        if(r.ok){ cargarHoy(); cargarLeads(); }
      }).catch(function(){ aviso('No pude guardar el número. Revisa tu internet.'); });
    }
  }
  $('hoyRoot').addEventListener('click', function(e){
    var b = e.target.closest('[data-hi]');
    if(b){ hoyAccion(b.getAttribute('data-hi'), Number(b.getAttribute('data-ha'))); return; }
    var l = e.target.closest('.hlead'); if(l) abrirFicha(Number(l.getAttribute('data-lead')));
  });

  /* ---------- TABLERO (v1.3): el embudo en columnas, se arrastra con el mouse o con el dedo ---------- */
  var COLS = [
    { k:'curiosos', n:'Curiosos', c:'#8fb8e6', h:'Dejaron sus datos o te escribieron y todavía no califican. Nuevo, tibio y caliente van aquí con su chip.' },
    { k:'calificados', n:'Calificados', c:'#b79bf0', h:'Califican para tu oferta. El siguiente paso: que agenden.' },
    { k:'agendo', n:'Agendó', c:'#93d6c9', h:'Tienen cita contigo. Si llegó con fecha, la ves en tu hora.' },
    { k:'seguimiento', n:'Seguimiento', c:'#f0b3d6', h:'Ya hablaron contigo y lo están pensando. Aquí ves qué mensaje del plan les toca.' },
    { k:'compro', n:'Compró', c:'#7bc47f', h:'Venta registrada. Aquí ves lo que falta por cobrar.' },
    { k:'fuera', n:'Fuera', c:'#e07a7a', h:'No asistieron, no calificaron o pidieron que no les escribas más.' }
  ];
  var ESTADO_COL = { curiosos:'curioso', calificados:'calificado', agendo:'agendo', seguimiento:'seguimiento', compro:'comprador', fuera:'baja' };
  function pistaTarjeta(L){
    var st = L.status;
    if(st === 'comprador') return L.vendido ? '💵 ' + dinero(L.vendido) + ' · cobrado ' + num(L.cobrado) + (L.cobrado < L.vendido ? ' · falta ' + num(r2(L.vendido - L.cobrado)) : ' · pagado completo') : '💵 Sin venta registrada: ábrela y regístrala.';
    if(st === 'seguimiento'){
      var s = L.seg;
      if(!s) return '💬 Sin nota: abre la ficha y cuenta qué pasó en la llamada.';
      if(s.estado === 'hoy') return '📌 Hoy le toca el mensaje ' + s.n + ' de ' + s.de + ': ' + s.t;
      if(s.estado === 'terminado') return '🏁 Terminó el plan de ' + s.de + ' mensajes' + (L.nota ? ' · «' + L.nota + '»' : '');
      return '💬 Próximo mensaje (' + s.n + ' de ' + s.de + ') el ' + s.fecha + ': ' + s.t;
    }
    if(st === 'agendo') return L.cita ? (L.cita_pasada ? '📅 La cita fue el ' + L.cita + ': marca qué pasó' : '📅 Cita: ' + L.cita) : '📅 Agendó (sin fecha registrada)';
    if(st === 'calificado') return '✅ Calificó · todavía no agenda' + (L.cita ? ' · cita: ' + L.cita : '');
    if(st === 'no_asistio') return '🚫 No entró a la llamada' + (L.nota ? ' · «' + L.nota + '»' : '');
    if(st === 'no_calificado') return '❌ No calificó' + (L.nota ? ' · «' + L.nota + '»' : '');
    if(st === 'baja') return '🔕 Pidió que no le escriban más.';
    if(L.ult_msg) return (L.ult_rol === 'user' ? '💬 Dijo: ' : L.ult_via === 'asistente' ? '🤖 Tu asistente le escribió: ' : '↪ Le escribiste: ') + '«' + L.ult_msg.slice(0, 80) + (L.ult_msg.length > 80 ? '…' : '') + '»';
    if(L.source){ var so = String(L.source); return 'Llegó por ' + (so.length > 64 ? so.slice(0, 64) + '…' : so); }
    return L.channel === 'manual' ? 'Lo agregaste a mano.' : 'Dejó sus datos en tu página.';
  }
  function pintarTablero(d){
    $('board').innerHTML = COLS.map(function(c){
      var leads = (d.columnas || {})[c.k] || [];
      var cards = leads.map(function(L){
        var pista = pistaTarjeta(L);
        return '<div class="tcard" data-id="' + L.id + '" data-status="' + esc(L.status) + '" data-nombre="' + esc(L.name || '(sin nombre)') + '">' +
          '<div class="t"><span class="n">' + esc(L.name || '(sin nombre)') + '</span><span class="ch">' + esc(CANALES[L.channel] || L.channel) + '</span></div>' +
          '<div class="h' + (pista.indexOf('📌') === 0 ? ' hoy' : '') + '">' + esc(pista) + '</div>' +
          '<div class="f"><span class="chip st-' + esc(L.status) + '">' + esc(NOMBRES[L.status] || L.status) + '</span><span class="tm" title="' + esc(fmtFecha(L.last_seen)) + '">' + esc(rel(L.last_seen)) + '</span></div></div>';
      }).join('');
      return '<div class="col" data-col="' + c.k + '" style="--c:' + c.c + '"><div class="colh"><span class="dot"></span><span class="nm">' + c.n + '</span><span class="ct">' + leads.length + '</span></div><div class="hint">' + c.h + '</div><div class="cards">' + (cards || '<div class="vacio">Nadie por aquí.</div>') + '</div></div>';
    }).join('');
    $('tableroInfo').textContent = (d.total || 0) + ' leads · ' + new Date().toLocaleTimeString('es', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
  }
  function cargarTablero(){ api('/torre/api/tablero').then(function(d){ if(d.ok) pintarTablero(d); }).catch(function(){}); }
  function deshacerEstado(id, statusDe){
    post('/torre/api/lead/' + id + '/estado', { status: statusDe }).then(function(){ aviso('Deshecho: volvió a ' + (NOMBRES[statusDe] || statusDe) + '.'); recargarTodo(); }).catch(function(){ aviso('No se pudo deshacer. Revisa tu internet.'); });
  }
  /* Reglas al soltar: Seguimiento pide la nota, Compró abre la venta, Fuera pregunta por qué; el resto se mueve con «Deshacer». */
  function moverLead(card, colDe, colA){
    if(colDe === colA) return;
    var id = Number(card.getAttribute('data-id')), statusDe = card.getAttribute('data-status'), nombre = card.getAttribute('data-nombre');
    if(colA === 'seguimiento'){
      hoja('<h3>' + esc(nombre) + ' pasa a Seguimiento</h3><p>Es el mismo botón «Seguimiento» de la ficha. Cuenta qué le gustó, qué lo frena y qué quedó pendiente: con esa nota se arma su plan de 6 mensajes en 14 días.</p><textarea id="hNota" placeholder="Ej: su objeción es la inversión; le gustó la demo; lo revisa con su socio esta semana."></textarea><div class="row"><button class="btn ghost" type="button" id="hNo">Cancelar</button><button class="btn" type="button" id="hSi">Guardar y mover</button></div>', function(s){
        s.querySelector('#hNo').addEventListener('click', function(){ cerrarHoja(); cargarTablero(); });
        s.querySelector('#hNota').focus();
        s.querySelector('#hSi').addEventListener('click', function(){
          var bt = this, t = s.querySelector('#hNota').value.trim();
          if(!t){ s.querySelector('#hNota').focus(); return; }
          bt.disabled = true; bt.textContent = 'Guardando…';
          post('/torre/api/lead/' + id + '/resultado', { resultado: 'seguimiento', nota: t }).then(function(res){
            cerrarHoja(); aviso(nombre + ': ' + (res.mensaje || 'listo.')); recargarTodo();
          }).catch(function(){ bt.disabled = false; bt.textContent = 'Guardar y mover'; });
        });
      });
      return;
    }
    if(colA === 'compro'){
      abrirFicha(id, function(dr){
        var bv = dr.querySelector('#btnVentaNueva'); if(bv && !bv.hidden) bv.click();
        var f = dr.querySelector('#formVenta'); if(f) dr.scrollTop = f.offsetTop - 90;
      });
      aviso('Registra la venta en la ficha: con eso ' + nombre + ' pasa a Compró.');
      return;
    }
    if(colA === 'fuera'){
      hoja('<h3>' + esc(nombre) + ' sale del embudo</h3><p>Elige por qué. No asistió y No calificó son los mismos botones de la ficha.</p><div class="opts"><button class="btn ghost" type="button" data-v="no_asistio">🚫 No asistió a la llamada</button><button class="btn ghost" type="button" data-v="no_calificado">❌ No calificó</button><button class="btn ghost" type="button" data-v="baja">🔕 Baja: no escribirle más</button></div><label class="campo" style="margin-top:12px;">Nota (opcional)<textarea id="hNota" style="min-height:60px;"></textarea></label><div class="row"><button class="btn ghost" type="button" id="hNo">Cancelar</button></div>', function(s){
        s.querySelector('#hNo').addEventListener('click', function(){ cerrarHoja(); cargarTablero(); });
        var ops = s.querySelectorAll('[data-v]');
        for(var i = 0; i < ops.length; i++){
          (function(b){
            b.addEventListener('click', function(){
              var v = b.getAttribute('data-v'), t = s.querySelector('#hNota').value.trim();
              for(var j = 0; j < ops.length; j++) ops[j].disabled = true;
              var p = v === 'baja' ? post('/torre/api/lead/' + id + '/estado', { status: 'baja' }) : post('/torre/api/lead/' + id + '/resultado', { resultado: v, nota: t });
              p.then(function(res){
                cerrarHoja();
                aviso(nombre + ': ' + (res.mensaje || 'listo.'), v === 'baja' ? function(){ deshacerEstado(id, statusDe); } : null);
                recargarTodo();
              }).catch(function(){ for(var j = 0; j < ops.length; j++) ops[j].disabled = false; });
            });
          })(ops[i]);
        }
      });
      return;
    }
    post('/torre/api/lead/' + id + '/estado', { status: ESTADO_COL[colA] }).then(function(res){
      if(!res.ok){ aviso(res.mensaje || 'No se pudo mover.'); cargarTablero(); return; }
      aviso(nombre + ' ' + (res.mensaje || 'listo.'), function(){ deshacerEstado(id, statusDe); });
      recargarTodo();
    }).catch(function(){ aviso('No se pudo conectar. Revisa tu internet.'); cargarTablero(); });
  }
  /* Arrastre: con mouse basta mover 6 px; con el dedo hay que dejarlo quieto 350 ms (si no, la columna se desliza normal). */
  var drag = null;
  function colEn(x, y){ var el = document.elementFromPoint(x, y); return el ? el.closest('.col') : null; }
  function empezarDrag(e){
    drag.movido = true;
    var g = drag.card.cloneNode(true); g.classList.add('tghost'); g.style.width = drag.card.offsetWidth + 'px'; document.body.appendChild(g); drag.ghost = g;
    drag.card.classList.add('drag');
    try { drag.card.setPointerCapture(e.pointerId); } catch(err){}
    try { if(navigator.vibrate) navigator.vibrate(25); } catch(err){}
    moverGhost(e);
  }
  function moverGhost(e){
    if(!drag || !drag.ghost) return;
    drag.ghost.style.left = (e.clientX - drag.dx) + 'px'; drag.ghost.style.top = (e.clientY - drag.dy) + 'px';
    var col = colEn(e.clientX, e.clientY), cols = $('board').querySelectorAll('.col');
    for(var i = 0; i < cols.length; i++) cols[i].classList.toggle('over', cols[i] === col);
  }
  $('board').addEventListener('pointerdown', function(e){
    var card = e.target.closest('.tcard'); if(!card || e.button) return;
    var r = card.getBoundingClientRect();
    drag = { card: card, origen: card.closest('.col'), x0: e.clientX, y0: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, ghost: null, movido: false, timer: null, tacto: e.pointerType === 'touch' };
    if(drag.tacto){ var ev0 = e; drag.timer = setTimeout(function(){ if(drag && !drag.movido) empezarDrag(ev0); }, 350); }
  });
  $('board').addEventListener('pointermove', function(e){
    if(!drag) return;
    if(!drag.movido){
      var dist = Math.abs(e.clientX - drag.x0) + Math.abs(e.clientY - drag.y0);
      if(drag.tacto){ if(dist > 10){ clearTimeout(drag.timer); drag = null; } return; }
      if(dist < 6) return;
      empezarDrag(e);
    }
    moverGhost(e);
  });
  $('board').addEventListener('touchmove', function(e){ if(drag && drag.movido) e.preventDefault(); }, { passive: false });
  $('board').addEventListener('contextmenu', function(e){ if(drag) e.preventDefault(); });
  function finDrag(e){
    if(!drag) return;
    var d = drag; drag = null; clearTimeout(d.timer);
    var cols = $('board').querySelectorAll('.col');
    for(var i = 0; i < cols.length; i++) cols[i].classList.remove('over');
    if(d.ghost) d.ghost.remove();
    d.card.classList.remove('drag');
    if(e.type === 'pointercancel') return;
    if(!d.movido){ abrirFicha(Number(d.card.getAttribute('data-id'))); return; }
    var col = colEn(e.clientX, e.clientY);
    if(!col) return;
    var colA = col.getAttribute('data-col'), colDe = d.origen.getAttribute('data-col');
    if(colA === colDe) return;
    /* Mueve la tarjeta de una vez para que se sienta inmediato; el servidor confirma y se repinta. */
    if(colA !== 'seguimiento' && colA !== 'compro' && colA !== 'fuera'){ var cs = col.querySelector('.cards'), v = cs.querySelector('.vacio'); if(v) v.remove(); cs.insertBefore(d.card, cs.firstChild); }
    moverLead(d.card, colDe, colA);
  }
  $('board').addEventListener('pointerup', finDrag);
  $('board').addEventListener('pointercancel', finDrag);

  function pintarDias(rows){
    var mapa = {}; rows.forEach(function(r){ mapa[r.d] = r.n; });
    var dias = [], max = 0;
    for(var i = 29; i >= 0; i--){
      var iso = diaLocal(i), n = mapa[iso] || 0;
      if(n > max) max = n;
      dias.push({ iso: iso, n: n });
    }
    var W = 640, H = 170, padL = 30, padB = 22, padT = 12;
    var innerW = W - padL - 8, innerH = H - padT - padB;
    var bw = innerW / 30;
    var yMax = Math.max(4, Math.ceil(max * 1.15));
    var svg = [];
    svg.push('<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:auto;display:block;" role="img" aria-label="Leads por día, últimos 30 días">');
    for(var g = 1; g <= 3; g++){
      var gy = padT + innerH - (innerH * g / 3);
      svg.push('<line x1="' + padL + '" y1="' + gy + '" x2="' + (W-8) + '" y2="' + gy + '" stroke="rgba(255,255,255,0.06)" stroke-width="1"/>');
      svg.push('<text x="' + (padL - 6) + '" y="' + (gy + 3.5) + '" text-anchor="end" font-size="9" fill="#8f8d88" font-family="JetBrains Mono,monospace">' + Math.round(yMax * g / 3) + '</text>');
    }
    svg.push('<line x1="' + padL + '" y1="' + (padT + innerH) + '" x2="' + (W-8) + '" y2="' + (padT + innerH) + '" stroke="rgba(255,255,255,0.12)" stroke-width="1"/>');
    dias.forEach(function(dd, idx){
      var x = padL + idx * bw + 1.5;
      var w = Math.max(2, bw - 3);
      var h = dd.n === 0 ? 0 : Math.max(3, innerH * dd.n / yMax);
      var y = padT + innerH - h;
      svg.push('<g class="bar-hit" data-i="' + idx + '">');
      if(dd.n > 0){
        svg.push('<rect class="bar" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="2.5" fill="' + BRAND + '"/>');
        svg.push('<rect x="' + x + '" y="' + (padT + innerH - 1.5) + '" width="' + w + '" height="1.5" fill="' + BRAND + '"/>');
      } else {
        svg.push('<rect x="' + x + '" y="' + (padT + innerH - 2) + '" width="' + w + '" height="2" rx="1" fill="rgba(255,255,255,0.10)"/>');
      }
      svg.push('<rect x="' + (padL + idx * bw) + '" y="' + padT + '" width="' + bw + '" height="' + innerH + '" fill="transparent"/>');
      svg.push('</g>');
      if(idx % 5 === 0){
        svg.push('<text x="' + (x + w/2) + '" y="' + (H - 6) + '" text-anchor="middle" font-size="8.5" fill="#8f8d88" font-family="JetBrains Mono,monospace">' + etiquetaDia(dd.iso) + '</text>');
      }
    });
    svg.push('</svg>');
    var box = $('chartDias');
    box.innerHTML = svg.join('');
    var hits = box.querySelectorAll('.bar-hit');
    for(var j = 0; j < hits.length; j++){
      (function(el){
        el.addEventListener('mousemove', function(ev){
          var dd = dias[Number(el.getAttribute('data-i'))];
          ttShow('<span class="b">' + dd.n + '</span> lead' + (dd.n === 1 ? '' : 's') + ' <span class="m">· ' + etiquetaDia(dd.iso) + '</span>', ev.clientX, ev.clientY);
        });
        el.addEventListener('mouseleave', ttHide);
      })(hits[j]);
    }
  }

  function filasBarras(items, contenedor, tooltipUnidad){
    var max = 0;
    items.forEach(function(it){ if(it.n > max) max = it.n; });
    var html = items.map(function(it){
      var pct = max ? Math.round(it.n * 100 / max) : 0;
      return '<div class="hbar-row" data-tt="' + esc(it.label) + ': ' + it.n + '">' +
        '<div class="lbl">' + esc(it.label) + '</div>' +
        '<div class="track"><div class="fill' + (it.n === 0 ? ' zero' : '') + '" style="width:' + (it.n === 0 ? 2 : Math.max(2, pct)) + '%"></div></div>' +
        '<div class="num">' + it.n + '</div></div>';
    }).join('');
    contenedor.innerHTML = html || '<div class="empty">Sin datos todavía.</div>';
    var rows = contenedor.querySelectorAll('.hbar-row');
    for(var i = 0; i < rows.length; i++){
      (function(el){
        el.addEventListener('mousemove', function(ev){ ttShow('<span class="b">' + esc(el.getAttribute('data-tt')) + '</span> <span class="m">' + tooltipUnidad + '</span>', ev.clientX, ev.clientY); });
        el.addEventListener('mouseleave', ttHide);
      })(rows[i]);
    }
  }

  function pintarEmbudo(rows){
    var mapa = {}; rows.forEach(function(r){ mapa[r.status] = r.n; });
    var items = ESTADOS.map(function(st){ return { label: NOMBRES[st], n: mapa[st] || 0 }; });
    filasBarras(items, $('chartEmbudo'), 'leads');
  }
  function pintarCanal(rows){
    var items = rows.map(function(r){
      var lbl = r.channel === 'web' ? 'Web' : r.channel === 'manual' ? 'Manual' : r.channel === 'whatsapp' ? 'WhatsApp' : (r.channel.charAt(0).toUpperCase() + r.channel.slice(1));
      return { label: lbl, n: r.n };
    });
    filasBarras(items, $('chartCanal'), 'leads');
  }
  function pintarOrigen(rows){
    $('listaOrigen').innerHTML = rows.length
      ? rows.map(function(r){ return '<div class="src-row"><span class="s" title="' + esc(r.s) + '">' + esc(r.s) + '</span><span class="n">' + r.n + '</span></div>'; }).join('')
      : '<div class="empty">Cuando enciendas la pauta, aquí verás qué campaña trae cada lead.</div>';
  }

  /* ---------- tabla ---------- */
  function cargarLeads(){
    var ps = new URLSearchParams();
    if($('fEstado').value) ps.set('status', $('fEstado').value);
    if($('fCanal').value) ps.set('channel', $('fCanal').value);
    if($('fBuscar').value.trim()) ps.set('q', $('fBuscar').value.trim());
    ps.set('page', String(page));
    api('/torre/api/leads?' + ps.toString()).then(function(d){
      if(!d.ok) return;
      lastTotal = d.total;
      var tb = $('tbody');
      tb.innerHTML = (d.leads || []).map(function(L){
        var quien = esc(L.name || '(sin nombre)');
        var contacto = esc(L.email || L.phone || L.external_id || '');
        return '<tr data-id="' + L.id + '">' +
          '<td><span class="nm">' + quien + '</span><br><span class="em">' + contacto + '</span></td>' +
          '<td><span class="ch">' + esc(CANALES[L.channel] || L.channel) + '</span></td>' +
          '<td><span class="chip st-' + esc(L.status) + '">' + esc(NOMBRES[L.status] || L.status) + '</span></td>' +
          '<td><span class="src" title="' + esc(L.source || '') + '">' + esc(L.source || '—') + '</span></td>' +
          '<td><span class="tm" title="' + esc(fmtFecha(L.last_seen)) + '">' + rel(L.last_seen) + '</span></td>' +
        '</tr>';
      }).join('');
      $('emptyMsg').hidden = (d.leads || []).length > 0;
      var desde = lastTotal === 0 ? 0 : (page - 1) * LIMIT + 1;
      var hasta = Math.min(page * LIMIT, lastTotal);
      $('pagerInfo').textContent = desde + '–' + hasta + ' de ' + lastTotal;
      $('pgPrev').disabled = page <= 1;
      $('pgNext').disabled = hasta >= lastTotal;
      var trs = tb.querySelectorAll('tr');
      for(var i = 0; i < trs.length; i++){
        (function(tr){ tr.addEventListener('click', function(){ abrirFicha(Number(tr.getAttribute('data-id'))); }); })(trs[i]);
      }
    }).catch(function(){});
  }

  var buscarTimer = null;
  $('fEstado').addEventListener('change', function(){ page = 1; cargarLeads(); });
  $('fCanal').addEventListener('change', function(){ page = 1; cargarLeads(); });
  $('fBuscar').addEventListener('input', function(){ clearTimeout(buscarTimer); buscarTimer = setTimeout(function(){ page = 1; cargarLeads(); }, 350); });
  $('fLimpiar').addEventListener('click', function(){ $('fEstado').value = ''; $('fCanal').value = ''; $('fBuscar').value = ''; page = 1; cargarLeads(); });
  $('pgPrev').addEventListener('click', function(){ if(page > 1){ page--; cargarLeads(); } });
  $('pgNext').addEventListener('click', function(){ if(page * LIMIT < lastTotal){ page++; cargarLeads(); } });

  /* ---------- agregar lead a mano ---------- */
  function abrirModal(){
    $('nErr').textContent = '';
    $('modal').hidden = false; $('modalBg').hidden = false;
    setTimeout(function(){ $('nNombre').focus(); }, 60);
  }
  function cerrarModal(){
    $('modal').hidden = true; $('modalBg').hidden = true;
    $('nNombre').value = ''; $('nCorreo').value = ''; $('nTel').value = ''; $('nOrigen').value = '';
  }
  $('btnNuevo').addEventListener('click', abrirModal);
  $('nCancelar').addEventListener('click', cerrarModal);
  $('modalBg').addEventListener('click', cerrarModal);
  $('nGuardar').addEventListener('click', function(){
    var correo = $('nCorreo').value.trim(), tel = $('nTel').value.trim();
    if(!correo && !tel){ $('nErr').textContent = 'Pon al menos el correo o el WhatsApp.'; return; }
    api('/torre/api/lead/nuevo', { method: 'POST', body: {
      name: $('nNombre').value.trim() || null,
      email: correo || null,
      phone: tel || null,
      source: $('nOrigen').value.trim() || null
    }}).then(function(d){
      if(d.ok){ cerrarModal(); page = 1; recargarTodo(); aviso('Lead guardado.'); }
      else { $('nErr').textContent = 'No pude guardarlo. Revisa los datos.'; }
    }).catch(function(){});
  });

  /* ---------- ficha ---------- */
  function cerrarFicha(){ $('drawer').hidden = true; $('drawerBg').hidden = true; }
  $('drawerBg').addEventListener('click', cerrarFicha);
  document.addEventListener('keydown', function(e){ if(e.key === 'Escape'){ cerrarFicha(); cerrarModal(); cerrarHoja(); } });

  function primerNombre(nombre){
    var n = String(nombre || '').trim().split(' ')[0];
    if(n && (n === n.toUpperCase() || n === n.toLowerCase())) n = n.charAt(0).toUpperCase() + n.slice(1).toLowerCase();
    return n;
  }
  function saludoWa(nombre){
    var n = primerNombre(nombre);
    return 'Hola' + (n ? ' ' + n : '') + ', te escribo de ' + NEGOCIO + '.';
  }
  function eventoLegible(ev){
    var p = {}; try { p = JSON.parse(ev.payload || '{}') || {}; } catch(e){}
    var t = String(ev.type || '');
    if(t.indexOf('estado: ') === 0) return { txt: 'Pasó a «' + (NOMBRES[t.slice(8)] || t.slice(8)) + '»' + (p.de ? ' (estaba en «' + (NOMBRES[p.de] || p.de) + '»)' : '') + (p.por === 'asistente' ? ' · lo movió tu asistente' : '') };
    if(t === 'venta') return { txt: 'Venta registrada: ' + dinero(p.total) + (p.cuotas > 1 ? ' en ' + p.cuotas + ' cuotas' : ' de contado'), x: 'Te quedan ' + dinero(p.neto) + (p.primer_pago ? ' · pagó ' + dinero(p.primer_pago) + ' ese día' : '') };
    if(t === 'pago') return { txt: 'Pago recibido: ' + dinero(p.monto) };
    if(t === 'pago_borrado') return { txt: 'Borraste un pago de ' + dinero(p.monto) };
    if(t === 'venta_borrada') return { txt: 'Borraste una venta de ' + dinero(p.total) };
    if(t === 'telefono_corregido') return { txt: 'WhatsApp corregido: ' + (p.antes || '—') + ' → ' + (p.despues || ''), x: (p.por === 'torre' ? 'Lo corregiste tú' : 'Lo corrigió el CRM solo') + (p.motivo ? ' · ' + p.motivo : '') };
    if(t === 'respuestas') return { txt: 'Llenó el formulario' };
    if(t === 'cita') return { txt: 'Agendó una cita', x: p.inicio ? new Date(p.inicio).toLocaleString('es',{ timeZone:TZ, weekday:'long', day:'numeric', month:'long', hour:'numeric', minute:'2-digit', hour12:true }) + ' (tu hora)' : (p.texto || '') };
    if(t === 'resultado_llamada') return { txt: 'Resultado de la llamada: ' + (NOMBRES[p.resultado] || p.resultado || ''), x: p.nota ? String(p.nota).slice(0, 160) + (String(p.nota).length > 160 ? '…' : '') : '' };
    if(t === 'anuncio_whatsapp') return { txt: 'Te escribió desde un anuncio', x: p.titulo || '' };
    if(t === 'palabra_whatsapp') return { txt: 'Te escribió con una de tus palabras', x: p.palabra ? '«' + p.palabra + '»' : '' };
    if(t === 'asistente_aviso') return { txt: 'Tu asistente te avisó', x: p.motivo || '' };
    if(t === 'asistente_baja') return { txt: 'Pidió que no le escriban más' };
    if(t === 'nota_agregada') return { txt: 'Agregaste algo a la nota', x: p.texto ? String(p.texto).slice(0, 120) : '' };
    if(t === 'aviso_correo') return p.ok
      ? { txt: 'Te avisé por correo (' + (p.tipo === 'agendo' ? 'agendó' : p.tipo === 'asistente' ? 'tu asistente te necesita' : 'nuevo lead') + ')' }
      : { txt: 'El aviso por correo NO salió', x: p.error || '', mal: true };
    return { txt: t };
  }

  function botonListo(btn){
    var antes = btn.textContent;
    btn.textContent = '✓ Listo';
    setTimeout(function(){ btn.textContent = antes; }, 1300);
  }

  /* ---------- Venta y cobros (v1.3) ---------- */
  function htmlVentas(d){
    var ventas = d.ventas || [], L = d.lead || {}, h = [];
    h.push('<div class="sec">Venta</div>');
    if(!ventas.length && L.status === 'comprador') h.push('<div class="mail-msg" style="margin:0 0 8px;">Lo marcaste como comprador: registra cuánto te compró para llevar la cuenta de lo cobrado.</div>');
    ventas.forEach(function(v){
      var pagos = v.pagos || [];
      var pagado = r2(pagos.reduce(function(a, p){ return a + p.monto; }, 0));
      var falta = r2(Math.max(0, v.total - pagado));
      var pct = v.total ? Math.min(100, Math.round(pagado * 100 / v.total)) : 0;
      var estado = falta <= 0 ? 'Pagada completa ✓' : (v.cuotas > 1 ? pagos.length + ' de ' + v.cuotas + ' cuotas' : 'Pendiente de pago');
      var x = '<div class="venta">';
      x += '<div class="venta-h"><span>' + (v.cuotas > 1 ? 'Venta a ' + v.cuotas + ' cuotas' : 'Venta de contado') + ' · ' + esc(fmtFecha(v.created_at).split(',')[0]) + '</span><span class="chip st-comprador">' + esc(estado) + '</span></div>';
      x += '<div class="venta-nums"><div><div class="k">Total</div><div class="v">' + esc(dinero(v.total)) + '</div></div>' +
           '<div><div class="k">Comisiones</div><div class="v">' + esc(dinero(v.comision)) + '</div></div>' +
           '<div><div class="k">Te queda</div><div class="v gold">' + esc(dinero(r2(v.total - v.comision))) + '</div></div></div>';
      x += '<div class="barra"><div class="relleno" style="width:' + pct + '%"></div></div>';
      x += '<div class="venta-sub">Recibido ' + esc(dinero(pagado)) + ' de ' + esc(num(v.total)) + (falta > 0 ? ' · falta ' + esc(dinero(falta)) : '') + '</div>';
      pagos.forEach(function(p, i){
        x += '<div class="pago"><span class="t">' + esc(fmtFecha(p.created_at).split(',')[0]) + '</span><span class="m">' + (v.cuotas > 1 ? 'Cuota ' + (i + 1) + ' · ' : 'Pago · ') + esc(dinero(p.monto)) + '</span>' +
             '<button class="mini" type="button" data-borrar="pago" data-id="' + p.id + '">Borrar</button></div>';
      });
      if(falta > 0){
        var restantes = v.cuotas - pagos.length;
        var sugerido = restantes > 1 ? r2(falta / restantes) : falta;
        x += '<form class="pago-form" data-venta="' + v.id + '"><input inputmode="decimal" aria-label="Monto del pago" value="' + esc(num(sugerido)) + '">' +
             '<button class="btn" type="submit">+ Registrar pago</button></form>';
      }
      x += '<div style="margin-top:10px;"><button class="mini" type="button" data-borrar="venta" data-id="' + v.id + '">Borrar esta venta</button></div>';
      h.push(x + '</div>');
    });
    h.push('<button class="btn' + (ventas.length ? ' ghost' : '') + '" type="button" id="btnVentaNueva" style="width:100%;">' + (ventas.length ? '+ Registrar otra venta' : '💰 Registrar venta') + '</button>');
    h.push('<form id="formVenta" class="res-form" hidden>' +
      '<div class="campos2">' +
        '<label class="campo">Precio total (' + MONEDA + ')<input id="vTotal" inputmode="decimal" placeholder="Ej: 1.500"></label>' +
        '<label class="campo">Comisiones (' + MONEDA + ')<input id="vComision" inputmode="decimal" value="0"></label>' +
      '</div>' +
      '<div class="campos2">' +
        '<label class="campo">¿Cómo paga?<select id="vCuotas"><option value="1">De contado</option>' +
          [2,3,4,5,6,8,10,12].map(function(n){ return '<option value="' + n + '">' + n + ' cuotas</option>'; }).join('') + '</select></label>' +
        '<label class="campo">Ya pagó hoy (' + MONEDA + ')<input id="vPago" inputmode="decimal" value="0"></label>' +
      '</div>' +
      '<div class="mail-msg" style="margin:-2px 0 10px;">Comisiones: lo que se queda la pasarela de pago, el vendedor o el closer. Si no hay, déjalo en 0.</div>' +
      '<div class="resumen" id="vResumen"></div>' +
      '<button class="btn full" type="submit">Guardar venta</button>' +
      '<div id="vMsg" class="mail-msg"></div>' +
    '</form>');
    return h.join('');
  }
  function activarVentas(dr, id){
    var refrescar = function(msg){ if(msg) aviso(msg); abrirFicha(id); recargarTodo(); };
    var form = dr.querySelector('#formVenta'), bNueva = dr.querySelector('#btnVentaNueva');
    if(bNueva) bNueva.addEventListener('click', function(){ form.hidden = false; bNueva.hidden = true; dr.querySelector('#vTotal').focus(); });
    if(form){
      var fT = dr.querySelector('#vTotal'), fC = dr.querySelector('#vComision'), fQ = dr.querySelector('#vCuotas'), fP = dr.querySelector('#vPago');
      var pagoTocado = false;
      fP.addEventListener('input', function(){ pagoTocado = true; });
      var resumir = function(){
        var t = leerMonto(fT.value), q = Number(fQ.value) || 1;
        if(!pagoTocado && t > 0) fP.value = num(r2(t / q));
        var c = leerMonto(fC.value) || 0;
        dr.querySelector('#vResumen').innerHTML = t > 0
          ? 'Te queda <b>' + esc(dinero(r2(t - c))) + '</b>' + (q > 1 ? ' · ' + q + ' cuotas de ' + esc(dinero(r2(t / q))) : ' · de contado')
          : 'Escribe el precio total.';
      };
      [fT, fC, fP].forEach(function(el){ el.addEventListener('input', resumir); });
      fQ.addEventListener('change', resumir);
      resumir();
      form.addEventListener('submit', function(ev){
        ev.preventDefault();
        var msg = dr.querySelector('#vMsg'), boton = form.querySelector('button[type=submit]');
        var body = { total: leerMonto(fT.value), comision: leerMonto(fC.value) || 0, cuotas: Number(fQ.value) || 1, pago: leerMonto(fP.value) || 0 };
        if(!(body.total > 0)){ msg.className = 'mail-msg err'; msg.textContent = 'Escribe el precio total.'; fT.focus(); return; }
        boton.disabled = true; boton.textContent = 'Guardando…';
        post('/torre/api/lead/' + id + '/venta', body).then(function(res){
          if(!res.ok){ msg.className = 'mail-msg err'; msg.textContent = res.mensaje || 'No se pudo guardar.'; boton.disabled = false; boton.textContent = 'Guardar venta'; return; }
          refrescar(res.mensaje);
        }).catch(function(){ msg.className = 'mail-msg err'; msg.textContent = 'No pude conectar. Revisa tu internet.'; boton.disabled = false; boton.textContent = 'Guardar venta'; });
      });
    }
    var fPagos = dr.querySelectorAll('.pago-form');
    for(var i = 0; i < fPagos.length; i++){
      (function(f){
        f.addEventListener('submit', function(ev){
          ev.preventDefault();
          var b = f.querySelector('button'); b.disabled = true;
          post('/torre/api/venta/' + f.getAttribute('data-venta') + '/pago', { monto: leerMonto(f.querySelector('input').value) }).then(function(res){
            if(!res.ok){ b.disabled = false; aviso(res.mensaje || 'No se pudo guardar el pago.'); return; }
            refrescar(res.mensaje);
          }).catch(function(){ b.disabled = false; aviso('No pude conectar. Revisa tu internet.'); });
        });
      })(fPagos[i]);
    }
    /* Borrar pide doble toque, para no borrar por error. */
    var borrar = dr.querySelectorAll('[data-borrar]');
    for(var j = 0; j < borrar.length; j++){
      (function(b){
        var armado = false, tArm = null, txt = b.textContent;
        b.addEventListener('click', function(){
          if(!armado){ armado = true; b.classList.add('confirmar'); b.textContent = '¿Seguro? Toca otra vez'; tArm = setTimeout(function(){ armado = false; b.classList.remove('confirmar'); b.textContent = txt; }, 4000); return; }
          clearTimeout(tArm); b.disabled = true;
          post('/torre/api/' + b.getAttribute('data-borrar') + '/' + b.getAttribute('data-id') + '/borrar').then(function(res){ refrescar(res.mensaje); }).catch(function(){ b.disabled = false; });
        });
      })(borrar[j]);
    }
  }

  function abrirFicha(id, despues){
    api('/torre/api/lead/' + id).then(function(d){
      if(!d.ok) return;
      var L = d.lead || {};
      var html = [];
      html.push('<button class="close" type="button" aria-label="Cerrar">×</button>');
      html.push('<h3>' + esc(L.name || '(sin nombre)') + '</h3>');
      html.push('<div style="margin:6px 0 2px;"><span class="chip st-' + esc(L.status) + '">' + esc(NOMBRES[L.status] || L.status) + '</span> <span class="ch" style="margin-left:6px;">' + esc(CANALES[L.channel] || L.channel) + '</span></div>');
      var X = d.extra || {};
      var waLink = X.whatsapp ? 'https://wa.me/' + X.whatsapp.slice(1) + '?text=' + encodeURIComponent(saludoWa(L.name)) : '';
      if(waLink) html.push('<a class="wa-btn" target="_blank" rel="noopener" href="' + esc(waLink) + '">Escribirle por WhatsApp</a>');
      if(X.chat) html.push('<button class="btn ghost full" type="button" id="dChat" style="margin:6px 0 0;">💬 Ver chat' + (X.chat.sin_responder ? ' · espera tu respuesta' : '') + '</button>');
      html.push('<div class="fgrid">');
      if(X.cita) html.push('<div class="fitem ancho"><div class="k">📅 Cita (tu hora)</div><div class="v">' + esc(X.cita) + '</div></div>');
      html.push('<div class="fitem"><div class="k">Correo</div><div class="v">' + (L.email ? '<a href="mailto:' + esc(L.email) + '">' + esc(L.email) + '</a>' : '—') + '</div></div>');
      html.push('<div class="fitem"><div class="k">WhatsApp</div><div class="v">' +
        (waLink ? '<a target="_blank" rel="noopener" href="' + esc(waLink) + '">' + esc(X.whatsapp) + ' ↗</a>' : esc(L.phone || '—')) +
        '</div></div>');
      html.push('<div class="fitem"><div class="k">Origen</div><div class="v">' + esc(L.source || '—') + '</div></div>');
      html.push('<div class="fitem"><div class="k">Lead #</div><div class="v">' + L.id + '</div></div>');
      html.push('<div class="fitem"><div class="k">Llegó</div><div class="v">' + esc(fmtFecha(L.created_at)) + '</div></div>');
      html.push('<div class="fitem"><div class="k">Último visto</div><div class="v">' + esc(fmtFecha(L.last_seen)) + '</div></div>');
      html.push('</div>');
      /* WhatsApp por confirmar (v1.3): eliges el país con un toque o escribes el número completo. */
      var T = X.telefono;
      if(L.phone && !X.whatsapp && T){
        html.push('<div class="res-form" id="telFix"><div class="aviso-tel" style="margin:0 0 6px;">⚠️ Escribió ' + esc(L.phone) + ' y así no le llega ningún WhatsApp: ' + esc(T.motivo) + '.</div>' +
          '<div class="tel-fix">' + (T.opciones || []).map(function(o){ return '<button class="btn mini" type="button" data-tel="' + esc(o.telefono) + '">' + esc(o.pais) + ' ' + esc(o.telefono) + '</button>'; }).join('') + '</div>' +
          '<div class="tel-fix"><input type="tel" class="hinp" id="telOtro" placeholder="O escríbelo completo: +57 300 123 4567"><button class="btn ghost mini" type="button" id="telGuardar">Guardar</button></div>' +
          '<div class="mail-msg" id="telMsg"></div></div>');
      }

      var R = X.respuestas;
      if(R && Object.keys(R).length){
        html.push('<div class="sec">Respuestas del formulario</div><table class="resp">');
        Object.keys(R).forEach(function(k){ html.push('<tr><td class="k">' + esc(k) + '</td><td class="v">' + esc(R[k]) + '</td></tr>'); });
        html.push('</table>');
      }

      /* ---- Resultado de la llamada (lo marcas tú después de hablar con la persona) ---- */
      var evsTodos = d.events || [];
      var ult = null;
      evsTodos.some(function(ev){ if(ev.type === 'resultado_llamada'){ ult = ev; return true; } return false; });
      var pr = {}; if(ult){ try { pr = JSON.parse(ult.payload || '{}') || {}; } catch(e){} }
      html.push('<div class="sec">Resultado de la llamada</div>');
      if(ult && L.status === pr.resultado){
        html.push('<div class="res-actual">Marcado como <span class="chip st-' + esc(pr.resultado) + '">' + esc(NOMBRES[pr.resultado] || pr.resultado) + '</span> · ' + esc(fmtFecha(ult.created_at)) +
          (pr.nota ? '<span class="nota">' + esc(pr.nota) + '</span>' : '') + '</div>');
        html.push('<form id="formNota" class="res-form"><label class="campo">¿Se te quedó algo por fuera? Agrégalo aquí: se pega a la nota de arriba con la fecha<textarea id="nAgregar" placeholder="Ej: también le mostré la demo; lo que todavía no ve es cuánto le ahorra al mes."></textarea></label><button class="btn ghost full" type="submit" id="naGuardar">Agregar a la nota</button><div id="nMsg" class="mail-msg"></div></form>');
      }
      html.push('<div class="resultados">' + RESULTADOS.map(function(r){
        return '<button class="res' + (L.status === r.v ? ' activo' : '') + '" type="button" data-res="' + r.v + '">' + esc(r.t) + '</button>';
      }).join('') + '</div>');
      html.push('<form id="formResultado" class="res-form" hidden><label class="campo">¿Qué pasó en la llamada? Cuenta la objeción, qué le gustó, qué quedó pendiente y las fechas que mencionó: es la guía de tu seguimiento<textarea id="rNota" placeholder="Ej: su objeción es la inversión frente a contratar gente; le gustó la demo; quedó de revisar la propuesta con su esposa; tiene un evento en noviembre."></textarea></label><button class="btn full" type="submit" id="rGuardar">Guardar</button><div id="rMsg" class="mail-msg"></div></form>');
      if(L.status === 'seguimiento' && ult){
        var base = parseUTC(ult.created_at).getTime(), hoy = Date.now();
        html.push('<div class="sec">Plan de seguimiento · 6 toques en 14 días</div>');
        html.push('<div class="mail-msg" style="margin:0 0 4px;">Desde tu nota del ' + esc(fmtFecha(ult.created_at)) + '. Escríbele con el botón verde de WhatsApp. Cada toque aporta algo nuevo; si responde, conversa y sigue el plan solo si se queda callado.</div>');
        html.push('<ul class="plan">' + PLAN.map(function(p){
          var f = new Date(base + p.dia * 86400000);
          var paso = f.getTime() < hoy - 86400000, esHoy = Math.abs(f.getTime() - hoy) < 86400000;
          var fecha = f.toLocaleDateString('es', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short' });
          return '<li class="' + (paso ? 'paso' : '') + (esHoy ? ' hoy' : '') + '"><span class="d">día ' + p.dia + ' · ' + esc(fecha) + '</span><span><b>' + esc(p.t) + '.</b> ' + esc(p.d) + '</span></li>';
        }).join('') + '</ul>');
      }

      /* ---- Venta y cobros (v1.3) ---- */
      html.push(htmlVentas(d));

      html.push('<div class="sec">Cambiar estado</div>');
      html.push('<div style="display:flex;gap:8px;align-items:center;">');
      html.push('<select id="dEstado" class="dsel">');
      ESTADOS.forEach(function(st){
        html.push('<option value="' + st + '"' + (st === L.status ? ' selected' : '') + '>' + NOMBRES[st] + '</option>');
      });
      html.push('</select>');
      html.push('<button id="dGuardaEstado" class="btn ghost" type="button">Guardar</button>');
      html.push('</div>');

      html.push('<div class="sec">Notas</div>');
      html.push('<textarea id="dNotas" class="dnotas" placeholder="Apunta aquí lo importante de este lead…">' + esc(L.notes || '') + '</textarea>');
      html.push('<button id="dGuardaNotas" class="btn ghost" type="button" style="margin-top:8px;">Guardar notas</button>');

      html.push('<div class="sec">Aviso a tu correo</div>');
      html.push('<button id="dAviso" class="btn ghost" type="button">📧 Enviarme este lead al correo</button>');
      html.push('<div id="dAvisoMsg" class="mail-msg">' + (X.avisos ? 'Te llega con su WhatsApp, sus respuestas y el botón para escribirle.' : 'Los avisos por correo están apagados: falta configurar Brevo (mira el README).') + '</div>');

      var evs = d.events || [];
      var msgs = d.messages || [];
      html.push('<div class="sec">Conversación (' + (msgs.length >= 300 ? 'últimos 300' : msgs.length) + ')</div>');
      if(msgs.length){
        msgs.forEach(function(m){
          html.push('<div class="msg ' + (m.role === 'user' ? 'user' : 'assistant') + '">' + esc(m.content) + '<span class="t">' + esc(fmtFecha(m.created_at)) + '</span></div>');
        });
      } else {
        html.push('<div class="empty" style="padding:16px 0;">Sin mensajes — llegó por formulario o lo agregaste tú.</div>');
      }
      if(evs.length){
        html.push('<details class="eventos"><summary><span class="sec">Historia (' + evs.length + ')</span><span class="abrir">+ ver</span><span class="cerrar">− esconder</span></summary><div>');
        evs.forEach(function(ev){
          var e = eventoLegible(ev);
          html.push('<div class="ev' + (e.mal ? ' mal' : '') + '"><span class="t">' + esc(fmtFecha(ev.created_at)) + '</span><span>' + esc(e.txt) + (e.x ? '<span class="x">' + esc(e.x) + '</span>' : '') + '</span></div>');
        });
        html.push('</div></details>');
      }
      var dr = $('drawer');
      dr.innerHTML = html.join('');
      dr.querySelector('.close').addEventListener('click', cerrarFicha);
      var bC = dr.querySelector('#dChat'); if(bC) bC.addEventListener('click', function(){ irAlChat(id); });
      dr.querySelector('#dGuardaEstado').addEventListener('click', function(){
        var nuevo = dr.querySelector('#dEstado').value;
        api('/torre/api/lead/' + id + '/estado', { method: 'POST', body: { status: nuevo } }).then(function(r){
          if(r.ok){ botonListo(dr.querySelector('#dGuardaEstado')); recargarTodo(); }
        }).catch(function(){});
      });
      dr.querySelector('#dGuardaNotas').addEventListener('click', function(){
        var notas = dr.querySelector('#dNotas').value;
        api('/torre/api/lead/' + id + '/notas', { method: 'POST', body: { notes: notas } }).then(function(r){
          if(r.ok){ botonListo(dr.querySelector('#dGuardaNotas')); }
        }).catch(function(){});
      });
      dr.querySelector('#dAviso').addEventListener('click', function(){
        var b = dr.querySelector('#dAviso'), msg = dr.querySelector('#dAvisoMsg');
        b.disabled = true; b.textContent = 'Enviando…';
        api('/torre/api/lead/' + id + '/aviso', { method: 'POST', body: {} }).then(function(r){
          b.disabled = false; b.textContent = '📧 Enviarme este lead al correo';
          msg.textContent = r.mensaje || (r.ok ? 'Listo.' : 'No se pudo enviar.');
          msg.style.color = r.ok ? '' : '#e6a99a';
          if(r.ok) setTimeout(function(){ abrirFicha(id); }, 600);
        }).catch(function(){ b.disabled = false; b.textContent = '📧 Enviarme este lead al correo'; });
      });
      /* resultado de la llamada */
      var formR = dr.querySelector('#formResultado'), elegido = '';
      var botonesR = dr.querySelectorAll('[data-res]');
      for(var i = 0; i < botonesR.length; i++){
        (function(b){
          b.addEventListener('click', function(){
            for(var j = 0; j < botonesR.length; j++) botonesR[j].classList.remove('activo');
            b.classList.add('activo');
            elegido = b.getAttribute('data-res');
            formR.hidden = false;
            dr.querySelector('#rGuardar').textContent = 'Guardar: ' + NOMBRES[elegido];
            dr.querySelector('#rNota').focus();
          });
        })(botonesR[i]);
      }
      formR.addEventListener('submit', function(ev){
        ev.preventDefault();
        if(!elegido) return;
        var bR = dr.querySelector('#rGuardar'), mR = dr.querySelector('#rMsg');
        bR.disabled = true; bR.textContent = 'Guardando…';
        api('/torre/api/lead/' + id + '/resultado', { method: 'POST', body: { resultado: elegido, nota: dr.querySelector('#rNota').value } }).then(function(r){
          if(!r.ok){ bR.disabled = false; bR.textContent = 'Guardar: ' + NOMBRES[elegido]; mR.className = 'mail-msg err'; mR.textContent = r.mensaje || 'No se pudo guardar.'; return; }
          if(r.mensaje) aviso(r.mensaje);
          recargarTodo();
          abrirFicha(id, elegido === 'comprador' ? function(dr2){
            var bv = dr2.querySelector('#btnVentaNueva'); if(bv && !(dr2.querySelectorAll('.venta').length)) bv.click();
            var f = dr2.querySelector('#formVenta'); if(f && !f.hidden) dr2.scrollTop = f.offsetTop - 90;
          } : null);
        }).catch(function(){ bR.disabled = false; bR.textContent = 'Guardar: ' + NOMBRES[elegido]; mR.className = 'mail-msg err'; mR.textContent = 'No pude conectar. Revisa tu internet.'; });
      });
      var fN = dr.querySelector('#formNota');
      if(fN){
        fN.addEventListener('submit', function(ev){
          ev.preventDefault();
          var ta = dr.querySelector('#nAgregar'), bN = dr.querySelector('#naGuardar'), mN = dr.querySelector('#nMsg');
          var tx = ta.value.trim();
          if(!tx || bN.disabled) return;
          bN.disabled = true; bN.textContent = 'Guardando…';
          api('/torre/api/lead/' + id + '/nota', { method: 'POST', body: { texto: tx } }).then(function(r){
            if(!r.ok){ bN.disabled = false; bN.textContent = 'Agregar a la nota'; mN.className = 'mail-msg err'; mN.textContent = r.mensaje || 'No se pudo guardar.'; return; }
            abrirFicha(id);
          }).catch(function(){ bN.disabled = false; bN.textContent = 'Agregar a la nota'; mN.className = 'mail-msg err'; mN.textContent = 'No pude conectar. Revisa tu internet.'; });
        });
      }
      /* WhatsApp por confirmar */
      var guardarTel = function(tel){
        var mT = dr.querySelector('#telMsg');
        post('/torre/api/lead/' + id + '/telefono', { telefono: tel }).then(function(r){
          if(!r.ok){ mT.className = 'mail-msg err'; mT.textContent = r.mensaje || 'Ese número no sirve.'; return; }
          aviso(r.mensaje || 'Número guardado.'); recargarTodo(); abrirFicha(id);
        }).catch(function(){ mT.className = 'mail-msg err'; mT.textContent = 'No pude conectar. Revisa tu internet.'; });
      };
      var bTel = dr.querySelectorAll('[data-tel]');
      for(var k = 0; k < bTel.length; k++){
        (function(b){ b.addEventListener('click', function(){ guardarTel(b.getAttribute('data-tel')); }); })(bTel[k]);
      }
      var tG = dr.querySelector('#telGuardar');
      if(tG) tG.addEventListener('click', function(){ var v = dr.querySelector('#telOtro').value.trim(); if(v) guardarTel(v); else dr.querySelector('#telOtro').focus(); });
      activarVentas(dr, id);
      dr.hidden = false; $('drawerBg').hidden = false;
      dr.scrollTop = 0;
      if(despues) despues(dr);
    }).catch(function(){});
  }

${CHATS_JS}${ASIS_JS}
  /* ---------- arranque ---------- */
  /* Abre lo que diga el link: un chat (/torre#chat=12), una pestaña (/torre#tablero) o «Hoy». */
  function irAlLink(){
    var h = (location.hash || '').replace('#', ''), c = h.indexOf('chat=') === 0 ? Number(h.slice(5)) : 0;
    if(c > 0) irAlChat(c); else irA(h || 'hoy');
  }
  window.addEventListener('hashchange', function(){ if(!$('app').hidden) irAlLink(); });
  function entrar(){
    api('/torre/api/stats').then(function(d){
      if(d && d.ok){
        showApp();
        pintarStats(d);
        page = 1; cargarLeads();
        pulso(true);
        irAlLink();
      }
    }).catch(function(){});
  }

  function boot(){
    fetch('/torre/api/estado').then(function(r){ return r.json(); }).then(function(d){
      if(!d || !d.ok){ showLogin('No pude conectar. Recarga la página.'); return; }
      if(!d.configurada){ showSetup(); return; }
      if(!getKey()){ showLogin(''); return; }
      entrar();
    }).catch(function(){ showLogin('No pude conectar. Recarga la página.'); });
  }
  boot();
})();
</script>
</body>
</html>`;
}
