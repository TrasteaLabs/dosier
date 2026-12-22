import { beforeEach, describe, expect, it } from 'vitest'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { createTestDb } from '../../test/db'
import { backupModules } from '../../app/modules'
import type { Db } from '../../core/db/types'
import { addAttachment, listAttachments } from '../../core/attachments'
import { createBackup, parseBackup, restoreBackup, summarizeBackup } from '../../core/backup'
import { memoryFileStore } from '../../core/files/memoryStore'
import { createPerson, listPeople } from '../../core/people'
import { searchIn } from '../../test/search'
import { documentsModule } from './module'
import {
  createDocument,
  createFolder,
  createType,
  documentLinks,
  documentRef,
  documentsLinkedTo,
  expiringDocuments,
  fileDocument,
  filingHint,
  getDocument,
  linkDocument,
  listDocuments,
  listFolders,
  listPendingDocuments,
  listTypes,
  createSuggestedFolders,
  FOLDER_TEMPLATES,
  proposedFolderFor,
  suggestFolder,
  updateFolder,
  removeDocument,
  removeType,
  restoreDocument,
  setFolderArchived,
  unlinkDocument,
  updateDocument,
} from './repo'
import { builtinTypeId } from './schema'

let db: Db
beforeEach(async () => {
  db = await createTestDb()
})

const clio = { module: 'vehicles', type: 'vehicle', id: 'clio' }

describe('tipos', () => {
  it('trae los de serie con «Otro» al final, y los propios van antes de «Otro»', async () => {
    await createType(db, 'Multa', 'banknote')
    const names = (await listTypes(db)).map((t) => t.name)
    expect(names.slice(0, 3)).toEqual(['Informe médico', 'Analítica', 'Receta'])
    expect(names.slice(-2)).toEqual(['Multa', 'Otro'])
  })

  it('solo se quitan los propios, y de forma lógica', async () => {
    const id = await createType(db, 'Multa')
    await removeType(db, id)
    await removeType(db, builtinTypeId('other'))
    const names = (await listTypes(db)).map((t) => t.name)
    expect(names).not.toContain('Multa')
    expect(names).toContain('Otro')
  })
})

describe('carpetas', () => {
  it('se archivan, no se borran, y cuentan sus documentos', async () => {
    const casa = await createFolder(db, { name: 'Casa', color: 'green' })
    const coches = await createFolder(db, { name: 'Coches' })
    await createDocument(db, { title: 'Escrituras', folderId: casa })
    await createDocument(db, { title: 'Recibo IBI', folderId: casa })
    expect((await listFolders(db)).map((f) => [f.name, f.count])).toEqual([['Casa', 2], ['Coches', 0]])
    await setFolderArchived(db, coches, true)
    expect((await listFolders(db)).map((f) => f.name)).toEqual(['Casa'])
    expect((await listFolders(db, { includeArchived: true })).map((f) => [f.name, f.archived])).toEqual([
      ['Casa', false],
      ['Coches', true],
    ])
  })

  it('el filtro por persona muestra sus carpetas y las que tienen algo suyo', async () => {
    const nora = await createPerson(db, 'Nora')
    const leo = await createPerson(db, 'Leo')
    const sanidadJulia = await createFolder(db, { name: 'Sanidad · Nora', personId: nora })
    await createFolder(db, { name: 'Sanidad · Leo', personId: leo })
    const importantes = await createFolder(db, { name: 'Importantes' })
    await createFolder(db, { name: 'Casa' })
    await createDocument(db, { title: 'DNI Nora', folderId: importantes, personId: nora })
    await createDocument(db, { title: 'DNI Leo', folderId: importantes, personId: leo })
    const folders = await listFolders(db, { personId: nora })
    expect(folders.map((f) => [f.name, f.count])).toEqual([['Sanidad · Nora', 0], ['Importantes', 1]])
    expect(folders[0].id).toBe(sanidadJulia)
  })
})

