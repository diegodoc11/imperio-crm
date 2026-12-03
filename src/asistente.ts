// ============================================================
//  IMPERIO CRM · Tu asistente de WhatsApp (v1.5)
//  El motor: responde cuando te escriben, vuelve a escribir cuando no contestan y te avisa si te necesita.
//
//  - alEntrar        : llegó un mensaje. Responde en menos de medio minuto.
//  - alLlegarLead    : alguien dejó sus datos en tu formulario. Programa el primer mensaje.
//  - correrAsistente : el reloj, cada 5 minutos (wrangler.jsonc → triggers). Reintenta y hace seguimiento.
//
//  Lo que cuida siempre:
//  - Primero anota lo pendiente y después trabaja: si algo se corta, el reloj lo retoma.
//  - Cada mensaje lleva una marca única: nunca sale dos veces.
//  - Si respondes tú, se hace a un lado. Si piden que no les escriban, no les vuelve a escribir.
//  - Nunca manda un link, un correo o un número que no esté en tu memoria.
//  - Topes: por persona, por día y en dólares.
//
//  Cómo habla está en asistente-guion.ts. La IA, en ia.ts. La pantalla, en asistente-ui.ts.
// ============================================================

import {
  normalizarTelefono, paisTelefono, variantesTelefono, zonaHoraria, texto, ESTADOS_VALIDOS, RANGO, type Cita, type Env, type Respuestas,
} from "./crm";
import { enviarMensaje, leerConfig, llaveYC, traerMedia, AUDIO_SIN_OIR, VENTANA_MS, type ConfigWa, type Entrada, type Media } from "./whatsapp";
import {
  aMemoria, aSql, cambiarEstado, deSql, diaLocal, enHorario, leerAsistente, numeroDePlantilla, ponerConfig, porQueNo, proximaApertura,
  sentenciaEstado, siguienteToque, sinTildes, DIA_MIN, type CambioAs, type ConfigAs, type EstadoAs, type Memoria, type PlantillaUso,
} from "./asistente-datos";
import {
  datoInventado, duracion, guionFijo, guionVariable, historial, leerSalida, nombreLimpio, pulir, ESQUEMA_SALIDA,
  type FilaMsg, type LeadGuion, type Salida,
} from "./asistente-guion";
import { ErrorIA, ERROR_TUYO, hayLlaveIA, pensar, transcribir } from "./ia";
import { avisoAsistente } from "./avisos";

const MIN = 60000, HORA = 60 * MIN;
const ESPERA_RAFAGA = 5500; // la gente escribe en pedazos: espera unos segundos y responde todo junto
const TOPE_HORA = 25, TOPE_DIA = 50; // mensajes a una misma persona (dos robots hablando entre ellos, por ejemplo)
const TOPE_RESPUESTAS = 600, TOPE_PRIMEROS = 40, TOPE_PLANTILLAS = 150; // por día, entre todos
const REINTENTOS = [3, 5, 10, 20, 40, 60]; // minutos
const PAUSA_PASADO = 12 * HORA; // cuando te pasa el chat
const SIGUE = new Set(["nuevo", "curioso", "tibio", "caliente", "calificado"]); // etapas a las que les vuelve a escribir

const espera = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// ---------- Lo que necesita saber de un chat ----------
export interface Chat extends Omit<EstadoAs, "lead_id" | "avisar_at"> {
  id: number; name: string | null; email: string | null; phone: string | null; status: string; channel: string; source: string | null;
  entrante_at: string | null; sin_responder: number; destino: string | null; ult_user: number | null;
}
export const leerChat = (env: Env, id: number): Promise<Chat | null> => env.DB.prepare(
  `SELECT l.id, l.name, l.email, l.phone, l.status, l.channel, l.source, c.entrante_at, COALESCE(c.sin_responder, 0) AS sin_responder, c.destino,
     (SELECT m.id FROM messages m JOIN wa_mensajes w ON w.message_id = m.id
      WHERE m.lead_id = l.id AND m.role = 'user' AND w.tipo NOT IN ('reaction','unsupported','borrado') ORDER BY m.id DESC LIMIT 1) AS ult_user,
     a.modo, COALESCE(a.baja, 0) AS baja, a.pausa, a.avisar, a.pendiente, COALESCE(a.intentos, 0) AS intentos, a.borrador, a.fallo,
     a.ancla, COALESCE(a.paso, 0) AS paso, a.proximo, a.resumen
   FROM leads l LEFT JOIN chats c ON c.lead_id = l.id LEFT JOIN as_chats a ON a.lead_id = l.id WHERE l.id = ?`
).bind(id).first<Chat>();

interface Contexto {
  filas: FilaMsg[]; memoria: Memoria; respuestas: Respuestas | null; cita: Cita | null;
  previo: string | null; hay: boolean; uso: Uso; hora: number; dia: number;
}
async function contexto(env: Env, x: Chat, externo: string): Promise<Contexto> {
  const ahora = Date.now();
  const rs = await env.DB.batch([
    env.DB.prepare(
      `SELECT m.id, m.role, m.content, m.created_at, w.via, w.tipo, w.estado, w.id AS wa, CASE WHEN w.tipo = 'audio' THEN w.media END AS media
       FROM messages m LEFT JOIN wa_mensajes w ON w.message_id = m.id WHERE m.lead_id = ? ORDER BY m.id DESC LIMIT 46`
    ).bind(x.id),
    env.DB.prepare("SELECT value FROM config WHERE key = 'as_memoria'"),
    env.DB.prepare("SELECT type, payload FROM events WHERE lead_id = ? AND type IN ('respuestas','cita') ORDER BY id DESC LIMIT 10").bind(x.id),
    env.DB.prepare("SELECT estado FROM wa_mensajes WHERE externo = ?").bind(externo),
    sentenciaUso(env),
    env.DB.prepare("SELECT COALESCE(SUM(created_at > ?1), 0) AS hora, COUNT(*) AS dia FROM wa_mensajes WHERE lead_id = ?2 AND via = 'asistente' AND created_at > ?3")
      .bind(aSql(ahora - HORA), x.id, aSql(ahora - 24 * HORA)),
  ]);
  const ev = (rs[2].results ?? []) as { type: string; payload: string | null }[];
  const ultimo = <T>(tipo: string): T | null => {
    try { return JSON.parse(ev.find((e) => e.type === tipo)?.payload ?? "null") as T; } catch { return null; }
  };
  const n = (rs[5].results?.[0] ?? { hora: 0, dia: 0 }) as { hora: number; dia: number };
  const previo = rs[3].results?.[0] as { estado: string | null } | undefined;
  return {
    filas: (rs[0].results ?? []) as unknown as FilaMsg[], memoria: aMemoria((rs[1].results?.[0] as { value?: string } | undefined)?.value),
    respuestas: ultimo<Respuestas>("respuestas"), cita: ultimo<Cita>("cita"), hay: !!previo, previo: previo?.estado ?? null,
    uso: aUso(rs[4].results?.[0]), hora: n.hora, dia: n.dia,
  };
}

