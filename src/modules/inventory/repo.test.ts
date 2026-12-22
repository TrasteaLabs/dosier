import { beforeEach, describe, expect, it } from 'vitest'
import { createTestDb } from '../../test/db'
import type { Db } from '../../core/db/types'
import { searchIn } from '../../test/search'
import { homeModule } from '../home/module'
import {
  countItemsBy,
  createCategory,
  createItem,
  createLocation,
  deleteCategory,
  deleteItem,
  deleteLocation,
  restoreCategory,
  restoreLocation,
  extraLabelSuggestions,
  getItem,
  listCategories,
  listGone,
  listItems,
  listLocations,
  reorderLocations,
  setItemStatus,
  updateItem,
  warrantiesEndingSoon,
} from './repo'

let db: Db
beforeEach(async () => {
  db = await createTestDb()
})

describe('ubicaciones', () => {
  it('trae de serie «Toda la casa» y «Guardado», después de las habitaciones', async () => {
    await createLocation(db, 'home', 'Cocina')
    await createLocation(db, 'home', 'Salón')
    expect((await listLocations(db, 'home')).map((l) => l.name)).toEqual(['Cocina', 'Salón', 'Toda la casa', 'Guardado'])
  })

  it('reordena habitaciones', async () => {
    const a = await createLocation(db, 'home', 'Cocina')
    const b = await createLocation(db, 'home', 'Salón')
    await reorderLocations(db, [b, a])
    expect((await listLocations(db, 'home')).slice(0, 2).map((l) => l.name)).toEqual(['Salón', 'Cocina'])
  })

  it('al borrar una habitación, sus cosas se mueven y no se pierden', async () => {
    const cocina = await createLocation(db, 'home', 'Cocina')
    const salon = await createLocation(db, 'home', 'Salón')
    const horno = await createItem(db, 'home', { name: 'Horno', locationId: cocina })
    await deleteLocation(db, cocina, salon)
    expect((await getItem(db, horno))?.locationId).toBe(salon)
    expect((await listLocations(db, 'home')).map((l) => l.name)).not.toContain('Cocina')
  })

  it('borrar una habitación se deshace: con sus cosas movidas a otra o sin mover', async () => {
    const cocina = await createLocation(db, 'home', 'Cocina')
    const salon = await createLocation(db, 'home', 'Salón')
    const horno = await createItem(db, 'home', { name: 'Horno', locationId: cocina })
    const sofa = await createItem(db, 'home', { name: 'Sofá', locationId: salon })
    const moved = await deleteLocation(db, cocina, salon)
    await restoreLocation(db, cocina, moved, salon)
    expect((await getItem(db, horno))?.locationId).toBe(cocina)
    expect((await getItem(db, sofa))?.locationId).toBe(salon)

    expect(await deleteLocation(db, cocina, null)).toEqual([])
    expect((await listItems(db, { module: 'home', locationId: null })).map((i) => i.id)).toEqual([horno])
    await restoreLocation(db, cocina, [], null)
    expect(await listItems(db, { module: 'home', locationId: null })).toEqual([])
    expect((await listItems(db, { module: 'home', locationId: cocina })).map((i) => i.id)).toEqual([horno])
  })

  it('no permite borrar las ubicaciones especiales', async () => {
    const whole = (await listLocations(db, 'home')).find((l) => l.kind === 'whole_home')!
    await deleteLocation(db, whole.id, null)
    expect((await listLocations(db, 'home')).some((l) => l.id === whole.id)).toBe(true)
  })
})

describe('categorías', () => {
  it('trae las de serie de cada módulo', async () => {
    expect((await listCategories(db, 'home')).map((c) => c.name)).toContain('Electrodomésticos')
    expect((await listCategories(db, 'vehicles')).map((c) => c.name)).toContain('Equipamiento')
  })

  it('al borrar una categoría, sus cosas cuentan como sin categoría, y al deshacerlo la recuperan', async () => {
    const id = await createCategory(db, 'home', 'Jardín')
    const item = await createItem(db, 'home', { name: 'Cortacésped', categoryId: id })
    await deleteCategory(db, id)
    const without = async () => (await listItems(db, { module: 'home', categoryId: null })).map((i) => i.id)
    expect(await without()).toEqual([item])
    expect((await listCategories(db, 'home')).some((c) => c.id === id)).toBe(false)
    await restoreCategory(db, id)
    expect(await without()).toEqual([])
    expect((await getItem(db, item))?.categoryId).toBe(id)
  })
})

