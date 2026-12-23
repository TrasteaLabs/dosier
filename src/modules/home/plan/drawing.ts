import { boundsOf, floorBelow, floorOffsets, horizontal, placedOn, roomsOf, type Rect } from './geometry.ts'
import { USUAL, type Opening, type PlacedShape, type Plan, type ShapeKind, type Side } from './types.ts'
import { wallAt, wallsOf } from './walls.ts'

/** Lo que hay que dibujar de una planta, en milímetros y ya en orden. Sin pantalla: lo pinta PlanDrawing.tsx. */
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

/* ─────────── Etiquetas ─────────── */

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
