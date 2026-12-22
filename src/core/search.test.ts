import { beforeEach, describe, expect, it } from 'vitest'
import { documentsModule } from '../modules/documents/module'
import { createDocument, documentRef } from '../modules/documents/repo'
import { homeModule } from '../modules/home/module'
import { DWELLING_OWNER } from '../modules/home/dwelling'
import { createItem, setItemStatus } from '../modules/inventory/repo'
import { addEvent, eventRef } from '../modules/vehicles/events'
import { vehiclesModule } from '../modules/vehicles/module'
import { createVehicle, EMPTY_VEHICLE_DETAILS } from '../modules/vehicles/repo'
import { createTestDb } from '../test/db'
import { searchIn } from '../test/search'
import { addAttachment, type Owner } from './attachments'
import type { Db } from './db/types'
import { memoryFileStore } from './files/memoryStore'
import { createPerson } from './people'

let db: Db
const files = memoryFileStore()
beforeEach(async () => {
  db = await createTestDb()
})

const paper = (owner: Owner, fileName: string, title?: string, kind = 'invoice') =>
  addAttachment(db, files, { owner, kind, fileName, title, mimeType: 'application/pdf', source: { kind: 'base64', data: btoa('x') } })
const found = async (m: typeof homeModule, q: string) => (await searchIn(db, m, q)).map((h) => [h.title, h.where])

describe('vehículos', () => {
  beforeEach(async () => {
    const nora = await createPerson(db, 'Nora')
    const coche = await createVehicle(
      db,
      { name: 'Coche', brand: 'Seat', store: 'Autos Ibáñez', personId: nora, extra: [{ label: 'Nº de póliza', value: 'AB-123 456/7' }] },
      { ...EMPTY_VEHICLE_DETAILS, plate: '0000 XXX' },
    )
    await createVehicle(db, { name: 'Moto' }, { ...EMPTY_VEHICLE_DETAILS, vehicleType: 'motorcycle' })
    const e = await addEvent(db, coche, { date: '2026-03-03', type: 'oil', place: 'Taller Peña', notes: 'Filtro nuevo' })
    await paper(eventRef(e), 'factura-aceite.pdf')
    await paper({ module: 'vehicles', type: 'vehicle', id: coche }, 'permiso.pdf', 'Permiso de circulación')
  })

  it('la matrícula, con y sin espacios o guiones', async () => {
    for (const q of ['0000 XXX', '0000xxx', '0000-xxx', '0000 - XXX', 'xxx']) expect(await found(vehiclesModule, q), q).toEqual([['Coche', undefined]])
  })

  it('datos propios, por su valor escrito de cualquier manera y por su nombre', async () => {
    for (const q of ['ab123456', 'AB-123456/7', '123 456', 'poliza']) expect(await found(vehiclesModule, q), q).toEqual([['Coche', 'Nº de póliza: AB-123 456/7']])
  })

  it('el vendedor y la persona', async () => {
    expect(await found(vehiclesModule, 'ibanez')).toEqual([['Coche', 'Tienda: Autos Ibáñez']])
    expect(await found(vehiclesModule, 'coche nora')).toEqual([['Coche', 'De quién es: Nora']])
  })

  it('el historial dice qué apunte es', async () => {
    expect(await found(vehiclesModule, 'peña')).toEqual([['Coche', 'Cambio de aceite, 3 mar 2026: Taller Peña']])
    expect(await found(vehiclesModule, 'cambio aceite')).toEqual([['Coche', 'Historial: Cambio de aceite, 3 mar 2026']])
    expect((await found(vehiclesModule, 'factura'))[0][1]).toMatch(/^Cambio de aceite, 3 mar 2026: Factura/)
  })

  it('el nombre de sus papeles, y nada si falta una palabra', async () => {
    expect(await found(vehiclesModule, 'circulacion')).toEqual([['Coche', 'Papel: Permiso de circulación']])
    expect(await found(vehiclesModule, 'circulacion moto')).toEqual([])
  })
})

describe('casa y documentos', () => {
  it('un código con guiones, escrito sin ellos, aunque sea corto o solo letras', async () => {
    await createItem(db, 'home', { name: 'Filtro', serialNumber: 'AB-CD-EF' })
    await createItem(db, 'home', { name: 'Bombilla', model: 'B-12' })
    expect((await found(homeModule, 'abcdef')).map((h) => h[0])).toEqual(['Filtro'])
    expect((await found(homeModule, 'b12')).map((h) => h[0])).toEqual(['Bombilla'])
  })

  it('una cosa por su factura, y la vivienda por sus escrituras', async () => {
    const horno = await createItem(db, 'home', { name: 'Horno' })
    await paper({ module: 'inventory', type: 'item', id: horno }, 'IMG_1.pdf', 'Factura de la cocina')
    await paper(DWELLING_OWNER, 'escrituras.pdf')
    expect(await found(homeModule, 'factura cocina')).toEqual([['Horno', 'Papel: Factura de la cocina']])
    expect(await found(homeModule, 'escrituras')).toEqual([['Mi casa', 'Papel: Escrituras']])
  })

  it('primero lo que lo lleva en el título y al final lo que ya no está', async () => {
    const vieja = await createItem(db, 'home', { name: 'Tele' })
    await setItemStatus(db, vieja, 'sold')
    await createItem(db, 'home', { name: 'Altavoz', notes: 'Va con la tele' })
    await createItem(db, 'home', { name: 'Tele nueva' })
    expect((await searchIn(db, homeModule, 'tele')).map((h) => [h.title, !!h.archived])).toEqual([['Tele nueva', false], ['Altavoz', false], ['Tele', true]])
  })

  it('un documento por el nombre de sus páginas; de unas notas largas, solo el trozo', async () => {
    const notes = `${'palabra '.repeat(20)}renovar en marzo ${'palabra '.repeat(20)}`
    const id = await createDocument(db, { title: 'Contrato', notes })
    await paper(documentRef(id), 'anexo.pdf', undefined, 'page')
    expect(await found(documentsModule, 'anexo')).toEqual([['Contrato', 'Papel: Anexo']])
    const [[, where]] = await found(documentsModule, 'renovar')
    expect(where).toMatch(/^Notas: … .*renovar en marzo.* …$/)
    expect(where!.length).toBeLessThan(130)
  })

  it('no se queda en cincuenta: la pantalla dice cuántos hay', async () => {
    for (let i = 0; i < 53; i++) await createItem(db, 'home', { name: `Vaso ${i}` })
    expect(await searchIn(db, homeModule, 'vaso')).toHaveLength(53)
  })
})
