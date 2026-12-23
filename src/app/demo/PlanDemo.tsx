import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { Chip } from '../../core/ui/components'
import { PlanBody } from '../../modules/home/plan/PlanScreen'
import { planData } from '../../modules/home/plan/usePlan'
import { PLANS } from './plans'

// Una vez cada uno: como en la app, los datos no cambian mientras nadie los toque.
const DATA = Object.fromEntries(Object.entries(PLANS).map(([k, plan]) => [k, planData({ plan })]))

/** El plano de la casa en cada estado, con casas inventadas. `?estado=` abre uno. */
export function PlanDemo() {
  const asked = useSearchParams()[0].get('estado')
  const [state, setState] = useState(asked && asked in PLANS ? asked : 'normal')
  return (
    <section aria-label="Plano">
      <div className="chip-row">
        {Object.keys(PLANS).map((k) => (
          <Chip key={k} selected={k === state} onClick={() => setState(k)}>
            {k}
          </Chip>
        ))}
      </div>
      <PlanBody key={state} data={DATA[state]} />
    </section>
  )
}
