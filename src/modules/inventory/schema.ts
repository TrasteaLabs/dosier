import type { Migration } from '../../core/db/migrate'

/**
 * Ficha base compartida por los módulos de inventario (Hogar, Vehículos).
 * Ver docs/decisiones/0006-ficha-base-comun-y-modulos.md.
 *
 * - inv_items.module: módulo dueño de la cosa ('home' | 'vehicles').
 * - inv_items.kind: 'item' (cosa normal) o 'vehicle' (los datos propios van en veh_details).
 * - inv_items.parent_id: cosa a la que pertenece (accesorios de un vehículo).
 * - Precios en céntimos. Fechas como 'YYYY-MM-DD'.
 * - extra_json: campos libres [{ label, value }].
 * - search_text: texto normalizado (sin tildes, minúsculas) para el buscador.
 */
export const inventoryMigrations: Migration[] = [
  {
    version: 1,
    description: 'Cosas, ubicaciones y categorías',
    sql: `
CREATE TABLE inv_locations (
  id TEXT PRIMARY KEY,
  module TEXT NOT NULL,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'room',
  icon TEXT NOT NULL DEFAULT 'door',
  position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX idx_inv_locations_module ON inv_locations (module);

CREATE TABLE inv_categories (
  id TEXT PRIMARY KEY,
  module TEXT NOT NULL,
  name TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT 'box',
  builtin INTEGER NOT NULL DEFAULT 0,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX idx_inv_categories_module ON inv_categories (module);

CREATE TABLE inv_items (
  id TEXT PRIMARY KEY,
  module TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'item',
  name TEXT NOT NULL,
  category_id TEXT REFERENCES inv_categories (id),
  brand TEXT,
  model TEXT,
  serial_number TEXT,
  location_id TEXT REFERENCES inv_locations (id),
  parent_id TEXT REFERENCES inv_items (id),
  status TEXT NOT NULL DEFAULT 'active',
  purchase_date TEXT,
  purchase_price_cents INTEGER,
  purchase_currency TEXT NOT NULL DEFAULT 'EUR',
  store TEXT,
  warranty_until TEXT,
  notes TEXT,
  extra_json TEXT NOT NULL DEFAULT '[]',
  search_text TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX idx_inv_items_module ON inv_items (module, kind);
CREATE INDEX idx_inv_items_location ON inv_items (location_id);
CREATE INDEX idx_inv_items_category ON inv_items (category_id);
CREATE INDEX idx_inv_items_parent ON inv_items (parent_id);
CREATE INDEX idx_inv_items_warranty ON inv_items (warranty_until);

INSERT INTO inv_locations (id, module, name, kind, icon, position, created_at, updated_at) VALUES
  ('99bc6ef2-b7a6-4e2a-bd27-97d17dd44c13', 'home', 'Toda la casa', 'whole_home', 'house', 1000, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
  ('10b7e6c4-b407-478c-bd17-9d855cdbb292', 'home', 'Guardado', 'storage', 'archive', 1001, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');

INSERT INTO inv_categories (id, module, name, icon, builtin, position, created_at, updated_at) VALUES
  ('fcff3ed6-0d6f-434e-a1ba-5159dcc3a48b', 'home', 'Electrodomésticos', 'washing-machine', 1, 0, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
  ('422ce17b-341c-4eb7-9064-eb3eb743f93c', 'home', 'Electrónica', 'tv', 1, 1, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
  ('5914f6ab-5a44-4e0e-9d0e-9bf798a4600b', 'home', 'Climatización', 'air-vent', 1, 2, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
  ('1ae4526c-fe9c-48b9-a844-db01a3e5f9c9', 'home', 'Instalaciones', 'plug-zap', 1, 3, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
  ('c81630ab-fc37-4992-a530-fce7d3fcfff1', 'home', 'Mobiliario', 'sofa', 1, 4, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
  ('df75b4eb-90aa-4d9f-a8cc-0d513dbc294b', 'home', 'Otros', 'box', 1, 5, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
  ('d24af198-d31f-4daf-b7b2-af54e6ac63e9', 'vehicles', 'Equipamiento', 'hard-hat', 1, 0, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
  ('cfd6c2e6-f05a-4b97-93d7-6e9154bb4e1c', 'vehicles', 'Accesorios', 'wrench', 1, 1, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
  ('31383c30-8a4c-4885-a733-481abe597844', 'vehicles', 'Otros', 'box', 1, 2, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');`,
  },
  {
    // person_id apunta a core_people (de quién es la cosa o el vehículo).
    // pending_since: «por completar» desde esa fecha; la pone el alta rápida y la quita «Listo».
    version: 2,
    description: 'De quién es cada cosa y «por completar»',
    sql: `
ALTER TABLE inv_items ADD COLUMN person_id TEXT;
ALTER TABLE inv_items ADD COLUMN pending_since TEXT;
CREATE INDEX idx_inv_items_person ON inv_items (person_id);
CREATE INDEX idx_inv_items_pending ON inv_items (pending_since);`,
  },
]

export const inventoryBackupTables = ['inv_locations', 'inv_categories', 'inv_items']
