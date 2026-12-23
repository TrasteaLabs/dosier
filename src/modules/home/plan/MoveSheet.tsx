import { useEffect, useMemo, useState } from 'react'
import { Button, IconButton, SegmentedButton } from '../../../core/ui/components'
import { useRecoverable } from '../../../core/ui/recover'
import { Sheet } from '../../../core/ui/Sheet'
import { moveShape } from './geometry'
import { issuesOf } from './issues'
import { usePlanChange } from './planChange'
import { PlanStage } from './PlanStage'
import { centimeters } from './units'
import type { PlanData } from './usePlan'

/** «Mover»: con flechas de 1 o de 10 cm, viendo cómo queda. */
export function MoveSheet(props: { open: boolean; onClose: () => void; data: PlanData; shapeId: string | null }) {
  const { view, close, finish } = useRecoverable(props)
  const { open, data, shapeId } = view
  const [moved, setMoved] = useState({ x: 0, y: 0 })
  const [step, setStep] = useState<'10' | '100'>('100')
  const [busy, setBusy] = useState(false)
  const change = usePlanChange()

  useEffect(() => {
    if (props.open) setMoved({ x: 0, y: 0 })
  }, [props.open, props.shapeId])

  const shape = data.plan.shapes.find((s) => s.id === shapeId)
  const preview = useMemo(() => (shapeId ? moveShape(data.plan, shapeId, moved.x, moved.y) : data.plan), [data.plan, shapeId, moved])
  if (!shape) return null
  const name = data.nameOf(shape)
  const go = (x: number, y: number) => setMoved((m) => ({ x: m.x + x * Number(step), y: m.y + y * Number(step) }))
  const clash = issuesOf(preview, data.nameOf).find((i) => i.key.startsWith('overlap:') && i.key.includes(shape.id))
  const far = [
    moved.x && `${centimeters(Math.abs(moved.x))} cm a la ${moved.x > 0 ? 'derecha' : 'izquierda'}`,
    moved.y && `${centimeters(Math.abs(moved.y))} cm hacia ${moved.y > 0 ? 'abajo' : 'arriba'}`,
  ].filter(Boolean)

  async function save() {
    setBusy(true)
    try {
      await change((p) => moveShape(p, shape!.id, moved.x, moved.y), `${name}, movida`)
      finish()
    } catch {
      // El aviso ya lo da la escritura.
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      open={open}
      onClose={() => !busy && close(!!far.length, () => setMoved(moved))}
      title={`Mover ${name}`}
      footer={
        <div className="add-sheet__actions">
          <Button disabled={!far.length || busy} onClick={() => void save()}>
            Guardar
          </Button>
        </div>
      }
    >
      <div className="form">
        <PlanStage plan={preview} floorId={shape.floorId} nameOf={data.nameOf} label={`${name} en su planta`} picked={shape.id} small />
        <p className="section-note" aria-live="polite">
          {far.length ? far.join(' y ') : 'Muévela con las flechas.'}
          {clash && `. ${clash.text}`}
        </p>
        <div className="plan-arrows">
          <IconButton className="plan-arrows__top" variant="tonal" icon="arrow_upward" label="Arriba" onClick={() => go(0, -1)} />
          <IconButton className="plan-arrows__left" variant="tonal" icon="arrow_back" label="Izquierda" onClick={() => go(-1, 0)} />
          <IconButton className="plan-arrows__right" variant="tonal" icon="arrow_forward" label="Derecha" onClick={() => go(1, 0)} />
          <IconButton className="plan-arrows__bottom" variant="tonal" icon="arrow_downward" label="Abajo" onClick={() => go(0, 1)} />
        </div>
        <SegmentedButton
          label="Cada toque"
          value={step}
          onChange={setStep}
          options={[
            { value: '10', label: 'De 1 en 1 cm' },
            { value: '100', label: 'De 10 en 10 cm' },
          ]}
        />
      </div>
    </Sheet>
  )
}
