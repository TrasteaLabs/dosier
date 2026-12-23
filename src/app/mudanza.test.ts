import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createTestDb } from '../test/db'
import { backupModules } from './modules'
import { isFreshInstall } from './fresh'
import { BACKUP_FORMAT, parseBackup, restoreBackup, summarizeBackup } from '../core/backup'
import { memorySink } from '../core/files/bytes'
import type { Db, Row } from '../core/db/types'
import { memoryFileStore } from '../core/files/memoryStore'
import type { FileStore } from '../core/files/types'

/**
 * La mudanza (encargo 004): la app nueva (`com.trastealabs.dosier`) trae entera la copia que exportaba la de antes
 * (0.5.0). `copia-0.5.0.zip` es una copia de ejemplo, con datos inventados, hecha con el código de datos de la 0.5.0
 * (`src/dev/copia-0.5.0.seed.ts`); no se vuelve a generar.
 */
const FIXTURE = fileURLToPath(new URL('../core/fixtures/copia-0.5.0.zip', import.meta.url))
const fixture = () => parseBackup(new Uint8Array(readFileSync(FIXTURE)))
const ALL_TABLES = backupModules.flatMap((m) => m.backup.tables.map((t) => ({ module: m.id, table: t })))
/** Tablas que llegaron después de la 0.5.0: su copia no las trae. Lo que sale de ella en cada una se comprueba aparte. */
const LATER_TABLES = ['veh_insurance_terms', 'home_floors', 'home_room_shapes', 'home_openings', 'home_plan_things']
const TABLES = ALL_TABLES.filter((t) => !LATER_TABLES.includes(t.table))

async function contents(files: FileStore, path: string) {
  const source = await files.source(path)
  return Array.from(await source.read(0, source.size))
}

async function snapshot(db: Db, files: FileStore) {
  const tables: Record<string, string[]> = {}
  for (const { table } of ALL_TABLES) tables[table] = (await db.query(`SELECT * FROM ${table}`)).map((r) => JSON.stringify(r)).sort()
  const stored: Record<string, number[]> = {}
  for (const path of (await files.list()).sort()) stored[path] = await contents(files, path)
  return { tables, stored }
}

/** ¿Está la fila de la copia, con todos sus valores, en la base? (La base puede tener columnas nuevas.) */
const hasRow = (rows: Row[], wanted: Row) => rows.some((r) => Object.entries(wanted).every(([k, v]) => r[k] === v))

