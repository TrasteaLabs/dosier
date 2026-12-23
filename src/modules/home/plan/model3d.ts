import { boundsOf, floorOffsets, horizontal, placedOn, roomsOf, TOLERANCE, wallLength, type Rect } from './geometry.ts'
import { roomKey, USUAL, type Floor, type PlacedShape, type Plan, type ShapeKind, type Side } from './types.ts'
import { distance, wallsOf, type WallSegment } from './walls.ts'

/**
 * La maqueta (decisión 0022): el plano convertido en cajas, en milímetros y sin nada que sepa pintarlas. La `x` del plano
 * es `x`, su `y` es `z` y la altura es `y`: vista desde arriba coincide con el dibujo, sin espejo.
 *
 * Cada planta se corta por todas las líneas de sus tramos, paredes y huecos, y a cada casilla se le pregunta qué hay. Así
 * una pared compartida se levanta una vez, las esquinas quedan cerradas y ninguna caja pisa a otra.
 */

export type PieceKind = 'floor' | 'base' | 'wall' | 'glass' | 'step'

/** Una caja, por su esquina de menores coordenadas. */
export interface Box {
  x: number
  y: number
  z: number
  width: number
  height: number
  depth: number
}

export interface Piece extends Box {
  kind: PieceKind
  floorId: string
  /** El tramo al que pertenece un suelo o un peldaño. */
  shapeId: string | null
  /** Desde qué lados tapa una estancia de dentro: suma de `FROM`. Solo paredes y cristales. */
  hides: number
}

export interface ModelRoom {
  key: string
  floorId: string
  kind: ShapeKind
  shapeIds: string[]
  /** El suelo del tramo más grande, donde va el rótulo, a su altura. */
  spot: { id: string; x: number; y: number; z: number; width: number; depth: number }
}

export interface HouseModel {
  pieces: Piece[]
  floors: { id: string; elevation: number }[]
  rooms: ModelRoom[]
  bounds: Box
}

/** Dónde está quien mira: arriba, a la derecha, abajo o a la izquierda del plano. */
export const FROM = { top: 1, right: 2, bottom: 4, left: 8 } as const

/** Por debajo de esto, la pared entre dos estancias que se tocan (o se pisan) se levanta con este grueso, a medias. */
const MIN_WALL = 60
/** Una pared tapa lo que tiene detrás hasta tantas veces su altura. */
const REACH = 1.5
const GLASS = 40
const RISER = 175

interface Flat {
  x0: number
  x1: number
  z0: number
  z1: number
}
const flat = (r: Rect): Flat => ({ x0: r.x, x1: r.x + r.width, z0: r.y, z1: r.y + r.depth })
const overlap = (a0: number, a1: number, b0: number, b1: number) => Math.min(a1, b1) - Math.max(a0, b0)
const covers = (a: Flat, b: Flat) => overlap(a.x0, a.x1, b.x0, b.x1) > TOLERANCE && overlap(a.z0, a.z1, b.z0, b.z1) > TOLERANCE

