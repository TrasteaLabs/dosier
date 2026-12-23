import { useState } from 'react'
import { Chip } from '../../core/ui/components'
import { flipPlan, rotatePlan } from '../../modules/home/plan/geometry'
import { HouseBody } from '../../modules/home/plan/HouseScreen'
import type { Plan } from '../../modules/home/plan/types'
import { namer } from '../../modules/home/plan/view'
import { PLANS } from './plans'

const STATES: Record<string, Plan> = {
  normal: PLANS.normal,
  volteado: flipPlan(PLANS.normal),
  girado: rotatePlan(PLANS.normal),
  extremo: PLANS.extremo,
  grande: PLANS.grande,
  'por revisar': PLANS['por revisar'],
  vacío: PLANS.vacío,
  'sin 3D': PLANS.normal,
}
const cannot = () => Promise.reject(new Error('Sin 3D, a propósito'))

/** La maqueta en cada estado, con las casas inventadas del plano. */
export function HouseDemo() {
  const [state, setState] = useState('normal')
  return (
    <section aria-label="Maqueta">
      <div className="chip-row">
        {Object.keys(STATES).map((k) => (
          <Chip key={k} selected={k === state} onClick={() => setState(k)}>
            {k}
          </Chip>
        ))}
      </div>
      <HouseBody
        key={state}
        data={{ plan: STATES[state], locations: [], counts: new Map(), previous: null, nameOf: namer([]) }}
        load={state === 'sin 3D' ? cannot : undefined}
      />
    </section>
  )
}
