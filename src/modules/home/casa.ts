import type { Category, Item, Location } from '../inventory/repo'

/** Cómo se ordenan las cosas en Casa (encargo 002). Se recuerda la elegida. */
export type CasaView = 'rooms' | 'categories' | 'az'
export type CasaLayout = 'grid' | 'list'

export interface CasaPrefs {
  view: CasaView
  layout: CasaLayout
  /** Filtro por persona (id) o null para todas. */
  person: string | null
}

export const DEFAULT_CASA_PREFS: CasaPrefs = { view: 'rooms', layout: 'grid', person: null }
const KEY = 'dosier.casa'

export function loadCasaPrefs(storage: Pick<Storage, 'getItem'> = localStorage): CasaPrefs {
  try {
    const raw = JSON.parse(storage.getItem(KEY) ?? '{}') as Partial<CasaPrefs>
    return {
      view: raw.view === 'categories' || raw.view === 'az' ? raw.view : 'rooms',
      layout: raw.layout === 'list' ? 'list' : 'grid',
      person: typeof raw.person === 'string' ? raw.person : null,
    }
  } catch {
    return DEFAULT_CASA_PREFS
  }
}

export function saveCasaPrefs(prefs: CasaPrefs, storage: Pick<Storage, 'setItem'> = localStorage) {
  try {
    storage.setItem(KEY, JSON.stringify(prefs))
  } catch {
    // Sin almacenamiento (modo privado): se pierde la preferencia, nada más.
  }
}

export interface CasaSection {
  key: string
  /** null en la vista alfabética: una sola lista sin cabecera. */
  title: string | null
  icon?: string | null
  /** La habitación o categoría de la sección, para añadir directamente en ella. */
  preset?: Record<string, string>
  /** Su pantalla, con todo lo que hay en ella. */
  to?: string
  items: Item[]
}

const collator = new Intl.Collator('es', { sensitivity: 'base', numeric: true })

/** Por nombre; las que aún no tienen nombre, al final y de la más nueva a la más vieja. */
export function sortByName(items: Item[]): Item[] {
  return [...items].sort((a, b) => {
    const an = a.name.trim()
    const bn = b.name.trim()
    if (!an || !bn) return an ? -1 : bn ? 1 : b.createdAt.localeCompare(a.createdAt)
    return collator.compare(an, bn)
  })
}

/**
 * Las secciones de Casa según la vista: por habitación (en el orden de Ajustes), por categoría
 * o una sola lista alfabética. Solo salen las secciones con algo; lo que no tiene habitación o
 * categoría va al final.
 */
export function casaSections(items: Item[], view: CasaView, locations: Location[], categories: Category[]): CasaSection[] {
  if (view === 'az') return items.length ? [{ key: 'az', title: null, items: sortByName(items) }] : []
  const groups: { id: string; name: string; icon: string | null }[] = view === 'rooms' ? locations : categories
  const field = view === 'rooms' ? 'locationId' : 'categoryId'
  const path = (id: string) => `/hogar/${view === 'rooms' ? 'estancia' : 'categoria'}/${id}`
  const sections: CasaSection[] = []
  for (const g of groups) {
    const mine = items.filter((i) => i[field] === g.id)
    if (mine.length) sections.push({ key: g.id, title: g.name, icon: g.icon, preset: { [field]: g.id }, to: path(g.id), items: sortByName(mine) })
  }
  const known = new Set(groups.map((g) => g.id))
  const rest = items.filter((i) => !i[field] || !known.has(i[field]!))
  if (rest.length) sections.push({ key: 'none', title: view === 'rooms' ? 'Sin habitación' : 'Sin categoría', to: path('ninguna'), items: sortByName(rest) })
  return sections
}
