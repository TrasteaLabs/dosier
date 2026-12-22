import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { SEARCH_SHOWN } from '../../core/search'
import { EmptyState, IconButton, ListGroup, ListItem, SectionHeader, Tag } from '../../core/ui/components'
import { PaperThumb } from '../../core/ui/PaperThumb'
import { useScene } from '../../core/ui/scene'
import { Page } from '../../core/ui/TopAppBar'
import { useSearch } from '../../core/ui/useSearch'
import './home.css'

export function SearchScreen() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const inUrl = params.get('q') ?? ''
  const [query, setQuery] = useState(inUrl)
  const { query: searched, terms, groups, loading } = useSearch(query)
  const input = useRef<HTMLInputElement>(null)
  useScene({ work: true })

  useEffect(() => {
    // Al volver de una ficha se viene a la lista, no a escribir: el teclado la taparía.
    if (!input.current?.value) input.current?.focus()
    document.title = 'Buscar · Dosier'
  }, [])

  // La búsqueda queda en la dirección: al volver de una ficha se conserva. Solo si cambia: cada dirección nueva
  // perdería el sitio de la lista.
  useEffect(() => {
    if (query !== inUrl) setParams(query ? { q: query } : {}, { replace: true })
  }, [query, inUrl, setParams])

  const total = groups.reduce((n, g) => n + g.hits.length, 0)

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
          {query && (
            <IconButton
              icon="close"
              label="Borrar búsqueda"
              onClick={() => {
                setQuery('')
                input.current?.focus()
              }}
            />
          )}
        </div>
      </header>
      <Page>
        <p className="sr-only" role="status">
          {terms.length > 0 && !loading && (total === 0 ? 'Sin resultados' : total === 1 ? '1 resultado' : `${total} resultados`)}
        </p>
        {terms.length === 0 ? (
          <EmptyState icon="search" title="Busca en todo">
            Cosas, vehículos y papeles, por su nombre o por lo que tengan apuntado: marca, matrícula, nº de póliza, taller, tienda, de quién es o las notas.
          </EmptyState>
        ) : loading ? (
          <div className="skeleton" role="status" aria-busy="true">
            <span className="skeleton__row" aria-hidden />
            <span className="skeleton__row" aria-hidden />
            <span className="sr-only">Buscando</span>
          </div>
        ) : total === 0 ? (
          <EmptyState icon="search_off" title="Sin resultados">
            No encuentro nada con «{searched}». Prueba con menos palabras o con otra forma de decirlo.
          </EmptyState>
        ) : (
          groups.map(({ id, name, hits }) => (
            <section key={id} aria-label={name} className="search-group">
              <SectionHeader>{name}</SectionHeader>
              <ListGroup>
                {hits.slice(0, SEARCH_SHOWN).map((h) => (
                  <ListItem
                    key={h.key}
                    to={h.to}
                    leading={<PaperThumb file={h.thumb} icon={h.icon} />}
                    headline={h.title}
                    supporting={
                      h.where ? (
                        <>
                          {h.subtitle && <span className="search-hit__line">{h.subtitle}</span>}
                          <span className="search-hit__line">{h.where}</span>
                        </>
                      ) : (
                        h.subtitle
                      )
                    }
                    muted={h.archived}
                    trailing={h.archived ? <Tag>De baja</Tag> : undefined}
                  />
                ))}
              </ListGroup>
              {hits.length > SEARCH_SHOWN && (
                <p className="section-note">
                  Hay {hits.length} y se ven los {SEARCH_SHOWN} primeros. Añade otra palabra para acercarte.
                </p>
              )}
            </section>
          ))
        )}
      </Page>
    </>
  )
}
