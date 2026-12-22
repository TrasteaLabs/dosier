import { describe, expect, it } from 'vitest'
import { strToU8, unzipSync, zipSync, strFromU8 } from 'fflate'
import { createTestDb } from '../test/db'
import { backupModules } from '../app/modules'
import { addAttachment, listAttachments, moveAttachment, removeAttachment } from './attachments'
import { BackupError, createBackup, LAST_BACKUP_KEY, parseBackup, restoreBackup, summarizeBackup, writeBackup } from './backup'
import { backupFileName } from './backupIo'
import { removeOrphans } from './cleanup'
import type { Db } from './db/types'
import { bytesToBase64, CHUNK, memorySink } from './files/bytes'
import { memoryFileStore } from './files/memoryStore'
import { getSetting } from './settings'
import { createItem, createLocation, getItem, listItems, setItemStatus } from '../modules/inventory/repo'
import { createVehicle, getVehicle } from '../modules/vehicles/repo'

const bytesToBinary = (b: Uint8Array) => atob(bytesToBase64(b))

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
  it('las páginas ordenadas a mano vuelven en su orden', async () => {
    const db = await createTestDb()
    const files = memoryFileStore()
    const owner = { module: 'documents', type: 'document', id: 'doc' }
    const page = (n: number) =>
      addAttachment(db, files, { owner, kind: 'page', fileName: `p${n}.jpg`, mimeType: 'image/jpeg', source: { kind: 'base64', data: btoa('jpeg') } })
    await page(1)
    await page(2)
    await moveAttachment(db, (await page(3)).id, -1)
    const names = async (d: Db) => (await listAttachments(d, owner)).map((a) => a.fileName)
    expect(await names(db)).toEqual(['p1.jpg', 'p3.jpg', 'p2.jpg'])

    const { bytes } = await createBackup(db, files, backupModules, '0.8.0')
    const dst = await createTestDb()
    await restoreBackup(dst, memoryFileStore(), backupModules, await parseBackup(bytes))
    expect(await names(dst)).toEqual(['p1.jpg', 'p3.jpg', 'p2.jpg'])
  })

  it('restaura todo en otro dispositivo: datos, bajas, vehículos y archivos', async () => {
    const src = await populated()
    const { bytes, manifest } = await createBackup(src.db, src.files, backupModules, '0.1.0')
    expect(manifest.modules.inventory.rows).toBeGreaterThan(0)

    const dst = { db: await createTestDb(), files: memoryFileStore() }
    const parsed = await parseBackup(bytes)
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
    await restoreBackup(dst.db, dst.files, backupModules, await parseBackup(bytes))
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

  it('rechaza archivos que no son copias', async () => {
    await expect(parseBackup(strToU8('hola'))).rejects.toThrow(BackupError)
    await expect(parseBackup(zipSync({ 'otra.txt': strToU8('x') }))).rejects.toThrow(/no es una copia/)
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
    await restoreBackup(dst.db, dst.files, backupModules, await parseBackup(zipSync(entries)))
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
    await restoreBackup(dst.db, dst.files, backupModules, await parseBackup(oldCopy.bytes))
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
    await expect(restoreBackup(dst.db, dst.files, backupModules, await parseBackup(zipSync(entries)))).rejects.toThrow(/más nueva/)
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
    await expect(restoreBackup(dst.db, dst.files, backupModules, await parseBackup(zipSync(entries)))).rejects.toThrow()
    expect((await listItems(dst.db, { module: 'home' })).map((i) => i.name)).toEqual(['Intacto'])
  })

  describe('por trozos (encargo 005)', () => {
    /** Bytes que no se repiten cada poco, para que un trozo cambiado de sitio se note. */
    const noise = (n: number, seed: number) => {
      const out = new Uint8Array(n)
      for (let i = 0, x = seed; i < n; i++) out[i] = (x = (x * 1103515245 + 12345) & 0x7fffffff) >> 16
      return out
    }
    const owner = { module: 'inventory', type: 'item', id: 'x' }

    async function withFiles(sizes: number[]) {
      const db = await createTestDb()
      const files = memoryFileStore()
      const added: { path: string; bytes: Uint8Array }[] = []
      for (const [i, size] of sizes.entries()) {
        const bytes = noise(size, i + 1)
        const a = await addAttachment(db, files, { owner, kind: 'other', fileName: `f${i}.bin`, mimeType: 'application/octet-stream', source: { kind: 'base64', data: bytesToBase64(bytes) } })
        added.push({ path: a.storagePath, bytes })
      }
      return { db, files, added }
    }
    const state = async (d: { db: Db; files: ReturnType<typeof memoryFileStore> }) => ({
      rows: await d.db.query('SELECT * FROM core_attachments ORDER BY id'),
      items: await d.db.query('SELECT * FROM inv_items ORDER BY id'),
      files: new Map(d.files.files),
    })

    it('ida y vuelta con un archivo vacío, uno pequeño, uno justo de un trozo y uno mayor', async () => {
      const src = await withFiles([0, 10, CHUNK, CHUNK * 2 + 7])
      const { bytes } = await createBackup(src.db, src.files, backupModules, '0.7.0')
      const dst = { db: await createTestDb(), files: memoryFileStore() }
      await restoreBackup(dst.db, dst.files, backupModules, await parseBackup(bytes))
      expect(dst.files.files.size).toBe(4)
      for (const f of src.added) expect(dst.files.files.get(f.path) === bytesToBase64(f.bytes), f.path).toBe(true)
      // La 0.6.0 lee las copias nuevas: su `unzipSync` da lo mismo.
      expect(Object.keys(unzipSync(bytes)).filter((n) => n.startsWith('files/'))).toHaveLength(4)
      // Mueve 18 MB: con el equipo ocupado pasa de los 5 s de serie.
    }, 20_000)

    it('al escribir, nunca junta más de un par de trozos', async () => {
      const src = await withFiles([CHUNK * 3, CHUNK * 2])
      let largest = 0
      const sink = memorySink()
      await writeBackup(src.db, src.files, backupModules, '0.7.0', { ...sink, write: (b) => ((largest = Math.max(largest, b.length)), sink.write(b)) })
      expect(largest).toBeLessThanOrEqual(CHUNK)
      expect((await parseBackup(sink.bytes())).manifest.files).toHaveLength(2)
    })

    it('si no se puede escribir, la copia se tira entera', async () => {
      const src = await withFiles([10])
      let aborted = false
      const full = { write: async () => { throw new Error('ENOSPC') }, close: async () => {}, abort: async () => void (aborted = true) }
      await expect(writeBackup(src.db, src.files, backupModules, '0.7.0', full)).rejects.toThrow('ENOSPC')
      expect(aborted).toBe(true)
    })

    it('una importación que falla a mitad de los archivos deja todo como estaba', async () => {
      const src = await withFiles([10, 20, 30])
      const parsed = await parseBackup((await createBackup(src.db, src.files, backupModules, '0.7.0')).bytes)
      const dst = await withFiles([15])
      await createItem(dst.db, 'home', { name: 'Intacto' })
      const before = await state(dst)
      let n = 0
      const breaking = { ...dst.files, create: async (name: string) => {
        const sink = await dst.files.create(name)
        return ++n === 3 ? { ...sink, write: async () => { throw new Error('ENOSPC') } } : sink
      } }
      await expect(restoreBackup(dst.db, breaking, backupModules, parsed)).rejects.toThrow('ENOSPC')
      expect(n).toBe(3)
      expect(await state(dst)).toEqual(before)
    })

    it('una importación que falla en los datos no deja archivos ni cambia los que había', async () => {
      const src = await withFiles([10, 20])
      const { bytes } = await createBackup(src.db, src.files, backupModules, '0.7.0')
      const entries = unzipSync(bytes)
      const data = JSON.parse(strFromU8(entries['data/core.json']))
      data.tables.core_attachments.push({ ...data.tables.core_attachments[0] })
      entries['data/core.json'] = strToU8(JSON.stringify(data))
      const dst = await withFiles([15])
      // El mismo archivo, con otro contenido y otro tamaño: no se puede pisar.
      dst.files.files.set(src.added[0].path, btoa('otro'))
      const before = await state(dst)
      await expect(restoreBackup(dst.db, dst.files, backupModules, await parseBackup(zipSync(entries)))).rejects.toThrow()
      expect(await state(dst)).toEqual(before)
    })

    it('el archivo que ya está no se reescribe, y el que no cuadra se cambia por el de la copia', async () => {
      const src = await withFiles([10, 20])
      const parsed = await parseBackup((await createBackup(src.db, src.files, backupModules, '0.7.0')).bytes)
      const [same, different] = src.added
      const dst = { db: await createTestDb(), files: memoryFileStore() }
      dst.files.files.set(same.path, bytesToBase64(same.bytes))
      dst.files.files.set(different.path, btoa('a medias'))
      const created: string[] = []
      const watched = { ...dst.files, create: (name: string) => (created.push(name), dst.files.create(name)) }
      await restoreBackup(dst.db, watched, backupModules, parsed)
      expect(created).toHaveLength(1)
      const list = await listAttachments(dst.db, owner)
      expect(await Promise.all(list.map((a) => dst.files.readBase64(a.storagePath)))).toEqual(expect.arrayContaining(src.added.map((f) => bytesToBase64(f.bytes))))
      expect(dst.files.files.size).toBe(2)
    })

    it('rechaza una copia cortada, con un archivo cambiado o que quiere escribir fuera, sin tocar nada', async () => {
      const src = await withFiles([5000])
      const { bytes } = await createBackup(src.db, src.files, backupModules, '0.7.0')
      await expect(parseBackup(bytes.slice(0, bytes.length - 100))).rejects.toThrow(BackupError)

      const dst = await withFiles([15])
      const before = await state(dst)
      const broken = bytes.slice()
      const at = bytesToBinary(broken).indexOf(bytesToBinary(src.added[0].bytes.subarray(100, 140)))
      expect(at).toBeGreaterThan(0)
      broken[at] ^= 1
      await expect(restoreBackup(dst.db, dst.files, backupModules, await parseBackup(broken))).rejects.toThrow(/dañada/)
      expect(await state(dst)).toEqual(before)

      const entries = unzipSync(bytes)
      const manifest = JSON.parse(strFromU8(entries['manifest.json']))
      manifest.files = ['attachments/../../otra']
      entries['files/attachments/../../otra'] = strToU8('x')
      entries['manifest.json'] = strToU8(JSON.stringify(manifest))
      await expect(parseBackup(zipSync(entries))).rejects.toThrow(/dañada/)
    })

    it('la última copia pasa a ser la importada, salvo que sea una de las internas', async () => {
      const src = await withFiles([10])
      const at = new Date('2026-11-01T22:30:00.000Z')
      const parsed = await parseBackup((await createBackup(src.db, src.files, backupModules, '0.7.0', at)).bytes)
      const dst = { db: await createTestDb(), files: memoryFileStore() }
      await restoreBackup(dst.db, dst.files, backupModules, parsed)
      expect(await getSetting(dst.db, LAST_BACKUP_KEY, null)).toBeNull()
      await restoreBackup(dst.db, dst.files, backupModules, parsed, { external: true })
      expect(await getSetting(dst.db, LAST_BACKUP_KEY, null)).toBe(at.toISOString())
    })
  })

  describe('la limpieza al arrancar', () => {
    const DAY = 24 * 60 * 60 * 1000
    it('quita los archivos sueltos de hace más de un día y respeta los recientes y los de filas borradas', async () => {
      const { db, files } = await populated()
      const before = await files.list()
      await files.save({ kind: 'base64', data: 'eA==' }, 'suelto.bin')
      expect(await removeOrphans(db, files, DAY - 1)).toEqual([])
      expect(await removeOrphans(db, files, DAY)).toEqual(['attachments/suelto.bin'])
      expect(await files.list()).toEqual(before)
    })
    it('sin ninguna fila que los nombre, no toca nada', async () => {
      const files = memoryFileStore()
      await files.save({ kind: 'base64', data: 'eA==' }, 'suelto.bin')
      expect(await removeOrphans(await createTestDb(), files, DAY * 9)).toEqual([])
    })
  })
})
