import type { Db, SqlValue } from '../../core/db/types'
import { addDays, likeEscape, newId, normalizeText, nowIso, parseJson } from '../../core/util'

/* ─────────────── Tipos ─────────────── */

export type ItemStatus = 'active' | 'sold' | 'gifted' | 'discarded'
export const ITEM_STATUSES: { value: ItemStatus; label: string }[] = [
  { value: 'active', label: 'En uso' },
  { value: 'sold', label: 'Vendido' },
  { value: 'gifted', label: 'Regalado' },
  { value: 'discarded', label: 'Desechado' },
]
export const statusLabel = (s: ItemStatus) => ITEM_STATUSES.find((x) => x.value === s)?.label ?? s

export type LocationKind = 'room' | 'whole_home' | 'storage'

export interface Location {
  id: string
  module: string
  name: string
  kind: LocationKind
  icon: string
  position: number
}

export interface Category {
  id: string
  module: string
  name: string
  icon: string
  builtin: boolean
  position: number
}

export interface ExtraField {
  label: string
  value: string
}

export interface Item {
  id: string
  module: string
  kind: 'item' | 'vehicle'
  name: string
  categoryId: string | null
  brand: string | null
  model: string | null
  serialNumber: string | null
  locationId: string | null
  parentId: string | null
  status: ItemStatus
  purchaseDate: string | null
  purchasePriceCents: number | null
  purchaseCurrency: string
  store: string | null
  warrantyUntil: string | null
  notes: string | null
  extra: ExtraField[]
  /** De quién es (core_people). */
  personId: string | null
  /** «Por completar» desde esta fecha, o null. Solo la ponen el alta rápida y «Completar luego». */
  pendingSince: string | null
  createdAt: string
  updatedAt: string
}

/**
 * Datos editables de una cosa. Todo es opcional, también el nombre: una cosa guardada solo
 * con una foto no lleva un nombre inventado (se enseña con `itemLabel`).
 */
export type ItemInput = Pick<Item, 'name'> &
  Partial<
    Pick<
      Item,
      | 'personId'
      | 'categoryId'
      | 'brand'
      | 'model'
      | 'serialNumber'
      | 'locationId'
      | 'parentId'
      | 'status'
      | 'purchaseDate'
      | 'purchasePriceCents'
      | 'store'
      | 'warrantyUntil'
      | 'notes'
      | 'extra'
    >
  >

interface ItemRow {
  id: string
  module: string
  kind: 'item' | 'vehicle'
  name: string
  category_id: string | null
  brand: string | null
  model: string | null
  serial_number: string | null
  location_id: string | null
  parent_id: string | null
  status: ItemStatus
  purchase_date: string | null
  purchase_price_cents: number | null
  purchase_currency: string
  store: string | null
  warranty_until: string | null
  notes: string | null
  extra_json: string
  person_id?: string | null
  pending_since?: string | null
  created_at: string
  updated_at: string
}

export const itemFromRow = (r: ItemRow): Item => ({
  id: r.id,
  module: r.module,
  kind: r.kind,
  name: r.name,
  categoryId: r.category_id,
  brand: r.brand,
  model: r.model,
  serialNumber: r.serial_number,
  locationId: r.location_id,
  parentId: r.parent_id,
  status: r.status,
  purchaseDate: r.purchase_date,
  purchasePriceCents: r.purchase_price_cents,
  purchaseCurrency: r.purchase_currency,
  store: r.store,
  warrantyUntil: r.warranty_until,
  notes: r.notes,
  extra: parseJson<ExtraField[]>(r.extra_json, []),
  personId: r.person_id ?? null,
  pendingSince: r.pending_since ?? null,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
})

const clean = (v: string | null | undefined): string | null => {
  const t = v?.trim()
  return t ? t : null
}

