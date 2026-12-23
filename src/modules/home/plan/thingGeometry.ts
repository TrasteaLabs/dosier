import { footprint, placedOn, TOLERANCE, type Rect } from './geometry.ts'
import { isFlat } from './things.ts'
import { isPlaced, isPut, isSized, roomKey, type PlacedShape, type Plan, type PlanThing, type PutThing, type Rotation, type Shape } from './types.ts'

/**
 * Las cuentas de lo que hay dentro de las estancias: que no se salga, que se pegue a las paredes, que pase de una a otra.
 * Una cosa puede estar a caballo entre dos tramos de la misma estancia; su tramo es aquel en el que cae su centro.
 */

interface Point {
  x: number
  y: number
}
interface Size {
  width: number
  depth: number
}

/* ─────────── Dónde cabe ─────────── */

/** Los tramos de la misma estancia. Una sin colocar está sola, con su esquina en el cero. */
const piecesOf = (plan: Plan, shape: Shape): PlacedShape[] =>
  isPlaced(shape) ? placedOn(plan.shapes, shape.floorId).filter((s) => roomKey(s) === roomKey(shape)) : [{ ...shape, x: 0, y: 0 }]

/** Los bordes de los tramos, contando como uno los que solo separa el error de medir. */
function edges(starts: number[], ends: number[]): number[] {
  const all = [...starts.map((v) => ({ v, start: true })), ...ends.map((v) => ({ v, start: false }))].sort((a, b) => a.v - b.v)
  const groups: (typeof all)[] = []
  for (const e of all) {
    const last = groups.at(-1)
    if (last && e.v - last[0].v <= TOLERANCE) last.push(e)
    else groups.push([e])
  }
  return groups.map((g) => (g.every((e) => e.start) ? g.at(-1)!.v : g[0].v))
}

/** El suelo de una estancia, como todos los rectángulos lo más grandes posible que caben en ella (se solapan). */
export function freeRects(pieces: Rect[]): Rect[] {
  const xs = edges(pieces.map((p) => p.x), pieces.map((p) => p.x + p.width))
  const ys = edges(pieces.map((p) => p.y), pieces.map((p) => p.y + p.depth))
  const covered = ys.slice(1).map((y, r) =>
    xs.slice(1).map((x, c) => {
      const [mx, my] = [(x + xs[c]) / 2, (y + ys[r]) / 2]
      return pieces.some((p) => mx > p.x && mx < p.x + p.width && my > p.y && my < p.y + p.depth)
    }),
  )
  const out: Rect[] = []
  for (let from = 0; from < xs.length - 1; from++)
    for (let to = from + 1; to < xs.length; to++) {
      let top = -1
      for (let r = 0; r <= covered.length; r++) {
        const open = r < covered.length && covered[r].slice(from, to).every(Boolean)
        if (open && top < 0) top = r
        if (open || top < 0) continue
        out.push({ x: xs[from], y: ys[top], width: xs[to] - xs[from], depth: ys[r] - ys[top] })
        top = -1
      }
    }
  const within = (a: Rect, b: Rect) => a.x >= b.x && a.y >= b.y && a.x + a.width <= b.x + b.width && a.y + a.depth <= b.y + b.depth
  return out.filter((r) => !out.some((o) => o !== r && within(r, o)))
}

const holds = (r: Rect, size: Size, c: Point) =>
  c.x - size.width / 2 >= r.x - TOLERANCE &&
  c.x + size.width / 2 <= r.x + r.width + TOLERANCE &&
  c.y - size.depth / 2 >= r.y - TOLERANCE &&
  c.y + size.depth / 2 <= r.y + r.depth + TOLERANCE

const clamp = (c: number, from: number, length: number, own: number) => (own >= length ? from + length / 2 : Math.min(from + length - own / 2, Math.max(from + own / 2, c)))

/** El sitio más cercano a `c` en el que cabe entera. Si no cabe en ninguno, centrada donde menos sobresale. */
function nearest(rects: Rect[], size: Size, c: Point): Point {
  let best = { over: Infinity, far: Infinity, at: c }
  for (const r of rects) {
    const extra = Math.max(0, size.width - r.width) + Math.max(0, size.depth - r.depth)
    const over = extra <= TOLERANCE ? 0 : extra
    const at = { x: clamp(c.x, r.x, r.width, size.width), y: clamp(c.y, r.y, r.depth, size.depth) }
    const far = Math.hypot(at.x - c.x, at.y - c.y)
    if (over < best.over || (over === best.over && far < best.far)) best = { over, far, at }
  }
  return best.at
}

