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

-- Conversaciones (por si luego conectas WhatsApp/Instagram, o para notas con historia)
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

-- Configuración interna del CRM (aquí vive tu clave de la Torre, cifrada con hash)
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

CREATE INDEX IF NOT EXISTS idx_messages_lead ON messages(lead_id);
CREATE INDEX IF NOT EXISTS idx_events_lead   ON events(lead_id);
CREATE INDEX IF NOT EXISTS idx_events_lead_type    ON events(lead_id, type);     -- v1.3: "el último resultado de este lead"
CREATE INDEX IF NOT EXISTS idx_events_type_created ON events(type, created_at);  -- v1.3: "lo de hoy" sin recorrer toda la tabla
CREATE INDEX IF NOT EXISTS idx_leads_status  ON leads(status);
CREATE INDEX IF NOT EXISTS idx_leads_channel ON leads(channel, external_id);
CREATE INDEX IF NOT EXISTS idx_ventas_lead   ON ventas(lead_id);
CREATE INDEX IF NOT EXISTS idx_pagos_venta   ON pagos(venta_id);