const cleanExtra = (extra: ExtraField[] | undefined): ExtraField[] =>
  (extra ?? [])
    .map((f) => ({ label: f.label.trim(), value: f.value.trim() }))
    .filter((f) => f.label && f.value)

export function buildSearchText(i: ItemInput): string {
  return normalizeText(
    [i.name, i.brand, i.model, i.serialNumber, i.store, i.notes, ...cleanExtra(i.extra).map((f) => `${f.label} ${f.value}`)]
      .filter(Boolean)
      .join(' '),
  )
}

/* ─────────────── Ubicaciones ─────────────── */

interface LocationRow {
  id: string
  module: string
  name: string
  kind: LocationKind
  icon: string
  position: number
}

export async function listLocations(db: Db, module: string): Promise<Location[]> {
  return db.query<LocationRow>(
    `SELECT id, module, name, kind, icon, position FROM inv_locations
     WHERE module = ? AND deleted_at IS NULL ORDER BY position, name`,
    [module],
  )
}

export async function getLocation(db: Db, id: string): Promise<Location | null> {
  const rows = await db.query<LocationRow>(
    'SELECT id, module, name, kind, icon, position FROM inv_locations WHERE id = ? AND deleted_at IS NULL',
    [id],
  )
  return rows[0] ?? null
}

export async function createLocation(db: Db, module: string, name: string, icon = 'door'): Promise<string> {
  const id = newId()
  const now = nowIso()
  // Las habitaciones van antes que las ubicaciones especiales (position >= 1000).
  const [{ next }] = await db.query<{ next: number }>(
    `SELECT COALESCE(MAX(position), -1) + 1 AS next FROM inv_locations
     WHERE module = ? AND kind = 'room' AND deleted_at IS NULL`,
    [module],
  )
  await db.run(
    `INSERT INTO inv_locations (id, module, name, kind, icon, position, created_at, updated_at)
     VALUES (?, ?, ?, 'room', ?, ?, ?, ?)`,
    [id, module, name.trim(), icon, next, now, now],
  )
  return id
}

export async function updateLocation(db: Db, id: string, patch: { name?: string; icon?: string }): Promise<void> {
  const current = await getLocation(db, id)
  if (!current) return
  await db.run('UPDATE inv_locations SET name = ?, icon = ?, updated_at = ? WHERE id = ?', [
    patch.name?.trim() || current.name,
    patch.icon ?? current.icon,
    nowIso(),
    id,
  ])
}

/** Guarda el orden de las habitaciones (las ubicaciones especiales no se reordenan). */
export async function reorderLocations(db: Db, orderedIds: string[]): Promise<void> {
  await db.transaction(async (tx) => {
    const now = nowIso()
    for (const [index, id] of orderedIds.entries()) {
      await tx.run(`UPDATE inv_locations SET position = ?, updated_at = ? WHERE id = ? AND kind = 'room'`, [index, now, id])
    }
  })
}

/**
 * Borrado lógico de una habitación. Las cosas que contenga pasan a `moveItemsTo`; si es null, conservan la referencia
 * y se enseñan «Sin habitación» (así se puede deshacer). Las ubicaciones especiales no se borran. Devuelve las cosas
 * movidas, para `restoreLocation`.
 */
export async function deleteLocation(db: Db, id: string, moveItemsTo: string | null): Promise<string[]> {
  return db.transaction(async (tx) => {
    const now = nowIso()
    const [room] = await tx.query(`SELECT id FROM inv_locations WHERE id = ? AND kind = 'room' AND deleted_at IS NULL`, [id])
    if (!room) return []
    let moved: string[] = []
    if (moveItemsTo) {
      moved = (await tx.query<{ id: string }>('SELECT id FROM inv_items WHERE location_id = ?', [id])).map((r) => r.id)
      await tx.run('UPDATE inv_items SET location_id = ?, updated_at = ? WHERE location_id = ?', [moveItemsTo, now, id])
    }
    await tx.run('UPDATE inv_locations SET deleted_at = ?, updated_at = ? WHERE id = ?', [now, now, id])
    return moved
  })
}

