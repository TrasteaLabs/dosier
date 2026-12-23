import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { createTestDb, emptyTestDb } from '../../test/db'
import { backupModules, migrationPlan } from '../../app/modules'
import { addAttachment, getCover, listAttachments, type Owner } from '../../core/attachments'
import { createBackup, parseBackup, restoreBackup } from '../../core/backup'
import { migrate } from '../../core/db/migrate'
import type { Db } from '../../core/db/types'
import { memoryFileStore } from '../../core/files/memoryStore'
import type { FileStore } from '../../core/files/types'
import { searchIn } from '../../test/search'
import { documentsModule } from './module'
import { listVehicles } from '../vehicles/repo'
import { convertLegacyAttachments } from './legacy'
import { documentRef, documentsLinkedTo, listPendingDocuments, listTypes } from './repo'

const clio: Owner = { module: 'vehicles', type: 'vehicle', id: 'clio' }
const casa: Owner = { module: 'home', type: 'dwelling', id: 'main' }
const horno: Owner = { module: 'inventory', type: 'item', id: 'horno' }

const attach = (db: Db, files: FileStore, owner: Owner, kind: string, fileName: string, extra: { cover?: boolean } = {}) =>
  addAttachment(db, files, {
    owner,
    kind,
    fileName,
    mimeType: fileName.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg',
    source: { kind: 'base64', data: btoa(`contenido de ${fileName}`) },
    ...extra,
  })

/** Base de datos como la dejaba la 0.1.x más el módulo Documentos vacío (antes de la migración 2). */
async function dbBeforeConversion(): Promise<Db> {
  const db = await emptyTestDb()
  await migrate(
    db,
    migrationPlan.map((m) => (m.module === 'documents' ? { ...m, migrations: m.migrations.filter((x) => x.version < 2) } : m)),
  )
  return db
}

const typeName = async (db: Db, id: string | null) => (await listTypes(db)).find((t) => t.id === id)?.name

