// ============================================================
//  IMPERIO CRM · Lo que el asistente sabe y recuerda (v1.5)
//  La configuración (tabla config), cómo va en cada chat (tabla as_chats), los horarios y a quién le
//  toca responder. Aquí no se llama a la IA ni se envía nada: eso lo hace asistente.ts.
// ============================================================

import { texto, type Env } from "./crm";

// ---------- La configuración ----------
export type Objetivo = "agendar" | "vender" | "datos" | "resolver";
export interface Perfil {
  nombre: string; // cómo se llama tu asistente
  negocio: string;
  dueno: string; // a quién le pasa el chat
  objetivo: Objetivo;
  link: string; // el de tu agenda o el de pago
  meta: string; // lo que quieras aclarar sobre lo que debe lograr
  trato: "tu" | "usted" | "vos";
  emojis: boolean;
}
export interface Ritmo {
  quien: "todos" | "elegidos"; // elegidos: solo formulario, anuncios o ciertas palabras
  palabras: string[];
  viejos: boolean; // ¿también a quienes ya hablaban contigo antes de encenderlo?
  responde: "siempre" | "horario";
  preset: "nada" | "suave" | "normal" | "insistente" | "mio";
  pasos: number[]; // minutos desde el último mensaje de la persona: cuándo le vuelve a escribir
  desde: number; // horario para escribir por su cuenta (hora de tu negocio)
  hasta: number;
  domingo: boolean;
  primero: boolean; // ¿le escribe primero a quien deja sus datos?
  primero_espera: number; // minutos después de que llega
  permiso: boolean; // tu formulario avisa que la vas a contactar por WhatsApp
  pausa: number; // minutos que se hace a un lado cuando respondes tú
}
export interface PlantillaUso { nombre: string; idioma: string; texto: string; vars: number }
export interface ConfigAs {
  encendido: boolean;
  perfil: Perfil;
  ritmo: Ritmo;
  modelo: string;
  tope: number; // dólares de IA por día, como máximo
  plantillas: { primero: PlantillaUso | null; seguir: PlantillaUso[] };
  listo: { ia: boolean; perfil: boolean; ritmo: boolean; prueba: boolean; reglas: boolean };
  desde: string; // cuándo lo encendiste
  origen: string; // la dirección de tu CRM (para los links de los correos)
  error: { codigo: string; mensaje: string; at: string } | null;
}

// Cuándo vuelve a escribir si la persona deja de contestar. Lo que pasa de 24 horas solo sale con plantilla.
export const PRESETS: Record<string, number[]> = {
  nada: [],
  suave: [180],
  normal: [60, 1260, 4320, 10080],
  insistente: [30, 240, 1260, 2880, 5760, 10080, 20160],
};
export const DIA_MIN = 1440;

const PERFIL_VACIO: Perfil = { nombre: "", negocio: "", dueno: "", objetivo: "datos", link: "", meta: "", trato: "tu", emojis: true };
const RITMO_BASE: Ritmo = {
  quien: "elegidos", palabras: [], viejos: false, responde: "siempre", preset: "normal", pasos: PRESETS.normal,
  desde: 8, hasta: 20, domingo: false, primero: false, primero_espera: 5, permiso: false, pausa: 60,
};
const BASE: ConfigAs = {
  encendido: false, perfil: PERFIL_VACIO, ritmo: RITMO_BASE, modelo: "claude-opus-5-5", tope: 3, plantillas: { primero: null, seguir: [] },
  listo: { ia: false, perfil: false, ritmo: false, prueba: false, reglas: false }, desde: "", origen: "", error: null,
};

function leerJson<T>(s: string | null | undefined): T | null {
  if (!s) return null;
  try { return JSON.parse(s) as T; } catch { return null; }
}

