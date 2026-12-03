// ============================================================
//  IMPERIO CRM · La IA (v1.5)
//  Aquí el CRM habla con Claude, la IA de Anthropic, para tu asistente de WhatsApp:
//  qué modelos hay, cuánto cuesta cada llamada y los errores dichos en palabras.
//
//  Tu llave vive SOLO como secreto en Cloudflare (la sacas en platform.claude.com):
//    printf '%s' 'TU_LLAVE' | npx wrangler secret put ANTHROPIC_API_KEY
//
//  CACHÉ: lo que no cambia (tu memoria y las reglas) se guarda 1 hora en Anthropic y lo comparten todos
//  tus chats. Por eso va en un bloque aparte y siempre igual: así cada respuesta cuesta mucho menos.
// ============================================================

import Anthropic from "@anthropic-ai/sdk";
import type { Env } from "./crm";

export interface Modelo {
  id: string;
  nombre: string;
  nota: string;
  // Dólares por millón de tokens (diciembre de 2026): lo nuevo, lo leído del caché, lo guardado en el caché y lo que escribe.
  usd: { entrada: number; leida: number; escrita: number; salida: number };
  esfuerzo: "low" | "medium" | "high"; // cuánto piensa antes de responder
  respaldo: boolean; // si se niega a responder, ¿Anthropic puede intentar con otro modelo en la misma llamada?
}
// Si cambias de modelo o cambian los precios, se actualiza aquí.
export const MODELOS: Modelo[] = [
  { id: "claude-opus-5-5", nombre: "Opus 5.5", nota: "El que mejor conversa. Recomendado.", usd: { entrada: 4, leida: 0.2, escrita: 8, salida: 20 }, esfuerzo: "medium", respaldo: true },
  { id: "claude-sonnet-5-5", nombre: "Sonnet 5.5", nota: "Intermedio: conversa bien y cuesta la mitad.", usd: { entrada: 2, leida: 0.1, escrita: 4, salida: 10 }, esfuerzo: "medium", respaldo: true },
  { id: "claude-haiku-5-5", nombre: "Haiku 5.5", nota: "El más barato. Sirve para preguntas sencillas.", usd: { entrada: 0.1, leida: 0.01, escrita: 0.2, salida: 0.5 }, esfuerzo: "high", respaldo: false },
];
export const modeloDe = (id: string | null | undefined): Modelo => MODELOS.find((m) => m.id === id) ?? MODELOS[0];

// Cuánto cuestan unas 100 respuestas, según el tamaño de tu memoria. Es un estimado: el gasto real se anota
// cada día. Supone que el caché se vuelve a guardar cada 4 respuestas, unos 1.500 tokens nuevos por mensaje
// (la charla) y unos 500 que escribe y piensa.
export function costoPor100(m: Modelo, letrasFijas: number): number {
  const fijo = letrasFijas / 3.3;
  const una = (fijo * m.usd.leida + (fijo / 4) * m.usd.escrita + 1500 * m.usd.entrada + 500 * m.usd.salida) / 1e6;
  return una * 100;
}

export type CodigoIA = "sin_llave" | "llave" | "saldo" | "limite" | "tiempo" | "caida" | "negado" | "largo" | "vacia" | "otro";
export class ErrorIA extends Error {
  constructor(public codigo: CodigoIA, mensaje: string) {
    super(mensaje);
  }
}
// Estos no se arreglan esperando: los tienes que arreglar tú.
export const ERROR_TUYO: CodigoIA[] = ["sin_llave", "llave", "saldo"];

const DICE: Record<CodigoIA, string> = {
  sin_llave: "Falta guardar tu llave de Claude en Cloudflare (el secreto ANTHROPIC_API_KEY).",
  llave: "Claude no reconoce tu llave. Revisa que el secreto ANTHROPIC_API_KEY esté bien copiado en Cloudflare.",
  saldo: "Tu cuenta de Claude se quedó sin saldo. Recárgala en platform.claude.com → Settings → Billing.",
  limite: "Claude está recibiendo muchas preguntas de tu cuenta. Se vuelve a intentar en unos minutos.",
  tiempo: "Claude se demoró mucho en responder. Se vuelve a intentar en unos minutos.",
  caida: "Claude está fallando en este momento. Se vuelve a intentar en unos minutos.",
  negado: "Claude no quiso responder ese mensaje.",
  largo: "La respuesta salió demasiado larga y se cortó.",
  vacia: "Claude devolvió una respuesta vacía.",
  otro: "Claude no aceptó la pregunta.",
};

