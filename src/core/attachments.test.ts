import { beforeEach, describe, expect, it } from 'vitest'
import { createTestDb } from '../test/db'
import type { Db } from './db/types'
import { addAttachment, getCover, listFirstAttachments, moveAttachment, listAttachments, listCovers, removeAttachment, restoreAttachment, setCover, type Owner } from './attachments'
import { memoryFileStore } from './files/memoryStore'

let db: Db
const files = memoryFileStore()
beforeEach(async () => {
  db = await createTestDb()
})

const owner = (id: string): Owner => ({ module: 'vehicles', type: 'vehicle', id })
const image = (o: Owner, cover?: boolean) =>
  addAttachment(db, files, { owner: o, kind: 'photo', fileName: 'a.png', mimeType: 'image/png', source: { kind: 'base64', data: btoa('png') }, cover })

describe('imagen principal', () => {
  it('solo hay una por ficha: marcar otra sustituye a la anterior', async () => {
    const a = await image(owner('clio'), true)
    const b = await image(owner('clio'))
    expect((await getCover(db, owner('clio')))?.id).toBe(a.id)
    await setCover(db, b.id, true)
    expect((await getCover(db, owner('clio')))?.id).toBe(b.id)
    expect((await listAttachments(db, owner('clio'))).filter((x) => x.isCover)).toHaveLength(1)
  })

  it('se puede quitar sin borrar la imagen, y no cuenta si se borra', async () => {
    const a = await image(owner('clio'), true)
    await setCover(db, a.id, false)
    expect(await getCover(db, owner('clio'))).toBeNull()
    expect(await listAttachments(db, owner('clio'))).toHaveLength(1)
    await setCover(db, a.id, true)
    await removeAttachment(db, a.id)
    expect(await getCover(db, owner('clio'))).toBeNull()
  })

  it('quitar un papel se deshace; si era la principal y ya hay otra, vuelve como una más', async () => {
    const a = await image(owner('clio'), true)
    await removeAttachment(db, a.id)
    await restoreAttachment(db, a.id)
    expect((await getCover(db, owner('clio')))?.id).toBe(a.id)
    await removeAttachment(db, a.id)
    const b = await image(owner('clio'), true)
    await restoreAttachment(db, a.id)
    expect((await listAttachments(db, owner('clio'))).filter((x) => x.isCover).map((x) => x.id)).toEqual([b.id])
  })

  it('lista las imágenes principales de todas las fichas de un tipo', async () => {
    const clio = await image(owner('clio'), true)
    const moto = await image(owner('moto'), true)
    await image(owner('otro'))
    const covers = await listCovers(db, 'vehicles', 'vehicle')
    expect(covers.size).toBe(2)
    expect(covers.get('clio')?.id).toBe(clio.id)
    expect(covers.get('moto')?.id).toBe(moto.id)
  })
})

describe('orden de las páginas', () => {
  const page = (fileName: string, id = 'dni') =>
    addAttachment(db, files, { owner: owner(id), kind: 'page', fileName, mimeType: 'image/png', source: { kind: 'base64', data: btoa('png') } })
  const names = async (id = 'dni') => (await listAttachments(db, owner(id))).map((a) => a.fileName)

  it('sin tocarlo, el de llegada, aunque entren varias en el mismo instante', async () => {
    for (const n of ['1.png', '2.png', '3.png', '4.png']) await page(n)
    await db.run("UPDATE core_attachments SET created_at = '2026-01-01T00:00:00.000Z'")
    expect(await names()).toEqual(['1.png', '2.png', '3.png', '4.png'])
  })

  it('se cambia de sitio con la de al lado, y la nueva entra la última', async () => {
    await page('a.png')
    const b = await page('b.png')
    await page('c.png')
    await page('otra.png', 'otro')
    await moveAttachment(db, b.id, -1)
    expect(await names()).toEqual(['b.png', 'a.png', 'c.png'])
    await moveAttachment(db, b.id, -1) // ya es la primera
    expect(await names()).toEqual(['b.png', 'a.png', 'c.png'])
    await page('d.png')
    expect(await names()).toEqual(['b.png', 'a.png', 'c.png', 'd.png'])
    await moveAttachment(db, b.id, 1)
    expect(await names()).toEqual(['a.png', 'b.png', 'c.png', 'd.png'])
    expect(await names('otro')).toEqual(['otra.png'])
  })

  it('la miniatura de cada ficha es la de su primera página, y no la de una quitada', async () => {
    const a = await page('a.png')
    const b = await page('b.png')
    await page('otra.png', 'otro')
    const first = async () => new Map([...(await listFirstAttachments(db, 'vehicles', 'vehicle'))].map(([k, v]) => [k, v.fileName]))
    expect(await first()).toEqual(new Map([['dni', 'a.png'], ['otro', 'otra.png']]))
    await moveAttachment(db, b.id, -1)
    expect((await first()).get('dni')).toBe('b.png')
    await removeAttachment(db, b.id)
    expect((await first()).get('dni')).toBe(a.fileName)
  })
})
