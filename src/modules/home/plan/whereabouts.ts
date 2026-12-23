import type { Item, Location } from '../../inventory/repo'
import type { Shape } from './types'
import type { PlanData } from './usePlan'

/** Una cosa guardada que en el plano está en una habitación y en su ficha pone otra, o ninguna. */
export interface Elsewhere {
  item: Item
  /** La de su ficha. */
  from: Location | null
  /** La del plano. */
  to: Location
}

/**
 * Si lo que dice el plano no es lo que pone en su ficha. Una estancia que solo está en el plano no dice nada, y lo que es
 * de toda la casa (la fibra, la calefacción) puede tener su marca en cualquier habitación.
 */
export function elsewhere({ items, locations }: Pick<PlanData, 'items' | 'locations'>, itemId: string | null, shape: Shape): Elsewhere | null {
  const item = itemId && items.find((i) => i.id === itemId)
  const to = locations.find((l) => l.id === shape.locationId)
  if (!item || !to || item.locationId === to.id) return null
  const from = locations.find((l) => l.id === item.locationId) ?? null
  return from?.kind === 'whole_home' ? null : { item, from, to }
}