/** Deshace el borrado de una habitación: vuelven las cosas que se movieron a `movedTo`, salvo las que ya estén en otra. */
export async function restoreLocation(db: Db, id: string, moved: string[], movedTo: string | null): Promise<void> {
  await db.transaction(async (tx) => {
    const now = nowIso()
    await tx.run('UPDATE inv_locations SET deleted_at = NULL, updated_at = ? WHERE id = ?', [now, id])
    for (const item of moved) await tx.run('UPDATE inv_items SET location_id = ?, updated_at = ? WHERE id = ? AND location_id = ?', [id, now, item, movedTo])
  })
}

/* ─────────────── Categorías ─────────────── */

interface CategoryRow {
  id: string
  module: string
  name: string
  icon: string
  builtin: number
  position: number
}

const categoryFromRow = (r: CategoryRow): Category => ({ ...r, builtin: r.builtin === 1 })

export async function listCategories(db: Db, module: string): Promise<Category[]> {
  const rows = await db.query<CategoryRow>(
    `SELECT id, module, name, icon, builtin, position FROM inv_categories
     WHERE module = ? AND deleted_at IS NULL ORDER BY position, name`,
    [module],
  )
  return rows.map(categoryFromRow)
}

export async function getCategory(db: Db, id: string): Promise<Category | null> {
  const rows = await db.query<CategoryRow>(
    'SELECT id, module, name, icon, builtin, position FROM inv_categories WHERE id = ? AND deleted_at IS NULL',
    [id],
  )
  return rows[0] ? categoryFromRow(rows[0]) : null
}

export async function createCategory(db: Db, module: string, name: string, icon = 'box'): Promise<string> {
  const id = newId()
  const now = nowIso()
  const [{ next }] = await db.query<{ next: number }>(
    'SELECT COALESCE(MAX(position), -1) + 1 AS next FROM inv_categories WHERE module = ? AND deleted_at IS NULL',
    [module],
  )
  await db.run(
    `INSERT INTO inv_categories (id, module, name, icon, builtin, position, created_at, updated_at)
     VALUES (?, ?, ?, ?, 0, ?, ?, ?)`,
    [id, module, name.trim(), icon, next, now, now],
  )
  return id
}

export async function updateCategory(db: Db, id: string, patch: { name?: string; icon?: string }): Promise<void> {
  const current = await getCategory(db, id)
  if (!current) return
  await db.run('UPDATE inv_categories SET name = ?, icon = ?, updated_at = ? WHERE id = ?', [
    patch.name?.trim() || current.name,
    patch.icon ?? current.icon,
    nowIso(),
    id,
  ])
}

/** Borrado lógico. Las cosas de esa categoría conservan la referencia y se enseñan «Sin categoría». */
export async function deleteCategory(db: Db, id: string): Promise<void> {
  const now = nowIso()
  await db.run('UPDATE inv_categories SET deleted_at = ?, updated_at = ? WHERE id = ?', [now, now, id])
}

export async function restoreCategory(db: Db, id: string): Promise<void> {
  await db.run('UPDATE inv_categories SET deleted_at = NULL, updated_at = ? WHERE id = ?', [nowIso(), id])
}

/* ─────────────── Cosas ─────────────── */

export async function getItem(db: Db, id: string): Promise<Item | null> {
  const rows = await db.query<ItemRow>('SELECT * FROM inv_items WHERE id = ? AND deleted_at IS NULL', [id])
  return rows[0] ? itemFromRow(rows[0]) : null
}

export interface ItemFilter {
  module: string
  kind?: 'item' | 'vehicle'
  locationId?: string | null
  categoryId?: string | null
  parentId?: string | null
  personId?: string | null
  /** Por defecto solo las que están en uso. */
  includeArchived?: boolean
  /** Solo las que tienen garantía vigente a esta fecha, ordenadas por vencimiento. */
  warrantyActiveOn?: string
}