export async function leerAsistente(env: Env): Promise<ConfigAs> {
  const rs = await env.DB.prepare("SELECT key, value FROM config WHERE key IN ('as_encendido','asistente','as_error')").all<{ key: string; value: string }>();
  const m = new Map((rs.results ?? []).map((r) => [r.key, r.value]));
  const g = leerJson<Partial<ConfigAs>>(m.get("asistente")) ?? {};
  const error = leerJson<ConfigAs["error"]>(m.get("as_error"));
  return {
    ...BASE, ...g,
    perfil: { ...PERFIL_VACIO, negocio: env.BUSINESS_NAME || "", ...(g.perfil ?? {}) },
    ritmo: { ...RITMO_BASE, ...(g.ritmo ?? {}) },
    plantillas: { ...BASE.plantillas, ...(g.plantillas ?? {}) },
    listo: { ...BASE.listo, ...(g.listo ?? {}) },
    encendido: m.get("as_encendido") === "si",
    // El de «hoy llegaron demasiadas personas» dura un día.
    error: error?.codigo === "primeros" && Date.now() - Date.parse(error.at) > 24 * 3600000 ? null : error,
  };
}

const PONER = "INSERT INTO config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value";
export async function guardarAsistente(env: Env, cambio: Partial<ConfigAs>): Promise<void> {
  const r = await env.DB.prepare("SELECT value FROM config WHERE key = 'asistente'").first<{ value: string }>();
  const { encendido: _e, error: _x, ...resto } = { ...(leerJson<Partial<ConfigAs>>(r?.value) ?? {}), ...cambio };
  await env.DB.prepare(PONER).bind("asistente", JSON.stringify(resto)).run();
}
export async function ponerConfig(env: Env, clave: string, valor: string | null): Promise<void> {
  if (valor === null) await env.DB.prepare("DELETE FROM config WHERE key = ?").bind(clave).run();
  else await env.DB.prepare(PONER).bind(clave, valor).run();
}

// ---------- La memoria: lo que tu asistente sabe de tu negocio ----------
// Las preguntas que te hace la Torre para llenarla. El título es el que lee la IA.
export const CAMPOS: { id: string; titulo: string; pregunta: string; ejemplo: string }[] = [
  { id: "que_vendes", titulo: "Qué vende el negocio", pregunta: "¿Qué vendes o qué servicio prestas?", ejemplo: "Cuéntalo como se lo dirías a un amigo. Ej: Clases de guitarra para adultos que empiezan de cero, en grupos de 6, los sábados." },
  { id: "para_quien", titulo: "Para quién es y para quién no", pregunta: "¿Para quién es y para quién no?", ejemplo: "Ej: Para adultos sin experiencia. No damos clases a menores de 14 años." },
  { id: "precios", titulo: "Precios y formas de pago", pregunta: "¿Cuánto cuesta y cómo se paga?", ejemplo: "Ej: 180.000 al mes, por transferencia o tarjeta. Sin descuentos. Si prefieres que no diga precios, escríbelo aquí." },
  { id: "como_funciona", titulo: "Cómo funciona, horarios, lugar y garantías", pregunta: "¿Cómo funciona paso a paso?", ejemplo: "Desde que te escriben hasta que reciben lo que compraron: horarios, dirección, envíos, cambios y garantías." },
  { id: "preguntas", titulo: "Preguntas frecuentes", pregunta: "¿Qué te preguntan siempre y qué respondes?", ejemplo: "Ej: ¿Necesito llevar guitarra? No, aquí te prestamos una." },
  { id: "objeciones", titulo: "Qué decir cuando dudan", pregunta: "Cuando dudan, ¿qué les dices?", ejemplo: "Ej: «Está caro»: cada clase sale en 45.000 y la primera es gratis para que pruebes." },
  { id: "nunca", titulo: "Lo que nunca debes decir ni prometer", pregunta: "¿Qué no debe decir ni prometer nunca?", ejemplo: "Ej: No prometer que aprenden en un mes. No hablar mal de otras academias." },
  { id: "pasar", titulo: "Cuándo avisarle al encargado", pregunta: "¿Cuándo te debe avisar a ti?", ejemplo: "Ej: Si quieren pagar, si piden clase a domicilio o si están molestos." },
  { id: "libre", titulo: "Más información del negocio", pregunta: "Todo lo demás", ejemplo: "Pega aquí textos de tu página, catálogos, políticas o mensajes que ya usas." },
];
export const MAX_MEMORIA = 60000; // letras
export const MIN_MEMORIA = 250;
export interface Memoria { campos: Record<string, string>; qa: { p: string; r: string }[] }