function aErrorIA(e: unknown): ErrorIA {
  if (e instanceof ErrorIA) return e;
  if (e instanceof Anthropic.APIConnectionTimeoutError || e instanceof Anthropic.APIUserAbortError) return new ErrorIA("tiempo", DICE.tiempo);
  if (e instanceof Anthropic.APIConnectionError) return new ErrorIA("caida", DICE.caida);
  if (e instanceof Anthropic.APIError) {
    const s = Number(e.status) || 0;
    const dijo = String(e.message || "");
    if (s === 402 || /credit balance|billing/i.test(dijo)) return new ErrorIA("saldo", DICE.saldo);
    if (s === 401 || s === 403) return new ErrorIA("llave", DICE.llave);
    if (s === 429) return new ErrorIA("limite", DICE.limite);
    if (s >= 500) return new ErrorIA("caida", DICE.caida);
    return new ErrorIA("otro", DICE.otro + " " + dijo.slice(0, 200));
  }
  return new ErrorIA("otro", DICE.otro + " " + String((e as Error)?.message ?? e).slice(0, 200));
}

export interface Pregunta {
  modelo: string;
  fijo: string; // tu memoria y las reglas: va al caché
  variable: string; // lo de esta persona y este mensaje
  mensajes: { role: "user" | "assistant"; content: string }[];
  esquema?: Record<string, unknown>; // la forma exacta en que debe contestar
  ms: number; // cuánto se espera como máximo
  reintentos?: number;
  maxTokens?: number;
}
export interface Respuesta { texto: string; usd: number }

export const hayLlaveIA = (env: Env) => !!(env.ANTHROPIC_API_KEY || "").trim();

export async function pensar(env: Env, p: Pregunta): Promise<Respuesta> {
  if (!hayLlaveIA(env)) throw new ErrorIA("sin_llave", DICE.sin_llave);
  const m = modeloDe(p.modelo);
  const cliente = new Anthropic({
    apiKey: env.ANTHROPIC_API_KEY!.trim(),
    ...(env.ANTHROPIC_API ? { baseURL: env.ANTHROPIC_API } : {}), // solo para pruebas
  });
  let r: Anthropic.Beta.BetaMessage;
  try {
    r = await cliente.beta.messages.create(
      {
        model: m.id,
        max_tokens: p.maxTokens ?? 6000,
        system: [
          { type: "text", text: p.fijo, cache_control: { type: "ephemeral", ttl: "1h" } },
          ...(p.variable ? [{ type: "text" as const, text: p.variable }] : []),
        ],
        messages: p.mensajes,
        output_config: { effort: m.esfuerzo, ...(p.esquema ? { format: { type: "json_schema" as const, schema: p.esquema } } : {}) },
        ...(m.respaldo ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
      },
      { timeout: p.ms, maxRetries: p.reintentos ?? 0 }
    );
  } catch (e) {
    throw aErrorIA(e);
  }
  const u = r.usage;
  const usd = (u.input_tokens * m.usd.entrada + (u.cache_read_input_tokens ?? 0) * m.usd.leida
    + (u.cache_creation_input_tokens ?? 0) * m.usd.escrita + u.output_tokens * m.usd.salida) / 1e6;
  const texto = r.content.map((b) => (b.type === "text" ? b.text : "")).join("").trim();
  const falla: CodigoIA | null = r.stop_reason === "refusal" ? "negado" : r.stop_reason === "max_tokens" ? "largo" : texto ? null : "vacia";
  if (falla) throw Object.assign(new ErrorIA(falla, DICE[falla]), { usd });
  return { texto, usd };
}

// ---------- Notas de voz: pasarlas a texto (Workers AI, gratis en Cloudflare hasta unas 3 horas al día) ----------
const MAX_AUDIO = 1_000_000; // unos 5 a 7 minutos de nota de voz
export async function transcribir(env: Env, bytes: Uint8Array): Promise<string> {
  if (!env.AI || !bytes.length || bytes.length > MAX_AUDIO) return "";
  try {
    const r = (await env.AI.run("@cf/openai/whisper-large-v3-turbo", { audio: aBase64(bytes), language: "es" })) as { text?: string };
    return String(r?.text ?? "").replace(/\s+/g, " ").trim().slice(0, 4000);
  } catch (e) {
    console.error("Transcribir:", e);
    return "";
  }
}
function aBase64(b: Uint8Array): string {
  // El plan gratis da 10 milésimas de segundo por mensaje: la conversión que ya trae Cloudflare es 15 veces más liviana.
  const rapida = (b as Uint8Array & { toBase64?: () => string }).toBase64;
  if (rapida) return rapida.call(b);
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