describe('documentos', () => {
  it('no exige nada, ni el título, y solo queda por completar si se pide', async () => {
    const sinTitulo = await createDocument(db, { title: '  ' }, { pending: true })
    const id = await createDocument(db, { title: 'Escaneo 30 oct' })
    expect(await getDocument(db, id)).toMatchObject({ folderId: null, typeId: null, personId: null, keyData: [], pendingSince: null })
    expect(await getDocument(db, sinTitulo)).toMatchObject({ title: '' })
    expect((await listPendingDocuments(db)).map((d) => d.id)).toEqual([sinTitulo])
  })

  it('toma la persona de la carpeta salvo que se indique otra', async () => {
    const nora = await createPerson(db, 'Nora')
    const leo = await createPerson(db, 'Leo')
    const folder = await createFolder(db, { name: 'Sanidad · Nora', personId: nora })
    const a = await createDocument(db, { title: 'Analítica', folderId: folder })
    const b = await createDocument(db, { title: 'Receta de Leo', folderId: folder, personId: leo })
    const c = await createDocument(db, { title: 'De nadie', folderId: folder, personId: null })
    expect((await getDocument(db, a))?.personId).toBe(nora)
    expect((await getDocument(db, b))?.personId).toBe(leo)
    expect((await getDocument(db, c))?.personId).toBeNull()
  })

  it('al archivar desde la bandeja dice dónde guardarlo y hereda la persona', async () => {
    const nora = await createPerson(db, 'Nora')
    const folder = await createFolder(db, { name: 'Sanidad · Nora', personId: nora })
    const id = await createDocument(db, { title: 'Informe pediatra' })
    const target = await fileDocument(db, id, folder)
    expect(filingHint(target!)).toBe('Guárdalo en la carpeta «Sanidad · Nora»')
    expect(await getDocument(db, id)).toMatchObject({ folderId: folder, personId: nora })
    await expect(fileDocument(db, id, 'no-existe')).rejects.toThrow()
    // Deshacer: vuelve a la bandeja y sin la persona que le puso la carpeta.
    await fileDocument(db, id, null, { personId: null })
    expect(await getDocument(db, id)).toMatchObject({ folderId: null, personId: null })
  })

  it('editar conserva lo que no se toca y limpia los datos clave vacíos', async () => {
    const folder = await createFolder(db, { name: 'Coches' })
    const id = await createDocument(db, {
      title: 'Seguro Clio',
      folderId: folder,
      issuer: 'Mapfre',
      keyData: [{ label: 'Nº de póliza', value: ' 123-ABC ' }, { label: 'Vacío', value: ' ' }],
    })
    await updateDocument(db, id, { expiresOn: '2027-03-01' })
    expect(await getDocument(db, id)).toMatchObject({
      title: 'Seguro Clio',
      folderId: folder,
      issuer: 'Mapfre',
      expiresOn: '2027-03-01',
      keyData: [{ label: 'Nº de póliza', value: '123-ABC' }],
    })
  })

  it('ordena del más reciente al más antiguo y filtra por tipo y persona', async () => {
    const nora = await createPerson(db, 'Nora')
    const folder = await createFolder(db, { name: 'Sanidad · Nora', personId: nora })
    const lab = builtinTypeId('lab_test')
    await createDocument(db, { title: 'Analítica 2025', folderId: folder, typeId: lab, documentDate: '2025-05-10' })
    await createDocument(db, { title: 'Analítica 2026', folderId: folder, typeId: lab, documentDate: '2026-09-01' })
    await createDocument(db, { title: 'Receta', folderId: folder, typeId: builtinTypeId('prescription'), documentDate: '2026-10-01' })
    expect((await listDocuments(db, { folderId: folder })).map((d) => d.title)).toEqual(['Receta', 'Analítica 2026', 'Analítica 2025'])
    expect((await listDocuments(db, { typeId: lab, personId: nora }))[0].title).toBe('Analítica 2026')
  })

  it('el borrado es lógico y se puede deshacer', async () => {
    const id = await createDocument(db, { title: 'Papel' }, { pending: true })
    await removeDocument(db, id)
    expect(await getDocument(db, id)).toBeNull()
    expect(await listPendingDocuments(db)).toHaveLength(0)
    await restoreDocument(db, id)
    expect((await getDocument(db, id))?.title).toBe('Papel')
    expect(await listPendingDocuments(db)).toHaveLength(1)
  })
})

