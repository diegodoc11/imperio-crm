// ============================================================
//  IMPERIO CRM · Piezas compartidas
//  El tipo Env, los helpers de base de datos y utilidades que
//  usan el Worker (index.ts), la Torre (torre.ts), los avisos (avisos.ts),
//  los chats de WhatsApp (whatsapp.ts) y tu asistente (asistente.ts).
// ============================================================

export const VERSION = "1.5.0";

export interface Env {
  DB: D1Database;
  BUSINESS_NAME?: string;
  BRAND_COLOR?: string;
  TIMEZONE?: string;
  PAIS_TELEFONO?: string; // indicativo de tu país ("57" = Colombia): completa los WhatsApp que llegan sin él
  MONEDA?: string; // en qué moneda vendes ("USD" por defecto): sale en las ventas y cobros de la Torre
  TORRE_KEY?: string; // opcional: clave fija por secreto (si no, se crea en la primera visita a /torre)
  // ---- Avisos a tu correo (opcional, por Brevo) ----
  BREVO_API_KEY?: string; // secreto
  AVISO_EMAIL?: string; // a dónde te llegan los avisos (secreto, para que tu correo no quede en GitHub)
  AVISO_REMITENTE?: string; // remitente verificado en Brevo (si está vacío, usa AVISO_EMAIL)
  AVISOS?: string; // cuándo avisarte: "nuevo,agendo" (por defecto) · "agendo" · "no"
  BREVO_LISTA_ID?: string; // opcional: id de tu lista de Brevo para meter ahí a cada lead con correo
  // ---- Chats de WhatsApp (opcional, por YCloud) ----
  YCLOUD_API_KEY?: string; // secreto: la llave de TU cuenta de YCloud
  YCLOUD_API?: string; // solo para pruebas: otra dirección en vez de https://api.ycloud.com/v2
  // ---- Tu asistente de WhatsApp (opcional, piensa con Claude) ----
  ANTHROPIC_API_KEY?: string; // secreto: la llave de TU cuenta de Claude (platform.claude.com)
  ANTHROPIC_API?: string; // solo para pruebas: otra dirección en vez de la de Anthropic
  AI?: Ai; // Workers AI de Cloudflare: pasa a texto las notas de voz (no necesita llave)
}

export const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*" },
  });

// Limpia un texto que viene de afuera: recorta espacios y limita el largo.
export const texto = (v: unknown, max = 300): string | null => {
  if (v == null) return null;
  const s = String(v).trim();
  return s ? s.slice(0, max) : null;
};

export const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

// ---------- El embudo ----------
export const ESTADOS_VALIDOS = [
  "nuevo", "curioso", "tibio", "caliente", "calificado", "agendo", "comprador", "baja",
  // Resultado de la llamada (v1.2): los marcas tú en la ficha después de hablar con la persona.
  "seguimiento", "no_calificado", "no_asistio",
];
// Lo que puedes marcar como resultado de una llamada (botones de la ficha).
export const ESTADOS_DE_LLAMADA = ["comprador", "seguimiento", "no_calificado", "no_asistio"];

// Orden del embudo: un formulario solo puede SUBIR a un lead, nunca bajarlo
// (si ya era comprador y vuelve a llenar el formulario, sigue siendo comprador).
export const RANGO: Record<string, number> = {
  nuevo: 0, curioso: 1, tibio: 2, caliente: 3, calificado: 4, agendo: 5, comprador: 6,
};
// (seguimiento / no_calificado / no_asistio no están en el ranking a propósito: si esa persona
//  vuelve a llenar tu formulario, el formulario manda y la ves otra vez en el embudo).

