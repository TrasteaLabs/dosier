import type { Db, Row, SqlValue } from '../../../core/db/types'
import { getSetting, setSetting } from '../../../core/settings'
import { newId, nowIso } from '../../../core/util'
import { countItemsBy, createLocation, deleteLocation, listLocations } from '../../inventory/repo'
import { floorBelow, onlyStairs } from './geometry'
import { USUAL, type Floor, type Opening, type Plan, type Shape, type ShapeKind, type Source } from './types'

/**
 * El plano en la base de datos. Una planta borrada no borra lo suyo: sus tramos y huecos dejan de verse con ella y
 * vuelven con ella.
 */

/* ─────────── Columnas ─────────── */

type Column<T> = [keyof T & string, string]
const FLOOR: Column<Floor>[] = [['id', 'id'], ['name', 'name'], ['level', 'level'], ['height', 'height_mm'], ['heightSource', 'height_source']]
const SHAPE: Column<Shape>[] = [
  ['id', 'id'], ['floorId', 'floor_id'], ['groupId', 'group_id'], ['locationId', 'location_id'], ['label', 'label'], ['kind', 'kind'],
  ['x', 'x_mm'], ['y', 'y_mm'], ['positionSource', 'position_source'], ['width', 'width_mm'], ['depth', 'depth_mm'], ['height', 'height_mm'],
  ['widthSource', 'width_source'], ['depthSource', 'depth_source'], ['heightSource', 'height_source'], ['overShapeId', 'over_shape_id'],
  ['overX', 'over_x_mm'], ['overY', 'over_y_mm'],
]
const OPENING: Column<Opening>[] = [
  ['id', 'id'], ['shapeId', 'shape_id'], ['side', 'side'], ['kind', 'kind'], ['offset', 'offset_mm'], ['width', 'width_mm'],
  ['height', 'height_mm'], ['sill', 'sill_mm'], ['source', 'source'],
]

const fromRow = <T>(columns: Column<T>[], r: Row) => Object.fromEntries(columns.map(([key, col]) => [key, r[col]])) as T
const listOf = (alias: string, columns: [string, string][]) => columns.map(([, col]) => `${alias}.${col}`).join(', ')

async function insertRow<T>(db: Db, table: string, columns: Column<T>[], value: T, now: string) {
  await db.run(
    `INSERT INTO ${table} (${columns.map(([, c]) => c).join(', ')}, created_at, updated_at) VALUES (${columns.map(() => '?').join(', ')}, ?, ?)`,
    [...columns.map(([key]) => value[key] as SqlValue), now, now],
  )
}

/** Escribe solo lo que ha cambiado de una fila. */
async function updateRow<T extends { id: string }>(db: Db, table: string, columns: Column<T>[], before: T, after: T, now: string) {
  const changed = columns.filter(([key]) => before[key] !== after[key])
  if (!changed.length) return
  await db.run(`UPDATE ${table} SET ${changed.map(([, c]) => `${c} = ?`).join(', ')}, updated_at = ? WHERE id = ?`, [
    ...changed.map(([key]) => after[key] as SqlValue),
    now,
    after.id,
  ])
}

/* ─────────── Leer ─────────── */

export async function loadPlan(db: Db): Promise<Plan> {
  const floors = await db.query(`SELECT ${listOf('f', FLOOR)} FROM home_floors f WHERE f.deleted_at IS NULL ORDER BY f.level`)
  const shapes = await db.query(
    `SELECT ${listOf('s', SHAPE)} FROM home_room_shapes s JOIN home_floors f ON f.id = s.floor_id
     WHERE s.deleted_at IS NULL AND f.deleted_at IS NULL ORDER BY f.level, s.created_at, s.rowid`,
  )
  const openings = await db.query(
    `SELECT ${listOf('o', OPENING)} FROM home_openings o JOIN home_room_shapes s ON s.id = o.shape_id JOIN home_floors f ON f.id = s.floor_id
     WHERE o.deleted_at IS NULL AND s.deleted_at IS NULL AND f.deleted_at IS NULL ORDER BY o.created_at, o.rowid`,
  )
  return {
    floors: floors.map((r) => fromRow(FLOOR, r)),
    shapes: shapes.map((r) => fromRow(SHAPE, r)),
    openings: openings.map((r) => fromRow(OPENING, r)),
  }
}

