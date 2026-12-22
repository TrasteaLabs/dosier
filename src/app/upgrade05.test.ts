import { describe, expect, it } from 'vitest'
import { addOldAttachment, createTestDb, emptyTestDb } from '../test/db'
import { backupModules, migrationPlan, migrationPlanUpTo, PUBLISHED_SCHEMA } from './modules'
import { createBackup, parseBackup, restoreBackup, type BackupModule } from '../core/backup'
import { migrate } from '../core/db/migrate'
import type { Db, Row, SqlValue } from '../core/db/types'
import { memoryFileStore } from '../core/files/memoryStore'
import { addAttachment, listAttachments } from '../core/attachments'
import { addEvent, convertOdometerReadings, eventRef, listEvents } from '../modules/vehicles/events'
import { getVehicle } from '../modules/vehicles/repo'

/**
 * Encargo 003: la actualización a la 0.5 (historial de los vehículos) no pierde nada. La lectura
 * de kilómetros que había en cada vehículo pasa a ser su primer apunte, migrando la base o
 * importando una copia de cualquier versión anterior, y las dos cosas dejan lo mismo.
 */

async function insert(db: Db, table: string, row: Row) {
  const cols = Object.keys(row)
  await db.run(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, cols.map((c) => row[c] as SqlValue))
}

const T = (day: number) => `2026-10-${String(day).padStart(2, '0')}T09:00:00.000Z`

/** Vehículos como los dejaba una versión anterior: con lectura, sin ella, con lectura sin fecha y uno borrado. */
async function oldDb(version: keyof typeof PUBLISHED_SCHEMA) {
  const db = await emptyTestDb()
  await migrate(db, migrationPlanUpTo(PUBLISHED_SCHEMA[version]))
  const files = memoryFileStore()
  const vehicle = async (id: string, details: Row, deleted: string | null = null) => {
    await insert(db, 'inv_items', { id, module: 'vehicles', kind: 'vehicle', name: id, created_at: T(1), updated_at: T(2), deleted_at: deleted })
    await insert(db, 'veh_details', { item_id: id, vehicle_type: 'car', created_at: T(1), updated_at: T(3), ...details })
  }
  await vehicle('coche', { plate: '0000 XXX', odometer_km: 84_500, odometer_date: '2026-10-02', next_itv: '2027-01-10' })
  await vehicle('moto', { vehicle_type: 'motorcycle' })
  await vehicle('furgo', { odometer_km: 120_000 })
  await vehicle('viejo', { odometer_km: 300_000, odometer_date: '2020-01-01' }, T(4))
  await insert(db, 'inv_items', { id: 'casco', module: 'vehicles', kind: 'item', name: 'Casco', parent_id: 'moto', created_at: T(1), updated_at: T(1) })
  await addOldAttachment(db, files, {
    owner: { module: 'vehicles', type: 'vehicle', id: 'coche' }, kind: 'photo', fileName: 'coche.jpg',
    mimeType: 'image/jpeg', source: { kind: 'base64', data: btoa('jpeg') }, cover: true,
  })
  return { db, files }
}

const VEHICLE_TABLES = ['inv_items', 'veh_details', 'veh_events', 'core_attachments']

async function snapshot(db: Db, tables: string[]): Promise<Record<string, Row[]>> {
  const out: Record<string, Row[]> = {}
  for (const t of tables) {
    const rows = await db.query<Row>(`SELECT * FROM ${t}`)
    out[t] = rows.sort((a, b) => String(a.id ?? a.item_id).localeCompare(String(b.id ?? b.item_id)))
  }
  return out
}

