import type { Migration } from './db/migrate'

/** Tablas del núcleo: adjuntos, enlaces entre módulos y ajustes. */
export const coreMigrations: Migration[] = [
  {
    version: 1,
    description: 'Adjuntos, enlaces y ajustes',
    sql: `
CREATE TABLE core_attachments (
  id TEXT PRIMARY KEY,
  owner_module TEXT NOT NULL,
  owner_type TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'other',
  title TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  storage_path TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX idx_core_attachments_owner ON core_attachments (owner_module, owner_type, owner_id);

CREATE TABLE core_links (
  id TEXT PRIMARY KEY,
  from_ref TEXT NOT NULL,
  to_ref TEXT NOT NULL,
  relation TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX idx_core_links_from ON core_links (from_ref);
CREATE INDEX idx_core_links_to ON core_links (to_ref);

CREATE TABLE core_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);`,
  },
  {
    version: 2,
    description: 'Foto principal de una ficha',
    sql: `ALTER TABLE core_attachments ADD COLUMN is_cover INTEGER NOT NULL DEFAULT 0;`,
  },
  {
    version: 3,
    description: 'Personas de casa',
    sql: `
CREATE TABLE core_people (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT 'blue',
  position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);`,
  },
  {
    version: 4,
    description: 'Enlaces web de una ficha',
    sql: `
CREATE TABLE core_web_links (
  id TEXT PRIMARY KEY,
  owner_module TEXT NOT NULL,
  owner_type TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX idx_core_web_links_owner ON core_web_links (owner_module, owner_type, owner_id);`,
  },
  {
    version: 5,
    description: 'Orden de los adjuntos de una ficha',
    // Con todos a 0, el orden es el de siempre: el de alta.
    sql: `ALTER TABLE core_attachments ADD COLUMN position INTEGER NOT NULL DEFAULT 0;`,
  },
]

export const coreBackupTables = ['core_attachments', 'core_links', 'core_settings', 'core_people', 'core_web_links']