// ---------- Cuánto va hoy ----------
export interface Uso { respuestas: number; seguimientos: number; primeros: number; pruebas: number; usd: number }
const aUso = (r: unknown): Uso => ({ respuestas: 0, seguimientos: 0, primeros: 0, pruebas: 0, usd: 0, ...((r as Partial<Uso>) ?? {}) });
export const sentenciaUso = (env: Env) =>
  env.DB.prepare("SELECT respuestas, seguimientos, primeros, pruebas, usd FROM as_uso WHERE dia = ?").bind(diaLocal(Date.now(), zonaHoraria(env)));
export const usoHoy = async (env: Env): Promise<Uso> => aUso(await sentenciaUso(env).first());
export function sumarUso(env: Env, u: Partial<Uso>): D1PreparedStatement {
  return env.DB.prepare(
    `INSERT INTO as_uso (dia, respuestas, seguimientos, primeros, pruebas, usd) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(dia) DO UPDATE SET respuestas = respuestas + excluded.respuestas, seguimientos = seguimientos + excluded.seguimientos,
       primeros = primeros + excluded.primeros, pruebas = pruebas + excluded.pruebas, usd = usd + excluded.usd`
  ).bind(diaLocal(Date.now(), zonaHoraria(env)), u.respuestas ?? 0, u.seguimientos ?? 0, u.primeros ?? 0, u.pruebas ?? 0, u.usd ?? 0);
}

// ---------- Avisarte ----------
const evento = (env: Env, lead: number, tipo: string, payload?: unknown) =>
  env.DB.prepare("INSERT INTO events (lead_id, type, payload) VALUES (?, ?, ?)").bind(lead, tipo, payload === undefined ? null : JSON.stringify(payload));

// Queda marcado en el chat y en Hoy, y te llega un correo (si tienes los avisos activos).
async function avisar(env: Env, cfg: ConfigAs, x: Chat, motivo: string, extra: CambioAs = {}): Promise<void> {
  await env.DB.batch([
    sentenciaEstado(env, x.id, { ...extra, avisar: motivo, avisar_at: aSql(Date.now()) }),
    evento(env, x.id, "asistente_aviso", { motivo }),
  ]);
  await correoDeAviso(env, cfg, x, motivo, x.resumen, true);
}
// Si ya tienes un aviso de este chat sin mirar, solo te escribe otra vez cuando dejó de atenderlo por algo nuevo.
async function correoDeAviso(env: Env, cfg: ConfigAs, x: Chat, motivo: string, resumen: string | null, urgente: boolean): Promise<void> {
  if (x.avisar && (!urgente || x.avisar === motivo)) return;
  await avisoAsistente(env, { nombre: cfg.perfil.nombre, origen: cfg.origen, lead: x, motivo, resumen });
}
// Algo del asistente está fallando para todos (la llave, el saldo, una plantilla): se ve en la Torre y
// te llega un correo, máximo uno al día por cada problema.
async function anotarError(env: Env, cfg: ConfigAs, codigo: string, mensaje: string): Promise<void> {
  const tz = zonaHoraria(env);
  if (cfg.error?.codigo === codigo && diaLocal(Date.parse(cfg.error.at), tz) === diaLocal(Date.now(), tz)) return;
  cfg.error = { codigo, mensaje, at: new Date().toISOString() };
  await ponerConfig(env, "as_error", JSON.stringify(cfg.error));
  await avisoAsistente(env, { nombre: cfg.perfil.nombre, origen: cfg.origen, lead: null, motivo: mensaje, resumen: null });
}

// ---------- «No me escriban más» ----------
// Aquí solo lo que no deja dudas: el mensaje completo es eso. Todo lo demás lo decide la IA leyendo la conversación
// («no quiero que me escriba un robot, pásame a una persona», «no me escriban más, mejor llámenme»).
const CORTESIA = /\b(?:(?:muchas|mil) gracias|no gracias|gracias|por favor|porfa(?:vor)?|porfis|hola|buen(?:os|as)? (?:dias?|tardes|noches)|buenas|(?:ya )?no me interesa(?: nada)?|no estoy interesad[oa]|(?:les?|te) (?:pido|agradezco|ruego|solicito) que|disculp(?:a|e|en|as)|perdon|senor(?:es|as?|itas?)?|amig[oa]s?|en serio|de verdad|ok|listo|bueno|pero|entonces|solo|y|ya)\b/g;
const PIDE_BAJA = new RegExp("^(?:" + [
  "no me (?:escrib(?:a|as|an)|contact(?:e|es|en)|molest(?:e|es|en))(?: nunca)?(?: mas)?(?: (?:a|en|por) (?:este|mi) (?:numero|whatsapp|celular|telefono))?",
  "no me (?:mand|envi)(?:e|es|en) (?:mas )?mensajes(?: mas)?",
  "no quiero (?:recibir )?(?:mas )?mensajes(?: (?:tuyos|suyos|de ustedes))?(?: mas)?",
  "no quiero que me (?:escrib(?:a|as|an)|contact(?:e|es|en))(?: nunca)?(?: mas)?",
  "no (?:me )?vuelva[sn]? a (?:escribir|contactar|mandar mensajes|molestar)(?:me)?(?: nunca)?(?: mas)?",
  "no me sig(?:a|as|an) (?:escribiendo|contactando|mandando mensajes|molestando)",
  "dej(?:a|e|en) de (?:escribir|contactar|molestar)(?:me)?",
  "dej(?:a|e|en) de (?:mandar|enviar)me mensajes",
  "dej(?:a|e|en)me (?:en paz|tranquil[oa]|quiet[oa])",
  "(?:borr|elimin|sac|saqu|quit)(?:a|e|en)me de (?:la|tu|su) (?:base(?: de datos)?|lista de (?:contactos|mensajes|difusion))",
  "(?:borr|elimin)(?:a|e|en) mi (?:numero|contacto)",
  "stop|unsubscribe",
].join("|") + ")$");
export function quiereBaja(t: string): boolean {
  if (t.length > 200) return false;
  return PIDE_BAJA.test(sinTildes(t).replace(/[^\p{L}\p{N}]+/gu, " ").replace(CORTESIA, " ").replace(/\s+/g, " ").trim());
}

