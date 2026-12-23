import { horizontal, leftIsStart, placedOn, TOLERANCE, wallLength } from './geometry.ts'
import { OPPOSITE, roomKey, SIDES, USUAL, type Opening, type PlacedShape, type Plan, type Side } from './types.ts'

/**
 * Las paredes no se guardan: son lo que queda entre los tramos. Esta es la única función que las saca, para el dibujo,
 * los avisos y (en el 009) el 3D, que así no pueden contradecirse.
 */

/** Más separadas que esto, dos estancias no comparten pared. */
export const MAX_WALL = 500
/** Dos tramos de la misma estancia más juntos que esto no tienen pared en medio. */
const OPEN_GAP = 200

export interface WallSegment {
  shapeId: string
  side: Side
  /** Desde y hasta dónde, a lo largo de la pared, contando como los huecos. */
  from: number
  to: number
  /** La vecina, o null si da al exterior. */
  neighborId: string | null
  /** El grueso: lo que las separa o, por fuera, el de costumbre. */
  thickness: number
  /** Entre dos tramos de la misma estancia no hay pared. */
  open: boolean
}

/** Dónde empieza un lado (a lo largo) y en qué línea está (a lo ancho), en coordenadas del plano. */
const lineOf = (s: PlacedShape, side: Side) => ({
  start: horizontal(side) ? s.x : s.y,
  line: side === 'top' ? s.y : side === 'bottom' ? s.y + s.depth : side === 'left' ? s.x : s.x + s.width,
})

/** Lo que separa ese lado de otro tramo (negativo si se pisan). */
export function distance(s: PlacedShape, side: Side, other: PlacedShape): number {
  const gap = lineOf(other, OPPOSITE[side]).line - lineOf(s, side).line
  return side === 'top' || side === 'left' ? -gap : gap
}

/** Las paredes de cada tramo, partidas donde cambia lo que hay al otro lado. Todos, de la misma planta. */
export function wallsOf(shapes: PlacedShape[]): WallSegment[] {
  return shapes.flatMap((s) => SIDES.flatMap((side) => sideOf(s, side, shapes)))
}

function sideOf(s: PlacedShape, side: Side, shapes: PlacedShape[]): WallSegment[] {
  const length = wallLength(s, side)
  const { start } = lineOf(s, side)
  const near = shapes.flatMap((other) => {
    if (other.id === s.id) return []
    const gap = distance(s, side, other)
    if (gap < -MAX_WALL / 2 || gap > MAX_WALL) return []
    const at = lineOf(other, side).start - start
    const end = at + wallLength(other, side)
    // Unos milímetros de diferencia en una esquina no son otro trozo de pared.
    const from = at <= TOLERANCE ? 0 : at
    const to = end >= length - TOLERANCE ? length : end
    return to - from > TOLERANCE ? [{ other, gap, from, to }] : []
  })
  const cuts = [...new Set([0, length, ...near.flatMap((n) => [n.from, n.to])])].sort((a, b) => a - b)
  const out: WallSegment[] = []
  for (let i = 0; i + 1 < cuts.length; i++) {
    const [from, to] = [cuts[i], cuts[i + 1]]
    // Si hay varias enfrente, la que está más cerca.
    const n = near.filter((x) => x.from <= from && x.to >= to).sort((a, b) => Math.abs(a.gap) - Math.abs(b.gap))[0]
    const segment: WallSegment = {
      shapeId: s.id,
      side,
      from,
      to,
      neighborId: n?.other.id ?? null,
      thickness: n ? Math.max(0, n.gap) : USUAL.outerWall,
      open: !!n && roomKey(n.other) === roomKey(s) && n.gap <= OPEN_GAP,
    }
    const last = out.at(-1)
    if (last && last.neighborId === segment.neighborId) last.to = to
    else out.push(segment)
  }
  // Entre dos vecinas asoma el canto del muro que las separa: es pared interior, no exterior.
  return out.filter((w, i) => {
    const before = out[i - 1]
    if (w.neighborId || !before?.neighborId || !out[i + 1]?.neighborId || w.to - w.from > MAX_WALL) return true
    before.to = w.to
    return false
  })
}

/** Las paredes de cada lado, a mano: se preguntan muchas veces sobre la misma lista. */
const bySide = new WeakMap<WallSegment[], Map<string, WallSegment[]>>()
function segmentsAt(walls: WallSegment[], shapeId: string, side: Side): WallSegment[] {
  let index = bySide.get(walls)
  if (!index) {
    index = new Map()
    for (const w of walls) {
      const key = `${w.side} ${w.shapeId}`
      const list = index.get(key)
      if (list) list.push(w)
      else index.set(key, [w])
    }
    bySide.set(walls, index)
  }
  return index.get(`${side} ${shapeId}`) ?? []
}

/** El trozo de pared en el que está un hueco (por su mitad), o null si se sale de ella. */
export function wallAt(walls: WallSegment[], o: Pick<Opening, 'shapeId' | 'side' | 'offset' | 'width'>): WallSegment | null {
  const middle = o.offset + o.width / 2
  return segmentsAt(walls, o.shapeId, o.side).find((w) => middle >= w.from && middle <= w.to) ?? null
}

/** Las vecinas de un lado, de más a menos pared compartida. */
export function neighborsAt(walls: WallSegment[], shapeId: string, side: Side): string[] {
  const shared = new Map<string, number>()
  for (const w of walls) if (w.shapeId === shapeId && w.side === side && w.neighborId) shared.set(w.neighborId, (shared.get(w.neighborId) ?? 0) + w.to - w.from)
  return [...shared].sort((a, b) => b[1] - a[1]).map(([id]) => id)
}

/** La distancia que se teclea («desde la esquina izquierda, mirando la pared desde dentro») a la que se guarda, y al revés. */
export function offsetFromLeft(length: number, side: Side, fromLeft: number, width: number): number {
  return leftIsStart(side) ? fromLeft : length - fromLeft - width
}

/** Los huecos que dan a un tramo, con lo que hay al otro lado: los suyos y los que se apuntaron desde la vecina. */
export function openingsAround(plan: Plan, shapeId: string): { opening: Opening; otherId: string | null }[] {
  const shape = plan.shapes.find((s) => s.id === shapeId)
  if (!shape) return []
  const walls = wallsOf(placedOn(plan.shapes, shape.floorId))
  return plan.openings.flatMap((opening) => {
    const neighbor = wallAt(walls, opening)?.neighborId ?? null
    if (opening.shapeId === shapeId) return [{ opening, otherId: neighbor }]
    return neighbor === shapeId ? [{ opening, otherId: opening.shapeId }] : []
  })
}
