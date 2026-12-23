import { describe, expect, it } from 'vitest'
import { createTestDb, emptyTestDb } from '../test/db'
import { backupModules, migrationPlan, migrationPlanUpTo, PUBLISHED_SCHEMA } from './modules'
import { createBackup, parseBackup, restoreBackup, type BackupModule } from '../core/backup'
import { migrate, schemaVersion } from '../core/db/migrate'
import type { Db, Row } from '../core/db/types'
import { memoryFileStore } from '../core/files/memoryStore'
import { deleteShape, importPlan, loadPlan, previousPlan, recoverPrevious } from '../modules/home/plan/repo'
import { homeBackupTables } from '../modules/home/plan/schema'
import { FURNISHED, SAMPLE, thing } from '../modules/home/plan/samples'

/** Encargo 010: la actualización a la 0.12 (los muebles y las cosas en el plano) deja el plano como estaba. */

const NOW = '2026-12-20T09:00:00.000Z'
const OLD_TABLES = ['home_floors', 'home_room_shapes', 'home_openings']

async function inventory(db: Db) {
  await db.run(`INSERT INTO inv_locations (id, module, name, kind, created_at, updated_at) VALUES ('r1', 'home', 'Taller', 'room', ?, ?)`, [NOW, NOW])
  await db.run(`INSERT INTO inv_items (id, module, name, location_id, created_at, updated_at) VALUES ('i1', 'home', 'Banco', 'r1', ?, ?)`, [NOW, NOW])
}

/** Una base de la 0.11 con un plano: lo que guardaba, escrito como lo guardaba. */
async function base11() {
  const db = await emptyTestDb()
  await migrate(db, migrationPlanUpTo(PUBLISHED_SCHEMA['0.11']))
  await inventory(db)
  for (const f of SAMPLE.floors)
    await db.run('INSERT INTO home_floors (id, name, level, height_mm, height_source, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)', [f.id, f.name, f.level, f.height, f.heightSource, NOW, NOW])
  for (const s of SAMPLE.shapes)
    await db.run(
      `INSERT INTO home_room_shapes (id, floor_id, group_id, location_id, label, kind, x_mm, y_mm, position_source, width_mm, depth_mm, height_mm, width_source, depth_source, height_source, over_shape_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [s.id, s.floorId, s.groupId, s.locationId, s.label, s.kind, s.x, s.y, s.positionSource, s.width, s.depth, s.height, s.widthSource, s.depthSource, s.heightSource, s.overShapeId, NOW, NOW],
    )
  for (const o of SAMPLE.openings)
    await db.run(
      'INSERT INTO home_openings (id, shape_id, side, kind, offset_mm, width_mm, height_mm, sill_mm, source, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [o.id, o.shapeId, o.side, o.kind, o.offset, o.width, o.height, o.sill, o.source, NOW, NOW],
    )
  return db
}

async function snapshot(db: Db, tables: string[]) {
  const out: Record<string, string[]> = {}
  for (const t of tables) out[t] = (await db.query<Row>(`SELECT * FROM ${t}`)).map((r) => JSON.stringify(r)).sort()
  return out
}
const tablesOf = async (db: Db) => (await db.query<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table'`)).map((r) => r.name)

describe('actualizar una base 0.11 con plano a la 0.12', () => {
  it('añade la tabla, vacía, y no toca nada más: el plano queda igual y sin cosas', async () => {
    const db = await base11()
    expect(await schemaVersion(db, 'home')).toBe(1)
    const tables = (await tablesOf(db)).filter((t) => t !== 'core_migrations')
    expect(tables).not.toContain('home_plan_things')
    const before = await snapshot(db, tables)
    await migrate(db, migrationPlan)
    expect(await schemaVersion(db, 'home')).toBe(2)
    expect(await snapshot(db, tables)).toEqual(before)
    expect((await tablesOf(db)).filter((t) => !tables.includes(t)).sort()).toEqual(['core_migrations', 'home_plan_things'])
    expect(await loadPlan(db)).toEqual(SAMPLE)
  })
})

describe('copias en la 0.12', () => {
  /** Lo que exportaba la 0.11: sus versiones, y de Casa solo las tablas del plano. */
  const modules11: BackupModule[] = backupModules.map((m) => ({
    id: m.id,
    backup: { ...m.backup, version: { core: 3, inventory: 2, home: 1, vehicles: 4, documents: 3 }[m.id]!, tables: m.id === 'home' ? OLD_TABLES : m.backup.tables },
  }))

  it('una de la 0.11 trae su plano y lo deja sin cosas, aunque aquí las hubiera', async () => {
    const { bytes } = await createBackup(await base11(), memoryFileStore(), modules11, '0.11.0')
    const db = await createTestDb()
    await importPlan(db, FURNISHED)
    expect((await loadPlan(db)).things).toHaveLength(FURNISHED.things.length)
    await restoreBackup(db, memoryFileStore(), backupModules, await parseBackup(bytes))
    expect(await loadPlan(db)).toEqual(SAMPLE)
    expect(await db.query('SELECT id FROM home_plan_things')).toEqual([])
  })

  it('una con cosas vuelve igual, con lo quitado, lo que está por colocar y el plano anterior', async () => {
    const db = await createTestDb()
    await inventory(db)
    await importPlan(db, { ...FURNISHED, things: [...FURNISHED.things, thing('banco', 'Patio', [500, 500, null, null], { itemId: 'i1' })] })
    await deleteShape(db, 'Aseo')
    await importPlan(db, { floors: [{ ...SAMPLE.floors[0], id: 'otra' }], shapes: [{ ...SAMPLE.shapes[0], id: 'x', groupId: 'x', floorId: 'otra' }], openings: [], things: [thing('nueva', 'x', [900, 900, 600, 600])] })
    const { bytes, manifest } = await createBackup(db, memoryFileStore(), backupModules, '0.12.0')
    expect(manifest.modules.home).toMatchObject({ version: 2, schemaVersion: 2 })

    const dst = await createTestDb()
    // Dos veces: traerla otra vez encima deja lo mismo.
    for (let i = 0; i < 2; i++) {
      await restoreBackup(dst, memoryFileStore(), backupModules, await parseBackup(bytes))
      expect(await snapshot(dst, homeBackupTables)).toEqual(await snapshot(db, homeBackupTables))
      expect(await loadPlan(dst)).toEqual(await loadPlan(db))
      expect(await previousPlan(dst)).toMatchObject({ floors: ['f0'] })
      await recoverPrevious(dst)
      expect((await loadPlan(dst)).things.find((t) => t.itemId === 'i1')).toMatchObject({ id: 'banco', shapeId: 'Patio', x: 500, y: 500 })
    }
  })
})