const motivoBaja = (cfg: ConfigAs, callado: boolean) =>
  `Pidió no recibir más mensajes. ${callado ? "No le respondí" : "Me despedí"} y no le vuelvo a escribir. Si lo entendí mal, toca «${callado ? "Que lo atienda " + cfg.perfil.nombre : "No pidió eso"}».`;

// callado: lo estás atendiendo tú (o el mensaje llegó tarde), así que no se despide.
async function darDeBaja(env: Env, cfg: ConfigAs, x: Chat, callado: boolean): Promise<void> {
  let motivo = motivoBaja(cfg, callado);
  await env.DB.batch([
    sentenciaEstado(env, x.id, { baja: 1, proximo: null, pendiente: null, intentos: 0, borrador: null, fallo: null, avisar: motivo, avisar_at: aSql(Date.now()) }),
    evento(env, x.id, "asistente_aviso", { motivo }),
    ...sentenciasBaja(env, x),
  ]);
  if (!callado && !(await despedir(env, cfg, x))) {
    motivo = motivoBaja(cfg, true);
    await env.DB.prepare("UPDATE as_chats SET avisar = ? WHERE lead_id = ? AND avisar IS NOT NULL").bind(motivo, x.id).run();
  }
  await correoDeAviso(env, cfg, x, motivo, x.resumen, false);
}
async function despedir(env: Env, cfg: ConfigAs, x: Chat): Promise<boolean> {
  const t = {
    tu: "Listo, no te vuelvo a escribir. Si algún día necesitas algo, aquí estamos.",
    usted: "Listo, no le vuelvo a escribir. Si algún día necesita algo, aquí estamos.",
    vos: "Listo, no te vuelvo a escribir. Si algún día necesitás algo, acá estamos.",
  }[cfg.perfil.trato];
  return (await enviarMensaje(env, await leerConfig(env), { leadId: x.id, texto: t, via: "asistente", externo: `as-${x.id}-${x.ult_user}`, ms: 8000 })).ok;
}

// La misma persona puede tener dos fichas (dos correos, un solo número). Lo que pida vale para todas.
const numeroDe = (env: Env, x: Chat): string[] => {
  const t = normalizarTelefono(x.destino?.startsWith("+") ? x.destino : x.phone, paisTelefono(env));
  return t ? variantesTelefono(t) : [];
};
const marcas = (v: string[]) => v.map(() => "?").join(",");
function susFichas(env: Env, x: Chat): { donde: string; v: (string | number)[] } {
  const v = numeroDe(env, x);
  return { donde: v.length ? `(id = ? OR phone IN (${marcas(v)}))` : "id = ?", v: [x.id, ...v] };
}
function sentenciasBaja(env: Env, x: Chat): D1PreparedStatement[] {
  const f = susFichas(env, x), cambian = `${f.donde} AND status NOT IN ('comprador','baja')`;
  return [
    evento(env, x.id, "asistente_baja"),
    env.DB.prepare(`INSERT INTO as_chats (lead_id, baja) SELECT id, 1 FROM leads WHERE ${f.donde} ON CONFLICT(lead_id) DO UPDATE SET baja = 1, proximo = NULL`).bind(...f.v),
    env.DB.prepare(`INSERT INTO events (lead_id, type, payload) SELECT id, 'estado: baja', json_object('de', status, 'por', 'asistente') FROM leads WHERE ${cambian}`).bind(...f.v),
    env.DB.prepare(`UPDATE leads SET status = 'baja' WHERE ${cambian}`).bind(...f.v),
  ];
}
// Se entendió mal (o la persona volvió): todo queda como estaba antes de la baja.
export async function quitarBaja(env: Env, x: Chat): Promise<void> {
  const f = susFichas(env, x);
  const rs = await env.DB.prepare(
    `SELECT id, (SELECT e.payload FROM events e WHERE e.lead_id = leads.id AND e.type = 'estado: baja' ORDER BY e.id DESC LIMIT 1) AS antes
     FROM leads WHERE ${f.donde} AND status = 'baja' LIMIT 10`
  ).bind(...f.v).all<{ id: number; antes: string | null }>();
  const q = [env.DB.prepare(`UPDATE as_chats SET baja = 0 WHERE lead_id IN (SELECT id FROM leads WHERE ${f.donde})`).bind(...f.v)];
  for (const l of rs.results ?? []) {
    let antes: { de?: string; por?: string } = {};
    try { antes = (JSON.parse(l.antes ?? "{}") as typeof antes) ?? {}; } catch { /* sin dato */ }
    if (l.id !== x.id && antes.por !== "asistente") continue; // a esa la moviste tú
    const etapa = antes.de && antes.de !== "baja" && ESTADOS_VALIDOS.includes(antes.de) ? antes.de : "curioso";
    q.push(env.DB.prepare("UPDATE leads SET status = ? WHERE id = ? AND status = 'baja'").bind(etapa, l.id), evento(env, l.id, "estado: " + etapa, { de: "baja", por: "torre" }));
  }
  await env.DB.batch(q);
}

// ---------- Notas de voz ----------
// Las cortas se escuchan al llegar. Las que se demoran las termina de escuchar el reloj, que sí tiene tiempo.
const ESPERA_VOZ = 11000; // cuánto espera antes de dejársela al reloj
const VOZ_CORTA = 300_000; // hasta unos 2 minutos; más larga no alcanza en los 30 segundos que da Cloudflare
const VOZ_RELOJ = 110000; // y cuánto la espera el reloj

