import { describe, expect, it } from 'vitest'
import { createTestDb, emptyTestDb } from '../test/db'
import { backupModules, migrationPlan, migrationPlanUpTo, PUBLISHED_SCHEMA } from './modules'
import { createBackup, parseBackup, restoreBackup, type BackupModule } from '../core/backup'
import { migrate } from '../core/db/migrate'
import type { Db, Row, SqlValue } from '../core/db/types'
import { memoryFileStore } from '../core/files/memoryStore'
import { addInsurance, convertInsuranceDates, deleteInsurance, listInsurance } from '../modules/vehicles/insurance'
import { createVehicle, getVehicle } from '../modules/vehicles/repo'

/**
 * Encargo 007: la actualización a la 0.9 (el seguro, año a año) no pierde nada. La fecha «Seguro hasta» de cada
 * vehículo pasa a ser su primer periodo, migrando la base o trayendo una copia de cualquier versión, y dejan lo mismo.
 */

async function insert(db: Db, table: string, row: Row) {
  const cols = Object.keys(row)
  await db.run(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, cols.map((c) => row[c] as SqlValue))
}

const T = (day: number) => `2026-10-${String(day).padStart(2, '0')}T09:00:00.000Z`

/** Vehículos de una versión anterior: con fecha del seguro, sin ella, y uno borrado que la tenía. */
async function oldDb(schema: Record<string, number>) {
  const db = await emptyTestDb()
  await migrate(db, migrationPlanUpTo(schema))
  const vehicle = async (id: string, details: Row, deleted: string | null = null) => {
    await insert(db, 'inv_items', {
      id, module: 'vehicles', kind: 'vehicle', name: id, extra_json: JSON.stringify([{ label: 'Nº de póliza', value: 'EJ-0001' }]),
      created_at: T(1), updated_at: T(2), deleted_at: deleted,
    })
    await insert(db, 'veh_details', { item_id: id, vehicle_type: 'car', created_at: T(1), updated_at: T(3), ...details })
  }
  await vehicle('coche', { plate: '0000 AEI', insurance_until: '2027-03-15', next_itv: '2027-01-10' })
  await vehicle('moto', { vehicle_type: 'motorcycle' })
  await vehicle('viejo', { insurance_until: '2020-01-01' }, T(4))
  return db
}

const TABLES = ['inv_items', 'veh_details', 'veh_insurance_terms']
async function snapshot(db: Db, tables = TABLES) {
  const out: Record<string, string[]> = {}
  for (const t of tables) out[t] = (await db.query<Row>(`SELECT * FROM ${t}`)).map((r) => JSON.stringify(r)).sort()
  return out
}

