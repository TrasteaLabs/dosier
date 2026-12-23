import { boundsOf, floorBelow, floorOffsets, footprint, horizontal, placedOn, roomsOf, type Rect } from './geometry.ts'
import { isFlat } from './things.ts'
import { isPut, isSized, USUAL, type Opening, type PlacedShape, type Plan, type Rotation, type ShapeKind, type Side } from './types.ts'
import { wallAt, wallsOf } from './walls.ts'

/** Lo que hay que dibujar de una planta, en milímetros y ya en orden. Sin pantalla: lo pinta PlanStage.tsx. */
export interface PlanScene {
  frame: Rect
  /** El contorno de la planta de abajo, si se pide. */
  ghost: Rect[]
  walls: Rect[]
  rooms: (Rect & { id: string; kind: ShapeKind; treads: Line[] })[]
  /** El borde de cada pared, para que se vea también donde el muro no tiene grueso. */
  edges: Line[]
  openings: (Rect & { id: string; kind: Opening['kind']; leaf: Line })[]
  /** Una etiqueta por estancia, en su tramo más grande. */
  labels: (Rect & { id: string; kind: ShapeKind })[]
}

export interface SceneThing {
  id: string
  type: string
  /** Su centro. */
  x: number
  y: number
  /** Sin girar. Vacías las dos, una marca. */
  width: number | null
  depth: number | null
  rotation: Rotation
  /** Lo que ocupa, ya girada. */
  box: Rect
}

export interface Line {
  x1: number
  y1: number
  x2: number
  y2: number
}

const MARGIN = 150
/** Un hueco se tiene que ver aunque las dos estancias se toquen. */
const MIN_OPENING = 120
const TREAD = 280

/** Un trozo de pared, de `from` a `to` a lo largo y `thickness` hacia fuera. */
function strip(s: PlacedShape, side: Side, from: number, to: number, thickness: number): Rect {
  if (horizontal(side)) return { x: s.x + from, y: side === 'top' ? s.y - thickness : s.y + s.depth, width: to - from, depth: thickness }
  return { x: side === 'left' ? s.x - thickness : s.x + s.width, y: s.y + from, width: thickness, depth: to - from }
}

function edge(s: PlacedShape, side: Side, from: number, to: number): Line {
  const r = strip(s, side, from, to, 0)
  return { x1: r.x, y1: r.y, x2: r.x + r.width, y2: r.y + r.depth }
}

/** Los peldaños, a lo ancho de la escalera. */
function treads(s: PlacedShape): Line[] {
  const across = s.width >= s.depth
  const long = across ? s.width : s.depth
  const n = Math.min(40, Math.floor(long / TREAD))
  return Array.from({ length: Math.max(0, n - 1) }, (_, i) => {
    const at = Math.round(((i + 1) * long) / n)
    return across ? { x1: s.x + at, y1: s.y, x2: s.x + at, y2: s.y + s.depth } : { x1: s.x, y1: s.y + at, x2: s.x + s.width, y2: s.y + at }
  })
}

export function sceneOf(plan: Plan, floorId: string, { below = false } = {}): PlanScene | null {
  const placed = placedOn(plan.shapes, floorId)
  if (!placed.length) return null
  const byId = new Map(placed.map((s) => [s.id, s]))
  const walls = wallsOf(placed)
  const outside = (id: string) => byId.get(id)!.kind === 'outdoor'

  // Cada pared se alarga su grueso por las puntas, para cerrar las esquinas; lo que sobre lo tapan las estancias.
  const drawn = walls.filter((w) => !w.open && !(outside(w.shapeId) && !w.neighborId))
  const wallRects = drawn.filter((w) => w.thickness > 0).map((w) => strip(byId.get(w.shapeId)!, w.side, w.from - w.thickness, w.to + w.thickness, w.thickness))

  const openings = plan.openings.flatMap((o) => {
    const s = byId.get(o.shapeId)
    if (!s) return []
    const real = wallAt(walls, o)?.thickness ?? USUAL.wall
    const thickness = Math.max(MIN_OPENING, real)
    const r = strip(s, o.side, o.offset, o.offset + o.width, thickness)
    // Si el muro es más fino que lo que se dibuja, el hueco se reparte a los dos lados.
    const back = (thickness - real) / 2
    if (o.side === 'top') r.y += back
    if (o.side === 'bottom') r.y -= back
    if (o.side === 'left') r.x += back
    if (o.side === 'right') r.x -= back
    const flat = horizontal(o.side)
    const leaf = flat ? { x1: r.x, y1: r.y + r.depth / 2, x2: r.x + r.width, y2: r.y + r.depth / 2 } : { x1: r.x + r.width / 2, y1: r.y, x2: r.x + r.width / 2, y2: r.y + r.depth }
    return [{ ...r, id: o.id, kind: o.kind, leaf }]
  })

  const ghost = below ? ghostOf(plan, floorId) : []
  const frame = boundsOf([...placed, ...wallRects, ...ghost])!
  return {
    frame: { x: frame.x - MARGIN, y: frame.y - MARGIN, width: frame.width + 2 * MARGIN, depth: frame.depth + 2 * MARGIN },
    ghost,
    walls: wallRects,
    rooms: placed.map(({ id, kind, x, y, width, depth }, i) => ({ id, kind, x, y, width, depth, treads: kind === 'stairs' ? treads(placed[i]) : [] })),
    edges: drawn.map((w) => edge(byId.get(w.shapeId)!, w.side, w.from, w.to)),
    openings,
    labels: roomsOf(placed, floorId).map(({ shapes }) => {
      const { id, kind, x, y, width, depth } = [...(shapes as PlacedShape[])].sort((a, b) => b.width * b.depth - a.width * a.depth)[0]
      return { id, kind, x, y, width, depth }
    }),
  }
}