export function aMemoria(v: string | null | undefined): Memoria {
  const m = leerJson<Memoria>(v);
  return { campos: m?.campos ?? {}, qa: Array.isArray(m?.qa) ? m!.qa : [] };
}
export async function leerMemoria(env: Env): Promise<Memoria> {
  return aMemoria((await env.DB.prepare("SELECT value FROM config WHERE key = 'as_memoria'").first<{ value: string }>())?.value);
}
export async function guardarMemoria(env: Env, m: Memoria): Promise<void> {
  await ponerConfig(env, "as_memoria", JSON.stringify(m));
}
export const letrasDe = (m: Memoria) =>
  Object.values(m.campos).reduce((a, t) => a + t.length, 0) + m.qa.reduce((a, x) => a + x.p.length + x.r.length, 0);

// ---------- Fechas y horarios ----------
export const aSql = (t: number) => new Date(t).toISOString().slice(0, 19).replace("T", " ");
export const deSql = (s: string | null | undefined) => (s ? Date.parse(s.replace(" ", "T") + "Z") : 0);

// Cuántos minutos hay entre la hora de tu negocio y la hora universal en ese momento.
const relojes = new Map<string, Intl.DateTimeFormat>(); // crear uno cuesta: se guarda
function desfase(t: number, tz: string): number {
  try {
    let f = relojes.get(tz);
    if (!f) {
      f = new Intl.DateTimeFormat("en-US", {
        timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
      });
      relojes.set(tz, f);
    }
    const p = f.formatToParts(new Date(t));
    const v = (k: string) => Number(p.find((x) => x.type === k)?.value);
    return Math.round((Date.UTC(v("year"), v("month") - 1, v("day"), v("hour"), v("minute")) - Math.floor(t / 60000) * 60000) / 60000);
  } catch {
    return -300; // si la zona está mal escrita, hora de Colombia
  }
}
export const diaLocal = (t: number, tz: string) => new Date(t + desfase(t, tz) * 60000).toISOString().slice(0, 10);

const HORA = 3600000, DIA = 86400000, MIN = 60000;
function jornada(t: number, r: Ritmo, tz: string) {
  const d = desfase(t, tz) * MIN;
  const local = t + d, cero = Math.floor(local / DIA) * DIA;
  const abre = (dia: number) => dia + r.desde * HORA, cierra = (dia: number) => dia + r.hasta * HORA;
  const trabaja = (dia: number) => r.domingo || new Date(dia).getUTCDay() !== 0;
  return { d, local, cero, abre, cierra, trabaja };
}
// De la hora del negocio a la universal. El día que cambian el horario de verano, el desfase de antes no sirve.
function aUtc(local: number, d: number, tz: string): number {
  const despues = desfase(local - d, tz) * MIN;
  return local - (despues === d ? d : despues);
}
export function enHorario(t: number, r: Ritmo, tz: string): boolean {
  const j = jornada(t, r, tz);
  return j.trabaja(j.cero) && j.local >= j.abre(j.cero) && j.local < j.cierra(j.cero);
}
export function proximaApertura(t: number, r: Ritmo, tz: string): number {
  const j = jornada(t, r, tz);
  for (let i = 0; i < 9; i++) {
    const dia = j.cero + i * DIA;
    if (j.trabaja(dia) && j.local < j.cierra(dia)) return Math.max(t, aUtc(Math.max(j.local, j.abre(dia)), j.d, tz));
  }
  return t;
}
function cierreAnterior(t: number, r: Ritmo, tz: string): number {
  const j = jornada(t, r, tz);
  for (let i = 0; i < 9; i++) {
    const dia = j.cero - i * DIA;
    if (j.trabaja(dia) && j.local > j.abre(dia)) return aUtc(Math.min(j.local, j.cierra(dia)), j.d, tz);
  }
  return t;
}

