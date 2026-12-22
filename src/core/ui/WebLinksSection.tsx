import { useState } from 'react'
import type { Owner } from '../attachments'
import { useDbMutation, useDbQuery } from '../services'
import { addWebLink, listWebLinks, normalizeUrl, removeWebLink, restoreWebLink, titleFromUrl, updateWebLink, type WebLink } from '../webLinks'
import { Button, IconButton, ListGroup, SectionHeader } from './components'
import { FieldSheet } from './editSheets'
import { useSnackbar } from './Snackbar'
import { Icon } from './symbols/Icon'

export const webLinksKey = (owner: Owner) => ['web-links', owner.module, owner.type, owner.id]

export function useWebLinks(owner: Owner) {
  return useDbQuery(webLinksKey(owner), ({ db }) => listWebLinks(db, owner))
}

/** Hoja para añadir o cambiar un enlace web (la dirección y, si se quiere, un título). */
export function WebLinkSheet({ owner, open, onClose, editing }: { owner: Owner; open: boolean; onClose: () => void; editing?: WebLink | null }) {
  const snackbar = useSnackbar()
  const save = useDbMutation(async ({ db }, { id, ...v }: { id?: string; url: string; title: string }) => {
    if (id) await updateWebLink(db, id, v)
    else await addWebLink(db, owner, v)
  })
  const remove = useDbMutation(({ db }, id: string) => removeWebLink(db, id))
  const undo = useDbMutation(({ db }, id: string) => restoreWebLink(db, id))
  return (
    <FieldSheet
      open={open}
      onClose={onClose}
      title={editing ? 'Enlace' : 'Enlace web'}
      fields={[
        { key: 'url', label: 'Dirección', supporting: 'El manual en la web del fabricante, la página del pedido…' },
        { key: 'title', label: 'Título (opcional)' },
      ]}
      initial={{ url: editing?.url ?? '', title: editing?.title ?? '' }}
      validate={(v): Record<string, string> => (normalizeUrl(v.url) ? {} : { url: 'Escribe una dirección web, por ejemplo fabricante.es/manual' })}
      onSave={(v) => save.mutateAsync({ id: editing?.id, url: v.url, title: v.title })}
      onRemove={
        editing
          ? async () => {
              await remove.mutateAsync(editing.id)
              snackbar('Enlace quitado', { label: 'Deshacer', onClick: () => undo.mutate(editing.id) })
            }
          : undefined
      }
    />
  )
}

/**
 * Bloque «Enlaces» de una ficha: se abren en el navegador del móvil (la app no se conecta a
 * internet). Solo existe si tiene alguno; se añaden desde «Añadir dato».
 */
export function WebLinksSection({ owner, links }: { owner: Owner; links: WebLink[] }) {
  const [editing, setEditing] = useState<WebLink | null>(null)
  const [adding, setAdding] = useState(false)
  if (!links.length) return null
  return (
    <section aria-labelledby={`links-${owner.id}`} className="block">
      <SectionHeader
        id={`links-${owner.id}`}
        action={
          <Button variant="text" icon="add" onClick={() => setAdding(true)}>
            Añadir
          </Button>
        }
      >
        Enlaces
      </SectionHeader>
      <ListGroup label="Enlaces">
        {links.map((l) => (
          <li key={l.id}>
            <div className="list-item list-item--interactive web-link">
              <a href={l.url} target="_blank" rel="noreferrer noopener" className="web-link__open">
                <span className="list-item__lead tone--secondary" aria-hidden>
                  <Icon name="link" size="l" />
                </span>
                <span className="list-item__text">
                  <span className="list-item__headline">{l.title}</span>
                  <span className="list-item__supporting">{titleFromUrl(l.url)}</span>
                </span>
                <Icon name="open_in_new" size="m" className="list-item__chevron" />
              </a>
              <IconButton icon="more_horiz" label={`Opciones de ${l.title}`} onClick={() => setEditing(l)} />
            </div>
          </li>
        ))}
      </ListGroup>
      <WebLinkSheet owner={owner} open={adding || !!editing} editing={editing} onClose={() => (setAdding(false), setEditing(null))} />
    </section>
  )
}
