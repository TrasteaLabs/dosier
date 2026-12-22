import { useState } from 'react'
import { useDbMutation, useDbQuery } from '../../../core/services'
import { Button, Fab, IconButton, ListGroup, ListItem, SectionHeader } from '../../../core/ui/components'
import { Dialog } from '../../../core/ui/Dialog'
import { TextField } from '../../../core/ui/fields'
import { DOC_TYPE_ICONS } from '../../../core/ui/icons'
import { IconPicker } from '../../../core/ui/IconPicker'
import { useRecoverNotice } from '../../../core/ui/recover'
import { useSnackbar } from '../../../core/ui/Snackbar'
import { Page, TopAppBar } from '../../../core/ui/TopAppBar'
import { useScene } from '../../../core/ui/scene'
import { createType, listTypes, removeType, restoreType, updateType } from '../repo'
import { typeIcon } from './common'

export function TypesSettingsScreen() {
  const snackbar = useSnackbar()
  const notice = useRecoverNotice()
  useScene({ work: true })
  const [editing, setEditing] = useState<{ id?: string; name: string; icon: string } | null>(null)
  const { data: types = [] } = useDbQuery(['doc-types'], ({ db }) => listTypes(db))
  const save = useDbMutation(async ({ db }, t: { id?: string; name: string; icon: string }) => {
    if (t.id) await updateType(db, t.id, t)
    else await createType(db, t.name, t.icon)
  })
  const remove = useDbMutation(({ db }, id: string) => removeType(db, id))
  const undo = useDbMutation(({ db }, id: string) => restoreType(db, id))

  const own = types.filter((t) => !t.builtin)
  const builtin = types.filter((t) => t.builtin)

  /** Al cerrarla sin «Guardar» ni «Cancelar» (tocando fuera, con atrás), lo escrito se puede recuperar. */
  const closeEditing = () => {
    const was = editing
    setEditing(null)
    if (!was) return
    const saved = types.find((t) => t.id === was.id)
    if (was.name.trim() !== (saved?.name ?? '') || (saved && was.icon !== saved.icon)) notice(() => setEditing(was))
  }

  return (
    <>
      <TopAppBar title="Tipos de documento" back />
      <Page withFab>
        {own.length > 0 && (
          <>
            <SectionHeader>Tuyos</SectionHeader>
            <ListGroup label="Tipos propios">
              {own.map((t) => (
                <ListItem
                  key={t.id}
                  leading={typeIcon(t)}
                  headline={t.name}
                  trailing={<IconButton icon="edit" label={`Editar ${t.name}`} onClick={() => setEditing({ id: t.id, name: t.name, icon: t.icon })} />}
                />
              ))}
            </ListGroup>
          </>
        )}
        <SectionHeader>De serie</SectionHeader>
        <ListGroup label="Tipos de serie">
          {builtin.map((t) => (
            <ListItem key={t.id} leading={typeIcon(t)} leadingTone="neutral" headline={t.name} />
          ))}
        </ListGroup>
      </Page>
      <Fab icon="add" label="Nuevo tipo" onClick={() => setEditing({ name: '', icon: 'file' })} />

      <Dialog
        open={!!editing}
        onClose={closeEditing}
        title={editing?.id ? 'Editar tipo' : 'Nuevo tipo'}
        actions={
          <>
            {editing?.id && (
              <IconButton
                icon="delete"
                label="Quitar tipo"
                onClick={async () => {
                  const t = editing
                  setEditing(null)
                  await remove.mutateAsync(t.id!)
                  snackbar(`«${t.name}» quitado. Sus documentos quedan sin tipo.`, { label: 'Deshacer', onClick: () => undo.mutate(t.id!) })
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
            <TextField label="Nombre" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} autoFocus autoCapitalize="sentences" placeholder="Nómina, Garantía, Vacuna…" />
            <IconPicker label="Icono" icons={DOC_TYPE_ICONS} value={editing.icon} onChange={(icon) => setEditing({ ...editing, icon })} />
          </div>
        )}
      </Dialog>
    </>
  )
}