/** La maqueta de una planta o, sin decir cuál, la de toda la casa apilada. null si no hay nada colocado. */
export function modelOf(plan: Plan, only?: string): HouseModel | null {
  const floors = [...plan.floors].sort((a, b) => a.level - b.level)
  const offsets = floorOffsets(plan)
  let elevation = 0
  const levels = floors.map((floor) => {
    const offset = offsets.get(floor.id)!
    const shapes = placedOn(plan.shapes, floor.id).map((s) => ({ ...s, x: s.x + offset.x, y: s.y + offset.y }))
    const level = { floor, shapes, elevation: only ? 0 : elevation }
    elevation += floor.height + USUAL.slab
    return level
  })

  const pieces: Piece[] = []
  const rooms: ModelRoom[] = []
  for (const [i, { floor, shapes, elevation }] of levels.entries()) {
    if ((only && floor.id !== only) || !shapes.length) continue
    const stairsAt = (level?: { shapes: PlacedShape[] }) => (level?.shapes ?? []).filter((s) => s.kind === 'stairs').map((s) => flat(rectOf(s)))
    const [under, over] = [stairsAt(levels[i - 1]), stairsAt(levels[i + 1])]
    const meets = (s: PlacedShape, others: Flat[]) => others.some((o) => covers(flat(rectOf(s)), o))
    // Donde llega la escalera de abajo no hay suelo, para que se vea subir. Una planta sola se enseña con el suyo.
    const holes = new Set(only ? [] : shapes.filter((s) => s.kind === 'stairs' && meets(s, under)).map((s) => s.id))
    const at = { floorId: floor.id, elevation }
    pieces.push(...storey(plan, floor, shapes, holes).map((p) => ({ ...p, y: p.y + at.elevation, floorId: at.floorId })))

    for (const { key, shapes: list } of roomsOf(shapes, floor.id)) {
      const parts = list as PlacedShape[]
      const biggest = [...parts].sort((a, b) => b.width * b.depth - a.width * a.depth)[0]
      // La última planta es donde se llega: su escalera no sube a ningún sitio.
      const climbs = biggest.kind === 'stairs' && (parts.some((s) => meets(s, over)) || !parts.some((s) => meets(s, under)))
      const rise = levels[i + 1] ? floor.height + USUAL.slab : heightOf(biggest, floor)
      const steps = climbs ? flight(parts, rise) : []
      pieces.push(...steps.map((p) => ({ ...p, y: p.y + elevation, floorId: floor.id })))
      // Sobre un hueco no hay nada que rotular ni que tocar: la escalera ya lleva su nombre abajo.
      if (parts.every((s) => holes.has(s.id))) continue
      const middle = steps.filter((p) => p.shapeId === biggest.id)
      rooms.push({
        key,
        floorId: floor.id,
        kind: biggest.kind,
        shapeIds: parts.map((s) => s.id),
        spot: { id: biggest.id, x: biggest.x, z: biggest.y, width: biggest.width, depth: biggest.depth, y: elevation + (middle.length ? topOf(middle[middle.length >> 1]) : 0) },
      })
    }
  }
  if (!pieces.length) return null
  const solid = pieces.filter((p) => p.kind !== 'step')
  const ground = boundsOf(solid.map((p) => ({ x: p.x, y: p.z, width: p.width, depth: p.depth })))!
  const y = Math.min(...solid.map((p) => p.y))
  return {
    pieces,
    floors: levels.filter((l) => l.shapes.length && (!only || l.floor.id === only)).map((l) => ({ id: l.floor.id, elevation: l.elevation })),
    rooms,
    bounds: { x: ground.x, y, z: ground.y, width: ground.width, depth: ground.depth, height: Math.max(...solid.map(topOf)) - y },
  }
}

const topOf = (b: Box) => b.y + b.height
const rectOf = (s: PlacedShape): Rect => ({ x: s.x, y: s.y, width: s.width, depth: s.depth })
const heightOf = (s: PlacedShape, floor: Floor) => s.height ?? floor.height

/** Parte una pared a la altura `cut` por encima de su suelo: lo de abajo se queda y lo de arriba se puede quitar. */
export function splitAt(piece: Piece, elevation: number, cut: number): { low: Box | null; high: Box | null } {
  const line = elevation + cut
  const low = Math.min(topOf(piece), line) - piece.y
  const high = topOf(piece) - Math.max(piece.y, line)
  return {
    low: low > 0 ? { ...piece, height: low } : null,
    high: high > 0 ? { ...piece, y: Math.max(piece.y, line), height: high } : null,
  }
}

/* ─────────── Una planta ─────────── */

type Loose = Omit<Piece, 'floorId'>

/** Lo que ocupa una pared a lo ancho, desde el borde de su tramo hacia fuera. Sin redondear: desde los dos lados es la misma. */
function span(gap: number): { from: number; to: number; thin: boolean } {
  return gap >= MIN_WALL ? { from: 0, to: gap, thin: false } : { from: gap / 2 - MIN_WALL / 2, to: gap / 2 + MIN_WALL / 2, thin: true }
}

function strip(s: PlacedShape, side: Side, along: [number, number], across: { from: number; to: number }): Flat {
  if (horizontal(side)) {
    const [z0, z1] = side === 'top' ? [s.y - across.to, s.y - across.from] : [s.y + s.depth + across.from, s.y + s.depth + across.to]
    return { x0: s.x + along[0], x1: s.x + along[1], z0, z1 }
  }
  const [x0, x1] = side === 'left' ? [s.x - across.to, s.x - across.from] : [s.x + s.width + across.from, s.x + s.width + across.to]
  return { x0, x1, z0: s.y + along[0], z1: s.y + along[1] }
}