// ¿Cuándo le toca el próximo mensaje a alguien que dejó de contestar?
//  - Antes de 24 horas sale gratis, escrito por la IA, si la ventana de WhatsApp sigue abierta.
//  - Después de 24 horas solo con una plantilla aprobada (una distinta para cada mensaje).
//  - Nunca fuera de tu horario: se corre a cuando abras o, si se cierra la ventana, se adelanta.
export function siguienteToque(
  c: ConfigAs, tz: string, x: { ancla: number; paso: number; ventana: number; ahora: number }
): { t: number; paso: number } | null {
  const r = c.ritmo;
  const anterior = x.paso > 0 ? r.pasos[x.paso - 1] : 0; // lo último que escribió: otro de estos mensajes, o su respuesta
  for (let p = Math.max(0, x.paso); p < r.pasos.length; p++) {
    const min = r.pasos[p];
    // Desde lo último que escribió queda al menos la mitad del tiempo que pediste, y nunca menos de una hora (si
    // pediste menos, ese tiempo). Así, cuando responde tarde, no le vuelve a escribir enseguida.
    const hueco = min - anterior, mitad = Math.max(x.paso > 0 ? 20 : 5, hueco / 2);
    let t = Math.max(x.ancla + min * MIN, x.ahora + Math.max(mitad, Math.min(hueco, 60)) * MIN);
    if (min < DIA_MIN) {
      const tope = x.ventana - 10 * MIN;
      if (!x.ventana || t > tope) continue;
      if (!enHorario(t, r, tz)) {
        const abre = proximaApertura(t, r, tz);
        const antes = cierreAnterior(t, r, tz) - 10 * MIN;
        if (abre <= tope) t = abre;
        else if (antes >= x.ahora + Math.max(20, mitad) * MIN) t = antes;
        else continue;
      }
      return { t, paso: p };
    }
    if (numeroDePlantilla(c, p) >= c.plantillas.seguir.length) return null;
    if (!enHorario(t, r, tz)) t = proximaApertura(t, r, tz);
    return { t, paso: p };
  }
  return null;
}
// De los mensajes de después de 24 horas, cuál es este (0 = el primero).
export const numeroDePlantilla = (c: ConfigAs, paso: number) => c.ritmo.pasos.slice(0, paso).filter((m) => m >= DIA_MIN).length;

// ---------- Cómo va el asistente en cada chat ----------
export interface EstadoAs {
  lead_id: number; modo: "si" | "no" | null; baja: number; pausa: string | null; avisar: string | null; avisar_at: string | null;
  pendiente: string | null; intentos: number; borrador: string | null; fallo: string | null;
  ancla: string | null; paso: number; proximo: string | null; resumen: string | null;
}
const CAMPOS_AS = ["modo", "baja", "pausa", "avisar", "avisar_at", "pendiente", "intentos", "borrador", "fallo", "ancla", "paso", "proximo", "resumen"] as const;
export type CambioAs = Partial<Omit<EstadoAs, "lead_id">>;

// Crea o cambia la fila de un chat. Solo toca lo que le pasas.
export function sentenciaEstado(env: Env, leadId: number, c: CambioAs): D1PreparedStatement {
  const k = CAMPOS_AS.filter((x) => x in c);
  return env.DB.prepare(
    `INSERT INTO as_chats (lead_id${k.map((x) => ", " + x).join("")}) VALUES (?${k.map(() => ", ?").join("")})
     ON CONFLICT(lead_id) DO UPDATE SET ${k.length ? k.map((x) => `${x} = excluded.${x}`).join(", ") : "lead_id = excluded.lead_id"}`
  ).bind(leadId, ...k.map((x) => c[x] ?? null));
}
export const cambiarEstado = async (env: Env, leadId: number, c: CambioAs): Promise<void> => { await sentenciaEstado(env, leadId, c).run(); };

