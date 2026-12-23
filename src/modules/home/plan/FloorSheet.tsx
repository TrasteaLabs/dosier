import { useEffect, useRef, useState } from 'react'
import { useDbMutation } from '../../../core/services'
import { Button } from '../../../core/ui/components'
import { TextField } from '../../../core/ui/fields'
import { useRecoverable } from '../../../core/ui/recover'
import { Sheet } from '../../../core/ui/Sheet'
import { useSnackbar } from '../../../core/ui/Snackbar'
import { MeterField, SourceField } from './planFields'
import { deleteFloor, levelName, restoreFloor, updateFloor } from './repo'
import { LIMITS, type Floor, type Source } from './types'
import { metersInput, readMeters } from './units'

/** Una planta: su nombre y lo alto que está el techo. */
export function FloorSheet(props: { open: boolean; onClose: () => void; floor: Floor | null }) {
  const { view, close, finish } = useRecoverable(props)
  const { open, floor } = view
  const [draft, setDraft] = useState({ name: '', height: '', source: 'measured' as Source })
  const started = useRef('')
  const [error, setError] = useState<string>()
  const snackbar = useSnackbar()
  const save = useDbMutation(({ db }, p: { id: string; patch: Partial<Floor> }) => updateFloor(db, p.id, p.patch))
  const remove = useDbMutation(({ db }, id: string) => deleteFloor(db, id))
  const restore = useDbMutation(({ db }, id: string) => restoreFloor(db, id), 'No se pudo deshacer')

  useEffect(() => {
    if (!props.open || !props.floor) return
    const start = { name: props.floor.name, height: metersInput(props.floor.height), source: props.floor.heightSource }
    started.current = JSON.stringify(start)
    setDraft(start)
    setError(undefined)
  }, [props.open, props.floor])

  if (!floor) return null

  async function submit() {
    const h = readMeters(draft.height, LIMITS.height)
    if ('error' in h) return setError(h.error)
    // Sin tocar la altura de costumbre, sigue siendo la de costumbre.
    const source: Source = draft.source === 'assumed' && h.mm !== floor!.height ? 'estimated' : draft.source
    await save.mutateAsync({ id: floor!.id, patch: { name: draft.name.trim() || levelName(floor!.level), height: h.mm, heightSource: source } })
    finish()
  }

  async function takeOut() {
    await remove.mutateAsync(floor!.id)
    finish()
    snackbar(`${floor!.name}, fuera del plano`, { label: 'Deshacer', onClick: () => restore.mutate(floor!.id) })
  }

  const before = started.current
  return (
    <Sheet
      open={open}
      onClose={() =>
        !save.isPending &&
        close(JSON.stringify(draft) !== before, () => {
          setDraft(draft)
          started.current = before
        })
      }
      title={floor.name}
      footer={
        <div className="add-sheet__actions">
          <Button variant="text" className="btn--text-danger edit-sheet__remove" disabled={remove.isPending} onClick={() => void takeOut().catch(() => {})}>
            Quitar la planta
          </Button>
          <Button disabled={save.isPending} onClick={() => void submit().catch(() => {})}>
            Guardar
          </Button>
        </div>
      }
    >
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault()
          void submit().catch(() => {})
        }}
      >
        <TextField label="Nombre" value={draft.name} maxLength={LIMITS.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
        <MeterField
          label="Altura del suelo al techo"
          value={draft.height}
          error={error}
          supporting={draft.source === 'assumed' ? 'Es la de costumbre. Nadie la ha medido.' : undefined}
          onChange={(height) => {
            setDraft({ ...draft, height })
            setError(undefined)
          }}
        />
        <SourceField value={draft.source} onChange={(source) => setDraft({ ...draft, source })} />
        <button type="submit" hidden />
      </form>
    </Sheet>
  )
}
