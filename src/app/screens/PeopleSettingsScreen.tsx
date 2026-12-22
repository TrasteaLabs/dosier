import { useState } from 'react'
import { TAG_COLORS, type TagColor } from '../../core/colors'
import { createPerson, listPeople, removePerson, reorderPeople, restorePerson, updatePerson } from '../../core/people'
import { useDbMutation, useDbQuery } from '../../core/services'
import { ColorPicker } from '../../core/ui/ColorPicker'
import { Button, EmptyState, Fab, IconButton, ListGroup, ListItem, SkeletonRows } from '../../core/ui/components'
import { Dialog, useConfirm } from '../../core/ui/Dialog'
import { TextField } from '../../core/ui/fields'
import { useRecoverNotice } from '../../core/ui/recover'
import { useSnackbar } from '../../core/ui/Snackbar'
import { useScene } from '../../core/ui/scene'
import { Page, TopAppBar } from '../../core/ui/TopAppBar'

export function PeopleSettingsScreen() {
  useScene({ work: true })
  const snackbar = useSnackbar()
  const notice = useRecoverNotice()
  const confirm = useConfirm()
  const [editing, setEditing] = useState<{ id?: string; name: string; color: TagColor } | null>(null)
  const { data: people } = useDbQuery(['people'], ({ db }) => listPeople(db))
  const save = useDbMutation(async ({ db }, p: { id?: string; name: string; color: TagColor }) => {
    if (p.id) await updatePerson(db, p.id, p)
    else await createPerson(db, p.name, p.color)
  })
  const reorder = useDbMutation(({ db }, ids: string[]) => reorderPeople(db, ids))
  const remove = useDbMutation(({ db }, id: string) => removePerson(db, id))
  const undo = useDbMutation(({ db }, id: string) => restorePerson(db, id))

  const list = people ?? []
  const move = (index: number, delta: number) => {
    const ids = list.map((p) => p.id)
    const [it] = ids.splice(index, 1)
    ids.splice(index + delta, 0, it)
    reorder.mutate(ids)
  }

  /** Al cerrarla sin «Guardar» ni «Cancelar» (tocando fuera, con atrás), lo escrito se puede recuperar. */
  const closeEditing = () => {
    const was = editing
    setEditing(null)
    if (!was) return
    const saved = list.find((p) => p.id === was.id)
    if (was.name.trim() !== (saved?.name ?? '') || (saved && was.color !== saved.color)) notice(() => setEditing(was))
  }

  return (
    <>
      <TopAppBar title="Personas" back />
      <Page withFab>
        {!people ? (
          <SkeletonRows />
        ) : list.length === 0 ? (
          <EmptyState
            icon="person_add"
            title="¿Quién vive en casa?"
            action={
              <Button variant="filled" icon="person_add" onClick={() => setEditing({ name: '', color: TAG_COLORS[0] })}>
                Añadir persona
              </Button>
            }
          >
            Añade a cada persona para saber de quién es cada cosa, vehículo o papel, y filtrar por ella.
          </EmptyState>
        ) : (
          <ListGroup label="Personas">
            {list.map((p, i) => (
              <ListItem
                key={p.id}
                leading={
                  <span className={`person-avatar tag-color--${p.color}`} aria-hidden>
                    {p.name.charAt(0).toUpperCase()}
                  </span>
                }
                headline={p.name}
                trailing={
                  <span className="row-actions">
                    <IconButton icon="arrow_upward" label={`Subir ${p.name}`} disabled={i === 0} onClick={() => move(i, -1)} />
                    <IconButton icon="arrow_downward" label={`Bajar ${p.name}`} disabled={i === list.length - 1} onClick={() => move(i, 1)} />
                    <IconButton icon="edit" label={`Editar ${p.name}`} onClick={() => setEditing({ id: p.id, name: p.name, color: p.color })} />
                  </span>
                }
              />
            ))}
          </ListGroup>
        )}
      </Page>
      {list.length > 0 && (
        <Fab icon="person_add" label="Añadir persona" onClick={() => setEditing({ name: '', color: TAG_COLORS[list.length % TAG_COLORS.length] })} />
      )}

      <Dialog
        open={!!editing}
        onClose={closeEditing}
        title={editing?.id ? 'Editar persona' : 'Nueva persona'}
        actions={
          <>
            {editing?.id && (
              <IconButton
                icon="delete"
                label="Quitar persona"
                onClick={async () => {
                  const p = editing
                  setEditing(null)
                  const ok = await confirm({
                    title: `¿Quitar a ${p.name}?`,
                    message: 'Sus cosas y sus papeles no se borran: solo dejan de mostrar su nombre.',
                    confirmLabel: 'Quitar',
                    destructive: true,
                  })
                  if (!ok) return
                  await remove.mutateAsync(p.id!)
                  snackbar(`Se ha quitado a ${p.name} de la lista`, { label: 'Deshacer', onClick: () => undo.mutate(p.id!) })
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
            <TextField label="Nombre" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} autoFocus autoCapitalize="words" />
            <ColorPicker label="Color" value={editing.color} onChange={(color) => setEditing({ ...editing, color })} />
          </div>
        )}
      </Dialog>
    </>
  )
}