// Lo que dice la nota: "" si no se pudo, null si se deja para el reloj.
async function escuchar(env: Env, e: Entrada, maxBytes = Infinity): Promise<string | null> {
  if (!e.media) return "";
  const r = await traerMedia(env, e.media).catch(() => null);
  if (!r?.ok) return "";
  const bytes = new Uint8Array(await r.arrayBuffer());
  return bytes.length > maxBytes ? null : transcribir(env, bytes);
}
// La deja escrita en el chat. Si no se pudo oír, lo anota para no volver a intentarlo.
function sentenciasVoz(env: Env, e: Entrada, t: string): D1PreparedStatement[] {
  if (!t) return [env.DB.prepare("UPDATE wa_mensajes SET media = ? WHERE id = ? AND tipo = 'audio'").bind(JSON.stringify({ ...e.media, sorda: 1 }), e.wa)];
  const nuevo = "🎤 " + t;
  return [
    env.DB.prepare("UPDATE messages SET content = ? WHERE id = ? AND content = ?").bind(nuevo, e.mensaje, e.texto),
    env.DB.prepare("UPDATE wa_mensajes SET media = ? WHERE id = ? AND tipo = 'audio'").bind(JSON.stringify({ ...e.media, pie: t }), e.wa),
    env.DB.prepare("UPDATE chats SET ult_texto = ? WHERE lead_id = ? AND ult_texto = ?").bind(nuevo.replace(/\s+/g, " ").slice(0, 160), e.lead, e.texto),
  ];
}
async function oirAlLlegar(env: Env, e: Entrada): Promise<void> {
  if (!env.AI || !e.media) return;
  const t = await escuchar(env, e, VOZ_CORTA);
  if (t !== null) await env.DB.batch(sentenciasVoz(env, e, t));
}
// ¿Este mensaje tuyo le respondió a la persona? No cuenta lo que falló, una campaña, ni la bienvenida
// automática de la app de WhatsApp (sale en los 5 segundos siguientes al mensaje).
function respondioAlgo(f: FilaMsg, antes: FilaMsg | undefined): boolean {
  if (f.estado === "failed" || (f.via === "api" && f.tipo === "template")) return false;
  const ms = antes?.role === "user" ? deSql(f.created_at) - deSql(antes.created_at) : -1;
  return !(f.via === "celular" && ms >= 0 && ms <= 5000);
}
// Las notas sin escuchar de lo último que escribió la persona (las filas vienen de la más nueva a la más vieja).
function porOir(env: Env, lead: number, filas: FilaMsg[]): Entrada[] {
  const l: Entrada[] = [];
  if (!env.AI) return l;
  for (let i = 0; i < filas.length; i++) {
    const f = filas[i];
    if (f.role !== "user") { if (respondioAlgo(f, filas[i + 1])) break; continue; }
    if (f.tipo !== "audio" || f.content !== AUDIO_SIN_OIR || !f.media || !f.wa) continue;
    let media: Media | null = null;
    try { media = JSON.parse(f.media) as Media; } catch { /* dañado */ }
    if (media && !media.sorda) l.push({ lead, mensaje: f.id, wa: f.wa, texto: f.content, tipo: f.tipo, media, creado: f.created_at });
  }
  return l.slice(0, 3);
}
async function oirConCalma(env: Env, notas: Entrada[]): Promise<void> {
  const t = await Promise.all(notas.map((n) => Promise.race([escuchar(env, n).catch(() => ""), espera(VOZ_RELOJ).then(() => null)])));
  const q = notas.flatMap((n, i) => (t[i] === null ? [] : sentenciasVoz(env, n, t[i] as string)));
  if (q.length) await env.DB.batch(q);
}

// ============================================================
//  TE ESCRIBIERON
// ============================================================
export async function alEntrar(env: Env, e: Entrada): Promise<void> {
  const inicio = Date.now();
  const cfg = await leerAsistente(env);
  if (!cfg.encendido || !hayLlaveIA(env)) return;
  const x = await leerChat(env, e.lead);
  if (!x || x.ult_user !== e.mensaje) return; // ya llegó otro mensaje: ese se encarga
  const no = await porQueNo(env, cfg, x, x);
  if (no) {
    if (no === "baja") {
      const motivo = (x.baja ? "Había pedido no recibir mensajes" : "Está en «Baja»") + " y volvió a escribir. Respóndele tú.";
      if (x.avisar !== motivo) await avisar(env, cfg, x, motivo);
    } else if (x.proximo) await cambiarEstado(env, x.id, { proximo: null });
    return;
  }
  const llego = deSql(e.creado), cierra = llego + VENTANA_MS - 10 * MIN, tz = zonaHoraria(env), pausa = deSql(x.pausa);
  const limpio: CambioAs = { proximo: null, paso: 0, intentos: 0, borrador: null, fallo: null };
  if (quiereBaja(e.texto)) return darDeBaja(env, cfg, x, pausa > inicio || inicio - llego > 2 * HORA);
  // Un mensaje que llegó muy tarde (YCloud estuvo caído) lo miras tú.
  if (inicio - llego > 2 * HORA) return cambiarEstado(env, x.id, { ...limpio, pendiente: null });

  // La nota de voz se pasa a texto mientras tanto (solo en los chats que atiende el asistente).
  const voz = e.tipo === "audio" ? oirAlLlegar(env, e).catch((err) => console.error("Nota de voz:", err)) : null;
  let cuando = inicio + 3 * MIN, ya = true;
  if (pausa > inicio) {
    // Lo estás atendiendo tú. Si al terminar la pausa nadie le ha respondido, lo retoma.
    if (x.avisar || pausa > cierra) { await cambiarEstado(env, x.id, { ...limpio, pendiente: null }); await voz; return; }
    cuando = pausa; ya = false;
  } else if (cfg.ritmo.responde === "horario" && !enHorario(inicio, cfg.ritmo, tz)) {
    cuando = proximaApertura(inicio, cfg.ritmo, tz); ya = false;
    if (cuando > cierra) {
      await avisar(env, cfg, x, "Escribió fuera de tu horario y WhatsApp se cierra antes de que abras. Respóndele tú.", { ...limpio, pendiente: null });
      await voz;
      return;
    }
  }
  await cambiarEstado(env, x.id, { ...limpio, pendiente: aSql(cuando) });
  if (!ya) { await voz; return; }
  await Promise.all([espera(ESPERA_RAFAGA), voz && Promise.race([voz, espera(ESPERA_VOZ)])]);
  // Cloudflare da 30 segundos en total: si se fue el tiempo, sigue el reloj en unos minutos.
  const queda = inicio + 23000 - Date.now();
  if (queda >= 6000) await atender(env, cfg, e.lead, { mensaje: e.mensaje, ms: Math.min(17000, queda) });
  await voz;
}

// Alguien dejó sus datos en tu formulario por primera vez: programa el primer mensaje (con plantilla aprobada).
export async function alLlegarLead(env: Env, leadId: number): Promise<void> {
  const cfg = await leerAsistente(env), r = cfg.ritmo, tz = zonaHoraria(env);
  if (!cfg.encendido || !r.primero || !r.permiso || !cfg.plantillas.primero) return;
  const x = await leerChat(env, leadId);
  if (!x || x.entrante_at || x.modo === "no" || x.baja || !SIGUE.has(x.status) || !normalizarTelefono(x.phone, paisTelefono(env)) || (await otraFicha(env, x))) return;
  let t = Date.now() + r.primero_espera * MIN;
  if (!enHorario(t, r, tz)) t = proximaApertura(t, r, tz);
  // Tu formulario es público: si llega una avalancha, no se programa más de lo que sale en ese día.
  const dia = diaLocal(t, tz);
  const rs = await env.DB.batch([
    env.DB.prepare("SELECT proximo FROM as_chats WHERE proximo IS NOT NULL AND paso = -1 LIMIT 200"),
    env.DB.prepare("SELECT primeros FROM as_uso WHERE dia = ?").bind(dia),
  ]);
  const cola = ((rs[0].results ?? []) as { proximo: string }[]).filter((f) => diaLocal(deSql(f.proximo), tz) === dia).length;
  if (cola + ((rs[1].results?.[0] as { primeros?: number } | undefined)?.primeros ?? 0) >= TOPE_PRIMEROS) {
    if (!cfg.error) await anotarError(env, cfg, "primeros", `Llegaron muchas personas nuevas y tu asistente le escribe primero a máximo ${TOPE_PRIMEROS} por día. A las demás, escríbeles tú: están en Hoy.`);
    return;
  }
  await cambiarEstado(env, leadId, { paso: -1, proximo: aSql(t), ancla: null, intentos: 0 });
}