describe('cosas', () => {
  it('no exige nada, ni el nombre, y limpia los textos vacíos', async () => {
    expect((await getItem(db, await createItem(db, 'home', { name: '   ' })))?.name).toBe('')
    const id = await createItem(db, 'home', { name: ' Horno ', brand: '  ', model: 'HBA5570S0' })
    const item = await getItem(db, id)
    expect(item).toMatchObject({ name: 'Horno', brand: null, model: 'HBA5570S0', status: 'active', extra: [] })
  })

  it('guarda campos extra descartando los incompletos', async () => {
    const id = await createItem(db, 'home', {
      name: 'Campana',
      extra: [
        { label: 'Filtro', value: 'Carbón LZ45650' },
        { label: 'Vacío', value: ' ' },
      ],
    })
    expect((await getItem(db, id))?.extra).toEqual([{ label: 'Filtro', value: 'Carbón LZ45650' }])
  })

  it('las dadas de baja no salen en las listas pero sí en el buscador', async () => {
    const id = await createItem(db, 'home', { name: 'Tele vieja' })
    await setItemStatus(db, id, 'sold')
    expect(await listItems(db, { module: 'home' })).toHaveLength(0)
    expect(await listItems(db, { module: 'home', includeArchived: true })).toHaveLength(1)
    expect(await searchIn(db, homeModule, 'tele')).toHaveLength(1)
  })

  it('«Ya no están»: nada, varias (lo último primero) y sin las borradas ni las de otro módulo', async () => {
    await createItem(db, 'home', { name: 'Horno' })
    expect(await listGone(db, 'home')).toEqual([])
    const [tele, silla, vaso] = [await createItem(db, 'home', { name: 'Tele' }), await createItem(db, 'home', { name: 'Silla' }), await createItem(db, 'home', { name: 'Vaso' })]
    const moto = await createItem(db, 'vehicles', { name: 'Moto' }, 'vehicle')
    await setItemStatus(db, tele, 'sold')
    await setItemStatus(db, silla, 'gifted')
    await setItemStatus(db, vaso, 'discarded')
    await setItemStatus(db, moto, 'sold')
    await db.run("UPDATE inv_items SET updated_at = '2026-01-01T00:00:00.000Z' WHERE id = ?", [tele])
    await deleteItem(db, vaso)
    expect((await listGone(db, 'home')).map((i) => [i.name, i.status])).toEqual([['Silla', 'gifted'], ['Tele', 'sold']])
    expect((await listGone(db, 'vehicles')).map((i) => i.name)).toEqual(['Moto'])
    await setItemStatus(db, silla, 'active') // vuelve a su sitio
    expect((await listGone(db, 'home')).map((i) => i.name)).toEqual(['Tele'])
  })

  it('el borrado es lógico y se lleva los accesorios', async () => {
    const moto = await createItem(db, 'vehicles', { name: 'Moto' }, 'vehicle')
    const casco = await createItem(db, 'vehicles', { name: 'Casco', parentId: moto })
    await deleteItem(db, moto)
    expect(await getItem(db, casco)).toBeNull()
    const [{ n }] = await db.query<{ n: number }>('SELECT COUNT(*) AS n FROM inv_items')
    expect(n).toBe(2) // siguen en la tabla
  })

  it('filtra por habitación, categoría y garantía vigente', async () => {
    const cocina = await createLocation(db, 'home', 'Cocina')
    const [electro] = await listCategories(db, 'home')
    await createItem(db, 'home', { name: 'Horno', locationId: cocina, categoryId: electro.id, warrantyUntil: '2027-11-15' })
    await createItem(db, 'home', { name: 'Nevera', locationId: cocina, warrantyUntil: '2026-01-01' })
    await createItem(db, 'home', { name: 'Lámpara' })
    expect(await listItems(db, { module: 'home', locationId: cocina })).toHaveLength(2)
    expect(await listItems(db, { module: 'home', locationId: null })).toHaveLength(1)
    expect(await listItems(db, { module: 'home', categoryId: electro.id })).toHaveLength(1)
    expect((await listItems(db, { module: 'home', warrantyActiveOn: '2026-10-04' })).map((i) => i.name)).toEqual(['Horno'])
  })

  it('cuenta por habitación', async () => {
    const cocina = await createLocation(db, 'home', 'Cocina')
    await createItem(db, 'home', { name: 'Horno', locationId: cocina })
    await createItem(db, 'home', { name: 'Nevera', locationId: cocina })
    expect((await countItemsBy(db, 'home', 'location_id')).get(cocina)).toBe(2)
  })

  it('avisa de garantías que vencen pronto, no de las vencidas', async () => {
    await createItem(db, 'home', { name: 'Aspirador', warrantyUntil: '2026-11-14' })
    await createItem(db, 'home', { name: 'Tele', warrantyUntil: '2027-06-01' })
    await createItem(db, 'home', { name: 'Batidora', warrantyUntil: '2026-09-01' })
    expect((await warrantiesEndingSoon(db, 'home', '2026-10-04', 60)).map((i) => i.name)).toEqual(['Aspirador'])
  })

  it('actualizar sustituye los datos y recalcula la búsqueda', async () => {
    const id = await createItem(db, 'home', { name: 'Horno', brand: 'Bosch' })
    await updateItem(db, id, { name: 'Horno', brand: 'Siemens' })
    expect(await searchIn(db, homeModule, 'bosch')).toHaveLength(0)
    expect(await searchIn(db, homeModule, 'siemens')).toHaveLength(1)
  })
})

