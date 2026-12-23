import { isPlaced, isPut, isSized, LIMITS, roomKey, USUAL, type Floor, type Opening, type PlacedShape, type Plan, type PlanThing, type Rotation, type Shape, type Side } from './types.ts'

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

/** A menos de esto de una pared, un mueble está pegado a ella. */
const STUCK = 30

/** Por debajo de esto no es un tabique, sino dos estancias mal arrimadas. */
const THIN_WALL = 50
/** Y por encima, ya no están pared con pared. */
const THICK_WALL = 500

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

/** Lo que ocupa una marca: lo justo para que su icono no se meta en la pared. */
export const MARK = 200

/** Lo que ocupa una cosa en el suelo, tal como está girada. */
export const footprint = (t: PlanThing): { width: number; depth: number } =>
  !isSized(t) ? { width: MARK, depth: MARK } : t.rotation % 180 ? { width: t.depth, depth: t.width } : { width: t.width, depth: t.depth }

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
 * Cambia lo que mide un tramo hacia el lado que se diga y empuja lo que toca más allá (`pushed`). Un tramo sin colocar
 * solo cambia de medida. Un hueco se queda donde estaba en la casa, salvo que su distancia a la esquina se tomara con el
 * metro: entonces la que se conserva es esa. Las plantas de encima tampoco se mueven. Los muebles se quedan donde estaban, y el
 * que iba pegado a la pared que se mueve se va con ella.
 */
export function resizeShape(plan: Plan, shapeId: string, axis: Axis, size: number, grow: Grow): Plan {
  const shape = plan.shapes.find((s) => s.id === shapeId)
  if (!shape) return plan
  const delta = size - shape[axis]
  if (!delta) return plan
  const [pos, over] = axis === 'width' ? (['x', 'overX'] as const) : (['y', 'overY'] as const)
  const openings = plan.openings.map((o) => {
    if (o.shapeId !== shapeId || horizontal(o.side) !== (axis === 'width')) return o
    const moves = o.source === 'measured' ? !leftIsStart(o.side) : grow === 'start'
    return moves ? { ...o, offset: o.offset + delta } : o
  })
  const spot = axis === 'width' ? 'x' : 'y'
  const things = plan.things.map((t) => {
    if (t.shapeId !== shapeId || !isPut(t)) return t
    const half = footprint(t)[axis] / 2
    const before = t[spot] - half <= STUCK
    const after = shape[axis] - t[spot] - half <= STUCK
    const moves = grow === 'start' ? !before || after : after && !before
    return moves ? { ...t, [spot]: t[spot] + delta } : t
  })
  if (!isPlaced(shape)) return { ...plan, openings, things, shapes: plan.shapes.map((s) => (s.id === shapeId ? { ...s, [axis]: size } : s)) }

  const shifts = pushed(placedOn(plan.shapes, shape.floorId), shape, axis, delta, grow)
  const shapes = plan.shapes.map((s) => {
    const by = shifts.get(s.id)
    const next = s.id === shapeId ? { ...s, [axis]: size, [pos]: grow === 'end' ? shape[pos] : shape[pos] - delta } : by && isPlaced(s) ? { ...s, [pos]: s[pos] + by } : s
    if (grow === 'end') return next
    // Se ha movido la esquina por la que se alinean dos plantas: se apunta lo que se aparta, y ninguna se corre.
    const under = restsOn(plan, s)
    const apart = s.id === shapeId ? -delta : under?.shape.id === shapeId ? delta : 0
    return under && apart ? { ...next, overShapeId: under.shape.id, overX: under.x, overY: under.y, [over]: under[pos] + apart } : next
  })
  return { ...plan, openings, things, shapes }
}

/** En qué paredes la esquina izquierda, vista desde dentro, es la de menor coordenada. */
export const leftIsStart = (side: Side) => side === 'top' || side === 'right'

/**
 * Cuánto se corre cada tramo al crecer (o encoger) `shape`. Solo se mueve lo que queda más allá, y lo justo para que cada
 * estancia conserve el muro con lo que tiene justo antes: si dos estancias alineadas dan a la misma, corregir la segunda
 * no la empuja otra vez. Los tramos de una estancia que van uno encima del otro se corren juntos.
 */
