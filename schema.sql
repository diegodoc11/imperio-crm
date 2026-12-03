-- ============================================================
--  IMPERIO CRM · Esquema de la base de datos (Cloudflare D1)
--
--  ⚠️ NO NECESITAS CORRER ESTE ARCHIVO.
--  El Worker crea estas tablas SOLO, la primera vez que arranca.
--  Este archivo es solo referencia, para que veas (tú o tu Claude)
--  cómo está organizada la información.
--
--  La idea: una fila en `leads` por persona = está en tu CRM.
-- ============================================================

CREATE TABLE IF NOT EXISTS leads (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  channel     TEXT NOT NULL,                 -- 'web' | 'instagram' | 'whatsapp' | 'manual'
  external_id TEXT,                           -- correo / teléfono / id externo: lo que identifica a la persona
  name        TEXT,
  phone       TEXT,
  email       TEXT,
  status      TEXT NOT NULL DEFAULT 'nuevo',  -- nuevo | curioso | tibio | caliente | calificado | agendo | comprador | baja
                                              --  + resultado de la llamada (v1.2): seguimiento | no_calificado | no_asistio
  source      TEXT,                           -- de qué anuncio/campaña/página vino
  notes       TEXT,                           -- tus notas sobre este lead
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  last_seen   TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (channel, external_id)
);

-- Conversaciones: el texto de cada mensaje (los de WhatsApp llevan además una fila en `wa_mensajes`)
CREATE TABLE IF NOT EXISTS messages (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  lead_id    INTEGER NOT NULL,
  role       TEXT NOT NULL,                   -- 'user' | 'assistant'
  content    TEXT NOT NULL,
  channel    TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (lead_id) REFERENCES leads(id)
);

-- Eventos: la historia de cada lead (la ves en su ficha de la Torre). Los que usa el CRM:
--   'estado: X'    -> pasó a la etapa X (desde el formulario o desde la Torre)
--   'respuestas'   -> llenó el formulario; payload = { "pregunta": "respuesta" }
--   'cita'         -> agendó; payload = { "inicio": "2026-09-28T20:00:00.000Z" } (o { "texto": ... })
--   'aviso_correo' -> te avisó por correo; payload = { "tipo": "nuevo|agendo", "ok": true|false, "error"? }
--   'resultado_llamada' -> lo que marcaste tras la llamada; payload = { "resultado": "seguimiento|...", "nota": "..." }
--   'nota_agregada' -> agregaste texto a esa nota; payload = { "texto": "..." }
--   (v1.3) 'venta' / 'pago' / 'venta_borrada' / 'pago_borrado' -> lo que registraste en Ventas y cobros
--   (v1.3) 'telefono_corregido' -> se arregló su WhatsApp; payload = { "antes", "despues", "por": "automatico|torre", "motivo" }
--   Si lo mueves desde la Torre, 'estado: X' trae payload = { "de": "estado anterior", "por": "torre" }
-- Puedes agregar los tuyos (pidió precio, asistió a clase, compró, ...).
CREATE TABLE IF NOT EXISTS events (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  lead_id    INTEGER NOT NULL,
  type       TEXT NOT NULL,
  payload    TEXT,                            -- JSON opcional
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (lead_id) REFERENCES leads(id)
);

