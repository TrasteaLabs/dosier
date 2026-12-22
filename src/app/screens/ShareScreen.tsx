import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { formatBytes } from '../../core/attachments'
import { SEARCH_SHOWN } from '../../core/search'
import { useDbMutation } from '../../core/services'
import type { SearchHit } from '../../core/modules/types'
import { attachShared, clearPendingShare, failedText, getPendingShare, hasPendingShare, markShare } from '../../core/share'
import { titleFromUrl } from '../../core/webLinks'
import { useAdd } from '../../core/ui/AddSheet'
import { Button, EmptyState, ListGroup, ListItem, SectionHeader } from '../../core/ui/components'
import { Icon } from '../../core/ui/symbols/Icon'
import { useSnackbar } from '../../core/ui/Snackbar'
import { useSearch } from '../../core/ui/useSearch'
import { PaperThumb } from '../../core/ui/PaperThumb'
import { useScene } from '../../core/ui/scene'
import { Page, TopAppBar } from '../../core/ui/TopAppBar'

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
  const navigate = useNavigate()
  const snackbar = useSnackbar()
  const add = useAdd()
  const [shared] = useState(getPendingShare)
  const [query, setQuery] = useState('')
  const { terms, groups, loading } = useSearch(query)
  const count = shared.files.length + (shared.url ? 1 : 0)
  const missing = failedText(shared)

  const search = useRef<HTMLInputElement>(null)
  const toExisting = () => {
    // Cuando la hoja ya se ha ido: hasta entonces, lo de detrás no puede recibir el foco.
    const focus = (left: number) => {
      const el = search.current
      if (el && !el.closest('[inert]')) {
        el.focus()
        el.closest('section')?.scrollIntoView?.({ block: 'start' })
      } else if (left > 0) requestAnimationFrame(() => focus(left - 1))
    }
    focus(60)
  }
  const openAdd = () => add({ shared, replace: true, onSaved: () => clearPendingShare(shared), onExisting: toExisting })
  useEffect(() => {
    if (hasPendingShare()) openAdd()
    // Con la hoja «Añadir» encima, el aviso de la pantalla no se ve.
    if (missing && count) snackbar(missing)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al llegar
  }, [])

  useEffect(() => {
    markShare(shared, true)
    return () => markShare(shared, false)
  }, [shared])

  const hits = groups.flatMap((g) => g.hits).filter((h) => h.owner).slice(0, SEARCH_SHOWN)

  const attach = useDbMutation(
    ({ db, files }, hit: SearchHit) => attachShared(db, files, hit.owner!, shared, hit.kinds?.length === 1 ? hit.kinds[0].value : null),
    null,
  )

  // Copiar un archivo grande tarda un momento: un segundo toque no lo guarda dos veces.
  const adding = useRef(false)
  async function addTo(hit: SearchHit) {
    if (adding.current) return
    adding.current = true
    try {
      await attach.mutateAsync(hit)
      snackbar(`Añadido a «${hit.title}»`)
      navigate(hit.to, { replace: true })
      clearPendingShare(shared)
    } catch {
      adding.current = false
      snackbar('No se pudo guardar')
    }
  }

  if (!count) {
    return (
      <>
        <TopAppBar title="Compartir" back="/" />
        <Page>
          {missing ? (
            <EmptyState icon="warning" title={missing}>
              La otra app no lo dejó leer. Vuelve a compartirlo o guárdalo antes en el móvil y elígelo desde «Añadir».
            </EmptyState>
          ) : shared.onlyText ? (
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
        {missing && (
          <div className="notice notice--warning" role="status">
            <Icon name="warning" size="l" />
            <p>{missing}. Vuelve a compartir los que faltan desde la otra app.</p>
          </div>
        )}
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

        <section className="share-existing">
          <SectionHeader>O añádelo a algo que ya tienes</SectionHeader>
          <div className="search-bar">
            <Icon name="search" size="l" />
            <label htmlFor="share-search" className="sr-only">
              Buscar la cosa, el vehículo o el documento
            </label>
            <input ref={search} id="share-search" type="search" placeholder="Busca la cosa, el vehículo o el documento…" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          {hits.length > 0 && (
            <ListGroup label="Resultados">
              {hits.map((h) => (
                <ListItem key={h.key} leading={<PaperThumb file={h.thumb} icon={h.icon} />} headline={h.title} supporting={h.where ?? h.subtitle} muted={h.archived} onClick={() => addTo(h)} />
              ))}
            </ListGroup>
          )}
          {terms.length > 0 && !loading && hits.length === 0 && <p className="section-note">No hay nada con ese nombre: guárdalo como nuevo.</p>}
        </section>
      </Page>
    </>
  )
}