// ¿Esta persona ya está en otra ficha con el mismo número (dejó otro correo) y ahí ya hablaron, se le va a escribir
// o pidió que no? Entonces no se le escribe «por primera vez».
async function otraFicha(env: Env, x: Chat): Promise<boolean> {
  const v = numeroDe(env, x);
  if (!v.length) return false;
  return !!(await env.DB.prepare(
    `SELECT 1 AS si FROM leads l LEFT JOIN chats c ON c.lead_id = l.id LEFT JOIN as_chats a ON a.lead_id = l.id
     WHERE l.id <> ? AND (l.phone IN (${marcas(v)}) OR l.id IN (SELECT lead_id FROM chats WHERE destino IN (${marcas(v)})))
       AND (c.lead_id IS NOT NULL OR l.status = 'baja' OR a.baja = 1 OR a.modo = 'no' OR a.proximo IS NOT NULL) LIMIT 1`
  ).bind(x.id, ...v, ...v).first());
}

// ---------- Pensar la respuesta ----------
export interface Pensado { s: Salida; usd: number; malo: string }
export async function pensarRespuesta(env: Env, cfg: ConfigAs, o: {
  memoria: Memoria; lead: LeadGuion; filas: FilaMsg[]; respuestas: Respuestas | null; cita: Cita | null; resumen: string | null;
  nota?: string; ms: number; reintentos?: number;
}): Promise<Pensado> {
  const fijo = guionFijo(cfg, o.memoria);
  const r = await pensar(env, {
    modelo: cfg.modelo, fijo,
    variable: guionVariable({
      ahora: Date.now(), tz: zonaHoraria(env), lead: o.lead, respuestas: o.respuestas, cita: o.cita, resumen: o.resumen,
      primera: !o.filas.some((f) => f.via === "asistente" && f.estado !== "failed"),
    }),
    mensajes: historial(o.filas, cfg.perfil.dueno || "el equipo", o.nota), esquema: ESQUEMA_SALIDA, ms: o.ms, reintentos: o.reintentos,
  });
  const s = leerSalida(r.texto);
  if (s) s.mensaje = s.responder ? pulir(s.mensaje, cfg) : "";
  if (!s || (s.responder && !s.mensaje)) throw Object.assign(new ErrorIA("vacia", "La IA devolvió una respuesta que no se pudo leer."), { usd: r.usd });
  // Los links y números que tú mismo le escribiste a la persona también valen.
  const tuyo = o.filas.filter((f) => f.role !== "user" && f.via !== "asistente").map((f) => f.content).join("\n");
  const malo = s.mensaje ? datoInventado(s.mensaje, fijo + "\n" + tuyo, o.filas.map((f) => f.content).join("\n")) : "";
  return { s, usd: r.usd, malo };
}
const notaDato = (d: string) => `Tu respuesta anterior no se envió: traía «${d.slice(0, 120)}», que no está en la memoria. Escríbela de nuevo sin ese dato. Si hace falta, di que lo confirmas y llena no_supe.`;

