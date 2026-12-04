import { useDeferredValue, useState } from 'react'
import type { Owner } from '../attachments'
import type { Db } from '../db/types'
import { refKey } from '../links'
import type { AppModule, LinkTarget, RefCard } from '../modules/types'
import { useDbQuery, useServices } from '../services'
import { searchTerms } from '../util'
import { ListGroup, ListItem, SectionHeader } from './components'
import { Dialog } from './Dialog'
import { Icon } from './symbols/Icon'

/** Describe una ficha de cualquier módulo (null si el módulo no la conoce o ya no existe). */
export async function describeRef(modules: AppModule[], db: Db, ref: Owner): Promise<RefCard | null> {
  const m = modules.find((x) => x.id === ref.module)
  return m?.describe ? m.describe(db, ref) : null
}

/** Fichas a las que apuntan unos enlaces, en el mismo orden. Las que ya no existen se omiten. */
export function useRefCards(refs: Owner[]) {
  const { modules } = useServices()
  return useDbQuery(['ref-cards', ...refs.map(refKey)], async ({ db }) => {
    const cards = await Promise.all(refs.map(async (ref) => ({ ref, card: await describeRef(modules, db, ref) })))
    return cards.filter((c): c is { ref: Owner; card: RefCard } => c.card !== null)
  })
}

/**
 * Diálogo para elegir la ficha a la que enlazar algo: propone las principales (vehículos,
 * Mi casa) y deja buscar el resto (las cosas del inventario).
 */
export function LinkPicker({
  open,
  onClose,
  onPick,
  exclude = [],
  excludeModule,
}: {
  open: boolean
  onClose: () => void
  onPick: (target: LinkTarget) => void
  /** Fichas ya enlazadas, que no se vuelven a ofrecer. */
  exclude?: Owner[]
  /** Módulo que enlaza (no se enlaza consigo mismo). */
  excludeModule?: string
}) {
  const { modules } = useServices()
  const [query, setQuery] = useState('')
  const terms = searchTerms(useDeferredValue(query))
  const others = modules.filter((m) => m.id !== excludeModule)
  const taken = new Set(exclude.map(refKey))

  const { data: main = [] } = useDbQuery(
    ['link-targets', excludeModule],
    async ({ db }) => (await Promise.all(others.map((m) => (m.linkTargets ? m.linkTargets(db) : [])))).flat(),
    open,
  )
  const { data: hits = [] } = useDbQuery(
    ['link-search', excludeModule, terms.join(' ')],
    async ({ db }) => {
      const all = (await Promise.all(others.filter((m) => m.search).map((m) => m.search!(db, terms)))).flat()
      return all.flatMap((h): LinkTarget[] => (h.owner ? [{ ref: h.owner, title: h.title, subtitle: h.subtitle, icon: h.icon, to: h.to }] : []))
    },
    open && terms.length > 0,
  )

  const list = (terms.length ? hits : main).filter((t) => !taken.has(refKey(t.ref)))

  function close() {
    setQuery('')
    onClose()
  }

  return (
    <Dialog open={open} onClose={close} title="Enlazar con…" sheet>
      <div className="search-bar search-bar--in-sheet">
        <Icon name="search" size="l" />
        <label htmlFor="link-search" className="sr-only">
          Buscar la ficha
        </label>
        <input id="link-search" type="search" placeholder="Busca una cosa o un vehículo…" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      {!terms.length && <SectionHeader>Sugerencias</SectionHeader>}
      {list.length > 0 ? (
        <ListGroup label="Fichas">
          {list.map((t) => (
            <ListItem
              key={refKey(t.ref)}
              leading={t.icon}
              headline={t.title}
              supporting={t.subtitle}
              onClick={() => {
                setQuery('')
                onPick(t)
              }}
            />
          ))}
        </ListGroup>
      ) : (
        <p className="section-note">{terms.length ? 'No encuentro nada con ese nombre.' : 'Escribe para buscar una cosa del inventario.'}</p>
      )}
    </Dialog>
  )
}
