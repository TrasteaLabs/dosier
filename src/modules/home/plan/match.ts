import { normalizeText } from '../../../core/util'
import type { FileRoom } from './planFile'
import type { Plan } from './types'

/** Con qué habitación de casa casa cada estancia de un fichero. */

/** Una habitación por su id, `ONLY_PLAN` (no se crea nada) o `NEW_ROOM`. Sin elegir, hay más de una candidata. */
export type Choice = string
export const ONLY_PLAN = 'solo'
export const NEW_ROOM = 'nueva'

/**
 * Por el id que traía; si no, por el nombre, y solo cuando no hay duda: ni dos habitaciones de casa ni dos estancias del
 * fichero que se llamen igual. Lo que no casa entra «Solo en el plano».
 */
export function matchRooms(rooms: FileRoom[], locations: { id: string; name: string }[]): Map<string, Choice | null> {
  const out = new Map<string, Choice | null>()
  const known = new Set(locations.map((l) => l.id))
  const taken = new Set<string>()
  for (const r of rooms)
    if (r.locationId && known.has(r.locationId)) {
      out.set(r.groupId, r.locationId)
      taken.add(r.locationId)
    }
  const rest = rooms.filter((r) => !out.has(r.groupId))
  for (const r of rest) {
    const same = (name: string) => normalizeText(name) === normalizeText(r.name)
    const candidates = r.kind === 'stairs' ? [] : locations.filter((l) => !taken.has(l.id) && same(l.name))
    const doubt = candidates.length > 1 || rest.filter((x) => x.kind !== 'stairs' && same(x.name)).length > 1
    out.set(r.groupId, !candidates.length ? ONLY_PLAN : doubt ? null : candidates[0].id)
  }
  return out
}

/** El plano con cada estancia en su habitación. Lo que va a ser habitación nueva sale aparte, para crearlo al guardar. */
export function applyMatch(plan: Plan, rooms: FileRoom[], choices: Map<string, Choice | null>): { plan: Plan; newRooms: string[] } {
  const chosen = new Map(rooms.map((r) => [r.groupId, choices.get(r.groupId) ?? ONLY_PLAN]))
  return {
    plan: {
      ...plan,
      shapes: plan.shapes.map((s) => {
        const c = chosen.get(s.groupId)
        return c && c !== ONLY_PLAN && c !== NEW_ROOM ? { ...s, locationId: c, label: null } : s
      }),
    },
    newRooms: rooms.filter((r) => chosen.get(r.groupId) === NEW_ROOM).map((r) => r.groupId),
  }
}
