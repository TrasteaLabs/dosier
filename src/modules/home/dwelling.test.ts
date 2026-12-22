import { describe, expect, it } from 'vitest'
import { createTestDb } from '../../test/db'
import { backupModules } from '../../app/modules'
import { addAttachment, listAttachments } from '../../core/attachments'
import { createBackup, parseBackup, restoreBackup } from '../../core/backup'
import { memoryFileStore } from '../../core/files/memoryStore'
import { linksTo } from '../../core/links'
import { DWELLING_OWNER, getDwelling, saveDwelling } from './dwelling'

describe('vivienda', () => {
  it('tiene valores por defecto y guarda los cambios limpiando espacios', async () => {
    const db = await createTestDb()
    expect(await getDwelling(db)).toEqual({ name: 'Mi casa', purchaseDate: null, notes: '' })
    await saveDwelling(db, { name: '  ', purchaseDate: '2024-10-20', notes: ' VPO ' })
    expect(await getDwelling(db)).toEqual({ name: 'Mi casa', purchaseDate: '2024-10-20', notes: 'VPO' })
  })

  it('sus datos y su documentación viajan en la copia de seguridad', async () => {
    const src = { db: await createTestDb(), files: memoryFileStore() }
    await saveDwelling(src.db, { name: 'Mi casa', purchaseDate: '2024-10-20', notes: '' })
    await addAttachment(src.db, src.files, {
      owner: DWELLING_OWNER,
      kind: 'deed',
      title: 'Escritura de compraventa',
      fileName: 'escritura.pdf',
      mimeType: 'application/pdf',
      source: { kind: 'base64', data: btoa('%PDF escritura') },
    })
    const { bytes } = await createBackup(src.db, src.files, backupModules, '0.4.0')

    const dst = { db: await createTestDb(), files: memoryFileStore() }
    await restoreBackup(dst.db, dst.files, backupModules, await parseBackup(bytes))
    expect((await getDwelling(dst.db)).purchaseDate).toBe('2024-10-20')
    // Desde la 0.4 la casa tiene papeles propios: vuelven a su ficha, sin pasar a Documentos.
    // (Las copias de la 0.1, sin el módulo, sí se convierten: ver app/upgrade04.test.ts.)
    expect(await linksTo(dst.db, DWELLING_OWNER)).toHaveLength(0)
    const [doc] = await listAttachments(dst.db, DWELLING_OWNER)
    expect(doc).toMatchObject({ title: 'Escritura de compraventa', kind: 'deed' })
    expect(atob(await dst.files.readBase64(doc.storagePath))).toBe('%PDF escritura')
  })
})