function pushed(here: PlacedShape[], shape: PlacedShape, axis: Axis, delta: number, grow: Grow): Map<string, number> {
  const [pos, side, cross] = axis === 'width' ? (['x', 'y', 'depth'] as const) : (['y', 'x', 'width'] as const)
  // Hacia el principio, lo mismo en un espejo.
  const from = (s: PlacedShape) => (grow === 'end' ? s[pos] : -(s[pos] + s[axis]))
  const to = (s: PlacedShape) => from(s) + s[axis]
  const facing = (a: PlacedShape, b: PlacedShape) => Math.min(a[side] + a[cross], b[side] + b[cross]) - Math.max(a[side], b[side]) > TOLERANCE

  const beyond = here.filter((s) => s.id !== shape.id && from(s) >= to(shape) - PUSH_TOLERANCE)
  const bodies = new Map<string, PlacedShape[]>()
  for (const s of beyond) {
    const joined = [...bodies].filter(([, list]) => list.some((o) => roomKey(o) === roomKey(s) && Math.min(to(o), to(s)) - Math.max(from(o), from(s)) > TOLERANCE))
    for (const [key] of joined) bodies.delete(key)
    bodies.set(s.id, [...joined.flatMap(([, list]) => list), s])
  }
  const bodyOf = new Map([...bodies].flatMap(([key, list]) => list.map((s) => [s.id, key] as const)))
  const shift = new Map([...bodies.keys()].map((key) => [key, 0]))
  // El otro tramo de la misma estancia va siempre pegado.
  const glued = new Set([...bodies].filter(([, list]) => list.some((s) => roomKey(s) === roomKey(shape) && facing(s, shape) && Math.abs(from(s) - to(shape)) <= TOLERANCE)).map(([key]) => key))
  for (const key of glued) shift.set(key, delta)

  const before = [...bodies].map(([key, list]) => {
    const near = list.flatMap((s) =>
      here.filter((o) => bodyOf.get(o.id) !== key && from(o) < from(s) && to(o) <= from(s) + PUSH_TOLERANCE && facing(o, s)).map((o) => ({ o, gap: from(s) - to(o), same: roomKey(o) === roomKey(s) })),
    )
    // El muro que hay que conservar es el más fino de los que tiene delante; entre tramos de la misma estancia no hay. Si
    // ya la sujeta otro tramo suyo, lo que sobre del de costumbre es holgura.
    const held = near.some((n) => n.same && n.gap <= TOLERANCE)
    const thinnest = Math.min(...near.filter((n) => !n.same).map((n) => n.gap))
    const wall = held || thinnest < THIN_WALL || thinnest > THICK_WALL ? USUAL.wall : thinnest
    const spare = near.map((n) => n.gap - Math.min(n.gap, n.same ? 0 : wall))
    const least = Math.min(...spare)
    return { key, near: near.map(({ o }, i) => ({ id: o.id, body: bodyOf.get(o.id), spare: spare[i] - least })) }
  })
  for (let round = 0, moved = true; moved && round <= bodies.size; round++) {
    moved = false
    for (const { key, near } of before) {
      if (!near.length || glued.has(key)) continue
      const by = Math.max(...near.map((n) => (n.id === shape.id ? delta : n.body ? shift.get(n.body)! : 0) - n.spare))
      if (by === shift.get(key)) continue
      shift.set(key, by)
      moved = true
    }
  }
  const sign = grow === 'end' ? 1 : -1
  return new Map([...bodyOf].map(([id, key]) => [id, sign * shift.get(key)!]))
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

const turned = (r: number) => ((r % 360) + 360) % 360 as Rotation
const flipThing = (t: PlanThing, s: Shape): PlanThing => (isPut(t) ? { ...t, x: s.width - t.x, rotation: turned(-t.rotation) } : t)
const turnThing = (t: PlanThing, s: Shape): PlanThing => (isPut(t) ? { ...t, x: s.depth - t.y, y: t.x, rotation: turned(t.rotation + 90) } : t)

function mapPlan(plan: Plan, shape: (s: Shape) => Shape, opening: (o: Opening, s: Shape) => Opening, thing: (t: PlanThing, s: Shape) => PlanThing, only?: string): Plan {
  const before = new Map(plan.shapes.map((s) => [s.id, s]))
  return {
    ...plan,
    shapes: plan.shapes.map((s) => (only && s.id !== only ? s : shape(s))),
    openings: plan.openings.map((o) => {
      const s = before.get(o.shapeId)
      return !s || (only && s.id !== only) ? o : opening(o, s)
    }),
    things: plan.things.map((t) => {
      const s = t.shapeId === null ? undefined : before.get(t.shapeId)
      return !s || (only && s.id !== only) ? t : thing(t, s)
    }),
  }
}

/** Como en un espejo, de izquierda a derecha y en todas las plantas. */
export const flipPlan = (plan: Plan): Plan =>
  mapPlan(
    plan,
    (s) => {
      const under = restsOn(plan, s)
      return under ? { ...flipShape(s), overShapeId: under.shape.id, overX: under.shape.width - s.width - under.x || 0, overY: under.y } : flipShape(s)
    },
    flipOpening,
    flipThing,
  )
/** Un cuarto de vuelta a la derecha, todas las plantas. */
export const rotatePlan = (plan: Plan): Plan =>
  mapPlan(
    plan,
    (s) => {
      const under = restsOn(plan, s)
      return under ? { ...turnShape(s), overShapeId: under.shape.id, overX: under.shape.depth - s.depth - under.y || 0, overY: under.x } : turnShape(s)
    },
    turnOpening,
    turnThing,
  )
/** Gira una sola estancia sobre sí misma, con sus huecos. Si está colocada, no cambia de esquina. */
export function rotateShape(plan: Plan, shapeId: string): Plan {
  return mapPlan(plan, (s) => ({ ...turnShape(s), x: s.x, y: s.y }), turnOpening, turnThing, shapeId)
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
  const within = (n: number, { min, max }: { min: number; max: number }) => Math.min(max, Math.max(min, scaled(n)))
  return {
    ...plan,
    shapes: plan.shapes.map((s) => {
      const next = {
        ...s,
        x: s.x === null ? null : scaled(s.x),
        y: s.y === null ? null : scaled(s.y),
        width: s.widthSource === 'estimated' ? within(s.width, LIMITS.room) : s.width,
        depth: s.depthSource === 'estimated' ? within(s.depth, LIMITS.room) : s.depth,
        overX: scaled(s.overX),
        overY: scaled(s.overY),
      }
      return s.id === ref.shapeId ? { ...next, [ref.axis]: ref.real, [`${ref.axis}Source`]: 'measured' } : next
    }),
    openings: plan.openings.map((o) => (o.source === 'estimated' ? { ...o, offset: within(o.offset, LIMITS.offset), width: within(o.width, LIMITS.opening) } : o)),
    // Dónde está cada cosa va con su estancia; lo que mide, solo si también era estimado.
    things: plan.things.map((t) => ({
      ...t,
      ...(isPut(t) ? { x: scaled(t.x), y: scaled(t.y) } : {}),
      ...(isSized(t) && t.sizeSource === 'estimated' ? { width: within(t.width, LIMITS.thing), depth: within(t.depth, LIMITS.thing) } : {}),
    })),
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
 * Sobre qué tramo va este. Si el que tenía apuntado ya no está (se importó otra vez la planta de abajo), a una escalera le
 * vale la de abajo, si solo hay una.
 */
export function underOf(plan: Plan, shape: Shape): Shape | null {
  if (!shape.overShapeId) return null
  const own = plan.shapes.find((s) => s.id === shape.overShapeId)
  if (own || shape.kind !== 'stairs') return own ?? null
  const floor = plan.floors.find((f) => f.id === shape.floorId)
  const below = floor && floorBelow(plan.floors, floor)
  return below ? onlyStairs(plan.shapes, below.id) : null
}

/** Lo mismo, con lo que se aparta de su esquina. Sobre otra escalera que la apuntada, una encima de la otra. */
export function restsOn(plan: Plan, shape: Shape): { shape: Shape; x: number; y: number } | null {
  const under = underOf(plan, shape)
  if (!under) return null
  return under.id === shape.overShapeId ? { shape: under, x: shape.overX, y: shape.overY } : { shape: under, x: 0, y: 0 }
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
      const rest = restsOn(plan, s)
      const under = rest?.shape
      const base = under && offsets.get(under.floorId)
      if (!rest || !under || !base || !isPlaced(under)) continue
      offset = { x: base.x + under.x + rest.x - s.x, y: base.y + under.y + rest.y - s.y }
      break
    }
    offsets.set(floor.id, offset)
  }
  return offsets
}