function storey(plan: Plan, floor: Floor, shapes: PlacedShape[], holes: Set<string>): Loose[] {
  const byId = new Map(shapes.map((s) => [s.id, s]))
  const indoor = (s: PlacedShape | null | undefined) => !!s && s.kind !== 'outdoor'
  const walls = wallsOf(shapes)
  const sides = new Map<string, WallSegment[]>()
  for (const w of walls) sides.set(`${w.side} ${w.shapeId}`, [...(sides.get(`${w.side} ${w.shapeId}`) ?? []), w])
  const neighborOf = (w: WallSegment) => (w.neighborId ? byId.get(w.neighborId)! : null)
  const gapOf = (w: WallSegment) => (w.neighborId ? distance(byId.get(w.shapeId)!, w.side, byId.get(w.neighborId)!) : w.thickness)
  /** Cuánto se alarga una pared en su punta: lo que mide de grueso la que hace esquina con ella. */
  const corner = (w: WallSegment, end: 'start' | 'end') => {
    const next: Side = horizontal(w.side) ? (end === 'start' ? 'left' : 'right') : end === 'start' ? 'top' : 'bottom'
    const list = sides.get(`${next} ${w.shapeId}`)!
    const other = w.side === 'top' || w.side === 'left' ? list[0] : list[list.length - 1]
    return other.open ? Math.max(0, gapOf(other)) : Math.max(0, span(gapOf(other)).to)
  }

  const inner = shapes.filter(indoor).map((s) => flat(rectOf(s)))
  /** `own`, lo mismo sin las puntas que hacen esquina: ahí sí hay una estancia delante. */
  const raised: (Flat & { height: number; thin: boolean; own: Flat; hides: number })[] = []
  const passages: (Flat & { index: number })[] = []
  for (const w of walls) {
    const s = byId.get(w.shapeId)!
    const other = neighborOf(w)
    if (w.open) {
      if (w.thickness > 0) passages.push({ ...strip(s, w.side, [w.from, w.to], { from: 0, to: w.thickness }), index: shapes.indexOf(s) })
      continue
    }
    if (!indoor(s)) continue
    const across = span(gapOf(w))
    const from = w.from === 0 ? -corner(w, 'start') : w.from
    const to = w.to === wallLength(s, w.side) ? w.to + corner(w, 'end') : w.to
    const height = Math.max(heightOf(s, floor), indoor(other) ? heightOf(other!, floor) : 0)
    const own = strip(s, w.side, [w.from, w.to], across)
    raised.push({ ...strip(s, w.side, [from, to], across), thin: across.thin, height, own, hides: hiddenBehind(own, height, inner) })
  }

  const cuts: (Flat & { from: number; to: number })[] = []
  const glass: Loose[] = []
  for (const o of plan.openings) {
    const s = byId.get(o.shapeId)
    if (!s) continue
    for (const w of sides.get(`${o.side} ${s.id}`)!) {
      const [from, to] = [Math.max(o.offset, w.from), Math.min(o.offset + o.width, w.to)]
      const other = neighborOf(w)
      if (to <= from || w.open || !(indoor(s) || indoor(other))) continue
      const top = Math.max(indoor(s) ? heightOf(s, floor) : 0, indoor(other) ? heightOf(other!, floor) : 0)
      const [sill, head] = [o.sill, Math.min(top, o.sill + o.height)]
      if (head <= sill) continue
      const across = span(gapOf(w))
      cuts.push({ ...strip(s, o.side, [from, to], across), from: sill, to: head })
      if (o.kind !== 'window') continue
      const middle = (across.from + across.to) / 2
      const pane = strip(s, o.side, [from, to], { from: middle - GLASS / 2, to: middle + GLASS / 2 })
      const box = { x: pane.x0, y: sill, z: pane.z0, width: pane.x1 - pane.x0, height: head - sill, depth: pane.z1 - pane.z0 }
      // Una ventana apuntada desde los dos lados es la misma.
      if (glass.some((g) => overlap(g.x, g.x + g.width, box.x, box.x + box.width) > 0 && overlap(g.z, g.z + g.depth, box.z, box.z + box.depth) > 0)) continue
      // Tapa desde donde tapa su pared: si ella baja, el cristal se va con ella.
      glass.push({ kind: 'glass', shapeId: null, hides: hiddenBehind(strip(s, w.side, [w.from, w.to], across), top, inner), ...box })
    }
  }

  /* La cuadrícula. */
  const rects = shapes.map((s) => flat(rectOf(s)))
  const all: Flat[] = [...rects, ...raised, ...raised.map((r) => r.own), ...passages, ...cuts]
  const lines = (pick: (f: Flat) => [number, number]) => [...new Set(all.flatMap(pick))].sort((a, b) => a - b)
  const xs = lines((f) => [f.x0, f.x1])
  const zs = lines((f) => [f.z0, f.z1])
  const [atX, atZ] = [new Map(xs.map((v, i) => [v, i])), new Map(zs.map((v, i) => [v, i]))]
  const cols = xs.length - 1
  const rows = zs.length - 1
  const paint = (f: Flat, cell: (i: number) => void) => {
    const [x0, x1] = [atX.get(f.x0)!, atX.get(f.x1)!]
    for (let r = atZ.get(f.z0)!; r < atZ.get(f.z1)!; r++) for (let c = x0; c < x1; c++) cell(r * cols + c)
  }
  /** De qué tramo es el suelo de cada casilla (0, de ninguno) y qué altura de pared lleva. */
  const owner = new Int32Array(cols * rows)
  const wall = new Float64Array(cols * rows)
  for (const f of raised) if (!f.thin) paint(f, (i) => (wall[i] = Math.max(wall[i], f.height)))
  for (const f of passages) paint(f, (i) => (owner[i] = f.index + 1))
  rects.forEach((f, n) => paint(f, (i) => (owner[i] = n + 1)))
  for (let i = 0; i < owner.length; i++) if (owner[i]) wall[i] = 0
  for (const f of raised) if (f.thin) paint(f, (i) => (wall[i] = Math.max(wall[i], f.height)))

  /** Los huecos de cada casilla, como número de una lista de combinaciones: la 0, ninguno. */
  const holed = new Int32Array(cols * rows)
  const combos: number[][] = [[]]
  const nextCombo = new Map<number, number>()
  cuts.forEach((f, n) =>
    paint(f, (i) => {
      if (!wall[i]) return
      const key = holed[i] * cuts.length + n
      let next = nextCombo.get(key)
      if (!next) {
        next = combos.push([...combos[holed[i]], n]) - 1
        nextCombo.set(key, next)
      }
      holed[i] = next
    }),
  )
  const hidden = new Uint8Array(cols * rows)
  for (const f of raised) paint(f.own, (i) => wall[i] && (hidden[i] |= f.hides))
  settle(cols, rows, wall, hidden)

  const out: Loose[] = []
  const slab = { y: -USUAL.slab, height: USUAL.slab, hides: 0 }
  // Bajo las paredes también hay suelo: es el umbral de cada puerta.
  for (const m of merge(cols, rows, (i) => owner[i] || (wall[i] ? -1 : 0))) {
    const s = m.key > 0 ? shapes[m.key - 1] : null
    if (s && holes.has(s.id)) continue
    out.push({ kind: s ? 'floor' : 'base', shapeId: s?.id ?? null, ...place(m), ...slab })
  }
  const heights = [...new Set(raised.map((f) => f.height))]
  const heightAt = new Map(heights.map((h, i) => [h, i]))
  for (const m of merge(cols, rows, (i) => (wall[i] ? ((holed[i] * heights.length + heightAt.get(wall[i])!) << 4) + hidden[i] + 1 : 0))) {
    const profile = (m.key - 1) >> 4
    const solids = solidsOf(heights[profile % heights.length], combos[Math.floor(profile / heights.length)].map((n) => cuts[n]))
    const hides = (m.key - 1) & 15
    const at = place(m)
    for (const [from, to] of solids) out.push({ kind: 'wall', shapeId: null, hides, ...at, y: from, height: to - from })
  }
  return [...out, ...glass]

  function place(m: Merged) {
    return { x: xs[m.c0], z: zs[m.r0], width: xs[m.c1] - xs[m.c0], depth: zs[m.r1] - zs[m.r0] }
  }
}