// Respondiste tú (desde el celular, desde el CRM o con otra herramienta): el asistente se hace a un lado.
export async function humanoRespondio(env: Env, leadId: number): Promise<void> {
  const c = await leerAsistente(env);
  const quieto: CambioAs = { avisar: null, avisar_at: null, pendiente: null, intentos: 0, borrador: null, fallo: null, proximo: null };
  if (c.encendido) return cambiarEstado(env, leadId, { ...quieto, pausa: aSql(Date.now() + c.ritmo.pausa * MIN) });
  await env.DB.prepare("UPDATE as_chats SET avisar = NULL, avisar_at = NULL, pendiente = NULL, proximo = NULL WHERE lead_id = ?").bind(leadId).run();
}

// Estás respondiendo desde el CRM: el asistente espera un momento mientras sale tu mensaje.
export async function apartarAsistente(env: Env, leadId: number): Promise<void> {
  await env.DB.prepare("UPDATE as_chats SET pausa = ?2 WHERE lead_id = ?1 AND COALESCE(pausa, '') < ?2").bind(leadId, aSql(Date.now() + 2 * MIN)).run();
}

export const sinTildes = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// ¿Trae una de las palabras que elegiste? Devuelve cuál.
const palabraQueTrae = (c: ConfigAs, t: string): string => {
  const dijo = sinTildes(t);
  return c.ritmo.palabras.find((p) => p && dijo.includes(sinTildes(p))) ?? "";
};
// No guardas a quien te escribe por primera vez, pero tu asistente atiende a quienes llegan por un anuncio o con
// tus palabras: esos sí entran.
export async function entraPorAsistente(env: Env, anuncio: boolean, t: string): Promise<boolean> {
  const c = await leerAsistente(env);
  return c.encendido && c.ritmo.quien === "elegidos" && (anuncio || !!palabraQueTrae(c, t));
}

// ¿A esta persona le responde el asistente? Devuelve "" si sí, o por qué no.
export type PorQueNo = "" | "apagado" | "lo_atiendes_tu" | "baja" | "ya_hablaban" | "no_elegido";
export async function porQueNo(env: Env, c: ConfigAs, lead: { id: number; channel: string; status: string }, e: Pick<EstadoAs, "modo" | "baja"> | null): Promise<PorQueNo> {
  if (!c.encendido) return "apagado";
  if (e?.modo === "no") return "lo_atiendes_tu";
  if (e?.baja || lead.status === "baja") return "baja";
  if (e?.modo === "si") return "";
  if (!c.ritmo.viejos && c.desde) {
    const r = await env.DB.prepare(
      `SELECT CASE WHEN EXISTS (SELECT 1 FROM wa_mensajes WHERE lead_id = ?1 AND via = 'asistente') THEN 0
        ELSE EXISTS (SELECT 1 FROM wa_mensajes WHERE lead_id = ?1 AND via IN ('celular','crm') AND created_at < ?2) END AS ya`
    ).bind(lead.id, aSql(Date.parse(c.desde))).first<{ ya: number }>();
    if (r?.ya) return "ya_hablaban";
  }
  if (c.ritmo.quien === "todos" || lead.channel !== "whatsapp") return "";
  const rs = await env.DB.batch([
    env.DB.prepare("SELECT 1 AS si FROM events WHERE lead_id = ? AND type IN ('anuncio_whatsapp','palabra_whatsapp') LIMIT 1").bind(lead.id),
    env.DB.prepare("SELECT content FROM messages WHERE lead_id = ? AND role = 'user' ORDER BY id DESC LIMIT 20").bind(lead.id),
  ]);
  if (rs[0].results?.length) return "";
  const palabra = palabraQueTrae(c, ((rs[1].results ?? []) as { content: string }[]).map((m) => m.content).join("\n"));
  if (!palabra) return "no_elegido";
  // Queda anotado: lo sigue atendiendo aunque esa palabra quede muy arriba en el chat.
  await env.DB.prepare("INSERT INTO events (lead_id, type, payload) VALUES (?, 'palabra_whatsapp', ?)").bind(lead.id, JSON.stringify({ palabra })).run();
  return "";
}

