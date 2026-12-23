import { useMemo } from 'react'
import { useDbQuery } from '../../../core/services'
import { countItemsBy, listCategories, listItems, listLocations, type Category, type Item, type Location } from '../../inventory/repo'
import { loadPlan, previousPlan, type PreviousPlan } from './repo'
import type { Plan, PlanThing } from './types'
import { namer, thingLooks, type NameOf, type ThingLook } from './view'

/** El plano con lo que hace falta para nombrarlo: las habitaciones, cuántas cosas hay en cada una y las cosas en uso. */
export interface PlanData {
  plan: Plan
  locations: Location[]
  counts: Map<string | null, number>
  previous: PreviousPlan | null
  items: Item[]
  categories: Category[]
  nameOf: NameOf
  looks: ThingLook
  /** Si algo se enseña: los muebles sueltos, siempre; una cosa guardada, mientras siga en uso. */
  inUse: (t: PlanThing) => boolean
}

type Loaded = Omit<PlanData, 'nameOf' | 'looks' | 'inUse'>

/** Lo que ya no está (vendido, regalado, tirado o borrado) no se enseña, aunque su sitio siga guardado. */
export function planData({ plan, locations = [], counts = new Map(), previous = null, items = [], categories = [] }: Partial<Loaded> & { plan: Plan }): PlanData {
  const here = new Set(items.map((i) => i.id))
  const inUse = (t: PlanThing) => !t.itemId || here.has(t.itemId)
  return {
    plan: { ...plan, things: plan.things.filter(inUse) },
    locations, counts, previous, items, categories,
    nameOf: namer(locations),
    looks: thingLooks(items, categories),
    inUse,
  }
}

export function usePlan(): PlanData | null {
  const { data } = useDbQuery(
    ['home-plan'],
    async ({ db }): Promise<Loaded> => ({
      plan: await loadPlan(db),
      locations: await listLocations(db, 'home'),
      counts: await countItemsBy(db, 'home', 'location_id'),
      previous: await previousPlan(db),
      items: await listItems(db, { module: 'home' }),
      categories: await listCategories(db, 'home'),
    }),
  )
  return useMemo(() => (data ? planData(data) : null), [data])
}