// Primer nombre con mayúscula inicial: la gente escribe "JHON YAURI" o "angel".
export function primerNombre(n: string | null | undefined): string {
  const p = (n || "").trim().split(/\s+/)[0] || "";
  if (p && (p === p.toUpperCase() || p === p.toLowerCase())) {
    return p.toLowerCase().replace(/(^|[-'])(\p{L})/gu, (_, sep: string, ch: string) => sep + ch.toUpperCase());
  }
  return p;
}

// ---------- WhatsApp: siempre con indicativo de país ----------
// La gente escribe su WhatsApp sin indicativo aunque se lo pidas (3001234567).
// Sin el +57 no se le puede escribir desde un link ni llamarlo desde otro país.
// Aquí se completa cuando NO hay ambigüedad; si no se puede saber el país,
// devuelve null y la Torre y el correo te avisan que lo confirmes.
//
// Celulares por país: largo del número sin indicativo y cómo empieza.
// "cero": en ese país la gente escribe un 0 adelante (0991234567 en Ecuador).
// "extra": dígito que WhatsApp exige después del indicativo (Argentina: +54 9).
const CELULARES: Record<string, { largo: number; inicio?: RegExp; cero?: boolean; extra?: string }> = {
  "57": { largo: 10, inicio: /^3/ }, //                 Colombia      300 123 4567
  "52": { largo: 10 }, //                               México        55 1234 5678
  "593": { largo: 9, inicio: /^9/, cero: true }, //     Ecuador       099 123 4567
  "51": { largo: 9, inicio: /^9/ }, //                  Perú          912 345 678
  "56": { largo: 9, inicio: /^9/ }, //                  Chile         9 1234 5678
  "58": { largo: 10, inicio: /^4/, cero: true }, //     Venezuela     0412 123 4567
  "54": { largo: 10, cero: true, extra: "9" }, //       Argentina     11 2345 6789
  "591": { largo: 8, inicio: /^[67]/ }, //              Bolivia
  "595": { largo: 9, inicio: /^9/, cero: true }, //     Paraguay      0981 123 456
  "598": { largo: 8, inicio: /^9/, cero: true }, //     Uruguay       094 123 456
  "506": { largo: 8 }, //                               Costa Rica
  "507": { largo: 8, inicio: /^6/ }, //                 Panamá
  "502": { largo: 8 }, //                               Guatemala
  "503": { largo: 8 }, //                               El Salvador
  "504": { largo: 8 }, //                               Honduras
  "505": { largo: 8 }, //                               Nicaragua
  "1": { largo: 10 }, //                                EE. UU., Canadá, Rep. Dominicana, Puerto Rico
  "34": { largo: 9, inicio: /^[67]/ }, //               España
  "55": { largo: 11 }, //                               Brasil
};

export function paisTelefono(env: Env): string {
  const p = String(env.PAIS_TELEFONO ?? "57").replace(/\D/g, "");
  return p || "57";
}

// Nombre de cada país, para los botones de «¿de qué país es?» de la Torre.
const NOMBRE_PAIS: Record<string, string> = {
  "57": "Colombia", "52": "México", "593": "Ecuador", "51": "Perú", "56": "Chile", "58": "Venezuela",
  "54": "Argentina", "591": "Bolivia", "595": "Paraguay", "598": "Uruguay", "506": "Costa Rica", "507": "Panamá",
  "502": "Guatemala", "503": "El Salvador", "504": "Honduras", "505": "Nicaragua", "1": "EE. UU. / Rep. Dominicana",
  "34": "España", "55": "Brasil",
};

export type EstadoTelefono = "ok" | "corregido" | "dudoso" | "invalido";
export interface OpcionPais { pais: string; telefono: string }
export interface Diagnostico {
  estado: EstadoTelefono;
  telefono: string | null; // el número bueno (ok / corregido); null si es dudoso o inválido
  opciones: OpcionPais[]; // si es dudoso: los países posibles, con el número ya armado
  motivo: string; // en palabras, para la Torre y la historia del lead
}

// ¿El número (sin indicativo) cabe como celular de ese país? Devuelve el número completo o null.
function comoCelularDe(pais: string, d: string): string | null {
  const p = CELULARES[pais];
  if (!p) return null;
  const cuerpo = (x: string) => x.length === p.largo && (!p.inicio || p.inicio.test(x));
  // Número local: 300 123 4567 (o 099 123 4567 donde se escribe el 0).
  const local = p.cero && d.startsWith("0") ? d.slice(1) : d;
  if (cuerpo(local)) return "+" + pais + (p.extra ?? "") + local;
  return null;
}

// Mira un número tal como lo escribió la persona y dice si sirve, si se pudo corregir solo
// o qué le falta. Lo aprendido con leads reales (v1.3):
//  - La gente escribe el "+" pero no el indicativo: "+3001234567". Antes se guardaba así y
//    ningún WhatsApp le llegaba. Ahora, si es un celular de TU país, se completa solo.
//  - Si el número no es de tu país, el CRM no adivina: te muestra los países posibles y tú
//    eliges con un toque en la pestaña «Hoy» (o en la ficha).
export function diagnosticarTelefono(raw: unknown, pais = "57"): Diagnostico {
  const limpio = String(raw ?? "").trim();
  if (!limpio) return { estado: "invalido", telefono: null, opciones: [], motivo: "sin número" };
  const conMas = limpio.startsWith("+") || limpio.startsWith("00");
  let d = limpio.replace(/\D/g, "");
  if (limpio.startsWith("00")) d = d.slice(2);
  if (conMas) d = d.replace(/^0+/, ""); // "+05 69…": el 0 sobra
  if (!d) return { estado: "invalido", telefono: null, opciones: [], motivo: "sin dígitos" };
  const p = CELULARES[pais];
  const nombre = NOMBRE_PAIS[pais] || "tu país";

  // 1) Celular de TU país sin indicativo (con o sin "+"): se completa solo.
  if (d.length <= 11) {
    const propio = comoCelularDe(pais, d);
    if (propio) {
      return {
        estado: "corregido", telefono: propio, opciones: [],
        motivo: conMas ? `escribió el + sin el ${pais} (celular de ${nombre})` : `celular de ${nombre} sin el ${pais}`,
      };
    }
  }
  // 2) Trae el indicativo de tu país pero le faltó el "+": 573001234567.
  if (!conMas && p && d.startsWith(pais)) {
    let resto = d.slice(pais.length);
    if (p.extra && resto.length === p.largo + p.extra.length && resto.startsWith(p.extra)) resto = resto.slice(p.extra.length);
    const propio = comoCelularDe(pais, resto);
    if (propio) return { estado: "corregido", telefono: propio, opciones: [], motivo: "le faltaba el +" };
  }
  // 3) Número internacional completo (11 a 15 dígitos): con "+" se confía; sin "+" solo le faltaba.
  if (d.length >= 11 && d.length <= 15) {
    const tel = "+" + d;
    if (conMas) return tel === limpio ? { estado: "ok", telefono: tel, opciones: [], motivo: "ya estaba bien" } : { estado: "corregido", telefono: tel, opciones: [], motivo: "se limpiaron espacios o ceros de sobra" };
    if (!d.startsWith("0")) return { estado: "corregido", telefono: tel, opciones: [], motivo: "le faltaba el +" };
  }
  if (d.length > 15) return { estado: "invalido", telefono: null, opciones: [], motivo: "tiene más dígitos de la cuenta" };

  // 4) Número nacional que NO es de tu país: ¿de qué países podría ser? Tú eliges.
  const posibles: Array<{ codigo: string; op: OpcionPais }> = [];
  for (const otro of Object.keys(CELULARES)) {
    if (otro === pais) continue;
    const tel = comoCelularDe(otro, d);
    if (tel) posibles.push({ codigo: otro, op: { pais: NOMBRE_PAIS[otro] || "+" + otro, telefono: tel } });
  }
  // Los países donde el celular empieza por un dígito fijo van primero: son más probables.
  posibles.sort((a, b) => (CELULARES[a.codigo].inicio ? 0 : 1) - (CELULARES[b.codigo].inicio ? 0 : 1));
  const opciones = posibles.map((x) => x.op);
  if (p && d.length === p.largo - 1 && (!p.inicio || p.inicio.test(d))) {
    return { estado: "invalido", telefono: null, opciones: [], motivo: `parece un celular de ${nombre} al que le falta un dígito` };
  }
  if (opciones.length) {
    return {
      estado: "dudoso", telefono: null, opciones: opciones.slice(0, 4),
      motivo: `no es un celular de ${nombre}; puede ser de ${opciones.slice(0, 4).map((o) => o.pais).join(", ")}`,
    };
  }
  return { estado: "invalido", telefono: null, opciones: [], motivo: `no parece un celular (${d.length} dígitos)` };
}

// "+573001234567" o null si no se puede saber el país.
export function normalizarTelefono(raw: unknown, pais = "57"): string | null {
  return diagnosticarTelefono(raw, pais).telefono;
}

// El mismo celular se puede escribir de dos formas en tres países, y WhatsApp usa una u otra:
// México (+52 / +521), Argentina (+54 / +549) y Brasil (con o sin el 9). Sin esto, quien dejó sus
// datos en tu formulario y luego te escribe por WhatsApp quedaría como dos personas distintas.
export function variantesTelefono(e164: string): string[] {
  const v = new Set<string>([e164]);
  let m: RegExpMatchArray | null;
  if ((m = e164.match(/^\+521(\d{10})$/))) v.add("+52" + m[1]);
  else if ((m = e164.match(/^\+52(\d{10})$/))) v.add("+521" + m[1]);
  else if ((m = e164.match(/^\+549(\d{10})$/))) v.add("+54" + m[1]);
  else if ((m = e164.match(/^\+54(\d{10})$/))) v.add("+549" + m[1]);
  else if ((m = e164.match(/^\+55(\d{2})9(\d{8})$/))) v.add("+55" + m[1] + m[2]);
  else if ((m = e164.match(/^\+55(\d{2})(\d{8})$/))) v.add("+55" + m[1] + "9" + m[2]);
  return [...v];
}

// La forma que guarda el CRM: México sin el 1 (así también la usan los formularios).
export function telefonoCanonico(e164: string): string {
  const m = e164.match(/^\+521(\d{10})$/);
  return m ? "+52" + m[1] : e164;
}

// Las últimas 7 cifras de un número, escrito como sea ("300 123-4567"). Tiene su propio índice (index.ts):
// así buscar por número no recorre todos tus leads. Si lo cambias aquí, cámbialo también en schema.sql.
export const FIN_TELEFONO =
  "substr(replace(replace(replace(replace(replace(phone,' ',''),'-',''),'(',''),')',''),'.',''),-7)";

// Guarda el número bueno en la ficha y lo deja en la historia (evento `telefono_corregido`).
export async function aplicarTelefono(
  env: Env, leadId: number, telefono: string, por: "automatico" | "torre", motivo = ""
): Promise<{ ok: boolean; telefono?: string; mensaje?: string }> {
  const d = diagnosticarTelefono(telefono, paisTelefono(env));
  if (!d.telefono) return { ok: false, mensaje: "Ese número no sirve: " + d.motivo + ". Escríbelo con el indicativo, ej. +57 300 123 4567." };
  const lead = await env.DB.prepare("SELECT phone FROM leads WHERE id = ?").bind(leadId).first<{ phone: string | null }>();
  if (!lead) return { ok: false, mensaje: "No encontré ese lead." };
  if (lead.phone === d.telefono) return { ok: true, telefono: d.telefono };
  await env.DB.prepare("UPDATE leads SET phone = ? WHERE id = ?").bind(d.telefono, leadId).run();
  await registrarEvento(env, leadId, "telefono_corregido", { antes: lead.phone, despues: d.telefono, por, motivo: motivo || d.motivo });
  return { ok: true, telefono: d.telefono };
}

// Barrido de la base: corrige solos los que no tienen duda y separa los que necesitan tu toque.
// Corre cada vez que abres la pestaña «Hoy» (no hace falta programar nada).
export interface TelefonoRevisado {
  lead: number; nombre: string | null; status: string; antes: string;
  estado: EstadoTelefono; despues?: string; opciones?: OpcionPais[]; motivo: string;
}
const SQL_SOSPECHOSOS =
  "phone IS NOT NULL AND phone <> '' AND (phone NOT LIKE '+%' OR length(phone) < 12 OR phone LIKE '+0%' OR phone LIKE '% %' OR phone LIKE '%-%')";

export async function corregirTelefonos(env: Env): Promise<{ corregidos: TelefonoRevisado[]; dudosos: TelefonoRevisado[]; invalidos: TelefonoRevisado[] }> {
  const out = { corregidos: [] as TelefonoRevisado[], dudosos: [] as TelefonoRevisado[], invalidos: [] as TelefonoRevisado[] };
  const filas = await env.DB.prepare(
    `SELECT id, name, phone, status FROM leads WHERE ${SQL_SOSPECHOSOS} AND status <> 'baja' ORDER BY id DESC LIMIT 200`
  ).all<{ id: number; name: string | null; phone: string; status: string }>();
  const pais = paisTelefono(env);
  for (const l of filas.results ?? []) {
    const d = diagnosticarTelefono(l.phone, pais);
    const base: TelefonoRevisado = { lead: l.id, nombre: l.name, status: l.status, antes: l.phone, estado: d.estado, motivo: d.motivo };
    if (d.telefono && d.telefono !== l.phone) {
      await aplicarTelefono(env, l.id, d.telefono, "automatico", d.motivo);
      out.corregidos.push({ ...base, estado: "corregido", despues: d.telefono });
    } else if (d.estado === "dudoso") {
      out.dudosos.push({ ...base, opciones: d.opciones });
    } else if (d.estado === "invalido") {
      out.invalidos.push(base);
    }
  }
  return out;
}

// Link que abre el chat de WhatsApp con un saludo ya escrito.
export function linkWhatsApp(e164: string | null, saludo = ""): string | null {
  if (!e164) return null;
  return "https://wa.me/" + e164.slice(1) + (saludo ? "?text=" + encodeURIComponent(saludo) : "");
}

// ---------- Moneda de tus ventas ----------
export function moneda(env: Env): string {
  const m = String(env.MONEDA || "USD").trim().toUpperCase();
  return /^[A-Z]{3}$/.test(m) ? m : "USD";
}

// ---------- Fechas en TU zona horaria ----------
export function zonaHoraria(env: Env): string {
  const tz = env.TIMEZONE || "America/Bogota";
  return /^[A-Za-z0-9_+\/-]+$/.test(tz) ? tz : "America/Bogota";
}

// "lunes, 28 de septiembre, 3:00 p. m." en la zona horaria del negocio.
export function fechaLegible(iso: string, tz: string): string {
  try {
    return new Intl.DateTimeFormat("es", {
      weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", hour12: true, timeZone: tz,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

// ---------- Colores de marca: del hex del negocio salen las variantes ----------
export function colorValido(c: string | undefined): string {
  return c && /^#[0-9a-fA-F]{6}$/.test(c) ? c.toLowerCase() : "#cdb68c";
}
export function canal(hex: string, i: number): number {
  return parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
}
function aHex(r: number, g: number, b: number): string {
  const h = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
  return "#" + h(r) + h(g) + h(b);
}
export function haciaBlanco(hex: string, p: number): string {
  const [r, g, b] = [canal(hex, 0), canal(hex, 1), canal(hex, 2)];
  return aHex(r + (255 - r) * p, g + (255 - g) * p, b + (255 - b) * p);
}
export function haciaNegro(hex: string, p: number): string {
  return aHex(canal(hex, 0) * (1 - p), canal(hex, 1) * (1 - p), canal(hex, 2) * (1 - p));
}

// ---------- CRM: una fila en `leads` por persona ----------
export interface UpsertInput {
  channel: string;
  externalId: string;
  name?: string | null;
  source?: string | null;
  phone?: string | null;
  email?: string | null;
}

export async function upsertLead(env: Env, i: UpsertInput): Promise<{ id: number; status: string }> {
  const row = await env.DB.prepare(
    `INSERT INTO leads (channel, external_id, name, source, phone, email)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(channel, external_id) DO UPDATE SET
       last_seen = datetime('now'),
       name   = COALESCE(excluded.name,  leads.name),
       phone  = COALESCE(excluded.phone, leads.phone),
       email  = COALESCE(excluded.email, leads.email),
       source = COALESCE(leads.source, excluded.source)
     RETURNING id, status`
  )
    .bind(i.channel, i.externalId, i.name ?? null, i.source ?? null, i.phone ?? null, i.email ?? null)
    .first<{ id: number; status: string }>();
  if (!row) throw new Error("upsertLead: la base de datos no devolvió la fila");
  return row;
}

// Alguien te escribió primero por WhatsApp (ya es un lead) y después llena tu formulario, o lo agregas
// a mano: es la MISMA persona. No se duplica: conserva su chat y queda con los datos del formulario.
// `yaExiste` = el id del lead que ya tiene ese correo en ese canal (si lo hay): ahí se juntan las dos fichas.
export async function adoptarLeadDeWhatsApp(
  env: Env, channel: string, externalId: string, phone: string | null, yaExiste: number | null
): Promise<void> {
  if (!phone || !phone.startsWith("+") || channel === "whatsapp") return;
  const v = variantesTelefono(phone);
  // Si lo habías quitado por «personal» y ahora deja sus datos, vuelve a guardarse.
  await env.DB.prepare(`DELETE FROM wa_ignorados WHERE telefono IN (${v.map(() => "?").join(",")})`).bind(...v).run();
  const l = await env.DB.prepare(
    `SELECT id, status, notes FROM leads WHERE phone IN (${v.map(() => "?").join(",")}) AND channel = 'whatsapp' ORDER BY last_seen DESC LIMIT 1`
  ).bind(...v).first<{ id: number; status: string; notes: string | null }>();
  if (!l || l.id === yaExiste) return;
  if (!yaExiste) {
    await env.DB.prepare("UPDATE OR IGNORE leads SET channel = ?, external_id = ? WHERE id = ?").bind(channel, externalId, l.id).run();
    return;
  }
  // Ya había otra ficha con ese correo: su chat, su historia y sus ventas pasan a esa ficha.
  const a = await env.DB.prepare("SELECT l.status, c.lead_id AS chat FROM leads l LEFT JOIN chats c ON c.lead_id = l.id WHERE l.id = ?")
    .bind(yaExiste).first<{ status: string; chat: number | null }>();
  if (!a || a.chat) return; // ya tiene un chat con otro número: se dejan separadas
  const temprano = ["nuevo", "curioso", "tibio", "caliente"];
  await env.DB.batch([
    env.DB.prepare("DELETE FROM as_chats WHERE lead_id = ?").bind(yaExiste), // vale cómo iba el chat
    ...["messages", "events", "ventas", "wa_mensajes", "as_chats", "as_preguntas", "chats"].map((t) =>
      env.DB.prepare(`UPDATE ${t} SET lead_id = ? WHERE lead_id = ?`).bind(yaExiste, l.id)),
    env.DB.prepare("UPDATE leads SET status = ?, notes = COALESCE(NULLIF(notes, ''), ?) WHERE id = ?")
      .bind(temprano.includes(a.status) && l.status !== "nuevo" ? l.status : a.status, l.notes, yaExiste),
    env.DB.prepare("DELETE FROM leads WHERE id = ?").bind(l.id),
  ]);
}

export async function registrarEvento(env: Env, leadId: number, type: string, payload?: unknown): Promise<void> {
  await env.DB.prepare("INSERT INTO events (lead_id, type, payload) VALUES (?, ?, ?)")
    .bind(leadId, type, payload === undefined ? null : JSON.stringify(payload))
    .run();
}

// Último evento de un tipo, con su payload ya convertido de JSON.
async function ultimoEvento<T>(env: Env, leadId: number, type: string): Promise<T | null> {
  const r = await env.DB.prepare(
    "SELECT payload FROM events WHERE lead_id = ? AND type = ? ORDER BY id DESC LIMIT 1"
  )
    .bind(leadId, type)
    .first<{ payload: string | null }>();
  if (!r?.payload) return null;
  try {
    return JSON.parse(r.payload) as T;
  } catch {
    return null;
  }
}

export type Respuestas = Record<string, string>;
export interface Cita {
  inicio?: string; // ISO (lo manda cal.com u otra agenda)
  texto?: string; // si la fecha llegó en texto libre, tal cual
}

export const ultimasRespuestas = (env: Env, leadId: number) => ultimoEvento<Respuestas>(env, leadId, "respuestas");
export const ultimaCita = (env: Env, leadId: number) => ultimoEvento<Cita>(env, leadId, "cita");

// La cita lista para mostrar: en TU hora si llegó con fecha exacta.
export function citaLegible(c: Cita | null, tz: string): string | null {
  if (!c) return null;
  if (c.inicio) return fechaLegible(c.inicio, tz);
  return c.texto ? `${c.texto} (como la escribió el lead)` : null;
}

// Ficha completa de un lead (datos + conversación). Los últimos 300 mensajes: la conversación
// completa, por partes, está en la pestaña «Chats».
export async function getLeadContext(env: Env, id: number) {
  const lead = await env.DB.prepare("SELECT * FROM leads WHERE id = ?").bind(id).first();
  if (!lead) return null;
  const msgs = await env.DB.prepare(
    "SELECT role, content, created_at FROM (SELECT id, role, content, created_at FROM messages WHERE lead_id = ? ORDER BY id DESC LIMIT 300) ORDER BY id ASC"
  )
    .bind(id)
    .all();
  return { lead, messages: msgs.results ?? [] };
}