// ---------- Responder un chat pendiente ----------
interface Turno { mensaje?: number; ms: number; reintentos?: number; paciente?: boolean }
export async function atender(env: Env, cfg: ConfigAs, leadId: number, o: Turno): Promise<void> {
  const x = await leerChat(env, leadId);
  if (!x || !x.pendiente || (o.mensaje && x.ult_user !== o.mensaje)) return; // respondiste tú, o llegó otro mensaje
  const soltar = (c: CambioAs) => cambiarSi(env, x, "pendiente", { pendiente: null, intentos: 0, borrador: null, ...c });
  if (!x.ult_user) return soltar({ fallo: null }); // borró lo que había escrito: ya no hay qué responder
  const llego = deSql(x.entrante_at), cierra = llego + VENTANA_MS;
  if (o.paciente) {
    if (await porQueNo(env, cfg, x, x)) return soltar({});
    if (deSql(x.pausa) > Date.now()) return soltar({ pendiente: x.avisar ? null : x.pausa });
    // «Solo en mi horario» también vale para lo que se demoró (menos lo que llegó justo antes de cerrar).
    const ahora = Date.now(), tz = zonaHoraria(env);
    if (cfg.ritmo.responde === "horario" && !enHorario(ahora, cfg.ritmo, tz) && !(ahora - llego < 30 * MIN && enHorario(llego, cfg.ritmo, tz))) {
      const abre = proximaApertura(ahora, cfg.ritmo, tz);
      if (abre <= cierra - 10 * MIN) return soltar({ pendiente: aSql(abre) });
      return avisar(env, cfg, x, "Escribió fuera de tu horario y WhatsApp se cierra antes de que abras. Respóndele tú.", { pendiente: null, intentos: 0, borrador: null });
    }
  }
  if (cierra - Date.now() < MIN) return avisar(env, cfg, x, "No alcancé a responderle y se cerraron las 24 horas de WhatsApp. Escríbele desde tu celular.", { pendiente: null, intentos: 0, borrador: null });

  const externo = `as-${x.id}-${x.ult_user}`;
  let c = await contexto(env, x, externo);
  if (c.hay) {
    // Ya lo había enviado. Si quedó a medias, no se sabe si salió: lo miras tú.
    if (c.previo !== "enviando" && c.previo !== "dudoso") return soltar({ fallo: null });
    await env.DB.prepare("UPDATE wa_mensajes SET estado = 'dudoso', error = ? WHERE externo = ? AND estado = 'enviando'").bind("No supe si alcanzó a salir. Revisa en tu celular antes de repetirlo.", externo).run();
    return avisar(env, cfg, x, "No supe si mi respuesta alcanzó a salir. Revísalo en tu celular.", { pendiente: null, intentos: 0, borrador: null });
  }
  if (c.hora >= TOPE_HORA || c.dia >= TOPE_DIA) {
    return avisar(env, cfg, x, "Van demasiados mensajes en este chat. Paré 12 horas para no gastar de más: míralo.", { pendiente: null, borrador: null, pausa: aSql(Date.now() + PAUSA_PASADO) });
  }

  // ¿Hay notas de voz sin escuchar? Con afán las deja para el reloj, que las escucha con calma y responde.
  const notas = porOir(env, x.id, c.filas);
  if (notas.length) {
    if (!o.paciente) return soltar({ pendiente: aSql(Date.now() + 30000) });
    await oirConCalma(env, notas);
    c = await contexto(env, x, externo);
  }

  let p: Pensado | null = null;
  try { const b = JSON.parse(x.borrador ?? "null") as (Pensado & { m: number }) | null; if (b && b.m === x.ult_user) p = { ...b, usd: 0 }; } catch { /* borrador dañado */ }
  if (!p) {
    if (c.uso.usd >= cfg.tope || c.uso.respuestas >= TOPE_RESPUESTAS) {
      await anotarError(env, cfg, "tope", `Tu asistente llegó al tope de hoy (${c.uso.usd >= cfg.tope ? "US$" + cfg.tope + " de IA" : TOPE_RESPUESTAS + " respuestas"}) y dejó de responder hasta mañana. Puedes subir el tope en la pestaña Asistente.`);
      return soltar({ fallo: "Se llegó al tope de hoy. Respóndele tú." });
    }
    const arma = (nota?: string) => pensarRespuesta(env, cfg, {
      memoria: c.memoria, lead: x, filas: c.filas, respuestas: c.respuestas, cita: c.cita, resumen: x.resumen, nota, ms: o.ms, reintentos: o.reintentos,
    });
    const antes = x.fallo?.startsWith("dato:") ? x.fallo.slice(5) : "";
    try {
      p = await arma(antes ? notaDato(antes) : undefined);
      await sumarUso(env, { usd: p.usd }).run();
      if (p.malo && o.paciente) {
        const otra = await arma(notaDato(p.malo));
        await sumarUso(env, { usd: otra.usd }).run();
        p = otra;
      }
    } catch (err) {
      return fallar(env, cfg, x, err);
    }
    if (p.malo) {
      if (o.paciente) return fallar(env, cfg, x, new ErrorIA("otro", `Iba a enviar un dato que no está en tu memoria (${p.malo.slice(0, 80)}). Respóndele tú y, si es correcto, agrégalo a la memoria.`), { rendirse: true });
      return soltar({ pendiente: aSql(Date.now()), intentos: x.intentos + 1, fallo: "dato:" + p.malo.slice(0, 120) });
    }
  }

  // Mientras pensaba, ¿respondiste tú, llegó otro mensaje o lo apagaste?
  const [y, ahora] = await Promise.all([leerChat(env, leadId), leerAsistente(env)]);
  if (!y || !ahora.encendido || y.ult_user !== x.ult_user || y.pendiente !== x.pendiente || y.modo === "no" || y.baja) return;
  // Estás escribiéndole desde el CRM en este momento: espera a ver si sale tu mensaje.
  if (deSql(y.pausa) > Date.now()) return soltar({ pendiente: y.pausa, borrador: JSON.stringify({ ...p, m: x.ult_user }) });

  const s = p.s;
  let salio = false, dudoso = false;
  if (s.responder) {
    const r = await enviarMensaje(env, await leerConfig(env), { leadId, texto: s.mensaje, via: "asistente", externo, ms: o.paciente ? 15000 : 5000 });
    if (!r.ok) return fallar(env, cfg, x, new Error(r.mensaje), { borrador: JSON.stringify({ ...p, m: x.ult_user }) });
    salio = true; dudoso = !!r.dudoso;
  }
  await despues(env, cfg, y, s, salio, dudoso);
}

// Cambia el chat solo si nadie lo tocó mientras tanto (así un mensaje nuevo nunca se pierde).
async function cambiarSi(env: Env, x: Chat, llave: "pendiente" | "proximo", c: CambioAs): Promise<void> {
  await sentenciaSi(env, x, llave, c).run();
}
function sentenciaSi(env: Env, x: Chat, llave: "pendiente" | "proximo", c: CambioAs): D1PreparedStatement {
  const k = Object.keys(c) as (keyof CambioAs)[];
  return env.DB.prepare(`UPDATE as_chats SET ${k.map((n) => n + " = ?").join(", ")} WHERE lead_id = ? AND ${llave} IS ?`)
    .bind(...k.map((n) => c[n] ?? null), x.id, x[llave]);
}

// Lo que cambia en tu CRM después de responder.
async function despues(env: Env, cfg: ConfigAs, x: Chat, s: Salida, salio: boolean, dudoso: boolean): Promise<void> {
  const ahora = Date.now(), tz = zonaHoraria(env), q: D1PreparedStatement[] = [];
  let etapa = x.status;
  if (s.etapa !== "igual" && SIGUE.has(x.status) && RANGO[s.etapa] > RANGO[x.status]) {
    etapa = s.etapa;
    q.push(env.DB.prepare("UPDATE leads SET status = ? WHERE id = ? AND status = ?").bind(etapa, x.id, x.status), evento(env, x.id, "estado: " + etapa, { por: "asistente" }));
  }
  if (!x.name?.trim() && nombreLimpio(s.nombre)) q.push(env.DB.prepare("UPDATE leads SET name = ? WHERE id = ? AND COALESCE(name, '') = ''").bind(texto(s.nombre, 80), x.id));
  if (!x.email && /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(s.correo)) q.push(env.DB.prepare("UPDATE leads SET email = ? WHERE id = ? AND COALESCE(email, '') = ''").bind(s.correo.toLowerCase(), x.id));
  if (s.no_supe) {
    q.push(env.DB.prepare(
      `INSERT INTO as_preguntas (lead_id, pregunta, origen) SELECT ?1, ?2, 'chat'
       WHERE NOT EXISTS (SELECT 1 FROM as_preguntas WHERE estado = 'pendiente' AND lower(pregunta) = lower(?2)) AND (SELECT COUNT(*) FROM as_preguntas WHERE estado = 'pendiente') < 100`
    ).bind(x.id, s.no_supe));
  }
  const cambio: CambioAs = { resumen: s.resumen || x.resumen };
  let motivo = "";
  if (s.avisar !== "no") motivo = s.motivo || (s.avisar === "pasar" ? "Te pasó este chat: sigue tú." : "Quiere que mires este chat.");
  if (s.avisar === "pasar") cambio.pausa = aSql(ahora + PAUSA_PASADO);
  if (s.no_escribir_mas) { q.push(...sentenciasBaja(env, x)); motivo = motivo || motivoBaja(cfg, !salio); }
  if (!s.responder && s.por_que_no === "personal") {
    cambio.modo = "no";
    motivo = `Parece un contacto personal, no un cliente: no le respondí. Si es cliente, toca «Que lo atienda ${cfg.perfil.nombre}».`;
  }
  if (!s.responder && s.por_que_no === "cierre") q.push(env.DB.prepare("UPDATE chats SET sin_responder = 0 WHERE lead_id = ?").bind(x.id));
  if (dudoso) motivo = "No supe si mi respuesta alcanzó a salir. Revísalo en tu celular.";
  if (motivo) { cambio.avisar = motivo; cambio.avisar_at = aSql(ahora); q.push(evento(env, x.id, "asistente_aviso", { motivo })); }

  // ¿Le vuelve a escribir si no contesta?
  const ancla = deSql(x.entrante_at);
  const puede = salio && s.insistir && !s.no_escribir_mas && s.avisar !== "pasar" && SIGUE.has(etapa);
  const toque = puede ? siguienteToque(cfg, tz, { ancla, paso: 0, ventana: ancla + VENTANA_MS, ahora }) : null;
  await env.DB.batch([
    sentenciaSi(env, x, "pendiente", {
      pendiente: null, intentos: 0, borrador: null, fallo: null, ancla: x.entrante_at, paso: toque?.paso ?? 0, proximo: toque ? aSql(toque.t) : null,
    }),
    sentenciaEstado(env, x.id, cambio),
    sumarUso(env, { respuestas: salio ? 1 : 0 }),
    ...q,
  ]);
  if (cfg.error && !["plantilla", "primeros"].includes(cfg.error.codigo)) await ponerConfig(env, "as_error", null);
  if (motivo) await correoDeAviso(env, cfg, x, motivo, cambio.resumen ?? null, s.avisar === "pasar" || dudoso);
}