export async function listItems(db: Db, f: ItemFilter): Promise<Item[]> {
  const where = ['module = ?', 'deleted_at IS NULL']
  const params: SqlValue[] = [f.module]
  where.push('kind = ?')
  params.push(f.kind ?? 'item')
  const eqOrNull = (column: string, value: string | null | undefined) => {
    if (value === undefined) return
    if (value === null) where.push(`${column} IS NULL`)
    else {
      where.push(`${column} = ?`)
      params.push(value)
    }
  }
  // Sin habitación o sin categoría: también lo que apunta a una borrada.
  if (f.locationId === null) where.push('(location_id IS NULL OR location_id NOT IN (SELECT id FROM inv_locations WHERE deleted_at IS NULL))')
  else eqOrNull('location_id', f.locationId)
  if (f.categoryId === null) where.push('(category_id IS NULL OR category_id NOT IN (SELECT id FROM inv_categories WHERE deleted_at IS NULL))')
  else eqOrNull('category_id', f.categoryId)
  eqOrNull('parent_id', f.parentId)
  eqOrNull('person_id', f.personId)
  if (!f.includeArchived) where.push(`status = 'active'`)
  let order = 'name COLLATE NOCASE'
  if (f.warrantyActiveOn) {
    where.push('warranty_until IS NOT NULL AND warranty_until >= ?')
    params.push(f.warrantyActiveOn)
    order = 'warranty_until, name COLLATE NOCASE'
  }
  const rows = await db.query<ItemRow>(`SELECT * FROM inv_items WHERE ${where.join(' AND ')} ORDER BY ${order}`, params)
  return rows.map(itemFromRow)
}

function itemParams(i: ItemInput) {
  return {
    name: i.name.trim(),
    person_id: i.personId ?? null,
    category_id: i.categoryId ?? null,
    brand: clean(i.brand),
    model: clean(i.model),
    serial_number: clean(i.serialNumber),
    location_id: i.locationId ?? null,
    parent_id: i.parentId ?? null,
    status: i.status ?? 'active',
    purchase_date: i.purchaseDate || null,
    purchase_price_cents: i.purchasePriceCents ?? null,
    store: clean(i.store),
    warranty_until: i.warrantyUntil || null,
    notes: clean(i.notes),
    extra_json: JSON.stringify(cleanExtra(i.extra)),
    search_text: buildSearchText(i),
  }
}

/**
 * Da de alta una cosa. Con `pending`, queda «por completar» (el alta rápida sin nombre o
 * «Completar luego»: lo decide quien la guarda, nunca cuántos datos tiene).
 */
export async function createItem(
  db: Db,
  module: string,
  input: ItemInput,
  kind: 'item' | 'vehicle' = 'item',
  opts: { pending?: boolean } = {},
): Promise<string> {
  const id = newId()
  const now = nowIso()
  const p = itemParams(input)
  const cols = Object.keys(p)
  await db.run(
    `INSERT INTO inv_items (id, module, kind, ${cols.join(', ')}, pending_since, created_at, updated_at)
     VALUES (?, ?, ?, ${cols.map(() => '?').join(', ')}, ?, ?, ?)`,
    [id, module, kind, ...Object.values(p), opts.pending ? now : null, now, now],
  )
  return id
}

/**
 * Cambia los datos indicados en `input`; lo que viene sin indicar (undefined) se conserva.
 * No toca la marca de «por completar»: solo la quita «Listo».
 */
export async function updateItem(db: Db, id: string, input: Partial<ItemInput>): Promise<void> {
  const current = await getItem(db, id)
  if (!current) return
  const defined = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined))
  const p = itemParams({ ...current, ...defined })
  await db.run(
    `UPDATE inv_items SET ${Object.keys(p).map((c) => `${c} = ?`).join(', ')}, updated_at = ? WHERE id = ?`,
    [...Object.values(p), nowIso(), id],
  )
}