describe('buscador', () => {
  beforeEach(async () => {
    await createItem(db, 'home', {
      name: 'Climatizador salón',
      brand: 'Daikin',
      model: 'FTXM35R',
      serialNumber: 'E123_45%',
      store: 'Leroy Merlin',
      extra: [{ label: 'Filtro', value: 'KAF970A46' }],
    })
    await createItem(db, 'home', { name: 'Lavavajillas', brand: 'Bosch' })
  })

  it('ignora tildes y mayúsculas, y exige todos los términos', async () => {
    expect(await searchIn(db, homeModule, 'CLIMATIZADOR salon')).toHaveLength(1)
    expect(await searchIn(db, homeModule, 'climatizador bosch')).toHaveLength(0)
  })

  it('busca en modelo, nº de serie, tienda y campos extra', async () => {
    for (const q of ['ftxm35', 'e123_45%', 'leroy', 'kaf970']) {
      expect(await searchIn(db, homeModule, q), q).toHaveLength(1)
    }
  })

  it('encuentra por estancia y categoría combinadas con otros datos', async () => {
    const salon = await createLocation(db, 'home', 'Salón')
    const [, electronica] = await listCategories(db, 'home')
    await createItem(db, 'home', { name: 'TV', brand: 'LG', locationId: salon, categoryId: electronica.id })
    expect((await searchIn(db, homeModule, 'tv salon')).map((h) => h.title)).toEqual(['TV'])
    expect((await searchIn(db, homeModule, 'electrónica LG')).map((h) => h.title)).toEqual(['TV'])
    expect(await searchIn(db, homeModule, 'salon bosch')).toHaveLength(0)
  })

  it('trata % y _ como texto, no como comodines', async () => {
    expect(await searchIn(db, homeModule, '%')).toHaveLength(1)
    expect(await searchIn(db, homeModule, '_')).toHaveLength(1)
  })
})

describe('sugerencias de campos extra', () => {
  it('prioriza las etiquetas usadas en la misma categoría', async () => {
    const [electro, electronica] = await listCategories(db, 'home')
    await createItem(db, 'home', { name: 'TV', categoryId: electronica.id, extra: [{ label: 'Pulgadas', value: '55' }] })
    await createItem(db, 'home', { name: 'Horno', categoryId: electro.id, extra: [{ label: 'Capacidad', value: '71 L' }] })
    await createItem(db, 'home', { name: 'Nevera', categoryId: electro.id, extra: [{ label: 'Capacidad', value: '300 L' }] })
    expect(await extraLabelSuggestions(db, 'home', electronica.id)).toEqual(['Pulgadas', 'Capacidad'])
  })
})
