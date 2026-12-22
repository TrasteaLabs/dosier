import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { countLabel } from '../../core/format'
import { useDbMutation, useDbQuery } from '../../core/services'
import { Button, Fab, IconButton, ListGroup, ListItem, SectionHeader } from '../../core/ui/components'
import { Dialog } from '../../core/ui/Dialog'
import { SelectField, TextField } from '../../core/ui/fields'
import { iconFor, ROOM_ICONS } from '../../core/ui/icons'
import { IconPicker } from '../../core/ui/IconPicker'
import { useScene } from '../../core/ui/scene'
import { useRecoverNotice } from '../../core/ui/recover'
import { useSnackbar } from '../../core/ui/Snackbar'
import { Page, TopAppBar } from '../../core/ui/TopAppBar'
import { countItemsBy, createLocation, deleteLocation, listLocations, reorderLocations, restoreLocation, updateLocation, type Location } from '../inventory/repo'

export function RoomsSettingsScreen() {
  useScene({ work: true })
  const snackbar = useSnackbar()
  const notice = useRecoverNotice()
  const [params] = useSearchParams()
  // ?nueva=1 abre directamente el diálogo de nueva estancia (desde Hogar).
  const [editing, setEditing] = useState<{ id?: string; name: string; icon: string } | null>(() =>
    params.get('nueva') ? { name: '', icon: 'door' } : null,
  )
  const [deleting, setDeleting] = useState<{ room: Location; moveTo: string } | null>(null)

  const { data } = useDbQuery(['rooms-settings'], async ({ db }) => ({
    locations: await listLocations(db, 'home'),
    counts: await countItemsBy(db, 'home', 'location_id'),
  }))
  const save = useDbMutation(async ({ db }, r: { id?: string; name: string; icon: string }) =>
    r.id ? updateLocation(db, r.id, r) : createLocation(db, 'home', r.name, r.icon),
  )
  const reorder = useDbMutation(({ db }, ids: string[]) => reorderLocations(db, ids))
  const remove = useDbMutation(({ db }, d: { id: string; moveTo: string | null }) => deleteLocation(db, d.id, d.moveTo))
  const undo = useDbMutation(({ db }, d: { id: string; moved: string[]; moveTo: string | null }) => restoreLocation(db, d.id, d.moved, d.moveTo))

  const rooms = data?.locations.filter((l) => l.kind === 'room') ?? []
  const specials = data?.locations.filter((l) => l.kind !== 'room') ?? []

  const move = (index: number, delta: number) => {
    const ids = rooms.map((r) => r.id)
    const [it] = ids.splice(index, 1)
    ids.splice(index + delta, 0, it)
    reorder.mutate(ids)
  }

  /** Al cerrarla sin «Guardar» ni «Cancelar» (tocando fuera, con atrás), lo escrito se puede recuperar. */
  const closeEditing = () => {
    const was = editing
    setEditing(null)
    if (!was) return
    const saved = data?.locations.find((l) => l.id === was.id)
    if (was.name.trim() !== (saved?.name ?? '') || (saved && was.icon !== saved.icon)) notice(() => setEditing(was))
  }

  return (
    <>
      <TopAppBar title="Habitaciones" back />
      <Page withFab>
        <ListGroup label="Habitaciones">
          {rooms.map((r, i) => (
            <ListItem
              key={r.id}
              leading={iconFor(r.icon)}
              headline={r.name}
              supporting={countLabel(data?.counts.get(r.id) ?? 0, 'cosa', 'cosas')}
              trailing={
                <span className="row-actions">
                  <IconButton icon="arrow_upward" label={`Subir ${r.name}`} disabled={i === 0} onClick={() => move(i, -1)} />
                  <IconButton icon="arrow_downward" label={`Bajar ${r.name}`} disabled={i === rooms.length - 1} onClick={() => move(i, 1)} />
                  <IconButton icon="edit" label={`Editar ${r.name}`} onClick={() => setEditing({ id: r.id, name: r.name, icon: r.icon })} />
                </span>
              }
            />
          ))}
        </ListGroup>
        <SectionHeader>Siempre disponibles</SectionHeader>
        <ListGroup>
          {specials.map((l) => (
            <ListItem
              key={l.id}
              leading={iconFor(l.icon)}
              leadingTone="neutral"
              headline={l.name}
              supporting={l.kind === 'whole_home' ? 'Instalaciones: fibra, cuadro eléctrico, calefacción…' : 'Trastero, altillo, armarios…'}
              trailing={<IconButton icon="edit" label={`Renombrar ${l.name}`} onClick={() => setEditing({ id: l.id, name: l.name, icon: l.icon })} />}
            />
          ))}
        </ListGroup>
      </Page>
      <Fab icon="add" label="Nueva habitación" onClick={() => setEditing({ name: '', icon: 'door' })} />

      <Dialog
        open={!!editing}
        onClose={closeEditing}
        title={editing?.id ? 'Editar habitación' : 'Nueva habitación'}
        actions={
          <>
            {editing?.id && rooms.some((r) => r.id === editing.id) && (
              <IconButton
                icon="delete"
                label="Borrar habitación"
                onClick={() => {
                  const room = rooms.find((r) => r.id === editing.id)!
                  setEditing(null)
                  setDeleting({ room, moveTo: '' })
                }}
              />
            )}
            <span style={{ flex: 1 }} />
            <Button variant="text" onClick={() => setEditing(null)}>Cancelar</Button>
            <Button
              variant="text"
              disabled={!editing?.name.trim()}
              onClick={async () => {
                if (!editing) return
                await save.mutateAsync(editing)
                setEditing(null)
              }}
            >
              Guardar
            </Button>
          </>
        }
      >
        {editing && (
          <div className="form">
            <TextField label="Nombre" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} autoFocus autoCapitalize="sentences" placeholder="Salón, Dormitorio principal…" />
            {rooms.some((r) => r.id === editing.id) || !editing.id ? (
              <IconPicker label="Icono" icons={ROOM_ICONS} value={editing.icon} onChange={(icon) => setEditing({ ...editing, icon })} />
            ) : null}
          </div>
        )}
      </Dialog>

      <Dialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title={`¿Borrar «${deleting?.room.name ?? ''}»?`}
        sheet
        actions={
          <>
            <Button variant="text" onClick={() => setDeleting(null)}>Cancelar</Button>
            <Button
              className="btn--danger"
              onClick={async () => {
                if (!deleting) return
                const d = { id: deleting.room.id, moveTo: deleting.moveTo || null }
                const moved = await remove.mutateAsync(d)
                setDeleting(null)
                snackbar('Habitación borrada', { label: 'Deshacer', onClick: () => undo.mutate({ ...d, moved }) })
              }}
            >
              Borrar
            </Button>
          </>
        }
      >
        {deleting && (data?.counts.get(deleting.room.id) ?? 0) > 0 ? (
          <div className="form">
            <p>Tiene {countLabel(data?.counts.get(deleting.room.id) ?? 0, 'cosa', 'cosas')}. No se borran: elige dónde pasan.</p>
            <SelectField
              label="Mover sus cosas a"
              value={deleting.moveTo}
              onChange={(e) => setDeleting({ ...deleting, moveTo: e.target.value })}
              options={[
                { value: '', label: 'Sin habitación' },
                ...(data?.locations ?? []).filter((l) => l.id !== deleting.room.id).map((l) => ({ value: l.id, label: l.name })),
              ]}
            />
          </div>
        ) : (
          <p>Está vacía.</p>
        )}
      </Dialog>
    </>
  )
}
