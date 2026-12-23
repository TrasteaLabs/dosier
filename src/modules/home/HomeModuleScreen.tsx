import { useState, type UIEvent } from 'react'
import { Link } from 'react-router'
import { listCovers } from '../../core/attachments'
import { usePapers } from '../../core/ui/AttachmentsSection'
import { displayName } from '../../core/format'
import { useDbMutation, useDbQuery } from '../../core/services'
import { useAdd } from '../../core/ui/AddSheet'
import { Button, Chip, EmptyState, Fab, IconButton, ListGroup, SectionHeader, SegmentedButton, SkeletonRows } from '../../core/ui/components'
import { ThingCard } from '../../core/ui/entries'
import { iconFor, ROOM_SUGGESTIONS } from '../../core/ui/icons'
import { Icon } from '../../core/ui/symbols/Icon'
import { Sheet } from '../../core/ui/Sheet'
import { Page, TopAppBar } from '../../core/ui/TopAppBar'
import { useToday } from '../../core/ui/today'
import { createLocation, listCategories, listItems, listLocations, type Category, type Item } from '../inventory/repo'
import { PersonDot, usePeople } from '../inventory/ui/blocks'
import { GoneLink } from '../inventory/ui/GoneScreen'
import { ItemRow } from '../inventory/ui/ItemRow'
import { casaSections, loadCasaPrefs, saveCasaPrefs, type CasaPrefs, type CasaView } from './casa'
import { DWELLING_OWNER, getDwelling } from './dwelling'
import { loadPlan } from './plan/repo'
import { planSummary } from './plan/view'

const plural = (n: number) => (n === 1 ? '1 cosa' : `${n} cosas`)

function subtitleOf(item: Item, categories: Category[]) {
  return [item.brand, item.model].filter(Boolean).join(' ') || categories.find((c) => c.id === item.categoryId)?.name
}

/** Por dónde iba cada fila que se desliza de lado: al volver de una ficha sigue ahí (la pantalla se monta de nuevo). */
const rowPositions = new Map<string, number>()
const keepRow = (key: string) => ({
  ref: (el: HTMLUListElement | null) => {
    if (el) el.scrollLeft = rowPositions.get(key) ?? 0
  },
  onScroll: (e: UIEvent<HTMLUListElement>) => void rowPositions.set(key, e.currentTarget.scrollLeft),
})

/**
 * Casa (antes «Hogar»): las cosas con su foto, en cuadrícula o lista, por habitación, por
 * categoría o en orden alfabético, y con filtro por persona. Se recuerda lo elegido.
 */