/** Los muebles y las cosas de una planta, en el orden en que se pintan: las alfombras debajo y las marcas encima. */
export function thingsOf(plan: Plan, floorId: string): SceneThing[] {
  const shapes = new Map(placedOn(plan.shapes, floorId).map((s) => [s.id, s]))
  const out = plan.things.flatMap((t): SceneThing[] => {
    const s = isPut(t) && shapes.get(t.shapeId)
    if (!s) return []
    const [x, y] = [s.x + t.x!, s.y + t.y!]
    const { width, depth } = footprint(t)
    const sized = isSized(t)
    return [{ id: t.id, type: t.type, x, y, width: sized ? t.width : null, depth: sized ? t.depth : null, rotation: t.rotation, box: { x: x - width / 2, y: y - depth / 2, width, depth } }]
  })
  const rank = (t: SceneThing) => (t.width === null ? 2 : isFlat(t.type) ? 0 : 1)
  const size = (t: SceneThing) => t.box.width * t.box.depth
  return out.sort((a, b) => rank(a) - rank(b) || size(b) - size(a))
}

/** Las estancias de la planta de abajo, corridas para que la escalera coincida. */
function ghostOf(plan: Plan, floorId: string): Rect[] {
  const floor = plan.floors.find((f) => f.id === floorId)
  const under = floor && floorBelow(plan.floors, floor)
  if (!under) return []
  const offsets = floorOffsets(plan)
  const [a, b] = [offsets.get(floorId)!, offsets.get(under.id)!]
  return placedOn(plan.shapes, under.id).map((s) => ({ x: s.x + b.x - a.x, y: s.y + b.y - a.y, width: s.width, depth: s.depth }))
}

/** Qué tramo hay en un punto del dibujo; el último dibujado, si se pisan. */
export const shapeAt = (scene: PlanScene, x: number, y: number): string | null =>
  scene.rooms.findLast((r) => x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.depth)?.id ?? null

/**
 * Qué cosa hay bajo el dedo. Primero las marcas, que son un punto; luego lo más pequeño de lo que se toca de lleno, y si no
 * lo que quede a menos de `reach` (una silla, vista de lejos, es más pequeña que un dedo). Una alfombra solo de lleno.
 */
export function thingAt(things: SceneThing[], x: number, y: number, reach: { mark: number; thing: number }): string | null {
  const far = (t: SceneThing) => Math.hypot(Math.max(t.box.x - x, 0, x - t.box.x - t.box.width), Math.max(t.box.y - y, 0, y - t.box.y - t.box.depth))
  const nearest = (list: { id: string; d: number }[]) => list.sort((a, b) => a.d - b.d)[0]?.id ?? null
  const mark = nearest(things.filter((t) => t.width === null).map((t) => ({ id: t.id, d: Math.hypot(t.x - x, t.y - y) })).filter((t) => t.d <= reach.mark))
  if (mark) return mark
  const sized = things.filter((t) => t.width !== null)
  // Van de mayor a menor y las alfombras primero: la última es la de más arriba.
  const hit = sized.findLast((t) => far(t) === 0)
  if (hit && !isFlat(hit.type)) return hit.id
  return nearest(sized.filter((t) => !isFlat(t.type)).map((t) => ({ id: t.id, d: far(t) })).filter((t) => t.d <= reach.thing)) ?? hit?.id ?? null
}

/* ─────────── Etiquetas ─────────── */

/** Dónde poner el nombre de una estancia para que no caiga sobre un mueble: lo más al centro que se pueda. */
export function labelSpot(room: Rect, text: { width: number; depth: number }, things: Rect[]): { x: number; y: number; over: boolean } {
  const center = { x: room.x + room.width / 2, y: room.y + room.depth / 2 }
  const here = things.filter((t) => t.x < room.x + room.width && t.x + t.width > room.x && t.y < room.y + room.depth && t.y + t.depth > room.y)
  const covered = (x: number, y: number) =>
    here.reduce((n, t) => {
      const w = Math.min(x + text.width / 2, t.x + t.width) - Math.max(x - text.width / 2, t.x)
      const d = Math.min(y + text.depth / 2, t.y + t.depth) - Math.max(y - text.depth / 2, t.y)
      return w > 0 && d > 0 ? n + w * d : n
    }, 0)
  let best = { ...center, area: covered(center.x, center.y), far: 0 }
  const [dx, dy] = [Math.max(0, room.width - text.width) / 2, Math.max(0, room.depth - text.depth) / 2]
  const STEPS = 6
  if (best.area)
    for (let i = -STEPS; i <= STEPS; i++)
      for (let j = -STEPS; j <= STEPS; j++) {
        const [x, y] = [center.x + (dx * i) / STEPS, center.y + (dy * j) / STEPS]
        const area = covered(x, y)
        const far = Math.hypot(x - center.x, y - center.y)
        if (area < best.area || (area === best.area && far < best.far)) best = { x, y, area, far }
      }
  return { x: best.x, y: best.y, over: best.area > 0 }
}

export type LabelStyle = 'full' | 'name' | 'number'

/** Qué cabe en una estancia: su nombre con las medidas, solo el nombre o, si no, un número que se explica en la lista. */
export function labelStyle(
  box: { width: number; height: number },
  text: { name: number; dims: number },
  line: { name: number; dims: number },
): LabelStyle {
  if (text.name > box.width || line.name > box.height) return 'number'
  return text.dims <= box.width && line.name + line.dims <= box.height ? 'full' : 'name'
}
