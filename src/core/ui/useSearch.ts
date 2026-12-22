import { useDeferredValue, useMemo } from 'react'
import type { AppModule } from '../modules/types'
import { findEntries, loadSearchIndex, type FoundHit } from '../search'
import { useDbQuery, useServices } from '../services'
import { searchTerms } from '../util'

export interface SearchGroup {
  id: string
  name: string
  hits: FoundHit[]
}

const all = () => true

/**
 * Lo que encaja con lo escrito, por módulos. Los datos se leen una vez (y otra si algo cambia); después se filtra al
 * escribir sin volver a la base de datos, así que la lista no parpadea y al volver de una ficha ya está puesta.
 */
export function useSearch(query: string, only: (m: AppModule) => boolean = all, enabled = true) {
  const { modules } = useServices()
  const deferred = useDeferredValue(query)
  const terms = useMemo(() => searchTerms(deferred), [deferred])
  const { data: index } = useDbQuery(['search-index'], ({ db }) => loadSearchIndex(modules, db), enabled)
  const groups = useMemo(
    () => (index ?? []).map((g): SearchGroup => ({ id: g.id, name: g.name, hits: findEntries(g.entries, terms) })).filter((g) => g.hits.length),
    [index, terms],
  )
  const ids = new Set(modules.filter(only).map((m) => m.id))
  return { query: deferred, terms, groups: groups.filter((g) => ids.has(g.id)), loading: !index }
}