// Lo que se ve en la cabecera del chat. null = todavía no ha configurado su asistente.
export async function estadoEnChat(env: Env, lead: { id: number; channel: string; status: string }): Promise<Record<string, unknown> | null> {
  const c = await leerAsistente(env);
  if (!c.perfil.nombre || !c.desde) return null;
  const e = await env.DB.prepare("SELECT * FROM as_chats WHERE lead_id = ?").bind(lead.id).first<EstadoAs>();
  const no = await porQueNo(env, c, lead, e);
  const ahora = Date.now();
  return {
    nombre: c.perfil.nombre, no, baja: !!e?.baja,
    pausa: !no && deSql(e?.pausa) > ahora ? e!.pausa : null,
    proximo: !no && e?.proximo ? (deSql(e.proximo) < ahora ? aSql(ahora) : e.proximo) : null,
    avisar: e?.avisar ?? null, fallo: e?.fallo && !e.fallo.startsWith("dato:") ? e.fallo : null, resumen: e?.resumen ?? null,
    pensando: !no && !!e?.pendiente && !e.fallo,
  };
}
// Una marca corta para que la página sepa si cambió algo.
export const MARCA_AS = "SELECT COALESCE(modo,'') || '|' || baja || '|' || COALESCE(pausa,'') || '|' || COALESCE(proximo,'') || '|' || COALESCE(avisar,'') || '|' || COALESCE(fallo,'') || '|' || (pendiente IS NOT NULL) AS m FROM as_chats WHERE lead_id = ?";

// ---------- Limpiar lo que llega de la página ----------
const num = (v: unknown, min: number, max: number, base: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : base;
};
const uno = <T extends string>(v: unknown, opciones: readonly T[], base: T): T => (opciones.includes(v as T) ? (v as T) : base);

export function limpiarPerfil(v: Record<string, unknown>): Perfil {
  return {
    nombre: texto(v.nombre, 40) ?? "", negocio: texto(v.negocio, 80) ?? "", dueno: texto(v.dueno, 60) ?? "",
    objetivo: uno(v.objetivo, ["agendar", "vender", "datos", "resolver"] as const, "datos"),
    link: texto(v.link, 400) ?? "", meta: texto(v.meta, 1500) ?? "",
    trato: uno(v.trato, ["tu", "usted", "vos"] as const, "tu"), emojis: v.emojis !== false,
  };
}
export function limpiarRitmo(v: Record<string, unknown>): Ritmo {
  const pasos = (Array.isArray(v.pasos) ? v.pasos : []).map(Number).filter((n) => Number.isFinite(n) && n >= 10 && n <= 60 * 24 * 60)
    .map((n) => Math.round(n)).sort((a, b) => a - b).filter((n, i, l) => i === 0 || n - l[i - 1] >= 10).slice(0, 10);
  const desde = Math.round(num(v.desde, 0, 23, 8)), hasta = Math.round(num(v.hasta, 1, 24, 20));
  return {
    quien: uno(v.quien, ["todos", "elegidos"] as const, "elegidos"),
    palabras: (Array.isArray(v.palabras) ? v.palabras : []).map((p) => texto(p, 80)).filter((p): p is string => !!p && p.length >= 3).slice(0, 20),
    viejos: v.viejos === true, responde: uno(v.responde, ["siempre", "horario"] as const, "siempre"),
    preset: uno(v.preset, ["nada", "suave", "normal", "insistente", "mio"] as const, "mio"), pasos,
    desde: hasta > desde ? desde : 8, hasta: hasta > desde ? hasta : 20, domingo: v.domingo === true,
    primero: v.primero === true, primero_espera: Math.round(num(v.primero_espera, 1, 1440, 5)), permiso: v.permiso === true,
    pausa: Math.round(num(v.pausa, 10, 7 * 1440, 60)),
  };
}
export function limpiarPlantilla(v: unknown): PlantillaUso | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const nombre = texto(o.nombre, 520), idioma = texto(o.idioma, 20), t = texto(o.texto, 1300);
  return nombre && idioma && t ? { nombre, idioma, texto: t, vars: Math.min(1, Math.max(0, Math.round(Number(o.vars) || 0))) } : null;
}