interface Merged {
  key: number
  c0: number
  c1: number
  r0: number
  r1: number
}

/** Junta las casillas iguales y seguidas en rectángulos, primero a lo ancho. Las de clave 0 están vacías. */
function merge(cols: number, rows: number, keyOf: (cell: number) => number): Merged[] {
  const keys = Int32Array.from({ length: cols * rows }, (_, i) => keyOf(i))
  const out: Merged[] = []
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const key = keys[r * cols + c]
      if (!key) continue
      let c1 = c + 1
      while (c1 < cols && keys[r * cols + c1] === key) c1++
      let r1 = r + 1
      for (let same = true; r1 < rows; r1++) {
        for (let i = c; i < c1 && same; i++) same = keys[r1 * cols + i] === key
        if (!same) break
      }
      for (let y = r; y < r1; y++) keys.fill(0, y * cols + c, y * cols + c1)
      out.push({ key, c0: c, c1, r0: r, r1 })
    }
  return out
}

/** Lo que queda de una pared de `height` al quitarle sus huecos, de abajo arriba. */
function solidsOf(height: number, gaps: { from: number; to: number }[]): [number, number][] {
  const out: [number, number][] = []
  let at = 0
  for (const g of [...gaps].sort((a, b) => a.from - b.from)) {
    if (g.from > at) out.push([at, Math.min(height, g.from)])
    at = Math.max(at, g.to)
  }
  if (at < height) out.push([at, height])
  return out
}