// Algo falló: lo intenta otra vez más tarde. Si no se puede, te avisa para que respondas tú.
async function fallar(env: Env, cfg: ConfigAs, x: Chat, err: unknown, o: { borrador?: string; rendirse?: boolean } = {}): Promise<void> {
  const mensaje = String((err as Error)?.message ?? err).slice(0, 300);
  const ia = err instanceof ErrorIA ? err : null;
  const usd = Number((err as { usd?: number })?.usd) || 0;
  if (usd) await sumarUso(env, { usd }).run();
  console.error("Asistente:", x.id, ia?.codigo ?? "envio", mensaje);
  const t = Date.now() + (REINTENTOS[x.intentos] ?? 60) * MIN;
  const rendirse = o.rendirse || ia?.codigo === "negado" || x.intentos + 1 > REINTENTOS.length || t > deSql(x.entrante_at) + VENTANA_MS - 5 * MIN;
  await cambiarSi(env, x, "pendiente", {
    pendiente: rendirse ? null : aSql(t), intentos: rendirse ? 0 : x.intentos + 1, fallo: mensaje, borrador: rendirse ? null : o.borrador ?? null,
  });
  if (ia && ERROR_TUYO.includes(ia.codigo)) await anotarError(env, cfg, ia.codigo, mensaje);
  if (rendirse) await avisar(env, cfg, x, "No pude responderle. " + mensaje);
}

// ============================================================
//  EL RELOJ (cada 5 minutos)
// ============================================================
export async function correrAsistente(env: Env): Promise<void> {
  const cfg = await leerAsistente(env);
  if (!cfg.encendido || !hayLlaveIA(env) || !llaveYC(env)) return;
  const wa = await leerConfig(env);
  if (!wa.conectado) return;
  const ahora = Date.now();
  // Deja una huella cada media hora: así la Torre sabe si el reloj está corriendo.
  await env.DB.prepare("INSERT INTO config (key, value) VALUES ('as_reloj', ?1) ON CONFLICT(key) DO UPDATE SET value = ?1 WHERE config.value < ?2")
    .bind(aSql(ahora), aSql(ahora - 30 * MIN)).run();
  // Pocos por vuelta: Cloudflare gratis permite 50 consultas a la base por vuelta, y cada chat usa hasta 18.
  const rs = await env.DB.batch([
    env.DB.prepare("SELECT lead_id, pendiente AS t FROM as_chats WHERE pendiente IS NOT NULL AND pendiente <= ? ORDER BY pendiente LIMIT 2").bind(aSql(ahora)),
    env.DB.prepare("SELECT lead_id, proximo AS t FROM as_chats WHERE proximo IS NOT NULL AND proximo <= ? ORDER BY proximo LIMIT 3").bind(aSql(ahora)),
  ]);
  const turno = async (llave: "pendiente" | "proximo", f: { lead_id: number; t: string }, hacer: () => Promise<void>) => {
    // Lo aparta: si otra vuelta lo tomó, esta no lo repite.
    const r = await env.DB.prepare(`UPDATE as_chats SET ${llave} = ? WHERE lead_id = ? AND ${llave} = ?`).bind(aSql(Date.now() + 6 * MIN), f.lead_id, f.t).run();
    if (!r.meta.changes) return;
    try { await hacer(); } catch (e) { console.error("Reloj:", f.lead_id, e); }
  };
  type Fila = { lead_id: number; t: string };
  const pendientes = (rs[0].results ?? []) as Fila[], toques = (rs[1].results ?? []) as Fila[];
  for (const f of pendientes) await turno("pendiente", f, () => atender(env, cfg, f.lead_id, { ms: 60000, reintentos: 1, paciente: true }));
  for (const f of toques.slice(0, [3, 1, 0][pendientes.length])) await turno("proximo", f, () => seguir(env, cfg, wa, f.lead_id));
}

