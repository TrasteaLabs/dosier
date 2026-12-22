import { useState } from 'react'
import { useParams } from 'react-router'
import { countLabel } from '../../../core/format'
import { useDbMutation, useDbQuery } from '../../../core/services'
import { Button, Fab, IconButton, ListGroup, ListItem } from '../../../core/ui/components'
import { Dialog, useConfirm } from '../../../core/ui/Dialog'
import { TextField } from '../../../core/ui/fields'
import { CATEGORY_ICONS, iconFor } from '../../../core/ui/icons'
import { IconPicker } from '../../../core/ui/IconPicker'
import { useScene } from '../../../core/ui/scene'
import { useRecoverNotice } from '../../../core/ui/recover'
import { useSnackbar } from '../../../core/ui/Snackbar'
import { Icon } from '../../../core/ui/symbols/Icon'
import { Page, TopAppBar } from '../../../core/ui/TopAppBar'
import { inventoryConfig } from '../config'
import { countItemsBy, createCategory, deleteCategory, listCategories, restoreCategory, updateCategory, type Category } from '../repo'

export function CategoriesSettingsScreen() {
  const { module = 'home' } = useParams()
  const config = inventoryConfig(module)
  useScene({ work: true })
  const snackbar = useSnackbar()
  const notice = useRecoverNotice()
  const confirm = useConfirm()
  const [editing, setEditing] = useState<{ id?: string; name: string; icon: string } | null>(null)

  const { data } = useDbQuery(['categories-settings', module], async ({ db }) => ({
    categories: await listCategories(db, module),
    counts: await countItemsBy(db, module, 'category_id'),
  }))

  const save = useDbMutation(async ({ db }, c: { id?: string; name: string; icon: string }) =>
    c.id ? updateCategory(db, c.id, c) : createCategory(db, module, c.name, c.icon),
  )
  const remove = useDbMutation(({ db }, id: string) => deleteCategory(db, id))
  const undo = useDbMutation(({ db }, id: string) => restoreCategory(db, id))

  async function onDelete(c: Category) {
    const n = data?.counts.get(c.id) ?? 0
    const ok = await confirm({
      title: `¿Borrar la categoría «${c.name}»?`,
      message: n ? `${n === 1 ? 'La cosa que tiene se quedará' : `Las ${n} cosas que tiene se quedarán`} sin categoría. No se borra ninguna cosa.` : undefined,
      confirmLabel: 'Borrar',
      destructive: true,
    })
    if (!ok) return
    setEditing(null)
    await remove.mutateAsync(c.id)
    snackbar('Categoría borrada', { label: 'Deshacer', onClick: () => undo.mutate(c.id) })
  }

  /** Al cerrarla sin «Guardar» ni «Cancelar» (tocando fuera, con atrás), lo escrito se puede recuperar. */
  const closeEditing = () => {
    const was = editing
    setEditing(null)
    if (!was) return
    const saved = data?.categories.find((c) => c.id === was.id)
    if (was.name.trim() !== (saved?.name ?? '') || (saved && was.icon !== saved.icon)) notice(() => setEditing(was))
  }

  return (
    <>
      <TopAppBar title={`Categorías · ${config.name}`} back />
      <Page withFab>
        <ListGroup>
          {data?.categories.map((c) => (
            <ListItem
              key={c.id}
              leading={iconFor(c.icon)}
              headline={c.name}
              supporting={countLabel(data.counts.get(c.id) ?? 0, 'cosa', 'cosas')}
              onClick={() => setEditing({ id: c.id, name: c.name, icon: c.icon })}
              trailing={<Icon name="edit" size="s" />}
            />
          ))}
        </ListGroup>
      </Page>
      <Fab icon="add" label="Nueva categoría" onClick={() => setEditing({ name: '', icon: 'box' })} />

      <Dialog
        open={!!editing}
        onClose={closeEditing}
        title={editing?.id ? 'Editar categoría' : 'Nueva categoría'}
        actions={
          <>
            {editing?.id && (
              <IconButton
                icon="delete"
                label="Borrar categoría"
                onClick={() => {
                  const c = data?.categories.find((x) => x.id === editing.id)
                  if (c) void onDelete(c)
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
            <TextField label="Nombre" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} autoFocus autoCapitalize="sentences" />
            <IconPicker label="Icono" icons={CATEGORY_ICONS} value={editing.icon} onChange={(icon) => setEditing({ ...editing, icon })} />
          </div>
        )}
      </Dialog>
    </>
  )
}