/** Desde qué lados tapa esta pared alguna estancia que tiene detrás. */
function hiddenBehind(w: Flat, height: number, rooms: Flat[]): number {
  const reach = height * REACH
  const behind = (from: number, to: number) => from >= to - MIN_WALL && from - to <= reach
  let bits = 0
  for (const r of rooms) {
    if (overlap(w.x0, w.x1, r.x0, r.x1) > TOLERANCE) {
      if (behind(r.z0, w.z1)) bits |= FROM.top
      if (behind(w.z0, r.z1)) bits |= FROM.bottom
    }
    if (overlap(w.z0, w.z1, r.z0, r.z1) > TOLERANCE) {
      if (behind(r.x0, w.x1)) bits |= FROM.left
      if (behind(w.x0, r.x1)) bits |= FROM.right
    }
  }
  return bits
}

/**
 * Desde qué lados tapa cada casilla de pared. Las esquinas y los cruces no tienen estancia delante: van con la pared que
 * sigue recta a los dos lados y, si no la hay, con la que toquen. Así, al bajar un tabique, la fachada en la que acaba no
 * se queda con una muesca.
 */
function settle(cols: number, rows: number, wall: Float64Array, bits: Uint8Array) {
  const own = bits.slice()
  /** La primera pared con estancia delante yendo recto, sin salir del muro. */
  const look = (c: number, r: number, dc: number, dr: number) => {
    for (c += dc, r += dr; c >= 0 && c < cols && r >= 0 && r < rows && wall[r * cols + c]; c += dc, r += dr) if (own[r * cols + c]) return own[r * cols + c]
    return 0
  }
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c
      if (own[i] || !wall[i]) continue
      const [left, right, up, down] = [look(c, r, -1, 0), look(c, r, 1, 0), look(c, r, 0, -1), look(c, r, 0, 1)]
      const straight = (a: number, b: number) => (a && b ? a & b || a | b : 0)
      bits[i] = straight(left, right) | straight(up, down) || left || right || up || down
    }
}

/* ─────────── La escalera ─────────── */

/**
 * Los peldaños de una escalera, a lo largo del lado largo de cada tramo. El plano no dice hacia dónde sube: de costumbre,
 * hacia la derecha o hacia abajo; con varios tramos, del primero al último, cada uno hacia el siguiente.
 */
function flight(parts: PlacedShape[], rise: number): Loose[] {
  const long = (s: PlacedShape) => Math.max(s.width, s.depth)
  const total = parts.reduce((n, s) => n + long(s), 0)
  const center = (s: PlacedShape) => (s.width >= s.depth ? s.x + s.width / 2 : s.y + s.depth / 2)
  const on = (s: PlacedShape, other: PlacedShape) => (s.width >= s.depth ? other.x + other.width / 2 : other.y + other.depth / 2)
  let base = 0
  return parts.flatMap((s, n) => {
    const own = (rise * long(s)) / total
    const [next, before] = [parts[n + 1], parts[n - 1]]
    const back = next ? on(s, next) < center(s) : before ? on(s, before) > center(s) : false
    const count = Math.max(1, Math.round(own / RISER))
    const riser = own / count
    const start = base
    base += own
    // El último escalón es la planta de arriba.
    const treads = Math.max(1, n === parts.length - 1 ? count - 1 : count)
    return Array.from({ length: treads }, (_, i): Loose => {
      const [from, to] = [Math.round((long(s) * i) / treads), Math.round((long(s) * (i + 1)) / treads)]
      const at = back ? long(s) - to : from
      const top = Math.round(start + riser * (i + 1))
      const bottom = Math.max(0, Math.round(top - 2 * riser))
      const across = s.width >= s.depth
      return {
        kind: 'step',
        shapeId: s.id,
        hides: 0,
        x: across ? s.x + at : s.x,
        z: across ? s.y : s.y + at,
        width: across ? to - from : s.width,
        depth: across ? s.depth : to - from,
        y: bottom,
        height: top - bottom,
      }
    })
  })
}

/** Las estancias con algún tramo sin colocar, de una planta o de todas. */
export const unplacedRooms = (plan: Plan, only?: string): number =>
  new Set(plan.shapes.filter((s) => (!only || s.floorId === only) && (s.x === null || s.y === null)).map(roomKey)).size