export function HomeModuleScreen() {
  const add = useAdd()
  const today = useToday()
  const [prefs, setPrefsState] = useState<CasaPrefs>(() => loadCasaPrefs())
  const setPrefs = (p: Partial<CasaPrefs>) =>
    setPrefsState((old) => {
      const next = { ...old, ...p }
      saveCasaPrefs(next)
      return next
    })

  const { data } = useDbQuery(['home-module'], async ({ db }) => ({
    items: await listItems(db, { module: 'home' }),
    locations: await listLocations(db, 'home'),
    categories: await listCategories(db, 'home'),
    covers: await listCovers(db, 'inventory', 'item'),
    dwelling: await getDwelling(db),
    plan: planSummary(await loadPlan(db)),
  }))
  const { data: people = [] } = usePeople()
  const { data: dwellingPapers } = usePapers(DWELLING_OWNER)

  const addRoom = useDbMutation(({ db }, r: { name: string; icon: string }) => createLocation(db, 'home', r.name, r.icon))
  const [adding, setAdding] = useState<string | null>(null)
  const [choosingPerson, setChoosingPerson] = useState(false)

  if (!data)
    return (
      <>
        <TopAppBar title="Casa" large />
        <Page withNav withFab>
          <SkeletonRows />
        </Page>
      </>
    )

  // Una persona que ya no existe no filtra nada.
  const person = people.find((p) => p.id === prefs.person) ?? null
  const items = person ? data.items.filter((i) => i.personId === person.id) : data.items
  const sections = casaSections(items, prefs.view, data.locations, data.categories)
  const rooms = data.locations.filter((l) => l.kind === 'room')
  const total = data.items.length
  // Primeros pasos: hasta que se apunta la primera cosa se ofrecen habitaciones sugeridas.
  const remainingSuggestions = ROOM_SUGGESTIONS.filter((s) => !rooms.some((r) => r.name === s.name))
  const grid = prefs.layout === 'grid'

  return (
    <>
      <TopAppBar
        title="Casa"
        large
        subtitle={total ? `${plural(total)} · ${rooms.length === 1 ? '1 habitación' : `${rooms.length} habitaciones`}` : undefined}
        actions={
          total > 0 ? (
            <>
              {people.length > 0 && (
                <IconButton icon="person" label="Filtrar por persona" onClick={() => setChoosingPerson(true)} />
              )}
              <IconButton
                icon={grid ? 'view_list' : 'grid_view'}
                label={grid ? 'Ver en lista' : 'Ver en cuadrícula'}
                onClick={() => setPrefs({ layout: grid ? 'list' : 'grid' })}
              />
            </>
          ) : undefined
        }
      />
      <Page withNav withFab>
        {total === 0 ? (
          <>
            <EmptyState
              icon="weekend"
              title="Aquí irán las cosas de tu casa"
              action={
                <Button variant="filled" icon="add_a_photo" onClick={() => add({ kind: 'home-item' })}>
                  Añadir la primera
                </Button>
              }
            >
              Hazle una foto a algo y guárdalo: el resto se completa cuando quieras.
            </EmptyState>
            {remainingSuggestions.length > 0 && (
              <>
                <SectionHeader>{rooms.length ? 'Más habitaciones' : 'Tus habitaciones'}</SectionHeader>
                <p className="section-note">Elige las que tiene tu casa; luego puedes cambiarlas en Ajustes.</p>
                <div className="room-suggestions">
                  {remainingSuggestions.map((s) => (
                    <button
                      key={s.name}
                      type="button"
                      className="suggestion-chip"
                      disabled={adding === s.name}
                      onClick={async () => {
                        setAdding(s.name)
                        await addRoom.mutateAsync(s).finally(() => setAdding(null))
                      }}
                    >
                      <Icon name="add" size="s" />
                      <Icon name={iconFor(s.icon)} size="s" />
                      {s.name}
                    </button>
                  ))}
                  <Link to="/ajustes/estancias?nueva=1" className="suggestion-chip suggestion-chip--outline">
                    Otra…
                  </Link>
                </div>
              </>
            )}
          </>
        ) : (
          <>
            <div className="module-toolbar">
              <SegmentedButton<CasaView>
                label="Ordenar por"
                value={prefs.view}
                onChange={(v) => setPrefs({ view: v })}
                options={[
                  { value: 'rooms', label: 'Habitación', icon: 'door_open' },
                  { value: 'categories', label: 'Categoría', icon: 'sell' },
                  { value: 'az', label: 'A–Z', icon: 'sort_by_alpha' },
                ]}
              />
            </div>
            {person && (
              <div className="chip-row casa-people">
                <button type="button" className="chip chip--selected" onClick={() => setPrefs({ person: null })}>
                  <PersonDot person={person} />
                  De {person.name}
                  <Icon name="close" size="s" />
                  <span className="sr-only">Quitar el filtro</span>
                </button>
              </div>
            )}

            {!sections.length && person && (
              <EmptyState
                icon="person"
                title={`Nada de ${person.name} todavía`}
                action={
                  <Button variant="tonal" icon="close" onClick={() => setPrefs({ person: null })}>
                    Quitar el filtro
                  </Button>
                }
              >
                En la ficha de una cosa, «De quién es» la asigna a una persona.
              </EmptyState>
            )}

            {sections.map((s) => (
              <section key={s.key} className="casa-section" aria-label={s.title ?? 'Todas'}>
                {s.title && (
                  <SectionHeader
                    to={s.to}
                    action={
                      s.preset ? (
                        <IconButton icon="add" label={`Añadir en ${s.title}`} onClick={() => add({ kind: 'home-item', preset: s.preset })} />
                      ) : undefined
                    }
                  >
                    {s.title} <span className="section-count">{s.items.length}</span>
                  </SectionHeader>
                )}
                {grid ? (
                  <ul className={s.title ? 'thing-row' : 'thing-grid'} aria-label={s.title ?? 'Todas'} {...(s.title ? keepRow(`${prefs.view}:${s.key}`) : {})}>
                    {s.items.map((i) => (
                      <ThingCard
                        key={i.id}
                        cover={data.covers.get(i.id)}
                        icon={iconFor(data.categories.find((c) => c.id === i.categoryId)?.icon, 'package_2')}
                        title={displayName(i.name, i.createdAt)}
                        subtitle={subtitleOf(i, data.categories)}
                        to={`/cosa/${i.id}`}
                      />
                    ))}
                  </ul>
                ) : (
                  <ListGroup label={s.title ?? 'Todas'}>
                    {s.items.map((i) => (
                      <ItemRow key={i.id} item={i} categories={data.categories} today={today} cover={data.covers.get(i.id)} />
                    ))}
                  </ListGroup>
                )}
              </section>
            ))}
          </>
        )}

        <SectionHeader>La vivienda</SectionHeader>
        <Link to="/hogar/vivienda" className="dwelling-link">
          <Icon name="folder_open" size="m" />
          <span className="dwelling-link__text">
            <strong>Papeles de la casa</strong>
            <span>
              {dwellingPapers?.count
                ? `${data.dwelling.name} · ${dwellingPapers.count === 1 ? '1 papel' : `${dwellingPapers.count} papeles`}`
                : 'Escrituras, hipoteca, seguro, recibos'}
            </span>
          </span>
          <Icon name="chevron_right" size="s" />
        </Link>
        <Link to="/hogar/plano" className="dwelling-link">
          <Icon name="square_foot" size="m" />
          <span className="dwelling-link__text">
            <strong>Plano de la casa</strong>
            <span>{data.plan ?? 'Cada estancia con sus medidas'}</span>
          </span>
          <Icon name="chevron_right" size="s" />
        </Link>
        <GoneLink module="home" to="/hogar/ya-no-estan" />
      </Page>
      <Sheet open={choosingPerson} onClose={() => setChoosingPerson(false)} title="Ver las cosas de">
        <div className="chip-row casa-people" role="group" aria-label="De quién">
          <Chip
            selected={!person}
            onClick={() => {
              setPrefs({ person: null })
              setChoosingPerson(false)
            }}
          >
            Todas
          </Chip>
          {people.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`chip${person?.id === p.id ? ' chip--selected' : ''}`}
              aria-pressed={person?.id === p.id}
              onClick={() => {
                setPrefs({ person: p.id })
                setChoosingPerson(false)
              }}
            >
              <PersonDot person={p} />
              {p.name}
            </button>
          ))}
        </div>
      </Sheet>
      {total > 0 && <Fab icon="add" label="Añadir" onClick={() => add({ kind: 'home-item' })} />}
    </>
  )
}
