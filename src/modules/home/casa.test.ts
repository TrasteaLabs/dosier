import { describe, expect, it } from 'vitest'
import type { Category, Item, Location } from '../inventory/repo'
import { casaSections, DEFAULT_CASA_PREFS, loadCasaPrefs, saveCasaPrefs } from './casa'

const item = (id: string, name: string, extra: Partial<Item> = {}): Item =>
  ({ id, name, locationId: null, categoryId: null, createdAt: `2026-01-0${id.length}T10:00:00.000Z`, ...extra }) as Item
const room = (id: string, name: string): Location => ({ id, module: 'home', name, kind: 'room', icon: 'door_front', position: 0 })
const cat = (id: string, name: string): Category => ({ id, module: 'home', name, icon: 'sell', builtin: false, position: 0 })

describe('Casa: secciones', () => {
  const rooms = [room('salon', 'Salón'), room('cocina', 'Cocina'), room('bano', 'Baño')]
  const items = [
    item('a', 'tostadora', { locationId: 'cocina', categoryId: 'elec' }),
    item('bb', 'Altavoz', { locationId: 'salon' }),
    item('ccc', '', { locationId: 'salon' }),
    item('d', 'Batidora', { locationId: 'cocina' }),
    item('e', 'Zapatero', { locationId: 'borrada' }),
  ]

  it('por habitación: en el orden de Ajustes, sin las vacías y con lo demás al final', () => {
    const s = casaSections(items, 'rooms', rooms, [])
    expect(s.map((x) => x.title)).toEqual(['Salón', 'Cocina', 'Sin habitación'])
    expect(s[0].items.map((i) => i.id)).toEqual(['bb', 'ccc'])
    expect(s[1].items.map((i) => i.name)).toEqual(['Batidora', 'tostadora'])
    expect(s[1].preset).toEqual({ locationId: 'cocina' })
    expect(s[2].items.map((i) => i.id)).toEqual(['e'])
  })

  it('por categoría y alfabética', () => {
    expect(casaSections(items, 'categories', [], [cat('elec', 'Electrodomésticos')]).map((x) => [x.title, x.items.length])).toEqual([
      ['Electrodomésticos', 1],
      ['Sin categoría', 4],
    ])
    const az = casaSections(items, 'az', [], [])
    expect(az).toHaveLength(1)
    expect(az[0].items.map((i) => i.id)).toEqual(['bb', 'd', 'a', 'e', 'ccc'])
    expect(casaSections([], 'az', [], [])).toEqual([])
  })

  it('recuerda la vista y no se rompe con valores raros', () => {
    const store = new Map<string, string>()
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) }
    expect(loadCasaPrefs(storage)).toEqual(DEFAULT_CASA_PREFS)
    saveCasaPrefs({ view: 'az', layout: 'list', person: 'p1' }, storage)
    expect(loadCasaPrefs(storage)).toEqual({ view: 'az', layout: 'list', person: 'p1' })
    store.set('dosier.casa', '{"view":"otra","layout":3}')
    expect(loadCasaPrefs(storage)).toEqual(DEFAULT_CASA_PREFS)
    store.set('dosier.casa', 'no es json')
    expect(loadCasaPrefs(storage)).toEqual(DEFAULT_CASA_PREFS)
  })
})
