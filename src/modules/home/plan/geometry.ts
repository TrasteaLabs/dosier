import { isPlaced, roomKey, USUAL, type Floor, type Opening, type PlacedShape, type Plan, type Shape, type Side } from './types.ts'

/**
 * Las cuentas del plano, sin base de datos ni pantalla. Lo que cambia el plano recibe uno y devuelve otro; quien lo
 * guarda escribe solo las diferencias (repo.ts).
 */

export type Axis = 'width' | 'depth'
/** Por dónde crece un tramo: `start`, por su lado izquierdo o de arriba; `end`, por el derecho o de abajo. */
export type Grow = 'start' | 'end'
export type Align = 'start' | 'center' | 'end'

export interface Rect {
  x: number
  y: number
  width: number
  depth: number
}

/** Menos que esto es el error de medir, no un solape ni un hueco. */
export const TOLERANCE = 20
/** Al empujar, lo que asoma menos que esto por delante del borde también está «más allá». */
const PUSH_TOLERANCE = 150

export const horizontal = (side: Side) => side === 'top' || side === 'bottom'
/** Lo que mide la pared de ese lado. */
export const wallLength = (s: Pick<Shape, 'width' | 'depth'>, side: Side) => (horizontal(side) ? s.width : s.depth)

export function boundsOf(rects: Rect[]): Rect | null {
  if (!rects.length) return null
  const x = Math.min(...rects.map((r) => r.x))
  const y = Math.min(...rects.map((r) => r.y))
  return { x, y, width: Math.max(...rects.map((r) => r.x + r.width)) - x, depth: Math.max(...rects.map((r) => r.y + r.depth)) - y }
}

export const placedOn = (shapes: Shape[], floorId: string): PlacedShape[] => shapes.filter((s): s is PlacedShape => s.floorId === floorId && isPlaced(s))

/* ─────────── Colocar ─────────── */

/** Dónde queda un tramo pegado a otro: en qué lado, a qué altura de esa pared y con qué muro en medio. */
export function joinTo(
  neighbor: Rect,
  side: Side,
  align: Align,
  size: { width: number; depth: number },
  { wall = USUAL.wall as number, shift = 0 }: { wall?: number; shift?: number } = {},
): { x: number; y: number } {
  const along = (from: number, room: number, own: number) => from + shift + (align === 'start' ? 0 : align === 'end' ? room - own : Math.round((room - own) / 2))
  if (horizontal(side))
    return {
      x: along(neighbor.x, neighbor.width, size.width),
      y: side === 'top' ? neighbor.y - wall - size.depth : neighbor.y + neighbor.depth + wall,
    }
  return {
    x: side === 'left' ? neighbor.x - wall - size.width : neighbor.x + neighbor.width + wall,
    y: along(neighbor.y, neighbor.depth, size.depth),
  }
}

export interface Placement {
  neighborId: string
  side: Side
  align: Align
  /** Girada un cuarto de vuelta, con sus huecos. */
  turned?: boolean
  wall?: number
  shift?: number
}

/** Pega un tramo a otro ya colocado. No empuja nada: si pisa algo, es un aviso. */
export function placeShape(plan: Plan, shapeId: string, p: Placement): Plan {
  const neighbor = plan.shapes.find((s) => s.id === p.neighborId)
  if (!neighbor || !isPlaced(neighbor) || neighbor.id === shapeId) return plan
  const from = p.turned ? rotateShape(plan, shapeId) : plan
  return {
    ...from,
    shapes: from.shapes.map((s) => (s.id === shapeId ? { ...s, ...joinTo(neighbor, p.side, p.align, s, { wall: p.wall, shift: p.shift }), positionSource: 'estimated' } : s)),
  }
}

/** El muro con el que se junta: el de costumbre, o ninguno entre dos tramos de la misma estancia. */
export const usualWall = (a: Shape, b: Shape) => (roomKey(a) === roomKey(b) ? 0 : USUAL.wall)

/* ─────────── Corregir una medida ─────────── */

/**
 * Cambia lo que mide un tramo hacia el lado que se diga y empuja lo que queda más allá en su planta. Un tramo sin
 * colocar solo cambia de medida. Los huecos se quedan donde estaban en la casa: si crece por la izquierda, los de arriba
 * y abajo se corren con ella.
 */
