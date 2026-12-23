import { useMemo } from 'react'
import { useDbQuery } from '../../../core/services'
import { countItemsBy, listLocations } from '../../inventory/repo'
import { loadPlan, previousPlan } from './repo'
import { namer } from './view'

/** El plano con lo que hace falta para nombrarlo: las habitaciones y cuántas cosas hay en cada una. */
export function usePlan() {
  const { data } = useDbQuery(['home-plan'], async ({ db }) => ({
    plan: await loadPlan(db),
    locations: await listLocations(db, 'home'),
    counts: await countItemsBy(db, 'home', 'location_id'),
    previous: await previousPlan(db),
  }))
  const locations = data?.locations
  const nameOf = useMemo(() => namer(locations ?? []), [locations])
  return data ? { ...data, nameOf } : null
}

export type PlanData = NonNullable<ReturnType<typeof usePlan>>
