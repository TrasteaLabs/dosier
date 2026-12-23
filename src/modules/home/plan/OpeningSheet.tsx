import { useEffect, useMemo, useRef, useState } from 'react'
import { useDbMutation } from '../../../core/services'
import { Button, Chip, SegmentedButton } from '../../../core/ui/components'
import { useRecoverable } from '../../../core/ui/recover'
import { Sheet } from '../../../core/ui/Sheet'
import { useSnackbar } from '../../../core/ui/Snackbar'
import { placedOn, wallLength } from './geometry'
import { openingTitle } from './issues'
import { MeterField, SourceField } from './planFields'
import { PlanStage } from './PlanStage'
import { addOpening, deleteOpening, restoreOpening, updateOpening } from './repo'
import { isPlaced, LIMITS, SIDES, USUAL, type Opening, type OpeningKind, type Shape, type Side, type Source } from './types'
import { metersInput, parseMeters, readMeters } from './units'
import type { PlanData } from './usePlan'
import { SIDE_NAME } from './view'
import { neighborsAt, offsetFromLeft, wallAt, wallsOf } from './walls'

interface Draft {
  kind: OpeningKind
  side: Side
  /** Desde la esquina izquierda, mirando la pared desde dentro. */
  left: string
  width: string
  height: string
  sill: string
  source: Source
  more: boolean
}
type Size = 'left' | 'width' | 'height' | 'sill'

/** Las de costumbre, centradas en su pared: hasta que alguien toque un número, son supuestas. */
function usual(shape: Shape, kind: OpeningKind, side: Side): Draft {
  const u = USUAL[kind]
  const width = Math.min(u.width, wallLength(shape, side))
  return { kind, side, left: metersInput(Math.round((wallLength(shape, side) - width) / 20) * 10), width: metersInput(width), height: metersInput(u.height), sill: metersInput(u.sill), source: 'assumed', more: false }
}
const draftOf = (shape: Shape, o: Opening): Draft => ({
  kind: o.kind,
  side: o.side,
  left: metersInput(offsetFromLeft(wallLength(shape, o.side), o.side, o.offset, o.width)).replace('-', '−'),
  width: metersInput(o.width),
  height: metersInput(o.height),
  sill: metersInput(o.sill),
  source: o.source,
  more: false,
})

