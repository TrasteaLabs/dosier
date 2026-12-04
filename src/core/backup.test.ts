import { describe, expect, it } from 'vitest'
import { strToU8, unzipSync, zipSync, strFromU8 } from 'fflate'
import { createTestDb } from '../test/db'
import { backupModules } from '../app/modules'
import { addAttachment, listAttachments, removeAttachment } from './attachments'
import { BackupError, createBackup, parseBackup, restoreBackup, summarizeBackup } from './backup'
import { backupFileName } from './backupIo'
import { memoryFileStore } from './files/memoryStore'
import { createItem, createLocation, getItem, listItems, setItemStatus } from '../modules/inventory/repo'
import { createVehicle, getVehicle } from '../modules/vehicles/repo'

async function populated() {
  const db = await createTestDb()
  const files = memoryFileStore()
  const cocina = await createLocation(db, 'home', 'Cocina')
  const horno = await createItem(db, 'home', {
    name: 'Horno Bosch Serie 6',
    model: 'HBA5570S0',
    locationId: cocina,
    purchasePriceCents: 54900,
    extra: [{ label: 'Capacidad', value: '71 L' }],
  })
  const vieja = await createItem(db, 'home', { name: 'Tele vieja' })
  await setItemStatus(db, vieja, 'sold')
  const moto = await createVehicle(db, { name: 'MT-07' }, {
    vehicleType: 'motorcycle', plate: '1234 BCD', vin: null, trim: null, year: 2021,
    odometerKm: 12000, odometerDate: '2026-10-01', nextItv: '2026-10-27', insuranceUntil: null,
  })
  await createItem(db, 'vehicles', { name: 'Casco', parentId: moto })
  const factura = await addAttachment(db, files, {
    owner: { module: 'inventory', type: 'item', id: horno },
    kind: 'invoice',
    fileName: 'factura-mediamarkt.pdf',
    mimeType: 'application/pdf',
    source: { kind: 'base64', data: btoa('%PDF-1.4 factura') },
  })
  const borrado = await addAttachment(db, files, {
    owner: { module: 'inventory', type: 'item', id: horno },
    kind: 'photo',
    fileName: 'foto.jpg',
    mimeType: 'image/jpeg',
    source: { kind: 'base64', data: btoa('jpeg') },
  })
  await removeAttachment(db, borrado.id)
  return { db, files, horno, moto, factura }
}

