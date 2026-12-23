import { describe, expect, it } from 'vitest'
import { createTestDb, emptyTestDb } from '../test/db'
import { backupModules, migrationPlan, migrationPlanUpTo, PUBLISHED_SCHEMA } from './modules'
import { createBackup, parseBackup, restoreBackup, type BackupModule } from '../core/backup'
import { migrate, schemaVersion } from '../core/db/migrate'
import type { Db, Row } from '../core/db/types'
import { memoryFileStore } from '../core/files/memoryStore'
import { deleteFloor, deleteShape, importPlan, loadPlan, previousPlan, recoverPrevious } from '../modules/home/plan/repo'
import { homeBackupTables } from '../modules/home/plan/schema'
import { SAMPLE } from '../modules/home/plan/samples'

/** Encargo 008: la actualización a la 0.10 (el plano de la casa) no pierde nada, y las copias de antes entran sin plano. */

const NOW = '2026-12-01T09:00:00.000Z'

/** Una base de una versión anterior, con una habitación y una cosa dentro. */
async function oldDb(schema: Record<string, number>) {
  const db = await emptyTestDb()
  await migrate(db, migrationPlanUpTo(schema))
  await db.run(`INSERT INTO inv_locations (id, module, name, kind, created_at, updated_at) VALUES ('r1', 'home', 'Taller', 'room', ?, ?)`, [NOW, NOW])
  await db.run(`INSERT INTO inv_items (id, module, name, location_id, created_at, updated_at) VALUES ('i1', 'home', 'Banco', 'r1', ?, ?)`, [NOW, NOW])
  return db
}

async function snapshot(db: Db, tables: string[]) {
  const out: Record<string, string[]> = {}
  for (const t of tables) out[t] = (await db.query<Row>(`SELECT * FROM ${t}`)).map((r) => JSON.stringify(r)).sort()
  return out
}
const existing = async (db: Db) => (await db.query<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table'`)).map((r) => r.name)

/** Los módulos como los exportaba una versión anterior: sus versiones y solo las tablas que tenía. */
async function oldBackupModules(db: Db, versions: Record<string, number>): Promise<BackupModule[]> {
  const tables = new Set(await existing(db))
  return backupModules
    .filter((m) => versions[m.id] !== undefined)
    .map((m) => ({ id: m.id, backup: { ...m.backup, version: versions[m.id], tables: m.backup.tables.filter((t) => tables.has(t)) } }))
}

const EMPTY = { floors: [], shapes: [], openings: [] }

describe('actualizar una base 0.9 a la 0.10', () => {
  it('crea las tablas del plano, vacías, y no toca nada más', async () => {
    const db = await oldDb(PUBLISHED_SCHEMA['0.9'])
    expect(await schemaVersion(db, 'home')).toBe(0)
    const tables = (await existing(db)).filter((t) => t !== 'core_migrations')
    expect(tables).not.toContain('home_floors')
    const before = await snapshot(db, tables)
    await migrate(db, migrationPlan)
    expect(await snapshot(db, tables)).toEqual(before)
    expect(await schemaVersion(db, 'home')).toBe(1)
    expect(await loadPlan(db)).toEqual(EMPTY)
  })
})

describe('copias en la 0.10', () => {
  const OLD_COPIES: Record<string, { schema: Record<string, number>; versions: Record<string, number> }> = {
    '0.1': { schema: PUBLISHED_SCHEMA['0.1'], versions: { core: 1, inventory: 1, vehicles: 1 } },
    '0.2': { schema: PUBLISHED_SCHEMA['0.2'], versions: { core: 1, inventory: 1, vehicles: 1, documents: 1 } },
    '0.3': { schema: PUBLISHED_SCHEMA['0.3'], versions: { core: 1, inventory: 1, vehicles: 1, documents: 2 } },
    '0.4': { schema: PUBLISHED_SCHEMA['0.4'], versions: { core: 2, inventory: 2, vehicles: 1, documents: 3 } },
    '0.5 y 0.6': { schema: { core: 4, inventory: 2, vehicles: 3, documents: 4 }, versions: { core: 2, inventory: 2, vehicles: 2, documents: 3 } },
    '0.7': { schema: { core: 4, inventory: 2, vehicles: 4, documents: 4 }, versions: { core: 2, inventory: 2, vehicles: 3, documents: 3 } },
    '0.8': { schema: PUBLISHED_SCHEMA['0.8'], versions: { core: 3, inventory: 2, vehicles: 3, documents: 3 } },
    '0.9': { schema: PUBLISHED_SCHEMA['0.9'], versions: { core: 3, inventory: 2, vehicles: 4, documents: 3 } },
  }
  for (const [version, { schema, versions }] of Object.entries(OLD_COPIES))
    it(`una de la ${version} entra y deja el plano vacío, aunque hubiera uno`, async () => {
      const src = await oldDb(schema)
      const { bytes } = await createBackup(src, memoryFileStore(), await oldBackupModules(src, versions), version)
      const db = await createTestDb()
      await importPlan(db, SAMPLE)
      await restoreBackup(db, memoryFileStore(), backupModules, await parseBackup(bytes))
      expect(await loadPlan(db)).toEqual(EMPTY)
      expect(await db.query('SELECT name FROM inv_items')).toEqual([{ name: 'Banco' }])
    })

  it('una con plano vuelve igual: lo borrado, la escalera entre plantas y el plano anterior también', async () => {
    const db = await createTestDb()
    await db.run(`INSERT INTO inv_locations (id, module, name, kind, created_at, updated_at) VALUES ('r1', 'home', 'Comedor', 'room', ?, ?)`, [NOW, NOW])
    await importPlan(db, SAMPLE)
    await deleteShape(db, 'Patio')
    await importPlan(db, { floors: [{ ...SAMPLE.floors[1], id: 'otra' }], shapes: [{ ...SAMPLE.shapes[7], id: 'x', floorId: 'otra', locationId: 'r1', label: null }], openings: [] })
    const { bytes, manifest } = await createBackup(db, memoryFileStore(), backupModules, '0.10.0')
    expect(manifest.modules.home).toMatchObject({ version: 1, schemaVersion: 1 })

    const dst = await createTestDb()
    await restoreBackup(dst, memoryFileStore(), backupModules, await parseBackup(bytes))
    expect(await snapshot(dst, homeBackupTables)).toEqual(await snapshot(db, homeBackupTables))
    expect(await loadPlan(dst)).toEqual(await loadPlan(db))
    expect(await previousPlan(dst)).toMatchObject({ floors: ['f1'] })
    await recoverPrevious(dst)
    expect((await loadPlan(dst)).shapes.map((s) => s.id)).toContain('Vestidor')
    await deleteFloor(dst, 'f0')
    // Y traerla otra vez encima deja lo mismo.
    await restoreBackup(dst, memoryFileStore(), backupModules, await parseBackup(bytes))
    expect(await snapshot(dst, homeBackupTables)).toEqual(await snapshot(db, homeBackupTables))
  })
})
