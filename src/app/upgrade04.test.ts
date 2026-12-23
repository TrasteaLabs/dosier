import { describe, expect, it } from 'vitest'
import { addOldAttachment, createTestDb, emptyTestDb } from '../test/db'
import { backupModules, migrationPlan, migrationPlanUpTo, PUBLISHED_SCHEMA } from './modules'
import { createBackup, parseBackup, restoreBackup, type BackupModule } from '../core/backup'
import { migrate } from '../core/db/migrate'
import type { Db, Row, SqlValue } from '../core/db/types'
import { memoryFileStore } from '../core/files/memoryStore'
import type { FileStore } from '../core/files/types'
import { addAttachment } from '../core/attachments'
import { displayName } from '../core/format'
import { quickSaveIsPending } from '../core/pending'
import { searchIn } from '../test/search'
import { homeModule } from '../modules/home/module'
import { addWebLink, findUrl, listWebLinks, normalizeUrl } from '../core/webLinks'
import {
  createItem,
  getItem,
  listItems,
  listPendingItems,
  markItemDone,
  updateItem,
} from '../modules/inventory/repo'
import {
  createDocument,
  getDocument,
  listDocuments,
  listPendingDocuments,
  markDocumentDone,
  updateDocument,
} from '../modules/documents/repo'
import { builtinTypeId } from '../modules/documents/builtinTypes'

/**
 * Encargo 002: la actualización a la 0.4 (personas en las cosas, «por completar», documentos
 * sin carpetas y enlaces web) no pierde nada, ni migrando la base ni importando copias antiguas.
 */

const T0 = '2026-11-01T10:00:00.000Z'