/** Módulos de copia como los exportaba una versión anterior (sus versiones y solo las tablas que tenía). */
async function oldBackupModules(db: Db, versions: Record<string, number>): Promise<BackupModule[]> {
  const existing = new Set((await db.query<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table'`)).map((r) => r.name))
  return backupModules
    .filter((m) => versions[m.id] !== undefined)
    .map((m) => ({ id: m.id, backup: { ...m.backup, version: versions[m.id], tables: m.backup.tables.filter((t) => existing.has(t)) } }))
}

describe('actualizar una base 0.4 a la 0.5', () => {
  it('la lectura de cada vehículo pasa a ser un apunte, sin borrar ni cambiar nada', async () => {
    const { db } = await oldDb('0.4')
    const before = await snapshot(db, ['inv_items', 'veh_details', 'core_attachments'])
    await migrate(db, migrationPlan)
    const after = await snapshot(db, ['inv_items', 'veh_details', 'core_attachments'])
    // El orden de los papeles llegó en la 0.8: los de antes entran sin colocar.
    expect(after).toEqual({ ...before, core_attachments: before.core_attachments.map((a) => ({ ...a, position: 0 })) })

    const events = (await db.query<Row>('SELECT * FROM veh_events ORDER BY vehicle_id')).map((e) => ({ ...e }))
    expect(events.map((e) => [e.vehicle_id, e.type, e.km, e.date])).toEqual([
      ['coche', 'odometer', 84_500, '2026-10-02'],
      // Sin fecha de lectura: la de la última vez que se tocaron sus datos.
      ['furgo', 'odometer', 120_000, '2026-10-03'],
      ['viejo', 'odometer', 300_000, '2020-01-01'],
    ])
    expect(events.every((e) => e.deleted_at === null && e.cost_cents === null && e.next_date === null)).toBe(true)
    // La ficha enseña lo mismo que antes.
    expect((await getVehicle(db, 'coche'))?.details).toMatchObject({ odometerKm: 84_500, odometerDate: '2026-10-02', plate: '0000 XXX' })
    expect((await listEvents(db, 'moto'))).toEqual([])
  })

  it('repetir la conversión (o la migración) no duplica', async () => {
    const { db } = await oldDb('0.4')
    await migrate(db, migrationPlan)
    const once = await snapshot(db, VEHICLE_TABLES)
    expect(await convertOdometerReadings(db)).toBe(0)
    await migrate(db, migrationPlan)
    expect(await snapshot(db, VEHICLE_TABLES)).toEqual(once)
  })

  it('un apunte borrado después no vuelve a aparecer al repetir la conversión', async () => {
    const { db } = await oldDb('0.4')
    await migrate(db, migrationPlan)
    await db.run(`UPDATE veh_events SET deleted_at = ? WHERE id = 'coche'`, [T(20)])
    await convertOdometerReadings(db)
    expect(await listEvents(db, 'coche')).toEqual([])
  })
})

describe('copias antiguas en la 0.5', () => {
  const OLD_COPIES = {
    '0.1': { core: 1, inventory: 1, vehicles: 1 },
    '0.2': { core: 1, inventory: 1, vehicles: 1, documents: 1 },
    '0.3': { core: 1, inventory: 1, vehicles: 1, documents: 2 },
    '0.4': { core: 2, inventory: 2, vehicles: 1, documents: 3 },
  } as const

  for (const [version, backupVersions] of Object.entries(OLD_COPIES)) {
    it(`una copia ${version} queda igual que la base migrada, y dos veces da lo mismo`, async () => {
      const src = await oldDb(version as keyof typeof PUBLISHED_SCHEMA)
      const { bytes } = await createBackup(src.db, src.files, await oldBackupModules(src.db, backupVersions), `${version}.0`)
      await migrate(src.db, migrationPlan)
      const migrated = await snapshot(src.db, VEHICLE_TABLES)
      expect(migrated.veh_events).toHaveLength(3)

      const dst = { db: await createTestDb(), files: memoryFileStore() }
      await restoreBackup(dst.db, dst.files, backupModules, await parseBackup(bytes))
      expect(await snapshot(dst.db, VEHICLE_TABLES)).toEqual(migrated)
      await restoreBackup(dst.db, dst.files, backupModules, await parseBackup(bytes))
      expect(await snapshot(dst.db, VEHICLE_TABLES)).toEqual(migrated)
    })
  }

  it('una copia 0.5 vuelve con su historial, sus papeles y sin convertir nada otra vez', async () => {
    const db = await createTestDb()
    const files = memoryFileStore()
    await insert(db, 'inv_items', { id: 'coche', module: 'vehicles', kind: 'vehicle', name: 'Coche', created_at: T(1), updated_at: T(1) })
    await insert(db, 'veh_details', { item_id: 'coche', vehicle_type: 'car', created_at: T(1), updated_at: T(1) })
    const e = await addEvent(db, 'coche', { date: '2026-11-03', type: 'service', km: 84_500, costCents: 23_990, nextDate: '2027-11-03' })
    await addEvent(db, 'coche', { date: '2026-11-10', type: 'fault', title: 'Ruido' })
    await addAttachment(db, files, {
      owner: eventRef(e), kind: 'invoice', fileName: 'factura.pdf', mimeType: 'application/pdf', source: { kind: 'base64', data: btoa('%PDF') },
    })
    const { bytes } = await createBackup(db, files, backupModules, '0.5.0')
    const dst = { db: await createTestDb(), files: memoryFileStore() }
    await restoreBackup(dst.db, dst.files, backupModules, await parseBackup(bytes))
    expect(await snapshot(dst.db, VEHICLE_TABLES)).toEqual(await snapshot(db, VEHICLE_TABLES))
    expect(await listAttachments(dst.db, eventRef(e))).toHaveLength(1)
    expect(await dst.files.list()).toHaveLength(1)
  })
})