export function resizeShape(plan: Plan, shapeId: string, axis: Axis, size: number, grow: Grow): Plan {
  const shape = plan.shapes.find((s) => s.id === shapeId)
  if (!shape) return plan
  const delta = size - shape[axis]
  if (!delta) return plan
  const pos = axis === 'width' ? 'x' : 'y'
  const openings =
    grow === 'end'
      ? plan.openings
      : plan.openings.map((o) => (o.shapeId === shapeId && horizontal(o.side) === (axis === 'width') ? { ...o, offset: o.offset + delta } : o))
  if (!isPlaced(shape)) return { ...plan, openings, shapes: plan.shapes.map((s) => (s.id === shapeId ? { ...s, [axis]: size } : s)) }

  const start = shape[pos]
  const end = start + shape[axis]
  const shapes = plan.shapes.map((s) => {
    if (s.id === shapeId) return { ...s, [axis]: size, [pos]: grow === 'end' ? start : start - delta }
    if (s.floorId !== shape.floorId || !isPlaced(s)) return s
    if (grow === 'end' && s[pos] >= end - PUSH_TOLERANCE) return { ...s, [pos]: s[pos] + delta }
    if (grow === 'start' && s[pos] + s[axis] <= start + PUSH_TOLERANCE) return { ...s, [pos]: s[pos] - delta }
    return s
  })
  return { ...plan, openings, shapes }
}

export const moveShape = (plan: Plan, shapeId: string, dx: number, dy: number): Plan => ({
  ...plan,
  shapes: plan.shapes.map((s) => (s.id === shapeId && isPlaced(s) ? { ...s, x: s.x + dx, y: s.y + dy } : s)),
})

/* ─────────── Voltear y girar ─────────── */

// `|| 0`: que un cero no salga negativo.
const flipShape = (s: Shape): Shape => (isPlaced(s) ? { ...s, x: -(s.x + s.width) || 0 } : s)

const flipOpening = (o: Opening, s: Shape): Opening =>
  horizontal(o.side) ? { ...o, offset: s.width - o.offset - o.width } : { ...o, side: o.side === 'left' ? 'right' : 'left' }

/** Un cuarto de vuelta a la derecha: lo de arriba pasa a la derecha. */
const turnShape = (s: Shape): Shape => ({
  ...s,
  ...(isPlaced(s) ? { x: -(s.y + s.depth) || 0, y: s.x } : {}),
  width: s.depth,
  depth: s.width,
  widthSource: s.depthSource,
  depthSource: s.widthSource,
})
const TURN: Record<Side, Side> = { top: 'right', right: 'bottom', bottom: 'left', left: 'top' }
const turnOpening = (o: Opening, s: Shape): Opening => ({ ...o, side: TURN[o.side], offset: horizontal(o.side) ? o.offset : s.depth - o.offset - o.width })

function mapPlan(plan: Plan, shape: (s: Shape) => Shape, opening: (o: Opening, s: Shape) => Opening, only?: string): Plan {
  const before = new Map(plan.shapes.map((s) => [s.id, s]))
  return {
    ...plan,
    shapes: plan.shapes.map((s) => (only && s.id !== only ? s : shape(s))),
    openings: plan.openings.map((o) => {
      const s = before.get(o.shapeId)
      return !s || (only && s.id !== only) ? o : opening(o, s)
    }),
  }
}

/** Como en un espejo, de izquierda a derecha y en todas las plantas. */
export const flipPlan = (plan: Plan): Plan => mapPlan(plan, flipShape, flipOpening)
/** Un cuarto de vuelta a la derecha, todas las plantas. */
export const rotatePlan = (plan: Plan): Plan => mapPlan(plan, turnShape, turnOpening)
/** Gira una sola estancia sobre sí misma, con sus huecos. Si está colocada, no cambia de esquina. */
export function rotateShape(plan: Plan, shapeId: string): Plan {
  return mapPlan(plan, (s) => ({ ...turnShape(s), x: s.x, y: s.y }), turnOpening, shapeId)
}

/* ─────────── Escala ─────────── */

/** Solo mientras nadie haya medido un ancho o un fondo con el metro: después, cada medida se corrige por su cuenta. */
export const canAdjustScale = (plan: Plan) =>
  plan.shapes.some((s) => s.widthSource === 'estimated' || s.depthSource === 'estimated') && plan.shapes.every((s) => s.widthSource !== 'measured' && s.depthSource !== 'measured')

