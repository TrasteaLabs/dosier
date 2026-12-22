import { useDeferredValue, useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { addFiles, formatBytes } from '../../core/attachments'
import { useDbMutation, useDbQuery, useServices } from '../../core/services'
import type { SearchHit } from '../../core/modules/types'
import { clearPendingShare, getPendingShare, guessKind, hasPendingShare, sharedTextWithoutLink } from '../../core/share'
import { addWebLink, titleFromUrl } from '../../core/webLinks'
import { useAdd } from '../../core/ui/AddSheet'
import { Button, EmptyState, ListGroup, ListItem, SectionHeader } from '../../core/ui/components'
import { Icon } from '../../core/ui/symbols/Icon'
import { useSnackbar } from '../../core/ui/Snackbar'
import { useScene } from '../../core/ui/scene'
import { Page, TopAppBar } from '../../core/ui/TopAppBar'
import { searchTerms } from '../../core/util'

/**
 * Lo que llega desde «Compartir» de otra app (un pantallazo, un PDF, un enlace) entra por la
 * misma hoja «Añadir»: qué es, y guardado. Si es de algo que ya está, se busca y se le añade.
 */
export function ShareScreen() {
  // Cada envío es una navegación nueva: la pantalla se vuelve a montar aunque ya estuviera abierta.
  return <ShareContent key={useLocation().key} />
}

function ShareContent() {
  useScene({ work: true })
  const { modules } = useServices()
  const navigate = useNavigate()
  const snackbar = useSnackbar()
  const add = useAdd()
  const [shared] = useState(getPendingShare)
  const [query, setQuery] = useState('')
  const terms = searchTerms(useDeferredValue(query))
  const count = shared.files.length + (shared.url ? 1 : 0)

  const openAdd = () => add({ shared, replace: true, onSaved: () => clearPendingShare() })
  useEffect(() => {
    if (hasPendingShare()) openAdd()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al llegar
  }, [])

  const { data: hits = [] } = useDbQuery(
    ['share-search', terms.join(' ')],
    async ({ db }) => (await Promise.all(modules.filter((m) => m.search).map((m) => m.search!(db, terms)))).flat().filter((h) => h.owner),
    terms.length > 0,
  )

  const attach = useDbMutation(async ({ db, files }, hit: SearchHit) => {
    const only = hit.kinds?.length === 1 ? hit.kinds[0].value : null
    await addFiles(
      db,
      files,
      hit.owner!,
      shared.files.map((f) => ({ fileName: f.name, mimeType: f.mimeType, source: { kind: 'path', path: f.path } })),
      { kind: (f) => only ?? guessKind(f.fileName, f.mimeType) },
    )
    if (shared.url) await addWebLink(db, hit.owner!, { url: shared.url, title: shared.title ?? undefined })
  }, null)

  async function addTo(hit: SearchHit) {
    try {
      await attach.mutateAsync(hit)
      clearPendingShare()
      snackbar(`Añadido a «${hit.title}»`)
      navigate(hit.to, { replace: true })
    } catch {
      snackbar('No se pudo guardar')
    }
  }

  if (!count) {
    return (
      <>
        <TopAppBar title="Compartir" back="/" />
        <Page>
          {sharedTextWithoutLink() ? (
            <EmptyState icon="link_off" title="Ese texto no trae un enlace">
              Dosier guarda fotos, archivos y enlaces. Para guardar un texto, pégalo en las notas de lo que quieras.
            </EmptyState>
          ) : (
            <EmptyState icon="inbox" title="No hay nada pendiente">
              Desde otra app (Gmail, Archivos, Galería…), pulsa «Compartir» y elige Dosier.
            </EmptyState>
          )}
        </Page>
      </>
    )
  }

  return (
    <>
      <TopAppBar title={count === 1 ? 'Guardar lo recibido' : `Guardar ${count} cosas recibidas`} back="/" />
      <Page>
        <ListGroup label="Recibido">
          {shared.files.map((f) => (
            <ListItem key={f.path} leading={f.mimeType.startsWith('image/') ? 'image' : 'description'} headline={f.name} supporting={formatBytes(f.size)} />
          ))}
          {shared.url && <ListItem leading="link" headline={shared.title ?? titleFromUrl(shared.url)} supporting={shared.url} />}
        </ListGroup>
        <div className="screen-actions">
          <Button variant="filled" icon="add" onClick={openAdd}>
            Guardar como nuevo
          </Button>
        </div>

        <SectionHeader>O añádelo a algo que ya tienes</SectionHeader>
        <div className="search-bar">
          <Icon name="search" size="l" />
          <label htmlFor="share-search" className="sr-only">
            Buscar la cosa, el vehículo o el documento
          </label>
          <input id="share-search" type="search" placeholder="Busca la cosa, el vehículo o el documento…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        {hits.length > 0 && (
          <ListGroup label="Resultados">
            {hits.map((h) => (
              <ListItem key={h.key} leading={h.icon} headline={h.title} supporting={h.subtitle} muted={h.archived} onClick={() => addTo(h)} />
            ))}
          </ListGroup>
        )}
        {terms.length > 0 && hits.length === 0 && <p className="section-note">No hay nada con ese nombre: guárdalo como nuevo.</p>}
      </Page>
    </>
  )
}