/* ─────────── Cambiar varias cosas a la vez ─────────── */

/** Escribe las diferencias entre dos planos con las mismas piezas (corregir, voltear, girar, ajustar la escala). */
export async function applyPlan(db: Db, before: Plan, after: Plan): Promise<void> {
  await db.transaction(async (tx) => {
    const now = nowIso()
    const each = async <T extends { id: string }>(table: string, columns: Column<T>[], from: T[], to: T[]) => {
      const old = new Map(from.map((x) => [x.id, x]))
      for (const next of to) {
        const was = old.get(next.id)
        if (was && was !== next) await updateRow(tx, table, columns, was, next, now)
      }
    }
    await each('home_room_shapes', SHAPE, before.shapes, after.shapes)
    await each('home_openings', OPENING, before.openings, after.openings)
  })
}

export interface PlanChange {
  before: Plan
  after: Plan
}

/** Lee el plano, le aplica `change` y guarda lo que cambie. Con lo que devuelve se deshace. */
export async function changePlan(db: Db, change: (plan: Plan) => Plan): Promise<PlanChange> {
  return db.transaction(async (tx) => {
    const before = await loadPlan(tx)
    const after = change(before)
    await applyPlan(tx, before, after)
    return { before, after }
  })
}

export const undoChange = (db: Db, c: PlanChange) => applyPlan(db, c.after, c.before)

/* ─────────── Plantas ─────────── */

export async function createFloor(db: Db, f: { name: string; level: number }): Promise<string> {
  const id = newId()
  await insertRow(db, 'home_floors', FLOOR, { id, name: f.name.trim() || levelName(f.level), level: f.level, height: USUAL.floorHeight, heightSource: 'assumed' }, nowIso())
  return id
}

/** «Planta baja», «Primera planta», «Sótano». */
export function levelName(level: number): string {
  if (level === 0) return 'Planta baja'
  if (level === -1) return 'Sótano'
  if (level < 0) return `Sótano ${-level}`
  return level === 1 ? 'Primera planta' : level === 2 ? 'Segunda planta' : level === 3 ? 'Tercera planta' : `Planta ${level}`
}

export async function updateFloor(db: Db, id: string, patch: Partial<Omit<Floor, 'id'>>): Promise<void> {
  await patchRow(db, 'home_floors', FLOOR, id, patch)
}
export const deleteFloor = (db: Db, id: string) => setDeleted(db, 'home_floors', id, true)
export const restoreFloor = (db: Db, id: string) => setDeleted(db, 'home_floors', id, false)

/* ─────────── Tramos ─────────── */

/** Qué estancia es: una habitación, una que se crea ahora, una que solo está en el plano u otro tramo de una que ya está. */
export type RoomChoice = { locationId: string } | { newRoom: string; icon?: string } | { label: string } | { pieceOf: string }

export interface NewShape {
  floorId: string | null
  room: RoomChoice
  kind: ShapeKind
  width: number
  depth: number
  source: Source
}

/**
 * Guarda una estancia medida. La primera de su planta se coloca sola en el origen; las demás quedan «por colocar». Una
 * escalera va encima de la de abajo si solo hay una. Sin ninguna planta todavía, crea la baja.
 */
export async function addShape(db: Db, input: NewShape): Promise<Shape> {
  return db.transaction(async (tx) => {
    const floorId = input.floorId ?? (await createFloor(tx, { name: '', level: 0 }))
    const plan = await loadPlan(tx)
    const here = plan.shapes.filter((s) => s.floorId === floorId)
    const { room } = input
    const id = newId()
    let who: Pick<Shape, 'groupId' | 'locationId' | 'label'>
    if ('pieceOf' in room) {
      const other = plan.shapes.find((s) => s.id === room.pieceOf)
      if (!other) throw new Error('Ese tramo ya no está en el plano')
      who = { groupId: other.groupId, locationId: other.locationId, label: other.label }
    } else if ('label' in room) who = { groupId: id, locationId: null, label: room.label.trim() || null }
    else {
      const locationId = 'locationId' in room ? room.locationId : await createLocation(tx, 'home', room.newRoom, room.icon)
      who = { groupId: here.find((s) => s.locationId === locationId)?.groupId ?? id, locationId, label: null }
    }
    const first = !here.some((s) => s.x !== null)
    const floor = plan.floors.find((f) => f.id === floorId)!
    const below = input.kind === 'stairs' ? floorBelow(plan.floors, floor) : null
    const shape: Shape = {
      id,
      floorId,
      ...who,
      kind: input.kind,
      x: first ? 0 : null,
      y: first ? 0 : null,
      positionSource: 'estimated',
      width: input.width,
      depth: input.depth,
      height: null,
      widthSource: input.source,
      depthSource: input.source,
      heightSource: null,
      overShapeId: (below && !here.some((s) => s.kind === 'stairs') && onlyStairs(plan.shapes, below.id)?.id) || null,
      overX: 0,
      overY: 0,
    }
    await insertRow(tx, 'home_room_shapes', SHAPE, shape, nowIso())
    return shape
  })
}

