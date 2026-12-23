import { useEffect, useState } from 'react'
import { Button } from '../../../core/ui/components'
import { SelectField } from '../../../core/ui/fields'
import { useRecoverable } from '../../../core/ui/recover'
import { Sheet } from '../../../core/ui/Sheet'
import { adjustScale, roomsOf, type Axis } from './geometry'
import { MeterField } from './planFields'
import { LIMITS, type Plan } from './types'
import { marked, readMeters } from './units'
import type { NameOf } from './view'

/** «Ajustar la escala»: lo que mide de verdad una pared, y lo estimado se reajusta con ella. Solo sin nada medido aún. */
export function ScaleSheet(props: { open: boolean; onClose: () => void; plan: Plan; nameOf: NameOf; onApply: (change: (p: Plan) => Plan) => Promise<void> | void }) {
  const { view, close, finish } = useRecoverable(props)
  const { open, plan, nameOf, onApply } = view
  const [wall, setWall] = useState('')
  const [real, setReal] = useState('')
  const [error, setError] = useState<string>()

  useEffect(() => {
    if (!props.open) return
    setWall('')
    setReal('')
    setError(undefined)
  }, [props.open])

  const options = plan.floors.flatMap((f) =>
    roomsOf(plan.shapes, f.id).flatMap(({ shapes }) =>
      shapes.flatMap((s, i) => {
        const name = shapes.length > 1 ? `${nameOf(s)}, tramo ${i + 1}` : nameOf(s)
        return [
          ...(s.widthSource === 'estimated' ? [{ value: `width:${s.id}`, mm: s.width, label: `${name}, ancho ${marked(s.width, s.widthSource)}` }] : []),
          ...(s.depthSource === 'estimated' ? [{ value: `depth:${s.id}`, mm: s.depth, label: `${name}, fondo ${marked(s.depth, s.depthSource)}` }] : []),
        ]
      }),
    ),
  )
  // Cuanto más larga la pared, menos pesa el error al medirla.
  const chosen = wall || ([...options].sort((a, b) => b.mm - a.mm)[0]?.value ?? '')

  async function apply() {
    const r = readMeters(real, LIMITS.room)
    if ('error' in r) return setError(r.error)
    const [axis, shapeId] = [chosen.slice(0, 5) as Axis, chosen.slice(6)]
    await onApply((p) => adjustScale(p, { shapeId, axis, real: r.mm }))
    finish()
  }

  return (
    <Sheet
      open={open}
      onClose={() => close(!!real, () => (setWall(wall), setReal(real)))}
      title="Ajustar la escala"
      footer={
        <div className="add-sheet__actions">
          <Button disabled={!chosen} onClick={() => void apply()}>
            Ajustar
          </Button>
        </div>
      }
    >
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault()
          void apply()
        }}
      >
        <p className="section-note">Mide una pared, mejor una larga. Todo lo estimado cambia en la misma proporción.</p>
        <SelectField label="Qué pared has medido" value={chosen} options={options} onChange={(e) => setWall(e.target.value)} />
        <MeterField
          label="Cuánto mide de verdad"
          value={real}
          error={error}
          onChange={(v) => {
            setReal(v)
            setError(undefined)
          }}
        />
        <button type="submit" hidden />
      </form>
    </Sheet>
  )
}