describe('copia de seguridad', () => {
  it('restaura todo en otro dispositivo: datos, bajas, vehículos y archivos', async () => {
    const src = await populated()
    const { bytes, manifest } = await createBackup(src.db, src.files, backupModules, '0.1.0')
    expect(manifest.modules.inventory.rows).toBeGreaterThan(0)

    const dst = { db: await createTestDb(), files: memoryFileStore() }
    const parsed = parseBackup(bytes)
    expect(summarizeBackup(parsed)).toMatchObject({ items: 4, attachments: 1, files: 2 })
    await restoreBackup(dst.db, dst.files, backupModules, parsed)

    expect(await getItem(dst.db, src.horno)).toMatchObject({
      name: 'Horno Bosch Serie 6',
      purchasePriceCents: 54900,
      extra: [{ label: 'Capacidad', value: '71 L' }],
    })
    expect(await listItems(dst.db, { module: 'home', includeArchived: true })).toHaveLength(2)
    expect((await getVehicle(dst.db, src.moto))?.details.plate).toBe('1234 BCD')
    expect(await listItems(dst.db, { module: 'vehicles', parentId: src.moto })).toHaveLength(1)

    const [adj] = await listAttachments(dst.db, { module: 'inventory', type: 'item', id: src.horno })
    expect(adj.title).toBe('Factura mediamarkt')
    expect(atob(await dst.files.readBase64(adj.storagePath))).toBe('%PDF-1.4 factura')
    // También se conservan las filas borradas lógicamente.
    const [{ n }] = await dst.db.query<{ n: number }>('SELECT COUNT(*) AS n FROM core_attachments')
    expect(n).toBe(2)
  })

  it('sustituye los datos existentes y borra archivos huérfanos', async () => {
    const src = await populated()
    const { bytes } = await createBackup(src.db, src.files, backupModules, '0.1.0')
    const dst = { db: await createTestDb(), files: memoryFileStore() }
    await createItem(dst.db, 'home', { name: 'Algo que no está en la copia' })
    await dst.files.save({ kind: 'base64', data: 'eA==' }, 'huerfano.bin')
    await restoreBackup(dst.db, dst.files, backupModules, parseBackup(bytes))
    expect((await listItems(dst.db, { module: 'home' })).map((i) => i.name)).toEqual(['Horno Bosch Serie 6'])
    expect(await dst.files.exists('attachments/huerfano.bin')).toBe(false)
  })

  it('el JSON de dentro es legible sin la app', async () => {
    const src = await populated()
    const { bytes } = await createBackup(src.db, src.files, backupModules, '0.1.0')
    const entries = unzipSync(bytes)
    const inventory = JSON.parse(strFromU8(entries['data/inventory.json']))
    expect(inventory.tables.inv_items.some((r: { name: string }) => r.name === 'Horno Bosch Serie 6')).toBe(true)
  })

  it('rechaza archivos que no son copias', () => {
    expect(() => parseBackup(strToU8('hola'))).toThrow(BackupError)
    expect(() => parseBackup(zipSync({ 'otra.txt': strToU8('x') }))).toThrow(/no es una copia/)
  })

  it('importa copias de antes de la imagen principal y la etiqueta ambiental', async () => {
    const src = await populated()
    const entries = unzipSync((await createBackup(src.db, src.files, backupModules, '0.1.0')).bytes)
    for (const name of Object.keys(entries).filter((n) => n.startsWith('data/'))) {
      const data = JSON.parse(strFromU8(entries[name])) as { tables: Record<string, Record<string, unknown>[]> }
      for (const rows of Object.values(data.tables)) for (const r of rows) for (const c of ['is_cover', 'eco_label', 'registration_date']) delete r[c]
      entries[name] = strToU8(JSON.stringify(data))
    }
    const dst = { db: await createTestDb(), files: memoryFileStore() }
    await restoreBackup(dst.db, dst.files, backupModules, parseBackup(zipSync(entries)))
    expect((await getVehicle(dst.db, src.moto))?.details).toMatchObject({ plate: '1234 BCD', ecoLabel: null, registrationDate: null })
    expect((await listAttachments(dst.db, { module: 'inventory', type: 'item', id: src.horno }))[0]).toMatchObject({ isCover: false })
  })

  it('con el nombre nuevo (Dosier), las copias de PersonalOS se siguen importando y las nuevas se leen igual', async () => {
    const src = await populated()
    const { bytes, manifest } = await createBackup(src.db, src.files, backupModules, '0.3.0')
    // El formato identifica los datos y no cambia con el nombre de la app: una copia nueva es igual que una antigua.
    expect(manifest.format).toBe('personalos-backup')
    expect(backupFileName(new Date(2026, 11, 3, 9, 5))).toBe('dosier-copia-2026-12-03_09-05.zip')
    // Una copia hecha con la 0.2.1, que se llamaba «personalos-copia-….zip»: lo que cuenta es lo de dentro.
    const entries = unzipSync(bytes)
    const old = JSON.parse(strFromU8(entries['manifest.json']))
    old.appVersion = '0.2.1'
    entries['manifest.json'] = strToU8(JSON.stringify(old))
    const oldCopy = { name: 'personalos-copia-2026-11-29_21-22.zip', bytes: zipSync(entries) }
    const dst = { db: await createTestDb(), files: memoryFileStore() }
    await restoreBackup(dst.db, dst.files, backupModules, parseBackup(oldCopy.bytes))
    expect((await getItem(dst.db, src.horno))?.name).toBe('Horno Bosch Serie 6')
  })

  it('rechaza copias de una versión más nueva de la app', async () => {
    const src = await populated()
    const { bytes } = await createBackup(src.db, src.files, backupModules, '0.1.0')
    const entries = unzipSync(bytes)
    const manifest = JSON.parse(strFromU8(entries['manifest.json']))
    manifest.modules.inventory.version = 99
    entries['manifest.json'] = strToU8(JSON.stringify(manifest))
    const dst = { db: await createTestDb(), files: memoryFileStore() }
    await createItem(dst.db, 'home', { name: 'Intacto' })
    await expect(restoreBackup(dst.db, dst.files, backupModules, parseBackup(zipSync(entries)))).rejects.toThrow(/más nueva/)
    expect((await listItems(dst.db, { module: 'home' })).map((i) => i.name)).toEqual(['Intacto'])
  })

  it('si falla a mitad, la base de datos queda como estaba', async () => {
    const src = await populated()
    const { bytes } = await createBackup(src.db, src.files, backupModules, '0.1.0')
    const entries = unzipSync(bytes)
    const data = JSON.parse(strFromU8(entries['data/inventory.json']))
    data.tables.inv_items.push({ ...data.tables.inv_items[0] }) // id duplicado: rompe la clave primaria
    entries['data/inventory.json'] = strToU8(JSON.stringify(data))
    const dst = { db: await createTestDb(), files: memoryFileStore() }
    await createItem(dst.db, 'home', { name: 'Intacto' })
    await expect(restoreBackup(dst.db, dst.files, backupModules, parseBackup(zipSync(entries)))).rejects.toThrow()
    expect((await listItems(dst.db, { module: 'home' })).map((i) => i.name)).toEqual(['Intacto'])
  })
})