export const updateShape = (db: Db, id: string, patch: Partial<Omit<Shape, 'id'>>) => patchRow(db, 'home_room_shapes', SHAPE, id, patch)
export const deleteShape = (db: Db, id: string) => setDeleted(db, 'home_room_shapes', id, true)
export const restoreShape = (db: Db, id: string) => setDeleted(db, 'home_room_shapes', id, false)

/** Dice qué estancia es, para todos sus tramos en la planta. */
export async function renameRoom(db: Db, shapeId: string, room: Exclude<RoomChoice, { pieceOf: string }>): Promise<PlanChange> {
  return db.transaction(async (tx) => {
    const locationId = 'locationId' in room ? room.locationId : 'newRoom' in room ? await createLocation(tx, 'home', room.newRoom, room.icon) : null
    const label = 'label' in room ? room.label.trim() || null : null
    return changePlan(tx, (plan) => {
      const shape = plan.shapes.find((s) => s.id === shapeId)
      if (!shape) return plan
      const same = (s: Shape) => s.floorId === shape.floorId && s.groupId === shape.groupId
      return { ...plan, shapes: plan.shapes.map((s) => (same(s) ? { ...s, locationId, label } : s)) }
    })
  })
}

/* ─────────── Huecos ─────────── */

export async function addOpening(db: Db, o: Omit<Opening, 'id'>): Promise<string> {
  const id = newId()
  await insertRow(db, 'home_openings', OPENING, { ...o, id }, nowIso())
  return id
}
export const updateOpening = (db: Db, id: string, patch: Partial<Omit<Opening, 'id'>>) => patchRow(db, 'home_openings', OPENING, id, patch)
export const deleteOpening = (db: Db, id: string) => setDeleted(db, 'home_openings', id, true)
export const restoreOpening = (db: Db, id: string) => setDeleted(db, 'home_openings', id, false)

async function patchRow<T extends { id: string }>(db: Db, table: string, columns: Column<T>[], id: string, patch: Partial<T>): Promise<void> {
  const set = columns.filter(([key]) => key !== 'id' && patch[key] !== undefined)
  if (!set.length) return
  await db.run(`UPDATE ${table} SET ${set.map(([, c]) => `${c} = ?`).join(', ')}, updated_at = ? WHERE id = ?`, [
    ...set.map(([key]) => patch[key] as SqlValue),
    nowIso(),
    id,
  ])
}

async function setDeleted(db: Db, table: string, id: string, deleted: boolean): Promise<void> {
  const now = nowIso()
  await db.run(`UPDATE ${table} SET deleted_at = ?, updated_at = ? WHERE id = ?`, [deleted ? now : null, now, id])
}

/* ─────────── Traer un plano entero ─────────── */

const PREVIOUS_KEY = 'home.plan.previous'

/** Lo que había antes de la última importación: en qué niveles y qué plantas eran. */
export interface PreviousPlan {
  levels: number[]
  floors: string[]
  at: string
}

export async function previousPlan(db: Db): Promise<PreviousPlan | null> {
  const p = await getSetting<PreviousPlan | null>(db, PREVIOUS_KEY, null)
  return p?.floors.length ? p : null
}