/* ─────────── De la planta a su tramo ─────────── */

const shapeOf = (plan: Plan, t: PlanThing) => (t.shapeId === null ? undefined : plan.shapes.find((s) => s.id === t.shapeId))
const originOf = (s: Shape): Point => (isPlaced(s) ? { x: s.x, y: s.y } : { x: 0, y: 0 })

/** Los muebles y las cosas de una estancia, con todos sus tramos. */
export function thingsIn(plan: Plan, shape: Shape): PlanThing[] {
  const pieces = new Set(plan.shapes.filter((s) => roomKey(s) === roomKey(shape) && isPlaced(s)).map((s) => s.id))
  return plan.things.filter((t) => t.shapeId !== null && pieces.has(t.shapeId))
}

/** Su centro en la planta. null si está por colocar, ella o su estancia. */
export function centerOf(plan: Plan, t: PlanThing): Point | null {
  const s = shapeOf(plan, t)
  return s && isPlaced(s) && isPut(t) ? { x: s.x + t.x, y: s.y + t.y } : null
}

const rectAt = (c: Point, size: Size): Rect => ({ x: c.x - size.width / 2, y: c.y - size.depth / 2, ...size })

/** Lo que ocupa en la planta. */
export function thingRect(plan: Plan, t: PlanThing): Rect | null {
  const c = centerOf(plan, t)
  return c && rectAt(c, footprint(t))
}

const distance = (p: Rect, c: Point) => Math.hypot(Math.max(p.x - c.x, 0, c.x - p.x - p.width), Math.max(p.y - c.y, 0, c.y - p.y - p.depth))

/** La deja en ese punto de la planta, apuntada en el tramo en el que cae; si vale el que tenía, en ese. */
function put(t: PlanThing, pieces: PlacedShape[], c: Point): PutThing {
  const own = pieces.find((p) => p.id === t.shapeId)
  const piece = own && distance(own, c) === 0 ? own : pieces.reduce((a, b) => (distance(b, c) < distance(a, c) ? b : a))
  return { ...t, shapeId: piece.id, x: Math.round(c.x - piece.x), y: Math.round(c.y - piece.y) }
}

const same = (a: PlanThing, b: PlanThing) => a.shapeId === b.shapeId && a.x === b.x && a.y === b.y

/* ─────────── Que nada se salga ─────────── */

/** Si cabe entera donde está. Una marca siempre cabe. */
export function fits(plan: Plan, t: PlanThing): boolean {
  const s = shapeOf(plan, t)
  if (!s || !isPut(t) || !isSized(t)) return true
  const o = originOf(s)
  return freeRects(piecesOf(plan, s)).some((r) => holds(r, footprint(t), { x: o.x + t.x, y: o.y + t.y }))
}

/**
 * Mete en su estancia lo que se haya quedado fuera (al corregir una medida, al girarla, al traerla de un fichero). Lo que
 * ya estaba dentro no se toca. Lo que no cabe se queda centrado, y es un aviso.
 */
export function settleThings(plan: Plan): Plan {
  const shapes = new Map(plan.shapes.map((s) => [s.id, s]))
  const rooms = new Map<string, { pieces: PlacedShape[]; rects: Rect[] }>()
  let moved = false
  const things = plan.things.map((t) => {
    const s = t.shapeId === null ? undefined : shapes.get(t.shapeId)
    if (!s || !isPut(t)) return t
    const key = isPlaced(s) ? roomKey(s) : s.id
    const room = rooms.get(key) ?? { pieces: piecesOf(plan, s), rects: freeRects(piecesOf(plan, s)) }
    rooms.set(key, room)
    const o = originOf(s)
    const c = { x: o.x + t.x, y: o.y + t.y }
    const size = footprint(t)
    const next = put(t, room.pieces, room.rects.some((r) => holds(r, size, c)) ? c : nearest(room.rects, size, c))
    if (same(t, next)) return t
    moved = true
    return next
  })
  return moved ? { ...plan, things } : plan
}

