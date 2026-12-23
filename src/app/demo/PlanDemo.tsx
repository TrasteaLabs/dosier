import { useState } from 'react'
import { Chip } from '../../core/ui/components'
import { adjustScale, flipPlan, rotatePlan } from '../../modules/home/plan/geometry'
import { SAMPLE, floor, shape } from '../../modules/home/plan/samples'
import { PlanBody } from '../../modules/home/plan/PlanScreen'
import type { Plan } from '../../modules/home/plan/types'
import { namer } from '../../modules/home/plan/view'

const LONG: Plan = {
  floors: [floor('l', 0, { name: 'Planta baja con un nombre larguísimo' })],
  shapes: Array.from({ length: 24 }, (_, i) =>
    shape(`Estancia con un nombre que no cabe ${i + 1}`, 'l', [(i % 6) * 1700, Math.floor(i / 6) * 2100, 1600, 2000], { widthSource: i % 2 ? 'measured' : 'assumed' }),
  ),
  openings: [],
}
/** Un solape, una puerta que no cabe y una habitación que ya no existe. */
const BROKEN: Plan = {
  floors: [floor('b', 0, { name: 'Planta baja' })],
  shapes: [shape('Cocina', 'b', [0, 0, 3000, 3000]), shape('Baño', 'b', [2880, 0, 2000, 3000]), shape('x', 'b', [0, 3100, 4880, 1200], { locationId: 'ya-no-esta', label: null })],
  openings: [{ id: 'd', shapeId: 'Baño', side: 'bottom', kind: 'door', offset: 1500, width: 800, height: 2030, sill: 0, source: 'measured' }],
}
const PLANS: Record<string, Plan> = {
  normal: SAMPLE,
  volteado: flipPlan(SAMPLE),
  girado: rotatePlan(SAMPLE),
  escala: adjustScale({ ...LONG, shapes: LONG.shapes.map((s) => ({ ...s, widthSource: 'estimated' })) }, { shapeId: LONG.shapes[0].id, axis: 'width', real: 2000 }),
  extremo: LONG,
  'por revisar': BROKEN,
  vacío: { floors: [], shapes: [], openings: [] },
}

/** El plano de la casa en cada estado, con casas inventadas. */
export function PlanDemo() {
  const [state, setState] = useState('normal')
  return (
    <section aria-label="Plano">
      <div className="chip-row">
        {Object.keys(PLANS).map((k) => (
          <Chip key={k} selected={k === state} onClick={() => setState(k)}>
            {k}
          </Chip>
        ))}
      </div>
      <PlanBody key={state} data={{ plan: PLANS[state], locations: [], counts: new Map(), previous: null, nameOf: namer([]) }} />
    </section>
  )
}