/** «Listo»: la cosa deja de estar por completar. */
export async function markItemDone(db: Db, id: string): Promise<void> {
  await db.run('UPDATE inv_items SET pending_since = NULL, updated_at = ? WHERE id = ? AND pending_since IS NOT NULL', [
    nowIso(),
    id,
  ])
}

/** Vuelve a dejarla por completar (el «Deshacer» de «Listo»). */
export async function markItemPending(db: Db, id: string, since: string): Promise<void> {
  await db.run('UPDATE inv_items SET pending_since = ?, updated_at = ? WHERE id = ?', [since, nowIso(), id])
}

/** Cosas por completar de un módulo (las dadas de baja también: siguen pendientes), la más antigua primero. */
export async function listPendingItems(db: Db, module: string, kind?: 'item' | 'vehicle'): Promise<Item[]> {
  const rows = await db.query<ItemRow>(
    `SELECT * FROM inv_items WHERE module = ? AND deleted_at IS NULL AND pending_since IS NOT NULL
     ${kind ? 'AND kind = ?' : ''} ORDER BY pending_since`,
    kind ? [module, kind] : [module],
  )
  return rows.map(itemFromRow)
}

/** Las últimas cosas dadas de alta de un módulo. */
export async function listRecentItems(db: Db, module: string, limit: number, kind?: 'item' | 'vehicle'): Promise<Item[]> {
  const rows = await db.query<ItemRow>(
    `SELECT * FROM inv_items WHERE module = ? AND deleted_at IS NULL AND status = 'active'
     ${kind ? 'AND kind = ?' : ''} ORDER BY created_at DESC LIMIT ?`,
    kind ? [module, kind, limit] : [module, limit],
  )
  return rows.map(itemFromRow)
}

export async function setItemStatus(db: Db, id: string, status: ItemStatus): Promise<void> {
  await db.run('UPDATE inv_items SET status = ?, updated_at = ? WHERE id = ?', [status, nowIso(), id])
}

/** Borrado lógico, para cosas apuntadas por error. Sus accesorios también. */
export async function deleteItem(db: Db, id: string): Promise<void> {
  const now = nowIso()
  await db.run('UPDATE inv_items SET deleted_at = ?, updated_at = ? WHERE id = ? OR parent_id = ?', [now, now, id, id])
}

/** Deshace un borrado lógico (para el «Deshacer» del mensaje). */
export async function restoreItem(db: Db, id: string, deletedAt: string): Promise<void> {
  await db.run('UPDATE inv_items SET deleted_at = NULL, updated_at = ? WHERE deleted_at = ? AND (id = ? OR parent_id = ?)', [
    nowIso(),
    deletedAt,
    id,
    id,
  ])
}

/** Fecha de borrado de una cosa (para poder deshacerlo). */
export async function deletedAtOf(db: Db, id: string): Promise<string | null> {
  const rows = await db.query<{ deleted_at: string | null }>('SELECT deleted_at FROM inv_items WHERE id = ?', [id])
  return rows[0]?.deleted_at ?? null
}

export async function countItemsBy(
  db: Db,
  module: string,
  column: 'location_id' | 'category_id',
): Promise<Map<string | null, number>> {
  const rows = await db.query<{ key: string | null; n: number }>(
    `SELECT ${column} AS key, COUNT(*) AS n FROM inv_items
     WHERE module = ? AND kind = 'item' AND status = 'active' AND deleted_at IS NULL GROUP BY ${column}`,
    [module],
  )
  return new Map(rows.map((r) => [r.key, r.n]))
}

export async function countItems(db: Db, module: string, where = ''): Promise<number> {
  const rows = await db.query<{ n: number }>(
    `SELECT COUNT(*) AS n FROM inv_items
     WHERE module = ? AND kind = 'item' AND status = 'active' AND deleted_at IS NULL ${where}`,
    [module],
  )
  return rows[0]?.n ?? 0
}