/* ─────────── Mover ─────────── */

const replace = (plan: Plan, next: PlanThing): Plan => ({ ...plan, things: plan.things.map((t) => (t.id === next.id ? next : t)) })

/** Hasta dónde llega el imán si no se dice otra cosa. */
export const SNAP = 100

/** El borde más cercano al que pegarse en un eje, o ninguno. */
const pull = (c: number, targets: number[], reach: number) =>
  targets.reduce<number | null>((best, t) => (Math.abs(t - c) <= reach && (best === null || Math.abs(t - c) < Math.abs(best - c)) ? t : best), null)

/** Se pega a las paredes que tenga cerca y, si no, a los lados de los muebles de al lado. */
function magnet(plan: Plan, t: PlanThing, pieces: PlacedShape[], rects: Rect[], c: Point, reach: number): Point {
  if (!isSized(t) || !reach) return c
  const size = footprint(t)
  const inside = (p: Point) => rects.some((r) => holds(r, size, p))
  const around = rects.filter((r) => holds(r, size, c))
  if (!around.length) return c
  const ids = new Set(pieces.map((p) => p.id))
  const others = plan.things.filter((o) => o.id !== t.id && isSized(o) && !isFlat(o.type) && o.shapeId !== null && ids.has(o.shapeId)).map((o) => thingRect(plan, o)!)
  const axis = (at: Point, pos: 'x' | 'y', side: 'width' | 'depth', cross: 'x' | 'y', crossSide: 'width' | 'depth'): Point => {
    const half = size[side] / 2
    const walls = around.flatMap((r) => [r[pos] + half, r[pos] + r[side] - half])
    const near = isFlat(t.type) ? [] : others.filter((o) => Math.max(o[cross] - (at[cross] + size[crossSide] / 2), at[cross] - size[crossSide] / 2 - (o[cross] + o[crossSide])) <= reach)
    // Pegado a su lado, o a ras de él.
    const sides = near.flatMap((o) => [o[pos] - half, o[pos] + o[side] + half, o[pos] + half, o[pos] + o[side] - half])
    for (const targets of [walls, sides]) {
      const to = pull(at[pos], targets, reach)
      if (to !== null && inside({ ...at, [pos]: to })) return { ...at, [pos]: to }
    }
    return at
  }
  return axis(axis(c, 'x', 'width', 'y', 'depth'), 'y', 'depth', 'x', 'width')
}

/**
 * La suelta en un punto de la planta: con imán, sin salirse de su estancia y, si el punto cae dentro de otra, en esa. Es
 * lo mismo que se ve mientras se arrastra.
 */
export function dropThing(plan: Plan, id: string, floorId: string, to: Point, snap = SNAP): Plan {
  const t = plan.things.find((x) => x.id === id)
  if (!t) return plan
  const under = placedOn(plan.shapes, floorId).filter((s) => distance(s, to) === 0)
  const own = shapeOf(plan, t)
  const home = own && isPlaced(own) && own.floorId === floorId ? own : undefined
  const target = under.find((s) => home && roomKey(s) === roomKey(home)) ?? under[0] ?? home
  if (!target) return plan
  const pieces = piecesOf(plan, target)
  const rects = freeRects(pieces)
  const next = put(t, pieces, magnet(plan, t, pieces, rects, nearest(rects, footprint(t), to), snap))
  return same(t, next) ? plan : replace(plan, { ...next, positionSource: 'estimated' })
}

/** Dónde está algo: su tramo y su centro desde la esquina de ese tramo. */
export type Spot = Pick<PutThing, 'shapeId' | 'x' | 'y'>

/** La deja en un sitio ya decidido. */
export const placeThing = (plan: Plan, id: string, { shapeId, x, y }: Spot): Plan => ({
  ...plan,
  things: plan.things.map((t) => (t.id === id ? { ...t, shapeId, x, y, positionSource: 'estimated' } : t)),
})