/** Inserta una fila tal cual (las funciones de repo ya escriben columnas que la 0.3 no tenía). */
async function insert(db: Db, table: string, row: Row) {
  const cols = Object.keys(row)
  await db.run(
    `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
    cols.map((c) => row[c] as SqlValue),
  )
}

const stamp = (i: number) => ({ created_at: `2026-10-${String(i).padStart(2, '0')}T09:00:00.000Z`, updated_at: T0 })

/**
 * Base de datos como la dejaba la 0.3: personas, carpetas por persona (una archivada),
 * documentos archivados y en la bandeja (uno borrado), cosas, un vehículo, páginas y enlaces.
 */
async function db03(): Promise<{ db: Db; files: FileStore }> {
  const db = await emptyTestDb()
  await migrate(db, migrationPlanUpTo(PUBLISHED_SCHEMA['0.3']))
  const files = memoryFileStore()
  await insert(db, 'core_people', { id: 'marta', name: 'Marta', color: 'green', position: 0, ...stamp(1) })
  await insert(db, 'core_people', { id: 'leo', name: 'Leo', color: 'blue', position: 1, ...stamp(1) })
  const folder = (id: string, name: string, person: string | null, archived: string | null = null) =>
    insert(db, 'doc_folders', { id, name, color: 'blue', person_id: person, type_ids_json: '[]', position: 0, archived_at: archived, ...stamp(2) })
  await folder('salud-marta', 'Salud', 'marta')
  await folder('casa', 'Seguros', null)
  await folder('viejos-leo', 'Estudios', 'leo', '2026-10-20T00:00:00.000Z')
  const doc = (id: string, title: string, folderId: string | null, personId: string | null, day: number, extra: Row = {}) =>
    insert(db, 'doc_documents', {
      id, title, folder_id: folderId, type_id: builtinTypeId('other'), person_id: personId,
      key_data_json: '[]', search_text: title.toLowerCase(), ...stamp(day), ...extra,
    })
  await doc('analitica', 'Analítica', 'salud-marta', null, 3)
  await doc('receta-leo', 'Receta de Leo', 'salud-marta', 'leo', 4)
  await doc('poliza', 'Póliza del hogar', 'casa', null, 5, { expires_on: '2027-02-01' })
  await doc('notas', 'Notas', 'viejos-leo', null, 6)
  await doc('escaneo', 'Escaneo', null, null, 7)
  await doc('foto-bandeja', 'Foto', null, 'marta', 8)
  await doc('borrado', 'Borrado', null, null, 9, { deleted_at: '2026-10-10T00:00:00.000Z' })
  await insert(db, 'inv_items', { id: 'horno', module: 'home', kind: 'item', name: 'Horno', brand: 'Marca', serial_number: 'SN-1', ...stamp(10) })
  await insert(db, 'inv_items', { id: 'clio', module: 'vehicles', kind: 'vehicle', name: 'Coche', ...stamp(11) })
  await insert(db, 'veh_details', { item_id: 'clio', vehicle_type: 'car', plate: '0000 XXX', ...stamp(11) })
  await insert(db, 'core_links', { id: 'l1', from_ref: 'documents:document:poliza', to_ref: 'inventory:item:horno', relation: 'related', ...stamp(12) })
  await insert(db, 'core_links', { id: 'l2', from_ref: 'documents:document:escaneo', to_ref: 'vehicles:vehicle:clio', relation: 'related', ...stamp(12) })
  await insert(db, 'core_settings', { key: 'algo', value: '1', ...stamp(12) })
  await addOldAttachment(db, files, {
    owner: { module: 'documents', type: 'document', id: 'escaneo' }, kind: 'page', fileName: 'escaneo.pdf',
    mimeType: 'application/pdf', source: { kind: 'base64', data: btoa('%PDF escaneo') },
  })
  await addOldAttachment(db, files, {
    owner: { module: 'inventory', type: 'item', id: 'horno' }, kind: 'photo', fileName: 'horno.jpg',
    mimeType: 'image/jpeg', source: { kind: 'base64', data: btoa('jpeg') }, cover: true,
  })
  return { db, files }
}

const TABLES = backupModules.flatMap((m) => m.backup.tables)

async function snapshot(db: Db, tables = TABLES): Promise<Record<string, Row[]>> {
  const out: Record<string, Row[]> = {}
  for (const t of tables) {
    const rows = await db.query<Row>(`SELECT * FROM ${t}`)
    out[t] = rows.sort((a, b) => String(a.id ?? a.item_id ?? a.key).localeCompare(String(b.id ?? b.item_id ?? b.key)))
  }
  return out
}

/** Módulos de copia tal como los exportaba una versión anterior (sus versiones y sus tablas). */
function oldBackupModules(versions: Record<string, number>, drop: string[] = []): BackupModule[] {
  return backupModules
    .filter((m) => versions[m.id] !== undefined)
    .map((m) => ({ id: m.id, backup: { ...m.backup, version: versions[m.id], tables: m.backup.tables.filter((t) => !drop.includes(t)) } }))
}

const BACKUP_03 = { core: 1, inventory: 1, vehicles: 1, documents: 2 }
// Tablas que no existían en la 0.3 (el historial de los vehículos llegó en la 0.5).
const NEW_TABLES = ['core_web_links', 'veh_events', 'veh_insurance_terms', 'home_floors', 'home_room_shapes', 'home_openings', 'home_plan_things']

describe('actualizar una base 0.3 a la 0.4', () => {
  it('no se pierde ni cambia nada salvo lo previsto', async () => {
    const { db } = await db03()
    const before = await snapshot(db, TABLES.filter((t) => !NEW_TABLES.includes(t)))
    await migrate(db, migrationPlan)
    const after = await snapshot(db)

    for (const [table, rows] of Object.entries(before)) {
      expect(after[table], table).toHaveLength(rows.length)
      rows.forEach((old, i) => {
        const now = after[table][i]
        for (const [col, value] of Object.entries(old)) {
          if (table === 'doc_documents' && col === 'person_id') continue
          expect(now[col], `${table}.${col} de ${old.id ?? old.item_id ?? old.key}`).toEqual(value)
        }
      })
    }
    expect(after.core_web_links).toEqual([])

    const docs = Object.fromEntries(after.doc_documents.map((d) => [d.id, d]))
    // Cada documento archivado sin persona toma la de su carpeta; los demás no cambian.
    expect(docs.analitica.person_id).toBe('marta')
    expect(docs['receta-leo'].person_id).toBe('leo')
    expect(docs.poliza.person_id).toBeNull() // carpeta común
    expect(docs.notas.person_id).toBeNull() // carpeta archivada: caso dudoso, se deja
    expect(docs['foto-bandeja'].person_id).toBe('marta')
    // Lo de la bandeja queda por completar desde su alta; lo archivado y lo borrado, no.
    expect(docs.escaneo.pending_since).toBe(docs.escaneo.created_at)
    expect(docs['foto-bandeja'].pending_since).toBe(docs['foto-bandeja'].created_at)
    for (const id of ['analitica', 'receta-leo', 'poliza', 'notas', 'borrado']) expect(docs[id].pending_since, id).toBeNull()
    // Las carpetas y folder_id se quedan.
    expect(after.doc_folders).toHaveLength(3)
    expect(docs.analitica.folder_id).toBe('salud-marta')
    // Las cosas ganan persona y marca vacías.
    expect(after.inv_items.every((i) => i.person_id === null && i.pending_since === null)).toBe(true)
    expect((await listPendingDocuments(db)).map((d) => d.id)).toEqual(['escaneo', 'foto-bandeja'])
  })
})

describe('copias antiguas en la 0.4', () => {
  it('una copia 0.3 se importa igual que la base migrada, y dos veces da lo mismo', async () => {
    const src = await db03()
    const { bytes } = await createBackup(src.db, src.files, oldBackupModules(BACKUP_03, NEW_TABLES), '0.3.0')
    await migrate(src.db, migrationPlan)
    const migrated = await snapshot(src.db)

    const dst = { db: await createTestDb(), files: memoryFileStore() }
    await createItem(dst.db, 'home', { name: 'Algo de antes' }) // se sustituye
    await restoreBackup(dst.db, dst.files, backupModules, await parseBackup(bytes))
    expect(await snapshot(dst.db)).toEqual(migrated)
    await restoreBackup(dst.db, dst.files, backupModules, await parseBackup(bytes))
    expect(await snapshot(dst.db)).toEqual(migrated)
    expect(await dst.files.list()).toHaveLength(2)
  })

  it('una copia 0.2 (sin los tipos de cada carpeta) acaba en el orden nuevo', async () => {
    const src = await db03()
    const { bytes } = await createBackup(src.db, src.files, oldBackupModules({ ...BACKUP_03, documents: 1 }, NEW_TABLES), '0.2.0')
    await migrate(src.db, migrationPlan)
    const migrated = await snapshot(src.db)
    const dst = { db: await createTestDb(), files: memoryFileStore() }
    await restoreBackup(dst.db, dst.files, backupModules, await parseBackup(bytes))
    const restored = await snapshot(dst.db)
    for (const t of ['doc_documents', 'inv_items', 'veh_details', 'core_links', 'core_attachments', 'core_people']) {
      expect(restored[t], t).toEqual(migrated[t])
    }
    expect(restored.doc_types.length).toBeGreaterThanOrEqual(migrated.doc_types.length)
  })

  it('una copia 0.1 (papeles como adjuntos del vehículo) deja los papeles por completar, como la migración', async () => {
    const v01 = async () => {
      const db = await emptyTestDb()
      await migrate(db, migrationPlanUpTo(PUBLISHED_SCHEMA['0.1']))
      const files = memoryFileStore()
      await insert(db, 'inv_items', { id: 'clio', module: 'vehicles', kind: 'vehicle', name: 'Coche', ...stamp(11) })
      await insert(db, 'veh_details', { item_id: 'clio', vehicle_type: 'car', ...stamp(11) })
      for (const name of ['seguro.pdf', 'permiso.jpg']) {
        await addOldAttachment(db, files, {
          owner: { module: 'vehicles', type: 'vehicle', id: 'clio' }, kind: name.startsWith('seguro') ? 'insurance' : 'photo',
          fileName: name, mimeType: 'application/pdf', source: { kind: 'base64', data: btoa(name) },
        })
      }
      return { db, files }
    }
    const comparable = async (db: Db) =>
      (await listDocuments(db))
        .map((d) => ({ title: d.title, typeId: d.typeId, pending: d.pendingSince === d.createdAt, createdAt: d.createdAt }))
        .sort((a, b) => a.title.localeCompare(b.title))

    const src = await v01()
    const { bytes } = await createBackup(src.db, src.files, oldBackupModules({ core: 1, inventory: 1, vehicles: 1 }, ['core_people', ...NEW_TABLES]), '0.1.2')
    await migrate(src.db, migrationPlan)
    const migrated = await comparable(src.db)
    expect(migrated).toHaveLength(2)
    expect(migrated.every((d) => d.pending)).toBe(true)

    const dst = { db: await createTestDb(), files: memoryFileStore() }
    await restoreBackup(dst.db, dst.files, backupModules, await parseBackup(bytes))
    expect(await comparable(dst.db)).toEqual(migrated)
    await restoreBackup(dst.db, dst.files, backupModules, await parseBackup(bytes))
    expect(await comparable(dst.db)).toEqual(migrated)
  })

  it('una copia 0.4 vuelve con sus personas, marcas y enlaces web', async () => {
    const db = await createTestDb()
    const files = memoryFileStore()
    const id = await createItem(db, 'home', { name: '', personId: 'p1' }, 'item', { pending: true })
    await addWebLink(db, { module: 'inventory', type: 'item', id }, { url: 'fabricante.example/manual', title: 'Manual' })
    const { bytes } = await createBackup(db, files, backupModules, '0.4.0')
    const dst = { db: await createTestDb(), files: memoryFileStore() }
    await restoreBackup(dst.db, dst.files, backupModules, await parseBackup(bytes))
    expect(await snapshot(dst.db)).toEqual(await snapshot(db))
    expect((await getItem(dst.db, id))?.personId).toBe('p1')
  })

  it('una copia 0.4 deja los papeles del vehículo y de la casa en su ficha', async () => {
    const db = await createTestDb()
    const files = memoryFileStore()
    await insert(db, 'inv_items', { id: 'coche', module: 'vehicles', kind: 'vehicle', name: 'Coche', ...stamp(2) })
    await insert(db, 'veh_details', { item_id: 'coche', vehicle_type: 'car', ...stamp(2) })
    const owners = [
      { module: 'vehicles', type: 'vehicle', id: 'coche' },
      { module: 'home', type: 'dwelling', id: 'main' },
    ]
    for (const owner of owners) {
      await addAttachment(db, files, {
        owner, kind: 'invoice', fileName: 'papel.pdf', mimeType: 'application/pdf', source: { kind: 'base64', data: btoa('papel') },
      })
    }
    const attachments = async (d: Db) =>
      (await d.query<Row>('SELECT owner_module, owner_type, owner_id, kind FROM core_attachments ORDER BY owner_module')).map((r) => ({ ...r }))
    const before = await attachments(db)
    const { bytes } = await createBackup(db, files, backupModules, '0.4.0')
    const dst = { db: await createTestDb(), files: memoryFileStore() }
    await restoreBackup(dst.db, dst.files, backupModules, await parseBackup(bytes))
    expect(await attachments(dst.db)).toEqual(before)
    expect(await listDocuments(dst.db)).toHaveLength(0)
  })
})

describe('«por completar»', () => {
  it('el camino rápido la pone solo sin nombre o con «Completar luego»', () => {
    expect(quickSaveIsPending('', false)).toBe(true)
    expect(quickSaveIsPending('   ', false)).toBe(true)
    expect(quickSaveIsPending(null, false)).toBe(true)
    expect(quickSaveIsPending('Tele del salón', true)).toBe(true)
    expect(quickSaveIsPending('Tele del salón', false)).toBe(false)
  })

  it('en las cosas: editar no la mueve y solo «Listo» la quita', async () => {
    const db = await createTestDb()
    const pending = await createItem(db, 'home', { name: '' }, 'item', { pending: true })
    const done = await createItem(db, 'home', { name: 'Lavadora' })
    await updateItem(db, pending, { model: 'X-100', serialNumber: 'SN' })
    await updateItem(db, done, { name: '' })
    expect((await listPendingItems(db, 'home')).map((i) => i.id)).toEqual([pending])
    expect(await getItem(db, pending)).toMatchObject({ model: 'X-100', serialNumber: 'SN', name: '' })
    await markItemDone(db, pending)
    expect(await listPendingItems(db, 'home')).toEqual([])
    await updateItem(db, pending, { name: 'Tele' })
    expect(await listPendingItems(db, 'home')).toEqual([])
  })

  it('en los documentos: igual', async () => {
    const db = await createTestDb()
    const a = await createDocument(db, { title: '' }, { pending: true })
    const b = await createDocument(db, { title: 'Póliza' })
    await updateDocument(db, a, { title: 'Garantía', typeId: builtinTypeId('invoice') })
    await updateDocument(db, b, { title: '' })
    expect((await listPendingDocuments(db)).map((d) => d.id)).toEqual([a])
    await markDocumentDone(db, a)
    expect(await listPendingDocuments(db)).toEqual([])
    expect((await getDocument(db, a))?.title).toBe('Garantía')
  })

  it('editar una cosa conserva lo que no se indica (persona incluida)', async () => {
    const db = await createTestDb()
    const id = await createItem(db, 'home', { name: 'Horno', personId: 'p1', brand: 'Marca', extra: [{ label: 'Litros', value: '71' }] })
    await updateItem(db, id, { model: 'M1' })
    expect(await getItem(db, id)).toMatchObject({ personId: 'p1', brand: 'Marca', model: 'M1', extra: [{ label: 'Litros', value: '71' }] })
    await updateItem(db, id, { personId: null })
    expect((await getItem(db, id))?.personId).toBeNull()
  })
})

describe('una cosa sin nombre', () => {
  it('se guarda, se lista, se busca y se enseña sin nombre inventado', async () => {
    const db = await createTestDb()
    const [cat] = await db.query<{ id: string }>(`SELECT id FROM inv_categories WHERE name = 'Electrónica'`)
    const id = await createItem(db, 'home', { name: '', categoryId: cat.id, personId: 'p1' }, 'item', { pending: true })
    await createItem(db, 'home', { name: 'Altavoz' })
    expect((await getItem(db, id))?.name).toBe('')
    expect((await listItems(db, { module: 'home' })).map((i) => i.id)).toContain(id)
    expect((await listItems(db, { module: 'home', personId: 'p1' })).map((i) => i.id)).toEqual([id])
    expect((await searchIn(db, homeModule, 'electronica')).map((h) => h.owner?.id)).toEqual([id])
    const item = (await getItem(db, id))!
    expect(displayName(item.name, '2026-12-03T10:00:00.000Z')).toBe('Sin nombre · añadida el 3 dic')
    expect(displayName('', '2026-12-03T10:00:00.000Z', 'm')).toBe('Sin nombre · añadido el 3 dic')
    expect(displayName(' Tele ', item.createdAt)).toBe('Tele')
  })
})

describe('enlaces web', () => {
  it('normaliza la dirección, propone el dominio como título y se borran sin perderse', async () => {
    expect(normalizeUrl('fabricante.example/manual')).toBe('https://fabricante.example/manual')
    expect(normalizeUrl('javascript:alert(1)')).toBeNull()
    expect(normalizeUrl('no es una dirección')).toBeNull()
    expect(normalizeUrl('palabra')).toBeNull()
    expect(findUrl('Mira esto: https://tienda.example/pedido/123 ')).toBe('https://tienda.example/pedido/123')
    expect(findUrl('Pedido en www.tienda.example/pedido/9')).toBe('https://www.tienda.example/pedido/9')
    expect(findUrl('Una nota sin dirección')).toBeNull()
    const db = await createTestDb()
    const owner = { module: 'inventory', type: 'item', id: 'x' }
    await addWebLink(db, owner, { url: 'https://www.tienda.example/p' })
    await addWebLink(db, owner, { url: 'fabricante.example', title: 'Manual' })
    expect((await listWebLinks(db, owner)).map((l) => l.title)).toEqual(['tienda.example', 'Manual'])
    await expect(addWebLink(db, owner, { url: 'nada' })).rejects.toThrow()
  })
})

describe('alta rápida', () => {
  it('dentro de una transacción, si falla un archivo no queda la ficha a medias', async () => {
    const { homeModule } = await import('../modules/home/module')
    const db = await createTestDb()
    const broken: FileStore = { ...memoryFileStore(), save: async () => Promise.reject(new Error('sin espacio')) }
    const kind = homeModule.addKinds!.find((k) => k.id === 'home-item')!
    const input = {
      name: 'Tele',
      files: [{ fileName: 'tele.jpg', mimeType: 'image/jpeg', source: { kind: 'base64' as const, data: btoa('x') } }],
      url: null,
      pending: false,
    }
    await expect(db.transaction((tx) => kind.quickSave({ db: tx, files: broken }, input))).rejects.toThrow()
    expect(await listItems(db, { module: 'home' })).toHaveLength(0)
  })
})
