import type { Migration } from '../../../core/db/migrate'

/**
 * Tablas propias de Casa: el plano (decisión 0021). Medidas en milímetros enteros; `*_source` dice de dónde sale cada
 * una ('measured' | 'estimated' | 'assumed').
 *
 * - home_floors.level: 0 la baja, 1 la primera, -1 el sótano. Solo una planta viva por nivel.
 * - home_room_shapes: un rectángulo interior de una estancia. Los de la misma comparten group_id. location_id, si es una
 *   habitación; label, si solo existe en el plano. Sin x_mm e y_mm está sin colocar.
 * - home_room_shapes.over_shape_id: el tramo de la planta de abajo sobre el que va (la escalera). over_x_mm y over_y_mm,
 *   lo que se aparta de su esquina.
 * - home_openings.offset_mm: desde la esquina izquierda (arriba y abajo) o la de arriba (izquierda y derecha).
 * - home_plan_things (0023): lo que hay dentro. x_mm e y_mm son su centro, contados desde la esquina de su tramo; sin
 *   shape_id está por colocar. item_id, si es una cosa del inventario; label, el nombre de un mueble suelto. type es del
 *   catálogo (things.ts). Sin width_mm y depth_mm es una marca. Sin height_mm, el alto de costumbre de su tipo.
 * - Borrar una planta solo marca la planta: sus tramos y huecos siguen a la suya y vuelven con ella.
 */
export const homeMigrations: Migration[] = [
  {
    version: 1,
    description: 'El plano de la casa',
    sql: `
CREATE TABLE home_floors (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  level INTEGER NOT NULL,
  height_mm INTEGER NOT NULL DEFAULT 2500,
  height_source TEXT NOT NULL DEFAULT 'assumed',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE UNIQUE INDEX idx_home_floors_level ON home_floors (level) WHERE deleted_at IS NULL;

CREATE TABLE home_room_shapes (
  id TEXT PRIMARY KEY,
  floor_id TEXT NOT NULL REFERENCES home_floors (id),
  group_id TEXT NOT NULL,
  location_id TEXT REFERENCES inv_locations (id),
  label TEXT,
  kind TEXT NOT NULL DEFAULT 'room',
  x_mm INTEGER,
  y_mm INTEGER,
  position_source TEXT NOT NULL DEFAULT 'estimated',
  width_mm INTEGER NOT NULL,
  depth_mm INTEGER NOT NULL,
  height_mm INTEGER,
  width_source TEXT NOT NULL DEFAULT 'estimated',
  depth_source TEXT NOT NULL DEFAULT 'estimated',
  height_source TEXT,
  over_shape_id TEXT REFERENCES home_room_shapes (id),
  over_x_mm INTEGER NOT NULL DEFAULT 0,
  over_y_mm INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX idx_home_room_shapes_floor ON home_room_shapes (floor_id);
CREATE INDEX idx_home_room_shapes_location ON home_room_shapes (location_id);

CREATE TABLE home_openings (
  id TEXT PRIMARY KEY,
  shape_id TEXT NOT NULL REFERENCES home_room_shapes (id),
  side TEXT NOT NULL,
  kind TEXT NOT NULL,
  offset_mm INTEGER NOT NULL,
  width_mm INTEGER NOT NULL,
  height_mm INTEGER NOT NULL,
  sill_mm INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'estimated',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX idx_home_openings_shape ON home_openings (shape_id);`,
  },
  {
    version: 2,
    description: 'Los muebles y las cosas en el plano',
    sql: `
CREATE TABLE home_plan_things (
  id TEXT PRIMARY KEY,
  shape_id TEXT REFERENCES home_room_shapes (id),
  x_mm INTEGER,
  y_mm INTEGER,
  position_source TEXT NOT NULL DEFAULT 'estimated',
  item_id TEXT REFERENCES inv_items (id),
  type TEXT NOT NULL DEFAULT 'other',
  label TEXT,
  width_mm INTEGER,
  depth_mm INTEGER,
  height_mm INTEGER,
  rotation INTEGER NOT NULL DEFAULT 0,
  size_source TEXT NOT NULL DEFAULT 'assumed',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX idx_home_plan_things_shape ON home_plan_things (shape_id);
CREATE INDEX idx_home_plan_things_item ON home_plan_things (item_id);`,
  },
]

export const homeBackupTables = ['home_floors', 'home_room_shapes', 'home_openings', 'home_plan_things']
/** 1: el plano. 2: los muebles y las cosas (migración 2). */
export const HOME_BACKUP_VERSION = 2