/**
 * Sustituye, planta a planta, las que trae `plan`; las demás se quedan. Todo o nada. Lo que había se guarda para
 * «Recuperar el plano anterior» hasta la siguiente importación.
 * `newRooms`: grupos que entran como habitación nueva del inventario, con su nombre. Devuelve las que crea.
 */
export async function importPlan(db: Db, plan: Plan, newRooms: Map<string, { name: string; icon: string }> = new Map()): Promise<string[]> {
  return db.transaction(async (tx) => {
    const now = nowIso()
    const levels = plan.floors.map((f) => f.level)
    await swapFloors(tx, levels, [], now)
    const kept = await loadPlan(tx)
    const created = new Map<string, string>()
    for (const [group, room] of newRooms) created.set(group, await createLocation(tx, 'home', room.name, room.icon))
    for (const f of plan.floors) await insertRow(tx, 'home_floors', FLOOR, f, now)
    // De abajo arriba: un tramo va después de aquel sobre el que se apoya.
    const level = new Map(plan.floors.map((f) => [f.id, f.level]))
    for (const s of [...plan.shapes].sort((a, b) => level.get(a.floorId)! - level.get(b.floorId)!)) {
      const locationId = created.get(s.groupId)
      await insertRow(tx, 'home_room_shapes', SHAPE, { ...s, ...(locationId ? { locationId, label: null } : {}), overShapeId: s.overShapeId ?? stairsBelow(s, plan, kept) }, now)
    }
    for (const o of plan.openings) await insertRow(tx, 'home_openings', OPENING, o, now)
    return [...created.values()]
  })
}

/** Deshace una importación recién hecha: vuelve el plano de antes y se van las habitaciones que creó, si siguen vacías. */
export async function undoImport(db: Db, createdRooms: string[]): Promise<void> {
  await db.transaction(async (tx) => {
    await recoverPrevious(tx)
    const things = await countItemsBy(tx, 'home', 'location_id')
    const names = new Map((await listLocations(tx, 'home')).map((l) => [l.id, l.name]))
    for (const id of createdRooms) {
      if (things.get(id)) continue
      // Si después se recupera lo traído, la estancia sigue con su nombre.
      await tx.run('UPDATE home_room_shapes SET location_id = NULL, label = ?, updated_at = ? WHERE location_id = ?', [names.get(id) ?? null, nowIso(), id])
      await deleteLocation(tx, id, null)
    }
  })
}

/** Una escalera cuya planta de abajo no viene en el fichero, pero ya estaba en el plano. */
function stairsBelow(s: Shape, plan: Plan, kept: Plan): string | null {
  if (s.kind !== 'stairs' || onlyStairs(plan.shapes, s.floorId)?.id !== s.id) return null
  const floor = plan.floors.find((f) => f.id === s.floorId)!
  const below = floorBelow([...plan.floors, ...kept.floors], floor)
  return below && kept.floors.includes(below) ? (onlyStairs(kept.shapes, below.id)?.id ?? null) : null
}

/** Quita lo que haya en esos niveles, pone `floors` en su lugar y apunta lo quitado como el plano anterior. */
async function swapFloors(tx: Db, levels: number[], floors: string[], now: string): Promise<void> {
  const marks = (list: unknown[]) => list.map(() => '?').join(', ')
  const out = await tx.query<{ id: string }>(`SELECT id FROM home_floors WHERE deleted_at IS NULL AND level IN (${marks(levels)})`, levels)
  await tx.run(`UPDATE home_floors SET deleted_at = ?, updated_at = ? WHERE deleted_at IS NULL AND level IN (${marks(levels)})`, [now, now, ...levels])
  if (floors.length) await tx.run(`UPDATE home_floors SET deleted_at = NULL, updated_at = ? WHERE id IN (${marks(floors)})`, [now, ...floors])
  await setSetting(tx, PREVIOUS_KEY, { levels, floors: out.map((r) => r.id), at: now } satisfies PreviousPlan)
}

/** Vuelve al plano de antes de la última importación. El de ahora pasa a ser el anterior: repetirlo lo devuelve. */
export async function recoverPrevious(db: Db): Promise<void> {
  await db.transaction(async (tx) => {
    const p = await getSetting<PreviousPlan | null>(tx, PREVIOUS_KEY, null)
    if (p) await swapFloors(tx, p.levels, p.floors, nowIso())
  })
}
