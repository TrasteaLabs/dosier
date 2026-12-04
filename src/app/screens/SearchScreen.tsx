import { useDeferredValue, useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useDbQuery, useServices } from '../../core/services'
import { EmptyState, IconButton, ListGroup, ListItem, SectionHeader, Tag } from '../../core/ui/components'
import { Page } from '../../core/ui/TopAppBar'
import { searchTerms } from '../../core/util'
import { useScene } from '../../core/ui/scene'
import './home.css'

export function SearchScreen() {
  const { modules } = useServices()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState(params.get('q') ?? '')
  const deferred = useDeferredValue(query)
  const terms = searchTerms(deferred)
  const input = useRef<HTMLInputElement>(null)
  useScene({ work: true })

  useEffect(() => {
    input.current?.focus()
    document.title = 'Buscar · Dosier'
  }, [])

  // La búsqueda queda en la URL: al volver de una ficha se conserva.
  useEffect(() => {
    setParams(query ? { q: query } : {}, { replace: true })
  }, [query, setParams])

  const { data: groups = [], isFetching } = useDbQuery(
    ['search', terms.join(' ')],
    async ({ db }) => {
      const results = await Promise.all(
        modules.filter((m) => m.search).map(async (m) => ({ module: m, hits: await m.search!(db, terms) })),
      )
      return results.filter((r) => r.hits.length)
    },
    terms.length > 0,
  )

  return (
    <>
      <header className="search-header glass--bar">
        <div className="search-bar search-bar--active">
          <IconButton icon="arrow_back" label="Volver" onClick={() => navigate(-1)} />
          <label htmlFor="search-input" className="sr-only">
            Buscar
          </label>
          <input
            id="search-input"
            ref={input}
            type="search"
            enterKeyHint="search"
            placeholder="Cosas, papeles, nº de póliza…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && <IconButton icon="close" label="Borrar búsqueda" onClick={() => setQuery('')} />}
        </div>
      </header>
      <Page>
        {terms.length === 0 ? (
          <EmptyState icon="search" title="Busca en todo">
            Cosas por nombre, marca, modelo o nº de serie, y papeles por título, tipo o persona («seguro coche»). También en las notas y en cualquier dato que hayas apuntado.
          </EmptyState>
        ) : groups.length === 0 && isFetching ? (
          <div className="skeleton" role="status" aria-busy="true">
            <span className="skeleton__row" aria-hidden />
            <span className="skeleton__row" aria-hidden />
            <span className="sr-only">Buscando</span>
          </div>
        ) : groups.length === 0 ? (
          <EmptyState icon="search_off" title="Sin resultados">
            No encuentro nada con «{deferred}». Prueba con menos palabras o con otra forma de decirlo.
          </EmptyState>
        ) : (
          <div aria-live="polite">
            {groups.map(({ module, hits }) => (
              <section key={module.id} aria-label={module.name} className="search-group">
                <SectionHeader>{module.name}</SectionHeader>
                <ListGroup>
                  {hits.map((h) => (
                    <ListItem
                      key={h.key}
                      to={h.to}
                      leading={h.icon}
                      headline={h.title}
                      supporting={h.subtitle}
                      muted={h.archived}
                      trailing={h.archived ? <Tag>De baja</Tag> : undefined}
                    />
                  ))}
                </ListGroup>
              </section>
            ))}
          </div>
        )}
      </Page>
    </>
  )
}