describe('enlaces, caducidad y buscador', () => {
  it('un documento se enlaza a una ficha y la ficha ve sus documentos', async () => {
    const seguro = await createDocument(db, { title: 'Seguro', documentDate: '2026-01-01' })
    const itv = await createDocument(db, { title: 'ITV', documentDate: '2026-06-01' })
    await linkDocument(db, seguro, clio)
    await linkDocument(db, itv, clio)
    expect((await documentsLinkedTo(db, clio)).map((d) => d.title)).toEqual(['ITV', 'Seguro'])
    expect(await documentLinks(db, seguro)).toEqual([clio])
    await unlinkDocument(db, seguro, clio)
    expect((await documentsLinkedTo(db, clio)).map((d) => d.title)).toEqual(['ITV'])
    await removeDocument(db, itv)
    expect(await documentsLinkedTo(db, clio)).toHaveLength(0)
  })

  it('propone la carpeta donde están la mayoría de los documentos de esa ficha', async () => {
    const clio = { module: 'vehicles', type: 'vehicle', id: 'clio' }
    expect(await proposedFolderFor(db, clio)).toBeNull()
    const coche = await createFolder(db, { name: 'Coche' })
    const seguros = await createFolder(db, { name: 'Seguros' })
    for (const folderId of [coche, coche, seguros, null, null, null]) {
      await linkDocument(db, await createDocument(db, { title: 'Papel', folderId }), clio)
    }
    expect(await proposedFolderFor(db, clio)).toBe(coche)
    await setFolderArchived(db, coche, true)
    expect(await proposedFolderFor(db, clio)).toBe(seguros)
  })

  it('Próximamente ve lo que caduca pronto y lo ya caducado', async () => {
    await createDocument(db, { title: 'Seguro moto', expiresOn: '2026-11-15' })
    await createDocument(db, { title: 'DNI caducado', expiresOn: '2026-10-01' })
    await createDocument(db, { title: 'Pasaporte', expiresOn: '2030-01-01' })
    await createDocument(db, { title: 'Sin caducidad' })
    expect((await expiringDocuments(db, '2026-10-30', 30)).map((d) => d.title)).toEqual(['DNI caducado', 'Seguro moto'])
  })

  it('busca por título, emisor, datos clave, notas, tipo, carpeta y persona, sin tildes', async () => {
    const nora = await createPerson(db, 'Nora')
    const folder = await createFolder(db, { name: 'Sanidad · Nora', personId: nora })
    await createDocument(db, { title: 'Resultados', folderId: folder, typeId: builtinTypeId('lab_test'), issuer: 'Hospital La Paz' })
    await createDocument(db, { title: 'Seguro moto', keyData: [{ label: 'Póliza', value: 'MT-777' }], notes: 'Renovar en marzo' })
    const find = async (q: string) => (await searchIn(db, documentsModule, q)).map((d) => d.title)
    expect(await find('analitica nora')).toEqual(['Resultados'])
    expect(await find('la paz')).toEqual(['Resultados'])
    expect(await find('sanidad')).toEqual(['Resultados'])
    expect(await find('poliza mt-777')).toEqual(['Seguro moto'])
    expect(await find('marzo')).toEqual(['Seguro moto'])
    expect(await find('nora moto')).toEqual([])
  })
})

describe('copia de seguridad', () => {
  it('guarda y restaura personas, carpetas, documentos, páginas y enlaces', async () => {
    const files = memoryFileStore()
    const nora = await createPerson(db, 'Nora')
    const folder = await createFolder(db, { name: 'Sanidad · Nora', personId: nora })
    const id = await createDocument(db, { title: 'Analítica', folderId: folder, typeId: builtinTypeId('lab_test') })
    await linkDocument(db, id, clio)
    await addAttachment(db, files, {
      owner: documentRef(id),
      kind: 'page',
      fileName: 'analitica.pdf',
      mimeType: 'application/pdf',
      source: { kind: 'base64', data: btoa('%PDF analitica') },
    })
    const { bytes } = await createBackup(db, files, backupModules, '0.2.0')

    const dst = { db: await createTestDb(), files: memoryFileStore() }
    await restoreBackup(dst.db, dst.files, backupModules, await parseBackup(bytes))
    expect((await listPeople(dst.db)).map((p) => p.name)).toEqual(['Nora'])
    expect(await getDocument(dst.db, id)).toMatchObject({ title: 'Analítica', folderId: folder, personId: nora })
    expect((await documentsLinkedTo(dst.db, clio)).map((d) => d.id)).toEqual([id])
    const [page] = await listAttachments(dst.db, documentRef(id))
    expect(atob(await dst.files.readBase64(page.storagePath))).toBe('%PDF analitica')
    expect((await listTypes(dst.db)).length).toBe(14)
  })

  it('el resumen de la copia cuenta los documentos aparte de los archivos', async () => {
    const files = memoryFileStore()
    const id = await createDocument(db, { title: 'Póliza' })
    await addAttachment(db, files, { owner: documentRef(id), kind: 'page', fileName: 'p.pdf', mimeType: 'application/pdf', source: { kind: 'base64', data: 'AAAA' } })
    await removeDocument(db, await createDocument(db, { title: 'Borrado' }))
    const parsed = await parseBackup((await createBackup(db, files, backupModules, '0.2.0')).bytes)
    expect(summarizeBackup(parsed)).toMatchObject({ documents: 1, attachments: 1 })
  })

  it('una copia de la 0.1 (sin Documentos ni personas) deja los tipos de serie', async () => {
    const files = memoryFileStore()
    const entries = unzipSync((await createBackup(db, files, backupModules, '0.1.2')).bytes)
    const manifest = JSON.parse(strFromU8(entries['manifest.json']))
    delete manifest.modules.documents
    delete entries['data/documents.json']
    entries['manifest.json'] = strToU8(JSON.stringify(manifest))
    const core = JSON.parse(strFromU8(entries['data/core.json']))
    delete core.tables.core_people
    entries['data/core.json'] = strToU8(JSON.stringify(core))

    const dst = { db: await createTestDb(), files: memoryFileStore() }
    await createDocument(dst.db, { title: 'Algo que no está en la copia' })
    await restoreBackup(dst.db, dst.files, backupModules, await parseBackup(zipSync(entries)))
    expect(await listDocuments(dst.db)).toHaveLength(0)
    expect((await listTypes(dst.db)).map((t) => t.name)).toContain('Analítica')
  })
})