// ---------- Volver a escribirle a quien no contestó (o el primer mensaje a quien dejó sus datos) ----------
async function seguir(env: Env, cfg: ConfigAs, wa: ConfigWa, leadId: number): Promise<void> {
  const tz = zonaHoraria(env), ahora = Date.now();
  const x = await leerChat(env, leadId);
  if (!x || !x.proximo) return;
  const queda = (c: CambioAs) => cambiarSi(env, x, "proximo", c);
  const parar = (c: CambioAs = {}) => queda({ proximo: null, intentos: 0, ...c });
  if (x.pendiente || x.sin_responder || x.baja || !SIGUE.has(x.status) || deSql(x.pausa) > ahora || (await porQueNo(env, cfg, x, x))) return parar();
  if (!enHorario(ahora, cfg.ritmo, tz)) return queda({ proximo: aSql(proximaApertura(ahora, cfg.ritmo, tz)) });
  const manana = () => aSql(proximaApertura(ahora + 12 * HORA, cfg.ritmo, tz));

  const primero = x.paso < 0;
  const minutos = primero ? 0 : cfg.ritmo.pasos[x.paso];
  if (minutos === undefined || (primero && (await otraFicha(env, x)))) return parar();
  const ancla = deSql(x.ancla) || deSql(x.entrante_at) || ahora;
  const ventana = x.entrante_at ? deSql(x.entrante_at) + VENTANA_MS : 0;
  const sigue = (paso: number, desde: number): CambioAs => {
    const t = siguienteToque(cfg, tz, { ancla: desde, paso, ventana, ahora });
    return { ancla: aSql(desde), paso: t?.paso ?? paso, proximo: t ? aSql(t.t) : null, intentos: 0, fallo: null };
  };
  const externo = primero ? `as-${x.id}-p` : `as-${x.id}-f${x.paso}-${Math.floor(ancla / 1000)}`;

  // Con plantilla aprobada: el primer mensaje, o los de después de 24 horas.
  if (primero || minutos >= DIA_MIN) {
    const pl: PlantillaUso | null | undefined = primero ? cfg.plantillas.primero : cfg.plantillas.seguir[numeroDePlantilla(cfg, x.paso)];
    if (!pl || (primero && (!cfg.ritmo.primero || !cfg.ritmo.permiso || x.entrante_at))) return parar();
    const uso = await usoHoy(env);
    if (primero && uso.primeros >= TOPE_PRIMEROS) return parar();
    if (!primero && uso.seguimientos >= TOPE_PLANTILLAS) return queda({ proximo: manana() });
    const nombre = nombreLimpio(x.name) || "qué tal";
    const r = await enviarMensaje(env, wa, {
      leadId, via: "asistente", externo, ms: 15000, texto: pl.texto.replace(/\{\{\s*1\s*\}\}/g, nombre),
      plantilla: { nombre: pl.nombre, idioma: pl.idioma, parametros: pl.vars ? [nombre] : [] },
    });
    if (!r.ok) {
      await anotarError(env, cfg, "plantilla", `No pude enviar la plantilla «${pl.nombre}». ${r.mensaje}`);
      return x.intentos >= 2 ? parar({ fallo: r.mensaje }) : queda({ proximo: aSql(ahora + 12 * HORA), intentos: x.intentos + 1, fallo: r.mensaje });
    }
    await env.DB.batch([
      sentenciaSi(env, x, "proximo", primero ? sigue(0, ahora) : sigue(x.paso + 1, ancla)),
      sumarUso(env, primero ? { primeros: 1 } : { seguimientos: 1 }),
    ]);
    if (cfg.error?.codigo === "plantilla") await ponerConfig(env, "as_error", null);
    return;
  }

  // Dentro de las 24 horas: lo escribe la IA según lo que hablaron.
  if (ventana - ahora < 5 * MIN) return queda(sigue(x.paso + 1, ancla));
  const c = await contexto(env, x, externo);
  if (c.hay) return queda(sigue(x.paso + 1, ancla));
  if (c.uso.usd >= cfg.tope) return queda({ proximo: manana() });
  let p: Pensado;
  try {
    p = await pensarRespuesta(env, cfg, {
      memoria: c.memoria, lead: x, filas: c.filas, respuestas: c.respuestas, cita: c.cita, resumen: x.resumen, ms: 60000, reintentos: 1,
      nota: `La persona no responde desde hace ${duracion(ahora - ancla)}. Escríbele tú un mensaje corto que le aporte algo nuevo o le haga fácil contestar, según lo último que hablaron. Sin reclamar que no respondió y sin repetir lo que ya dijiste. Si lo mejor es no escribirle (quedó en avisar, dijo que no, ya resolvió o se despidió), pon responder en false e insistir en false.`,
    });
  } catch (err) {
    const ia = err instanceof ErrorIA ? err : null;
    const usd = Number((err as { usd?: number })?.usd) || 0;
    if (usd) await sumarUso(env, { usd }).run();
    if (ia && ERROR_TUYO.includes(ia.codigo)) await anotarError(env, cfg, ia.codigo, ia.message);
    return x.intentos >= 2 ? parar() : queda({ proximo: aSql(ahora + 20 * MIN), intentos: x.intentos + 1 });
  }
  const s = p.s;
  let salio = false;
  if (s.responder && !p.malo) {
    const y = await leerChat(env, leadId); // ¿contestó mientras tanto?
    if (!y || y.proximo !== x.proximo || y.ult_user !== x.ult_user || y.modo === "no" || y.baja || deSql(y.pausa) > Date.now()) { await sumarUso(env, { usd: p.usd }).run(); return; }
    const r = await enviarMensaje(env, wa, { leadId, texto: s.mensaje, via: "asistente", externo, ms: 15000 });
    if (!r.ok) {
      await sumarUso(env, { usd: p.usd }).run();
      return x.intentos >= 2 ? parar({ fallo: r.mensaje }) : queda({ proximo: aSql(ahora + 20 * MIN), intentos: x.intentos + 1, fallo: r.mensaje });
    }
    salio = true;
  }
  await env.DB.batch([
    sentenciaSi(env, x, "proximo", s.insistir && !s.no_escribir_mas ? sigue(x.paso + 1, ancla) : { proximo: null, intentos: 0 }),
    sumarUso(env, { seguimientos: salio ? 1 : 0, usd: p.usd }),
    ...(s.resumen ? [sentenciaEstado(env, x.id, { resumen: s.resumen })] : []),
  ]);
}

// ============================================================
//  PARA LA PESTAÑA HOY
// ============================================================
export interface PendientesAs {
  nombre: string; error: string;
  chats: { id: number; name: string | null; status: string; motivo: string; at: string | null }[];
  preguntas: number;
}
export async function pendientesAsistente(env: Env): Promise<PendientesAs | null> {
  const cfg = await leerAsistente(env);
  if (!cfg.perfil.nombre) return null;
  const rs = await env.DB.batch([
    env.DB.prepare(
      `SELECT a.lead_id AS id, l.name, l.status, a.avisar AS motivo, a.avisar_at AS at FROM as_chats a JOIN leads l ON l.id = a.lead_id
       WHERE a.avisar IS NOT NULL ORDER BY a.avisar_at DESC LIMIT 30`
    ),
    env.DB.prepare("SELECT COUNT(*) AS n FROM as_preguntas WHERE estado = 'pendiente' AND origen = 'chat'"),
  ]);
  return {
    nombre: cfg.perfil.nombre, error: cfg.encendido && cfg.error ? cfg.error.mensaje : "",
    chats: (rs[0].results ?? []) as unknown as PendientesAs["chats"], preguntas: ((rs[1].results?.[0] ?? {}) as { n?: number }).n ?? 0,
  };
}
