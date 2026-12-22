import { listCovers } from '../../../core/attachments'
import { displayName } from '../../../core/format'
import { useDbQuery } from '../../../core/services'
import { EmptyState, ListGroup, ListItem, SkeletonRows } from '../../../core/ui/components'
import { EntryThumb } from '../../../core/ui/entries'
import { iconFor } from '../../../core/ui/icons'
import { Page, TopAppBar } from '../../../core/ui/TopAppBar'
import { inventoryConfig } from '../config'
import { listCategories, listGone, statusLabel } from '../repo'

const useGone = (module: string) => useDbQuery(['gone', module], ({ db }) => listGone(db, module))

/** «Ya no están», al final de la lista de un módulo. Sin nada vendido, regalado ni desechado, no sale. */
export function GoneLink({ module, to }: { module: string; to: string }) {
  const { data } = useGone(module)
  if (!data?.length) return null
  return (
    <div className="gone-link">
      <ListGroup label="Ya no están">
        <ListItem to={to} leading="archive" leadingTone="neutral" headline="Ya no están" supporting="Vendido, regalado o desechado" trailing={data.length} chevron />
      </ListGroup>
    </div>
  )
}

/** Lo vendido, regalado o desechado de un módulo. Cada cosa conserva su ficha y sus papeles. */
export function GoneScreen({ module }: { module: string }) {
  const { homePath } = inventoryConfig(module)
  const { data: items } = useGone(module)
  const { data: more } = useDbQuery(['gone-looks', module], async ({ db }) => ({
    categories: await listCategories(db, module),
    covers: new Map([...(await listCovers(db, 'inventory', 'item')), ...(await listCovers(db, 'vehicles', 'vehicle'))]),
  }))

  return (
    <>
      <TopAppBar title="Ya no están" back={homePath} />
      <Page>
        {!items ? (
          <SkeletonRows />
        ) : !items.length ? (
          <EmptyState icon="archive" title="Aquí no hay nada">
            Lo que vendas, regales o deseches pasa aquí al cambiarle el estado en su ficha, con sus papeles.
          </EmptyState>
        ) : (
          <ListGroup label="Ya no están">
            {items.map((i) => {
              const category = more?.categories.find((c) => c.id === i.categoryId)
              const vehicle = i.kind === 'vehicle'
              return (
                <ListItem
                  key={i.id}
                  to={vehicle ? `${homePath}/${i.id}` : `/cosa/${i.id}`}
                  leading={<EntryThumb cover={more?.covers.get(i.id)} icon={vehicle ? 'directions_car' : iconFor(category?.icon, 'package_2')} />}
                  headline={displayName(i.name, i.createdAt, module === 'vehicles' ? 'm' : undefined)}
                  supporting={[i.brand, i.model].filter(Boolean).join(' ') || category?.name}
                  trailing={statusLabel(i.status)}
                />
              )
            })}
          </ListGroup>
        )}
      </Page>
    </>
  )
}
