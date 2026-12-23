import { useEffect, useRef, useState } from 'react'
import { useDbMutation } from '../../../core/services'
import { Button, Chip, SegmentedButton } from '../../../core/ui/components'
import { TextField } from '../../../core/ui/fields'
import { useRecoverable } from '../../../core/ui/recover'
import { Sheet } from '../../../core/ui/Sheet'
import { useSnackbar } from '../../../core/ui/Snackbar'
import { iconFor, ROOM_SUGGESTIONS, roomIcon } from '../../../core/ui/icons'
import { normalizeText } from '../../../core/util'
import { MeterField, SourceField } from './planFields'
import { addShape, type RoomChoice } from './repo'
import { LIMITS, type Shape, type ShapeKind, type Source } from './types'
import { readMeters } from './units'
import type { PlanData } from './usePlan'

const NEW = 'nueva'
const ONLY = 'solo'

interface Draft {
  kind: ShapeKind
  /** Una habitación por su id, `NEW` u `ONLY`. */
  room: string
  name: string
  width: string
  depth: string
  source: Source
}
const blank = (d?: Draft): Draft => ({ kind: 'room', room: '', name: '', width: '', depth: '', source: d?.source ?? 'measured' })

/**
 * «Añadir estancia», con el metro en la mano: cuál es y dos números. Dónde va se dice después, sentado
 * (PlaceSheet.tsx). Con `pieceOf`, otro tramo de una que ya está.
 */
export function MeasureSheet(props: {
  open: boolean
  onClose: () => void
  data: PlanData
  floorId: string | null
  pieceOf?: Shape | null
  /** Ha quedado «por colocar» y se quiere colocar ya. */
  onPlace: (shapeId: string) => void
}) {
  const { view, close, finish } = useRecoverable(props)
  const { open, data, floorId, pieceOf, onPlace } = view
  const [draft, setDraft] = useState<Draft>(blank)
  const [errors, setErrors] = useState<Partial<Record<'room' | 'width' | 'depth', string>>>({})
  const snackbar = useSnackbar()
  const top = useRef<HTMLFormElement>(null)
  const add = useDbMutation(({ db }, p: { room: RoomChoice; kind: ShapeKind; width: number; depth: number; source: Source }) => addShape(db, { floorId, ...p }))
  const set = (p: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...p }))
    setErrors({})
  }

  useEffect(() => {
    if (!props.open) return
    setDraft((d) => blank(d))
    setErrors({})
  }, [props.open])

  const used = new Set(data.plan.shapes.map((s) => s.locationId))
  const free = data.locations.filter((l) => l.kind !== 'whole_home' && !used.has(l.id))
  const naming = draft.room === NEW || draft.room === ONLY

  function chosen(): { room: RoomChoice; name: string } | { error: string } {
    if (pieceOf) return { room: { pieceOf: pieceOf.id }, name: `Otro tramo de ${data.nameOf(pieceOf)}` }
    if (draft.kind === 'stairs') return { room: { label: '' }, name: 'Escalera' }
    const name = draft.name.trim()
    const known = data.locations.find((l) => l.id === draft.room)
    if (known) return { room: { locationId: known.id }, name: known.name }
    if (!naming) return { error: 'Elige qué estancia es' }
    if (!name) return { error: 'Escribe su nombre' }
    if (draft.room === ONLY) return { room: { label: name }, name }
    // Si ya hay una con ese nombre, es esa: no se hacen dos.
    const same = free.find((l) => normalizeText(l.name) === normalizeText(name))
    return { room: same ? { locationId: same.id } : { newRoom: name, icon: roomIcon(name) }, name }
  }

  async function save(another: boolean) {
    const who = chosen()
    const width = readMeters(draft.width, LIMITS.room)
    const depth = readMeters(draft.depth, LIMITS.room)
    if ('error' in who || 'error' in width || 'error' in depth) {
      setErrors({
        ...('error' in who ? { room: who.error } : {}),
        ...('error' in width ? { width: width.error } : {}),
        ...('error' in depth ? { depth: depth.error } : {}),
      })
      return
    }
    const shape = await add.mutateAsync({ room: who.room, kind: pieceOf?.kind ?? draft.kind, width: width.mm, depth: depth.mm, source: draft.source }).catch(() => null)
    if (!shape) return
    if (another) {
      setDraft((d) => blank(d))
      top.current?.scrollIntoView({ block: 'start' })
      snackbar(`${who.name}, guardada`)
      return
    }
    finish()
    if (shape.x === null) snackbar(`${who.name}, por colocar`, { label: 'Colocar', onClick: () => onPlace(shape.id) })
  }

  const dirty = !!(draft.width || draft.depth || draft.name || draft.room)
  return (
    <Sheet
      open={open}
      onClose={() => !add.isPending && close(dirty, () => setDraft(draft))}
      title={pieceOf ? `Otro tramo de ${data.nameOf(pieceOf)}` : 'Añadir estancia'}
      footer={
        <div className="add-sheet__actions">
          {!pieceOf && (
            <Button variant="text" disabled={add.isPending} onClick={() => void save(true)}>
              Guardar y otra
            </Button>
          )}
          <Button disabled={add.isPending} onClick={() => void save(false)}>
            Guardar
          </Button>
        </div>
      }
    >
      <form
        ref={top}
        className="form"
        onSubmit={(e) => {
          e.preventDefault()
          void save(false)
        }}
      >
        {pieceOf ? (
          <p className="section-note">Una estancia en L son dos rectángulos juntos. Mide el que falta.</p>
        ) : (
          <>
            <SegmentedButton<ShapeKind>
              label="Qué es"
              value={draft.kind}
              onChange={(kind) => set({ kind })}
              options={[
                { value: 'room', label: 'Estancia' },
                { value: 'stairs', label: 'Escalera' },
                { value: 'outdoor', label: 'Exterior' },
              ]}
            />
            {draft.kind !== 'stairs' && (
              <div className="fieldset">
                <div className="chip-row chip-row--wrap" role="group" aria-label="Cuál es">
                  {free.map((l) => (
                    <Chip key={l.id} icon={iconFor(l.icon)} selected={draft.room === l.id} onClick={() => set({ room: l.id })}>
                      {l.name}
                    </Chip>
                  ))}
                  <Chip icon="add" selected={draft.room === NEW} onClick={() => set({ room: NEW })}>
                    Nueva…
                  </Chip>
                  <Chip selected={draft.room === ONLY} onClick={() => set({ room: ONLY })}>
                    Solo en el plano
                  </Chip>
                </div>
                {naming && (
                  <TextField
                    autoFocus
                    label="Nombre"
                    value={draft.name}
                    maxLength={LIMITS.name}
                    suggestions={draft.room === NEW ? ROOM_SUGGESTIONS.map((r) => r.name) : undefined}
                    supporting={draft.room === NEW ? 'Se añade también a tus habitaciones.' : 'Para un pasillo o un hueco donde no guardas nada.'}
                    onChange={(e) => set({ name: e.target.value })}
                  />
                )}
                {errors.room && (
                  <p className="plan-error" role="alert">
                    {errors.room}
                  </p>
                )}
              </div>
            )}
          </>
        )}
        <div className="plan-pair">
          <MeterField label="Ancho" value={draft.width} error={errors.width} onChange={(width) => set({ width })} />
          <MeterField label="Fondo" value={draft.depth} error={errors.depth} onChange={(depth) => set({ depth })} />
        </div>
        <SourceField value={draft.source} onChange={(source) => set({ source })} />
        <button type="submit" hidden />
      </form>
    </Sheet>
  )
}