/**
 * Se sabe lo que mide de verdad una pared: todo lo estimado se reajusta en la misma proporción, con las posiciones. Lo
 * supuesto y las alturas no se tocan. La pared medida queda como tomada con metro.
 */
export function adjustScale(plan: Plan, ref: { shapeId: string; axis: Axis; real: number }): Plan {
  const shape = plan.shapes.find((s) => s.id === ref.shapeId)
  if (!shape || !canAdjustScale(plan)) return plan
  const k = ref.real / shape[ref.axis]
  const scaled = (n: number) => Math.round(n * k) || 0
  return {
    ...plan,
    shapes: plan.shapes.map((s) => {
      const next = {
        ...s,
        x: s.x === null ? null : scaled(s.x),
        y: s.y === null ? null : scaled(s.y),
        width: s.widthSource === 'estimated' ? scaled(s.width) : s.width,
        depth: s.depthSource === 'estimated' ? scaled(s.depth) : s.depth,
      }
      return s.id === ref.shapeId ? { ...next, [ref.axis]: ref.real, [`${ref.axis}Source`]: 'measured' } : next
    }),
    openings: plan.openings.map((o) => (o.source === 'estimated' ? { ...o, offset: scaled(o.offset), width: scaled(o.width) } : o)),
  }
}

/* ─────────── Superficie ─────────── */

/** Superficie interior: la suma de los tramos, sin escaleras ni lo de fuera. */
export const innerArea = (shapes: Shape[]) => shapes.filter((s) => s.kind === 'room').reduce((n, s) => n + s.width * s.depth, 0)

/** Las estancias de una planta con sus tramos, en el orden en que llegaron. */
export function roomsOf(shapes: Shape[], floorId: string): { key: string; shapes: Shape[] }[] {
  const rooms = new Map<string, Shape[]>()
  for (const s of shapes) {
    if (s.floorId !== floorId) continue
    const key = roomKey(s)
    rooms.set(key, [...(rooms.get(key) ?? []), s])
  }
  return [...rooms].map(([key, list]) => ({ key, shapes: list }))
}

/* ─────────── Una planta sobre otra ─────────── */

/** La planta que hay justo debajo, aunque falte alguna en medio. */
export const floorBelow = (floors: Floor[], floor: Floor): Floor | null =>
  floors.filter((f) => f.level < floor.level).sort((a, b) => b.level - a.level)[0] ?? null

/** El tramo que hace de escalera en una planta, si no hay duda de cuál es. */
export function onlyStairs(shapes: Shape[], floorId: string): Shape | null {
  const rooms = roomsOf(shapes.filter((s) => s.kind === 'stairs'), floorId)
  return rooms.length === 1 ? rooms[0].shapes[0] : null
}

/**
 * Sobre qué tramo va este. Si el que tenía apuntado ya no está (se importó otra vez la planta de abajo), vale la
 * escalera de abajo, si solo hay una.
 */
export function underOf(plan: Plan, shape: Shape): Shape | null {
  if (!shape.overShapeId) return null
  const own = plan.shapes.find((s) => s.id === shape.overShapeId)
  if (own) return own
  const floor = plan.floors.find((f) => f.id === shape.floorId)
  const below = floor && floorBelow(plan.floors, floor)
  return below ? onlyStairs(plan.shapes, below.id) : null
}

/**
 * Cuánto hay que correr cada planta para dibujarla sobre las demás. Cada una tiene su propio origen: solo las alinea que
 * un tramo vaya encima de otro. Sin esa relación, no se corre.
 */
export function floorOffsets(plan: Plan): Map<string, { x: number; y: number }> {
  const offsets = new Map<string, { x: number; y: number }>()
  for (const floor of [...plan.floors].sort((a, b) => a.level - b.level)) {
    let offset = { x: 0, y: 0 }
    for (const s of placedOn(plan.shapes, floor.id)) {
      const under = underOf(plan, s)
      const base = under && offsets.get(under.floorId)
      if (!under || !base || !isPlaced(under)) continue
      offset = { x: base.x + under.x - s.x, y: base.y + under.y - s.y }
      break
    }
    offsets.set(floor.id, offset)
  }
  return offsets
}