/** Una puerta, una ventana o un paso: en qué pared y a qué distancia de la esquina. */
export function OpeningSheet(props: { open: boolean; onClose: () => void; data: PlanData; shapeId: string | null; openingId: string | null }) {
  const { view, close, finish } = useRecoverable(props)
  const { open, data, shapeId, openingId } = view
  const { plan, nameOf } = data
  const [draft, setDraft] = useState<Draft | null>(null)
  const [errors, setErrors] = useState<Partial<Record<Size, string>>>({})
  const started = useRef('')
  const snackbar = useSnackbar()
  const save = useDbMutation(async ({ db }, o: Omit<Opening, 'id'>) => void (await (openingId ? updateOpening(db, openingId, o) : addOpening(db, o))))
  const remove = useDbMutation(({ db }, id: string) => deleteOpening(db, id))
  const restore = useDbMutation(({ db }, id: string) => restoreOpening(db, id), 'No se pudo deshacer')

  const target = plan.shapes.find((s) => s.id === props.shapeId)
  const existing = plan.openings.find((o) => o.id === props.openingId)
  useEffect(() => {
    if (!props.open || !target) return
    const d = existing ? draftOf(target, existing) : usual(target, 'door', 'top')
    started.current = JSON.stringify(d)
    setDraft(d)
    setErrors({})
  }, [props.open, target, existing])

  const shape = plan.shapes.find((s) => s.id === shapeId)
  const walls = useMemo(() => (shape ? wallsOf(placedOn(plan.shapes, shape.floorId)) : []), [plan, shape])
  if (!shape || !draft) return null

  const name = nameOf(shape)
  const byId = new Map(plan.shapes.map((s) => [s.id, s]))
  const set = (p: Partial<Draft>) => {
    setDraft({ ...draft, ...p })
    setErrors({})
  }
  /** Tocar un número lo saca de «de costumbre». */
  const setSize = (k: Size) => (v: string) => set({ [k]: v, source: draft.source === 'assumed' ? 'estimated' : draft.source })
  // Lo que nadie ha tocado se vuelve a proponer para el tipo y la pared nuevos.
  const setWhere = (p: { kind?: OpeningKind; side?: Side }) => {
    const next = { ...draft, ...p }
    set(draft.source === 'assumed' && !openingId ? { ...usual(shape, next.kind, next.side), more: draft.more } : p)
  }
  const at = (side: Side) => {
    const next = neighborsAt(walls, shape.id, side)
    return next.length ? next.map((id) => nameOf(byId.get(id)!)).join(' y ') : isPlaced(shape) ? 'exterior' : null
  }

  function read(d: Draft): Omit<Opening, 'id'> | Partial<Record<Size, string>> {
    const length = wallLength(shape!, d.side)
    const width = readMeters(d.width, LIMITS.opening)
    const height = readMeters(d.height, LIMITS.height)
    const sill = readMeters(d.kind === 'window' ? d.sill : '0', LIMITS.sill)
    // Una que ya se salía de su pared sigue pudiéndose abrir y corregir.
    const under = d.left.startsWith('−') ? parseMeters(d.left.slice(1)) : null
    const left = under?.kind === 'ok' ? { mm: -under.mm } : readMeters(d.left, { min: 0, max: LIMITS.offset.max })
    if ('error' in width || 'error' in height || 'error' in sill || 'error' in left)
      return {
        ...('error' in width ? { width: width.error } : {}),
        ...('error' in height ? { height: height.error } : {}),
        ...('error' in sill ? { sill: sill.error } : {}),
        ...('error' in left ? { left: left.error } : {}),
      }
    return { shapeId: shape!.id, side: d.side, kind: d.kind, offset: offsetFromLeft(length, d.side, left.mm, width.mm), width: width.mm, height: height.mm, sill: sill.mm, source: d.source }
  }

  const result = read(draft)
  const ready = 'shapeId' in result ? result : null
  const preview = ready ? { ...plan, openings: [...plan.openings.filter((o) => o.id !== openingId), { ...ready, id: openingId ?? 'nuevo' }] } : plan
  const beyond = ready && (ready.offset < 0 || ready.offset + ready.width > wallLength(shape, ready.side))

  async function submit() {
    if (!ready) {
      setErrors(result as Partial<Record<Size, string>>)
      if ('height' in result || 'sill' in result) set({ more: true })
      return
    }
    const other = wallAt(walls, ready)?.neighborId
    await save.mutateAsync(ready)
    finish()
    snackbar(`${openingTitle(ready.kind, other ? nameOf(byId.get(other)!) : null)}, guardad${ready.kind === 'gap' ? 'o' : 'a'}`)
  }
  async function takeOut(id: string) {
    await remove.mutateAsync(id)
    finish()
    snackbar('Quitada', { label: 'Deshacer', onClick: () => restore.mutate(id) })
  }

  const before = started.current
  return (
    <Sheet
      open={open}
      onClose={() =>
        !save.isPending &&
        close(JSON.stringify({ ...draft, more: false }) !== before, () => {
          setDraft(draft)
          started.current = before
        })
      }
      title={openingId ? `Corregir en ${name}` : `Puerta o ventana en ${name}`}
      footer={
        <div className="add-sheet__actions">
          {openingId && (
            <Button variant="text" className="btn--text-danger edit-sheet__remove" disabled={remove.isPending} onClick={() => void takeOut(openingId).catch(() => {})}>
              Quitar
            </Button>
          )}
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
        <SegmentedButton<OpeningKind>
          label="Qué es"
          value={draft.kind}
          onChange={(kind) => setWhere({ kind })}
          options={[
            { value: 'door', label: 'Puerta' },
            { value: 'window', label: 'Ventana' },
            { value: 'gap', label: 'Paso' },
          ]}
        />
        {isPlaced(shape) && <PlanStage plan={preview} floorId={shape.floorId} nameOf={nameOf} label={`Dónde queda en ${name}`} picked={shape.id} small />}
        <div className="chip-row chip-row--wrap" role="group" aria-label="En qué pared">
          {SIDES.map((side) => {
            const beside = at(side)
            return (
              <Chip key={side} selected={draft.side === side} onClick={() => setWhere({ side })}>
                {SIDE_NAME[side]}
                {beside && ` · ${beside}`}
              </Chip>
            )
          })}
        </div>
        <div className="plan-pair">
          <MeterField label="Desde la esquina izquierda" value={draft.left} error={errors.left} onChange={setSize('left')} />
          <MeterField label="Ancho" value={draft.width} error={errors.width} onChange={setSize('width')} />
        </div>
        <p className="section-note" aria-live="polite">
          {beyond ? 'Ahí se sale de la pared.' : 'La izquierda, mirando la pared desde dentro.'}
        </p>
        {draft.more ? (
          <div className="plan-pair">
            <MeterField label="Alto" value={draft.height} error={errors.height} onChange={setSize('height')} />
            {draft.kind === 'window' && <MeterField label="Del suelo a la ventana" value={draft.sill} error={errors.sill} onChange={setSize('sill')} />}
          </div>
        ) : (
          <div className="plan-actions">
            <Button variant="text" onClick={() => set({ more: true })}>
              {draft.kind === 'window' ? 'Alto y alféizar' : 'Alto'}
            </Button>
          </div>
        )}
        <SourceField value={draft.source} onChange={(source) => set({ source })} />
        <button type="submit" hidden />
      </form>
    </Sheet>
  )
}