-- Configuración interna del CRM (aquí vive tu clave de la Torre, cifrada con hash, y qué número de
-- WhatsApp conectaste; tu llave de YCloud NO está aquí: es un secreto de Cloudflare)
CREATE TABLE IF NOT EXISTS config (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Ventas y cobros (v1.3): una venta puede pagarse de contado o en cuotas; cada pago es una fila en `pagos`.
CREATE TABLE IF NOT EXISTS ventas (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  lead_id    INTEGER NOT NULL,
  total      REAL NOT NULL,                   -- precio total, en tu MONEDA
  comision   REAL NOT NULL DEFAULT 0,         -- lo que se queda la pasarela, el vendedor o el closer
  cuotas     INTEGER NOT NULL DEFAULT 1,      -- 1 = de contado
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (lead_id) REFERENCES leads(id)
);

CREATE TABLE IF NOT EXISTS pagos (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  venta_id   INTEGER NOT NULL,
  monto      REAL NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (venta_id) REFERENCES ventas(id)
);

-- Chats de WhatsApp (v1.4). `chats`: una fila por persona, con su último mensaje y hasta cuándo puedes responderle.
CREATE TABLE IF NOT EXISTS chats (
  lead_id       INTEGER PRIMARY KEY,
  ult_id        INTEGER NOT NULL DEFAULT 0,   -- último mensaje (messages.id)
  ult_rol       TEXT NOT NULL,                -- 'user' (te escribió) | 'assistant' (le escribiste)
  ult_via       TEXT,                         -- 'cliente' | 'crm' | 'celular' | 'api' | 'asistente'
  ult_texto     TEXT,
  ult_at        TEXT NOT NULL,
  entrante_at   TEXT,                         -- su último mensaje: desde ahí corren las 24 horas
  sin_responder INTEGER NOT NULL DEFAULT 0,   -- 1 = te escribió y nadie le ha respondido
  destino       TEXT,                         -- el número al que se le responde
  bsuid         TEXT,                         -- su identificador, si esconde su número
  FOREIGN KEY (lead_id) REFERENCES leads(id)
);

-- Los datos de WhatsApp de cada mensaje (el texto está en `messages`).
CREATE TABLE IF NOT EXISTS wa_mensajes (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  message_id INTEGER NOT NULL,
  lead_id    INTEGER NOT NULL,
  wamid      TEXT,                            -- id del mensaje en WhatsApp
  ycloud_id  TEXT,                            -- id del mensaje en YCloud
  externo    TEXT,                            -- id que le puso el CRM al enviarlo (para no mandarlo dos veces)
  via        TEXT NOT NULL,                   -- 'cliente' | 'crm' | 'celular' | 'api' | 'asistente'
  tipo       TEXT NOT NULL DEFAULT 'text',    -- text | image | audio | video | document | ... | borrado
  estado     TEXT,                            -- enviando | accepted | sent | delivered | read | failed | dudoso (no se supo si salió)
  error      TEXT,
  media      TEXT,                            -- JSON: dónde está la foto, el audio o el documento
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (message_id) REFERENCES messages(id),
  FOREIGN KEY (lead_id) REFERENCES leads(id)
);

-- Contactos personales que sacaste del CRM con «Es personal».
CREATE TABLE IF NOT EXISTS wa_ignorados (
  telefono   TEXT PRIMARY KEY,
  bsuid      TEXT,
  nombre     TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- v1.5: tu asistente. Cómo va en cada chat.
CREATE TABLE IF NOT EXISTS as_chats (
  lead_id   INTEGER PRIMARY KEY,
  modo      TEXT,                             -- NULL = lo normal | 'si' = siempre lo atiende | 'no' = lo atiendes tú
  baja      INTEGER NOT NULL DEFAULT 0,       -- 1 = pidió que no le escriban más
  pausa     TEXT,                             -- hasta cuándo se hace a un lado (respondiste tú)
  avisar    TEXT,                             -- por qué te necesita (NULL = no te necesita)
  avisar_at TEXT,
  pendiente TEXT,                             -- desde cuándo debe responder (NULL = no debe nada)
  intentos  INTEGER NOT NULL DEFAULT 0,
  borrador  TEXT,                             -- la respuesta ya pensada que no alcanzó a salir
  fallo     TEXT,
  ancla     TEXT,                             -- el último mensaje de la persona: desde ahí se cuenta cada cuánto escribe
  paso      INTEGER NOT NULL DEFAULT 0,       -- qué mensaje de seguimiento sigue (-1 = el primero a quien dejó sus datos)
  proximo   TEXT,                             -- cuándo vuelve a escribir
  resumen   TEXT,                             -- cómo va la conversación
  FOREIGN KEY (lead_id) REFERENCES leads(id)
);

-- Lo que hizo y gastó cada día.
CREATE TABLE IF NOT EXISTS as_uso (
  dia          TEXT PRIMARY KEY,
  respuestas   INTEGER NOT NULL DEFAULT 0,
  seguimientos INTEGER NOT NULL DEFAULT 0,
  primeros     INTEGER NOT NULL DEFAULT 0,
  pruebas      INTEGER NOT NULL DEFAULT 0,
  usd          REAL NOT NULL DEFAULT 0
);

-- Lo que no supo responder (o lo que le falta a la memoria).
CREATE TABLE IF NOT EXISTS as_preguntas (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  lead_id    INTEGER,
  pregunta   TEXT NOT NULL,
  origen     TEXT NOT NULL DEFAULT 'chat',       -- 'chat' | 'revision'
  estado     TEXT NOT NULL DEFAULT 'pendiente',  -- pendiente | respondida | descartada
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_messages_lead ON messages(lead_id);
CREATE INDEX IF NOT EXISTS idx_events_lead   ON events(lead_id);
CREATE INDEX IF NOT EXISTS idx_events_lead_type    ON events(lead_id, type);     -- v1.3: "el último resultado de este lead"
CREATE INDEX IF NOT EXISTS idx_events_type_created ON events(type, created_at);  -- v1.3: "lo de hoy" sin recorrer toda la tabla
CREATE INDEX IF NOT EXISTS idx_leads_status  ON leads(status);
CREATE INDEX IF NOT EXISTS idx_leads_channel ON leads(channel, external_id);
CREATE INDEX IF NOT EXISTS idx_ventas_lead   ON ventas(lead_id);
CREATE INDEX IF NOT EXISTS idx_pagos_venta   ON pagos(venta_id);
-- v1.4: buscar a alguien por su número y guardar mensajes sin recorrer tablas enteras
CREATE INDEX IF NOT EXISTS idx_leads_phone   ON leads(phone);
CREATE INDEX IF NOT EXISTS idx_leads_tel_fin ON leads(substr(replace(replace(replace(replace(replace(phone,' ',''),'-',''),'(',''),')',''),'.',''),-7));
CREATE INDEX IF NOT EXISTS idx_chats_ult     ON chats(ult_at);
CREATE INDEX IF NOT EXISTS idx_chats_pend    ON chats(entrante_at) WHERE sin_responder = 1;
CREATE INDEX IF NOT EXISTS idx_chats_destino ON chats(destino);
CREATE INDEX IF NOT EXISTS idx_chats_bsuid   ON chats(bsuid) WHERE bsuid IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_wa_wamid   ON wa_mensajes(wamid)     WHERE wamid IS NOT NULL;     -- un mensaje nunca se guarda dos veces
CREATE UNIQUE INDEX IF NOT EXISTS idx_wa_ycloud  ON wa_mensajes(ycloud_id) WHERE ycloud_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_wa_externo ON wa_mensajes(externo)   WHERE externo IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_wa_msg        ON wa_mensajes(message_id);
CREATE INDEX IF NOT EXISTS idx_wa_lead       ON wa_mensajes(lead_id);
CREATE INDEX IF NOT EXISTS idx_wa_asis       ON wa_mensajes(lead_id, created_at) WHERE via = 'asistente'; -- v1.5: los del asistente a cada persona
CREATE INDEX IF NOT EXISTS idx_wa_ign_bsuid  ON wa_ignorados(bsuid) WHERE bsuid IS NOT NULL;
-- v1.5: el reloj del asistente solo mira a los que tienen algo pendiente
CREATE INDEX IF NOT EXISTS idx_as_pend   ON as_chats(pendiente) WHERE pendiente IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_as_prox   ON as_chats(proximo)   WHERE proximo IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_as_avisar ON as_chats(avisar_at) WHERE avisar IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_as_preg   ON as_preguntas(created_at) WHERE estado = 'pendiente';