describe('La mudanza desde la 0.5.0', () => {
  it('la copia de ejemplo es de la 0.5.0, en el formato de siempre, y trae algo en cada tabla', async () => {
    const b = await fixture()
    expect(b.manifest.format).toBe(BACKUP_FORMAT)
    expect(b.manifest.format).toBe('personalos-backup')
    expect(b.manifest.appVersion).toBe('0.5.0')
    for (const { module, table } of TABLES) expect(b.data[module]?.[table]?.length ?? 0, table).toBeGreaterThan(0)
    expect(b.manifest.files.length).toBeGreaterThanOrEqual(4)
    expect(summarizeBackup(b)).toMatchObject({ documents: 2, attachments: 3, files: 4 })
  })

  it('la app recién instalada la trae entera: cada fila de cada tabla y cada archivo con sus bytes', async () => {
    const db = await createTestDb()
    const files = memoryFileStore()
    expect(await isFreshInstall(db)).toBe(true)
    const b = await fixture()
    await restoreBackup(db, files, backupModules, b)

    for (const { module, table } of TABLES) {
      const rows = await db.query(`SELECT * FROM ${table}`)
      const wanted = b.data[module][table]
      expect(rows.length, table).toBe(wanted.length)
      for (const row of wanted) expect(hasRow(rows, row), `${table}: ${JSON.stringify(row)}`).toBe(true)
    }
    for (const path of b.manifest.files) {
      expect(await files.exists(path), path).toBe(true)
      const sink = memorySink()
      await b.file(path).stream(sink.write)
      expect(await contents(files, path), path).toEqual(Array.from(sink.bytes()))
    }
    // El seguro, que era solo una fecha en la ficha, pasa a ser el primer periodo de cada vehículo que la tenía.
    const insured = b.data.vehicles.veh_details.filter((d) => d.insurance_until)
    expect(insured.length).toBeGreaterThan(0)
    const terms = await db.query<Row>('SELECT item_id, ends_on, deleted_at FROM veh_insurance_terms')
    expect(terms.map((t) => [t.item_id, t.ends_on, t.deleted_at]).sort()).toEqual(insured.map((d) => [d.item_id, d.insurance_until, null]).sort())
    // Lo borrado (con su fecha de borrado) también viaja: se puede recuperar.
    expect((await db.query(`SELECT * FROM inv_items WHERE deleted_at IS NOT NULL`)).length).toBeGreaterThan(0)
    expect((await db.query(`SELECT * FROM core_attachments WHERE deleted_at IS NOT NULL`)).length).toBeGreaterThan(0)
    expect(await isFreshInstall(db)).toBe(false)
  })

  it('traerla dos veces deja lo mismo que una: nada duplicado ni perdido', async () => {
    const db = await createTestDb()
    const files = memoryFileStore()
    await restoreBackup(db, files, backupModules, await fixture())
    const once = await snapshot(db, files)
    await restoreBackup(db, files, backupModules, await fixture())
    expect(await snapshot(db, files)).toEqual(once)
  })

  it('una copia de la app nueva vuelve a entrar en la nueva igual (la copia sigue siendo la misma)', async () => {
    const { createBackup } = await import('../core/backup')
    const db = await createTestDb()
    const files = memoryFileStore()
    await restoreBackup(db, files, backupModules, await fixture())
    const before = await snapshot(db, files)
    const { bytes, manifest } = await createBackup(db, files, backupModules, '0.6.0')
    expect(manifest.format).toBe('personalos-backup')
    const other = { db: await createTestDb(), files: memoryFileStore() }
    await restoreBackup(other.db, other.files, backupModules, await parseBackup(bytes))
    expect(await snapshot(other.db, other.files)).toEqual(before)
  })
})

describe('¿Recién instalada?', () => {
  it('solo sin nada del usuario: lo de serie (tipos, categorías, la casa entera) no cuenta; una persona o una cosa borrada, sí', async () => {
    const db = await createTestDb()
    expect(await isFreshInstall(db)).toBe(true)
    const { createPerson } = await import('../core/people')
    await createPerson(db, 'Alguien')
    expect(await isFreshInstall(db)).toBe(false)
    const db2 = await createTestDb()
    const { createItem, deleteItem } = await import('../modules/inventory/repo')
    await deleteItem(db2, await createItem(db2, 'home', { name: 'Algo' }))
    expect(await isFreshInstall(db2)).toBe(false)
  })

  it('tampoco lo está si ya ha tocado algo suyo: un ajuste («Mi casa», avisos), una habitación, una categoría o un tipo propios', async () => {
    const now = '2026-12-04T10:00:00.000Z'
    const cases: [string, (db: Db) => Promise<unknown>][] = [
      ['un ajuste', async (db) => (await import('../core/settings')).setSetting(db, 'home.dwelling', { name: 'Mi casa', notes: 'x' })],
      ['una habitación', (db) => db.run(`INSERT INTO inv_locations (id, module, name, kind, created_at, updated_at) VALUES ('r1', 'home', 'Salón', 'room', ?, ?)`, [now, now])],
      ['una categoría propia', (db) => db.run(`INSERT INTO inv_categories (id, module, name, icon, builtin, created_at, updated_at) VALUES ('c1', 'home', 'Herramientas', 'box', 0, ?, ?)`, [now, now])],
      ['un tipo de documento propio', (db) => db.run(`INSERT INTO doc_types (id, name, icon, builtin, created_at, updated_at) VALUES ('t1', 'Recibo', 'file', 0, ?, ?)`, [now, now])],
    ]
    for (const [what, act] of cases) {
      const db = await createTestDb()
      await act(db)
      expect(await isFreshInstall(db), what).toBe(false)
    }
  })
})
