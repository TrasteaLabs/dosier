import { Link, useNavigate, useParams } from 'react-router'
import { listCovers } from '../../core/attachments'
import { displayName } from '../../core/format'
import { useDbQuery } from '../../core/services'
import { useAdd } from '../../core/ui/AddSheet'
import { Button, EmptyState, Fab, IconButton, Skeleton } from '../../core/ui/components'
import { ThingCard } from '../../core/ui/entries'
import { iconFor } from '../../core/ui/icons'
import { Icon } from '../../core/ui/symbols/Icon'
import { Page, TopAppBar } from '../../core/ui/TopAppBar'
import { getCategory, getLocation, listCategories, listItems } from '../inventory/repo'
import { sortByName } from './casa'
import { loadPlan } from './plan/repo'
import { isPlaced } from './plan/types'
import { roomLine, roomSpoken } from './plan/view'

/** Cosas de una habitación o de una categoría de casa. `ninguna` = sin habitación / sin categoría. */
export function PlaceScreen({ by }: { by: 'location' | 'category' }) {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const add = useAdd()
  const none = id === 'ninguna'

  const { data, isLoading } = useDbQuery(['home-place', by, id], async ({ db }) => {
    const categories = await listCategories(db, 'home')
    const covers = await listCovers(db, 'inventory', 'item')
    if (by === 'location') {
      const place = none ? { name: 'Sin habitación' } : await getLocation(db, id)
      // Sus tramos en el plano; si sale en varias plantas, los de la primera.
      const plan = await loadPlan(db)
      const mine = none ? [] : plan.shapes.filter((s) => s.locationId === id)
      const shapes = mine.filter((s) => s.floorId === mine[0].floorId)
      const seen = new Set(plan.shapes.filter(isPlaced).map((s) => s.id))
      const drawn = new Set(plan.things.flatMap((t) => (t.itemId && t.shapeId && seen.has(t.shapeId) ? [t.itemId] : [])))
      return { title: place?.name, categories, covers, shapes, drawn, items: await listItems(db, { module: 'home', locationId: none ? null : id }) }
    }
    const cat = none ? { name: 'Sin categoría' } : await getCategory(db, id)
    return { title: cat?.name, categories, covers, items: await listItems(db, { module: 'home', categoryId: none ? null : id }) }
  })

  if (isLoading) return <Skeleton />
  const title = data?.title ?? 'No encontrada'
  // Solo se cuenta lo que falta si la habitación está dibujada: si no, no hay dónde ponerlo.
  const drawn = data?.shapes?.some(isPlaced) ? data.drawn : undefined
  const missing = drawn ? data!.items.filter((i) => !drawn.has(i.id)).length : 0
  const preset: Record<string, string> | undefined = none ? undefined : { [by === 'location' ? 'locationId' : 'categoryId']: id }

  return (
    <>
      <TopAppBar
        title={title}
        back
        actions={by === 'location' && !none ? <IconButton icon="tune" label="Editar habitaciones" onClick={() => navigate('/ajustes/estancias')} /> : undefined}
      />
      <Page withFab>
        {!!data?.shapes?.length && (
          <Link to={`/hogar/plano?estancia=${id}`} className="dwelling-link">
            <Icon name="square_foot" size="m" />
            <span className="dwelling-link__text">
              <strong>Ver en el plano</strong>
              <span aria-hidden>{roomLine(data.shapes)}</span>
              <span className="sr-only">{roomSpoken(data.shapes)}</span>
            </span>
            <Icon name="chevron_right" size="s" />
          </Link>
        )}
        {missing > 0 && (
          <Link to={`/hogar/plano?estancia=${id}&dato=anadir`} className="dwelling-link">
            <Icon name="location_on" size="m" />
            <span className="dwelling-link__text">
              <strong>Poner sus cosas en el plano</strong>
              <span>{missing === data!.items.length ? 'Aún no hay ninguna puesta' : `${missing === 1 ? 'Falta' : 'Faltan'} ${missing} de ${data!.items.length}`}</span>
            </span>
            <Icon name="chevron_right" size="s" />
          </Link>
        )}
        {!data?.items.length ? (
          <EmptyState
            icon="package_2"
            title={by === 'location' ? 'Aquí no hay nada todavía' : 'Ninguna cosa en esta categoría'}
            action={
              data?.title ? (
                <Button variant="filled" icon="add" onClick={() => add({ kind: 'home-item', preset })}>
                  Añadir algo
                </Button>
              ) : undefined
            }
          >
            {by === 'location' ? `Añade lo que tienes en ${title.toLowerCase()}: electrodomésticos, aparatos, muebles…` : undefined}
          </EmptyState>
        ) : (
          <ul className="thing-grid" aria-label={title}>
            {sortByName(data.items).map((i) => (
              <ThingCard
                key={i.id}
                cover={data.covers.get(i.id)}
                icon={iconFor(data.categories.find((c) => c.id === i.categoryId)?.icon, 'package_2')}
                title={displayName(i.name, i.createdAt)}
                subtitle={[[i.brand, i.model].filter(Boolean).join(' '), drawn?.has(i.id) && 'En el plano'].filter(Boolean).join(' · ') || undefined}
                to={`/cosa/${i.id}`}
              />
            ))}
          </ul>
        )}
      </Page>
      {!!data?.items.length && <Fab icon="add" label="Añadir" onClick={() => add({ kind: 'home-item', preset })} />}
    </>
  )
}