/** La corre en línea recta, sin salir de su estancia. Contra la pared, se queda. */
export function nudgeThing(plan: Plan, id: string, dx: number, dy: number): Plan {
  const t = plan.things.find((x) => x.id === id)
  const s = t && shapeOf(plan, t)
  if (!t || !s || !isPut(t)) return plan
  const pieces = piecesOf(plan, s)
  const o = originOf(s)
  const from = { x: o.x + t.x, y: o.y + t.y }
  const to = nearest(freeRects(pieces), footprint(t), { x: from.x + dx, y: from.y + dy })
  if ((!dx && Math.abs(to.x - from.x) > 1) || (!dy && Math.abs(to.y - from.y) > 1)) return plan
  const next = put(t, pieces, { x: dx ? to.x : from.x, y: dy ? to.y : from.y })
  return same(t, next) ? plan : replace(plan, { ...next, positionSource: 'estimated' })
}

/** Un cuarto de vuelta a la derecha sobre su centro. */
export function turnThing(plan: Plan, id: string): Plan {
  const t = plan.things.find((x) => x.id === id)
  return t ? settleThings(replace(plan, { ...t, rotation: ((t.rotation + 90) % 360) as Rotation })) : plan
}

/** Le cambia lo que mide, lo que es o cómo se llama. */
export function changeThing(plan: Plan, id: string, patch: Partial<Pick<PlanThing, 'type' | 'label' | 'width' | 'depth' | 'height' | 'rotation' | 'sizeSource'>>): Plan {
  const t = plan.things.find((x) => x.id === id)
  return t ? settleThings(replace(plan, { ...t, ...patch })) : plan
}

/* ─────────── Poner una nueva ─────────── */

/** Lo que se separan dos marcas recién puestas, en mm: más juntas, una tapa a la otra. */
const MARK_GAP = 700

/** El sitio libre más cercano al centro de la estancia. Si no queda ninguno, el centro. */
export function freeSpot(plan: Plan, shapeId: string, t: PlanThing, gap = isSized(t) ? 0 : MARK_GAP): Spot {
  const shape = plan.shapes.find((s) => s.id === shapeId)!
  const pieces = piecesOf(plan, shape)
  const rects = freeRects(pieces)
  const size = footprint(t)
  const main = pieces.reduce((a, b) => (b.width * b.depth > a.width * a.depth ? b : a))
  const middle = nearest(rects, size, { x: main.x + main.width / 2, y: main.y + main.depth / 2 })
  const ids = new Set(pieces.map((p) => p.id))
  const origin = new Map(pieces.map((p) => [p.id, p]))
  const taken = isFlat(t.type)
    ? []
    : plan.things.filter((o): o is PutThing => o.id !== t.id && isPut(o) && ids.has(o.shapeId) && !isFlat(o.type)).map((o) => {
        const p = origin.get(o.shapeId)!
        const own = footprint(o)
        const side = isSized(o) ? 0 : Math.max(0, 2 * gap - size.width)
        return rectAt({ x: p.x + o.x, y: p.y + o.y }, { width: Math.max(own.width, side), depth: Math.max(own.depth, side) })
      })
  const clear = (c: Point) => {
    const r = rectAt(c, size)
    return !taken.some((o) => Math.min(r.x + r.width, o.x + o.width) - Math.max(r.x, o.x) > 1 && Math.min(r.y + r.depth, o.y + o.depth) - Math.max(r.y, o.y) > 1)
  }
  let best = { far: Infinity, at: middle }
  if (clear(middle)) best = { far: 0, at: middle }
  else
    for (const r of rects) {
      if (size.width > r.width || size.depth > r.depth) continue
      const steps = (from: number, length: number, own: number) => {
        const room = length - own
        const n = Math.min(60, Math.ceil(room / 100))
        return Array.from({ length: n + 1 }, (_, i) => from + own / 2 + (n ? (room * i) / n : 0))
      }
      for (const x of steps(r.x, r.width, size.width))
        for (const y of steps(r.y, r.depth, size.depth)) {
          const far = Math.hypot(x - middle.x, y - middle.y)
          if (far < best.far && clear({ x, y })) best = { far, at: { x, y } }
        }
    }
  if (gap && best.far === Infinity) return freeSpot(plan, shapeId, t, 0)
  const { shapeId: id, x, y } = put({ ...t, shapeId: null }, pieces, best.at)
  return { shapeId: id, x, y }
}
