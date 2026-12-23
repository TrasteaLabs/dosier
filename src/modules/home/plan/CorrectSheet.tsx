import { useEffect, useMemo, useRef, useState } from 'react'
import { Button, SegmentedButton } from '../../../core/ui/components'
import { useRecoverable } from '../../../core/ui/recover'
import { Sheet } from '../../../core/ui/Sheet'
import { placedOn, resizeShape, type Grow } from './geometry'
import { usePlanChange } from './planChange'
import { MeterField, SourceField } from './planFields'
import { PlanStage } from './PlanStage'
import { isPlaced, LIMITS, type Plan, type Side, type Source } from './types'
import { meters, metersInput, parseMeters, readMeters } from './units'
import type { PlanData } from './usePlan'
import { neighborsAt, wallsOf } from './walls'

export type Measure = 'width' | 'depth' | 'height'
const NAME: Record<Measure, string> = { width: 'Ancho', depth: 'Fondo', height: 'Altura' }
const ENDS: Record<'width' | 'depth', Record<Grow, Side>> = { width: { start: 'left', end: 'right' }, depth: { start: 'top', end: 'bottom' } }
const TOWARD: Record<Side, string> = { left: 'A la izquierda', right: 'A la derecha', top: 'Hacia arriba', bottom: 'Hacia abajo' }

/**
 * Corregir una medida con el metro. Si cambia y la estancia está colocada, se dice hacia dónde crece, con el nombre de
 * lo que hay a cada lado, y lo que queda más allá se corre con ella.
 */
export function CorrectSheet(props: { open: boolean; onClose: () => void; data: PlanData; shapeId: string | null; measure: Measure }) {
  const { view, close, finish } = useRecoverable(props)
  const { open, data, shapeId, measure } = view
  const { plan, nameOf } = data
  const [draft, setDraft] = useState<{ size: string; source: Source; grow: Grow | null }>({ size: '', source: 'measured', grow: null })
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const change = usePlanChange()
  const started = useRef('')

  const target = plan.shapes.find((s) => s.id === props.shapeId)
  const current = target?.[props.measure] ?? null
  useEffect(() => {
    if (!props.open) return
    const size = current === null ? '' : metersInput(current)
    started.current = size
    // Se corrige con el metro en la mano: es lo que sale elegido.
    setDraft({ size, source: 'measured', grow: null })
    setError(undefined)
  }, [props.open, props.shapeId, props.measure, current])

  const shape = plan.shapes.find((s) => s.id === shapeId)
  const floor = plan.floors.find((f) => f.id === shape?.floorId)
  const walls = useMemo(() => (floor ? wallsOf(placedOn(plan.shapes, floor.id)) : []), [plan, floor])
  if (!shape || !floor) return null

  const parsed = parseMeters(draft.size)
  const mm = parsed.kind === 'ok' ? parsed.mm : null
  const axis = measure === 'height' ? null : measure
  const source = measure === 'height' ? shape.heightSource : measure === 'width' ? shape.widthSource : shape.depthSource
  const moves = axis && isPlaced(shape) && mm !== null && mm !== shape[axis]
  const beside = (g: Grow) => (axis ? neighborsAt(walls, shape.id, ENDS[axis][g]) : [])
  // De serie, hacia donde no hay nada que empujar.
  const grow: Grow = draft.grow ?? (beside('end').length && !beside('start').length ? 'start' : 'end')

  const corrected = (p: Plan, size: number, from: Source): Plan => {
    const next = axis ? resizeShape(p, shape.id, axis, size, grow) : p
    const patch = axis ? { [`${axis}Source`]: from } : { height: size, heightSource: from }
    return { ...next, shapes: next.shapes.map((s) => (s.id === shape.id ? { ...s, ...patch } : s)) }
  }
  async function write(fn: (p: Plan) => Plan, done: string) {
    setBusy(true)
    try {
      await change(fn, done)
      finish()
    } catch {
      // El aviso ya lo da la escritura.
    } finally {
      setBusy(false)
    }
  }
  const who = `${NAME[measure]} de ${nameOf(shape)}`
  function save() {
    // Sin altura propia, vale la de su planta.
    if (!axis && !draft.size.trim())
      return void write((p) => ({ ...p, shapes: p.shapes.map((s) => (s.id === shape!.id ? { ...s, height: null, heightSource: null } : s)) }), 'La altura es la de su planta')
    const r = readMeters(draft.size, axis ? LIMITS.room : LIMITS.height)
    if ('error' in r) return setError(r.error)
    void write((p) => corrected(p, r.mm, draft.source), `${who}, corregido`)
  }

  const size = shape[measure]
  return (
    <Sheet
      open={open}
      onClose={() => !busy && close(draft.size !== started.current, () => setDraft(draft))}
      title={who}
      footer={
        <div className="add-sheet__actions">
          <Button disabled={busy} onClick={save}>
            Guardar
          </Button>
        </div>
      }
    >
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        {size !== null && source !== 'measured' && draft.size === metersInput(size) && (
          <Button variant="tonal" icon="straighten" disabled={busy} onClick={() => void write((p) => corrected(p, size, 'measured'), `${who}, comprobado`)}>
            Coincide con el metro
          </Button>
        )}
        <MeterField
          label={size === null ? 'Altura' : 'Cuánto mide'}
          value={draft.size}
          error={error}
          supporting={axis ? undefined : `Vacía, la de su planta (${meters(floor.height)} m).`}
          onChange={(v) => {
            setDraft({ ...draft, size: v })
            setError(undefined)
          }}
        />
        {moves && (
          <>
            <SegmentedButton<Grow>
              label="Hacia dónde se corrige"
              value={grow}
              onChange={(g) => setDraft({ ...draft, grow: g })}
              options={[
                { value: 'start', label: TOWARD[ENDS[axis][`start`]] },
                { value: 'end', label: TOWARD[ENDS[axis][`end`]] },
              ]}
            />
            <p className="section-note" aria-live="polite">
              {beside(grow).length
                ? `Por ahí está ${nameOf(plan.shapes.find((s) => s.id === beside(grow)[0])!)}. Se corre con lo que tenga detrás.`
                : 'Por ahí no hay nada pegado.'}
            </p>
            <PlanStage plan={corrected(plan, mm, draft.source)} floorId={floor.id} nameOf={nameOf} label={`Cómo queda ${nameOf(shape)}`} picked={shape.id} small />
          </>
        )}
        <SourceField value={draft.source} onChange={(s) => setDraft({ ...draft, source: s })} />
        <button type="submit" hidden />
      </form>
    </Sheet>
  )
}