/** Los módulos como los exportaba una versión anterior: sus versiones y solo las tablas que tenía. */
async function oldBackupModules(db: Db, versions: Record<string, number>): Promise<BackupModule[]> {
  const existing = new Set((await db.query<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table'`)).map((r) => r.name))
  return backupModules
    .filter((m) => versions[m.id] !== undefined)
    .map((m) => ({ id: m.id, backup: { ...m.backup, version: versions[m.id], tables: m.backup.tables.filter((t) => existing.has(t)) } }))
}

describe('actualizar una base 0.8 a la 0.9', () => {
  it('la fecha de cada vehículo pasa a ser su primer periodo, sin borrar ni cambiar nada', async () => {
    const db = await oldDb(PUBLISHED_SCHEMA['0.8'])
    const before = await snapshot(db, ['inv_items', 'veh_details'])
    await migrate(db, migrationPlan)
    expect(await snapshot(db, ['inv_items', 'veh_details'])).toEqual(before)

    const terms = await listInsurance(db, 'coche')
    expect(terms).toHaveLength(1)
    expect(terms[0]).toMatchObject({ endsOn: '2027-03-15', insurer: null, policyNumber: null, premiumCents: null, startsOn: null })
    expect((await getVehicle(db, 'coche'))!.details.insuranceUntil).toBe('2027-03-15')
    expect(await listInsurance(db, 'moto')).toEqual([])
    // El borrado también lleva el suyo: se puede deshacer.
    expect(await listInsurance(db, 'viejo')).toHaveLength(1)
  })

  it('repetir la conversión (o la migración) no duplica, tampoco tras renovar', async () => {
    const db = await oldDb(PUBLISHED_SCHEMA['0.8'])
    await migrate(db, migrationPlan)
    await addInsurance(db, 'coche', { endsOn: '2028-03-15' })
    const once = await snapshot(db)
    await convertInsuranceDates(db)
    await migrate(db, migrationPlan)
    expect(await snapshot(db)).toEqual(once)
  })
})

describe('copias en la 0.9', () => {
  const OLD_COPIES: Record<string, { schema: Record<string, number>; versions: Record<string, number> }> = {
    '0.1': { schema: PUBLISHED_SCHEMA['0.1'], versions: { core: 1, inventory: 1, vehicles: 1 } },
    '0.2': { schema: PUBLISHED_SCHEMA['0.2'], versions: { core: 1, inventory: 1, vehicles: 1, documents: 1 } },
    '0.3': { schema: PUBLISHED_SCHEMA['0.3'], versions: { core: 1, inventory: 1, vehicles: 1, documents: 2 } },
    '0.4': { schema: PUBLISHED_SCHEMA['0.4'], versions: { core: 2, inventory: 2, vehicles: 1, documents: 3 } },
    '0.5 y 0.6': { schema: { core: 4, inventory: 2, vehicles: 3, documents: 4 }, versions: { core: 2, inventory: 2, vehicles: 2, documents: 3 } },
    '0.7': { schema: { core: 4, inventory: 2, vehicles: 4, documents: 4 }, versions: { core: 2, inventory: 2, vehicles: 3, documents: 3 } },
    '0.8': { schema: PUBLISHED_SCHEMA['0.8'], versions: { core: 3, inventory: 2, vehicles: 3, documents: 3 } },
  }

  for (const [version, { schema, versions }] of Object.entries(OLD_COPIES)) {
    it(`una de la ${version} queda igual que la base migrada, y dos veces da lo mismo`, async () => {
      const src = await oldDb(schema)
      const { bytes } = await createBackup(src, memoryFileStore(), await oldBackupModules(src, versions), version)
      await migrate(src, migrationPlan)
      const migrated = await snapshot(src)
      expect(migrated.veh_insurance_terms).toHaveLength(2)

      const db = await createTestDb()
      const files = memoryFileStore()
      await restoreBackup(db, files, backupModules, await parseBackup(bytes))
      expect(await snapshot(db)).toEqual(migrated)
      await restoreBackup(db, files, backupModules, await parseBackup(bytes))
      expect(await snapshot(db)).toEqual(migrated)
    })
  }

  it('una de la 0.9 vuelve con todos sus periodos, también los borrados, y no convierte nada otra vez', async () => {
    const db = await createTestDb()
    const files = memoryFileStore()
    const car = await createVehicle(db, { name: 'Coche' })
    await addInsurance(db, car, { insurer: 'Aseguradora de ejemplo', endsOn: '2026-03-15', premiumCents: 40_000 })
    await addInsurance(db, car, { insurer: 'Aseguradora de ejemplo', endsOn: '2027-03-15', premiumCents: 3_500, paymentFrequency: 'monthly' })
    await deleteInsurance(db, await addInsurance(db, car, { endsOn: '2030-01-01' }))
    const { bytes } = await createBackup(db, files, backupModules, '0.9.0')
    const dst = await createTestDb()
    await restoreBackup(dst, memoryFileStore(), backupModules, await parseBackup(bytes))
    expect(await snapshot(dst)).toEqual(await snapshot(db))
    expect((await getVehicle(dst, car))!.details.insuranceUntil).toBe('2027-03-15')
  })
})
