import { useState } from 'react'
import { Chip } from '../../core/ui/components'
import { PlanBody } from '../../modules/home/plan/PlanScreen'
import { namer } from '../../modules/home/plan/view'
import { PLANS } from './plans'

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