describe('paso de los papeles de la 0.1 a Documentos', () => {
  it('la migración convierte los papeles del vehículo y de Mi casa sin perder nada', async () => {
    const db = await dbBeforeConversion()
    const files = memoryFileStore()
    const seguro = await attach(db, files, clio, 'insurance', 'poliza-mapfre.pdf')
    const foto = await attach(db, files, clio, 'photo', 'permiso.jpg')
    const portada = await attach(db, files, clio, 'photo', 'clio.jpg', { cover: true })
    const escritura = await attach(db, files, casa, 'deed', 'escrituras.pdf')
    const factura = await attach(db, files, horno, 'invoice', 'factura-horno.pdf')
    const quitado = await attach(db, files, clio, 'itv', 'itv-vieja.pdf')
    await db.run('UPDATE core_attachments SET deleted_at = ? WHERE id = ?', ['2026-05-01T00:00:00.000Z', quitado.id])

    await migrate(db, migrationPlan)

    // Los papeles del Clio, enlazados a él y en la bandeja de entrada.
    const clioDocs = await documentsLinkedTo(db, clio)
    expect(clioDocs.map((d) => d.title).sort()).toEqual(['Permiso', 'Poliza mapfre'])
    expect(clioDocs.every((d) => d.folderId === null)).toBe(true)
    const poliza = clioDocs.find((d) => d.title === 'Poliza mapfre')!
    expect(await typeName(db, poliza.typeId)).toBe('Seguro')
    expect(await typeName(db, clioDocs.find((d) => d.title === 'Permiso')!.typeId)).toBe('Otro')
    expect(poliza.createdAt).toBe(seguro.createdAt)

    // El adjunto es ahora la página del documento: mismo archivo, mismo tipo original.
    const [page] = await listAttachments(db, documentRef(poliza.id))
    expect(page).toMatchObject({ id: seguro.id, kind: 'insurance', storagePath: seguro.storagePath })
    expect(atob(await files.readBase64(page.storagePath))).toBe('contenido de poliza-mapfre.pdf')
    expect(await listAttachments(db, clio)).toEqual([expect.objectContaining({ id: portada.id })])
    expect((await getCover(db, clio))?.id).toBe(portada.id)
    expect(foto.id).not.toBe(portada.id)

    // Mi casa.
    const [escrituras] = await documentsLinkedTo(db, casa)
    expect(escrituras.title).toBe('Escrituras')
    expect(await typeName(db, escrituras.typeId)).toBe('Escritura')
    expect((await listAttachments(db, documentRef(escrituras.id)))[0].id).toBe(escritura.id)

    // Las cosas del inventario conservan sus adjuntos.
    expect((await listAttachments(db, horno)).map((a) => a.id)).toEqual([factura.id])

    // Lo que estaba quitado sigue quitado, pero no se pierde.
    const [{ n }] = await db.query<{ n: number }>(
      `SELECT COUNT(*) AS n FROM doc_documents WHERE deleted_at = '2026-05-01T00:00:00.000Z'`,
    )
    expect(n).toBe(1)
    expect(await listPendingDocuments(db)).toHaveLength(3)

    // Se encuentran en el buscador y repetir la conversión no hace nada.
    expect((await searchIn(db, documentsModule, 'póliza')).map((d) => d.title)).toEqual(['Poliza mapfre'])
    expect(await db.transaction((tx) => convertLegacyAttachments(tx))).toBe(0)
    expect(await listPendingDocuments(db)).toHaveLength(3)
  })

  it('al importar una copia de la 0.1 se aplica la misma conversión', async () => {
    const src = { db: await dbBeforeConversion(), files: memoryFileStore() }
    await attach(src.db, src.files, clio, 'contract', 'contrato-compraventa.pdf')
    const entries = unzipSync((await createBackup(src.db, src.files, backupModules, '0.1.2')).bytes)
    const manifest = JSON.parse(strFromU8(entries['manifest.json']))
    delete manifest.modules.documents
    delete entries['data/documents.json']
    entries['manifest.json'] = strToU8(JSON.stringify(manifest))

    const dst = { db: await createTestDb(), files: memoryFileStore() }
    await restoreBackup(dst.db, dst.files, backupModules, await parseBackup(zipSync(entries)))
    const [doc] = await documentsLinkedTo(dst.db, clio)
    expect(doc.title).toBe('Contrato compraventa')
    expect(await typeName(dst.db, doc.typeId)).toBe('Contrato')
    const [page] = await listAttachments(dst.db, documentRef(doc.id))
    expect(atob(await dst.files.readBase64(page.storagePath))).toBe('contenido de contrato-compraventa.pdf')
  })

  it('una copia ya convertida se importa tal cual', async () => {
    const src = { db: await dbBeforeConversion(), files: memoryFileStore() }
    await attach(src.db, src.files, casa, 'deed', 'escrituras.pdf')
    await migrate(src.db, migrationPlan)
    const { bytes } = await createBackup(src.db, src.files, backupModules, '0.2.0')
    const dst = { db: await createTestDb(), files: memoryFileStore() }
    await restoreBackup(dst.db, dst.files, backupModules, await parseBackup(bytes))
    expect((await documentsLinkedTo(dst.db, casa)).map((d) => d.title)).toEqual(['Escrituras'])
    const [{ n }] = await dst.db.query<{ n: number }>('SELECT COUNT(*) AS n FROM doc_documents')
    expect(n).toBe(1)
  })

  // Otra copia real (fuera del repositorio) con REAL_BACKUP=<ruta>.
  const real = process.env.REAL_BACKUP ?? 'entregas/personalos-inventario-inicial.zip'
  it.skipIf(!existsSync(real))('la copia «inventario-inicial» de la 0.1 deja el contrato de la moto en Documentos', async () => {
    const dst = { db: await createTestDb(), files: memoryFileStore() }
    await restoreBackup(dst.db, dst.files, backupModules, await parseBackup(new Uint8Array(readFileSync(real))))
    const moto = (await listVehicles(dst.db)).find((v) => v.details.vehicleType === 'motorcycle')!
    const docs = await documentsLinkedTo(dst.db, { module: 'vehicles', type: 'vehicle', id: moto.item.id })
    expect(docs).toHaveLength(1)
    expect(await typeName(dst.db, docs[0].typeId)).toBe('Contrato')
    const [page] = await listAttachments(dst.db, documentRef(docs[0].id))
    expect(page.mimeType).toBe('application/pdf')
    expect(await dst.files.exists(page.storagePath)).toBe(true)
    // Las ilustraciones de las fichas siguen siendo su imagen principal.
    expect(await getCover(dst.db, { module: 'vehicles', type: 'vehicle', id: moto.item.id })).not.toBeNull()
  })
})