/** Cosas cuya garantía vence entre hoy y dentro de `days` días. */
export async function warrantiesEndingSoon(db: Db, module: string, today: string, days: number): Promise<Item[]> {
  const rows = await db.query<ItemRow>(
    `SELECT * FROM inv_items
     WHERE module = ? AND status = 'active' AND deleted_at IS NULL
       AND warranty_until IS NOT NULL AND warranty_until >= ? AND warranty_until <= ?
     ORDER BY warranty_until`,
    [module, today, addDays(today, days)],
  )
  return rows.map(itemFromRow)
}

/**
 * Busca por nombre, marca, modelo, nº de serie, tienda, notas, campos extra, estancia y
 * categoría («tele salón», «horno bosch»). Cada término debe aparecer en alguno de ellos.
 */
export async function searchItems(db: Db, module: string, terms: string[], kind?: 'item' | 'vehicle'): Promise<Item[]> {
  if (!terms.length) return []
  const where = ['module = ?', 'deleted_at IS NULL']
  const params: SqlValue[] = [module]
  if (kind) {
    where.push('kind = ?')
    params.push(kind)
  }
  // Las estancias y categorías son pocas: se comparan en JS, donde sí se ignoran las tildes.
  const [locations, categories] = await Promise.all([listLocations(db, module), listCategories(db, module)])
  for (const t of terms) {
    const locIds = locations.filter((l) => normalizeText(l.name).includes(t)).map((l) => l.id)
    const catIds = categories.filter((c) => normalizeText(c.name).includes(t)).map((c) => c.id)
    const alt = [`search_text LIKE ? ESCAPE '\\'`]
    params.push(`%${likeEscape(t)}%`)
    if (locIds.length) {
      alt.push(`location_id IN (${locIds.map(() => '?').join(', ')})`)
      params.push(...locIds)
    }
    if (catIds.length) {
      alt.push(`category_id IN (${catIds.map(() => '?').join(', ')})`)
      params.push(...catIds)
    }
    where.push(`(${alt.join(' OR ')})`)
  }
  const rows = await db.query<ItemRow>(
    `SELECT * FROM inv_items WHERE ${where.join(' AND ')}
     ORDER BY (status = 'active') DESC, name COLLATE NOCASE LIMIT 50`,
    params,
  )
  return rows.map(itemFromRow)
}

/**
 * Etiquetas de campos extra ya usadas en otras cosas de la misma categoría (o del módulo),
 * ordenadas por frecuencia. Sirven de sugerencia al añadir un campo.
 */
export async function extraLabelSuggestions(db: Db, module: string, categoryId: string | null): Promise<string[]> {
  const rows = await db.query<{ extra_json: string; category_id: string | null }>(
    `SELECT extra_json, category_id FROM inv_items WHERE module = ? AND deleted_at IS NULL AND extra_json != '[]'`,
    [module],
  )
  const score = new Map<string, number>()
  for (const r of rows) {
    const weight = categoryId && r.category_id === categoryId ? 10 : 1
    for (const f of parseJson<ExtraField[]>(r.extra_json, [])) {
      score.set(f.label, (score.get(f.label) ?? 0) + weight)
    }
  }
  return [...score.entries()].sort((a, b) => b[1] - a[1]).map(([label]) => label)
}

/** Valores ya usados en un campo de texto (marcas, tiendas), para autocompletar. */
export async function distinctValues(db: Db, column: 'brand' | 'store'): Promise<string[]> {
  const rows = await db.query<{ v: string }>(
    `SELECT ${column} AS v, COUNT(*) AS n FROM inv_items
     WHERE ${column} IS NOT NULL AND deleted_at IS NULL GROUP BY ${column} ORDER BY n DESC, v COLLATE NOCASE`,
  )
  return rows.map((r) => r.v)
}