describe('organización por personas', () => {
  it('la migración 3 añade los tipos nuevos y lo que guarda cada carpeta', async () => {
    const names = (await listTypes(db)).map((t) => t.name)
    expect(names).toEqual(expect.arrayContaining(['Nómina', 'Banco', 'Impuestos', 'Título o expediente']))
    expect(names.at(-1)).toBe('Otro')
    const id = await createFolder(db, { name: 'Salud', typeIds: [builtinTypeId('lab_test')] })
    expect((await listFolders(db))[0].typeIds).toEqual([builtinTypeId('lab_test')])
    await updateFolder(db, id, { typeIds: [] })
    expect((await listFolders(db))[0].typeIds).toEqual([])
  })

  it('propone la carpeta de la persona que guarda ese tipo; si no hay, la común', async () => {
    const leo = await createPerson(db, 'Leo')
    const nora = await createPerson(db, 'Nora')
    const lab = builtinTypeId('lab_test')
    const invoice = builtinTypeId('invoice')
    const saludAna = await createFolder(db, { name: 'Salud', personId: leo, typeIds: [lab] })
    const saludJulia = await createFolder(db, { name: 'Salud', personId: nora, typeIds: [lab] })
    const suministros = await createFolder(db, { name: 'Suministros', typeIds: [invoice] })
    const folders = await listFolders(db)
    expect(suggestFolder(folders, lab, leo)).toBe(saludAna)
    expect(suggestFolder(folders, lab, nora)).toBe(saludJulia)
    expect(suggestFolder(folders, invoice, leo)).toBe(suministros)
    expect(suggestFolder(folders, invoice, null)).toBe(suministros)
    expect(suggestFolder(folders, lab, null)).toBeNull()
    expect(suggestFolder(folders, null, leo)).toBeNull()
    await setFolderArchived(db, saludAna, true)
    expect(suggestFolder(await listFolders(db), lab, leo)).toBeNull()
  })

  it('crea las carpetas sugeridas de una persona o comunes, sin repetirlas', async () => {
    const leo = await createPerson(db, 'Leo', 'pink')
    await createSuggestedFolders(db, leo, ['health', 'id'])
    await createSuggestedFolders(db, leo, ['health'])
    await createSuggestedFolders(db, null, ['bank', 'home'])
    const folders = await listFolders(db)
    expect(folders.map((f) => [f.name, f.personId])).toEqual([
      ['Salud', leo],
      ['Identificación y trámites', leo],
      ['Banco', null],
      ['Vivienda', null],
    ])
    expect(folders[0].color).toBe('pink')
    expect(folders[0].typeIds).toContain(builtinTypeId('lab_test'))
    expect(FOLDER_TEMPLATES.every((t) => t.scope === 'person' || t.scope === 'common' || t.scope === 'both')).toBe(true)
  })

  it('el aviso de archivado dice de quién es la carpeta', () => {
    expect(filingHint({ name: 'Salud' }, 'Leo')).toBe('Guárdalo en la carpeta «Salud · Leo»')
    expect(filingHint({ name: 'Salud Leo' }, 'Leo')).toBe('Guárdalo en la carpeta «Salud Leo»')
    expect(filingHint({ name: 'Banco' }, 'Común')).toBe('Guárdalo en la carpeta «Banco · Común»')
  })

  it('una copia de la 0.2.0 (sin los tipos nuevos) se importa con ellos', async () => {
    const files = memoryFileStore()
    await createFolder(db, { name: 'Salud' })
    const entries = unzipSync((await createBackup(db, files, backupModules, '0.2.0')).bytes)
    const manifest = JSON.parse(strFromU8(entries['manifest.json']))
    manifest.modules.documents.version = 1
    entries['manifest.json'] = strToU8(JSON.stringify(manifest))
    const data = JSON.parse(strFromU8(entries['data/documents.json']))
    data.tables.doc_types = data.tables.doc_types.filter((t: { code: string }) => t.code !== 'payslip')
    for (const f of data.tables.doc_folders) delete f.type_ids_json
    entries['data/documents.json'] = strToU8(JSON.stringify(data))

    const dst = { db: await createTestDb(), files: memoryFileStore() }
    await restoreBackup(dst.db, dst.files, backupModules, await parseBackup(zipSync(entries)))
    expect((await listTypes(dst.db)).map((t) => t.name)).toContain('Nómina')
    expect((await listFolders(dst.db))[0].typeIds).toEqual([])
  })
})
