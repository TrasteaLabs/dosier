import { placedOn, TOLERANCE, wallLength } from './geometry.ts'
import { fits } from './thingGeometry.ts'
import { kindOf } from './things.ts'
import { isPlaced, roomKey, type Opening, type PlacedShape, type Plan, type PlanThing, type Shape } from './types.ts'
import { centimeters, marked } from './units.ts'
import { wallAt, wallsOf } from './walls.ts'

/** Más avisos que estos no ayudan (y un fichero malo puede dar miles): se enseñan estos y se dice que hay más. */
export const MAX_ISSUES = 30

/** Lo que no cuadra en el plano. Son avisos: ni cambian datos ni impiden guardar. */
export interface Issue {
  key: string
  floorId: string
  /** A dónde lleva tocarlo. */
  shapeId: string
  /** Si es de un mueble o una cosa, cuál. */
  thingId?: string
  text: string
}

/** Cómo se llama un mueble cuando no se sabe más de él. */
export const thingLabel = (t: PlanThing) => t.label ?? kindOf(t.type).name

export const OPENING_NAME: Record<Opening['kind'], string> = { door: 'puerta', window: 'ventana', gap: 'paso' }
const withArticle = (kind: Opening['kind']) => `${kind === 'gap' ? 'El' : 'La'} ${OPENING_NAME[kind]}`

/** Cuánto se pisan dos tramos: lo que habría que separarlos. */
export function overlapOf(a: PlacedShape, b: PlacedShape): number {
  const x = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
  const y = Math.min(a.y + a.depth, b.y + b.depth) - Math.max(a.y, b.y)
  return Math.max(0, Math.min(x, y))
}

const overlapIssue = (a: PlacedShape, b: PlacedShape, mm: number, nameOf: (s: Shape) => string): Issue => ({
  key: `overlap:${a.id}:${b.id}`,
  floorId: a.floorId,
  shapeId: b.id,
  text: `${roomKey(a) === roomKey(b) ? `Dos tramos de ${nameOf(a)}` : `${nameOf(a)} y ${nameOf(b)}`} se pisan ${centimeters(mm)} cm`,
})

/** Con quién se pisa un tramo, para decirlo mientras se coloca o se mueve. */
export function clashesOf(plan: Plan, shapeId: string, nameOf: (s: Shape) => string): Issue[] {
  const s = plan.shapes.find((x) => x.id === shapeId)
  if (!s || !isPlaced(s)) return []
  return placedOn(plan.shapes, s.floorId).flatMap((o) => {
    const mm = o.id === shapeId ? 0 : overlapOf(o, s)
    return mm > TOLERANCE ? [overlapIssue(o, s, mm, nameOf)] : []
  })
}

/** Todos, o hasta uno más de los que se enseñan. */
export function issuesOf(plan: Plan, nameOf: (s: Shape) => string, thingName: (t: PlanThing) => string = thingLabel): Issue[] {
  const out: Issue[] = []
  for (const floor of plan.floors) {
    if (out.length > MAX_ISSUES) break
    const placed = placedOn(plan.shapes, floor.id)
    pairs: for (const [i, a] of placed.entries())
      for (const b of placed.slice(i + 1)) {
        if (out.length > MAX_ISSUES) break pairs
        const mm = overlapOf(a, b)
        if (mm <= TOLERANCE) continue
        out.push(overlapIssue(a, b, mm, nameOf))
      }

    const here = new Map(plan.shapes.filter((s) => s.floorId === floor.id).map((s) => [s.id, s]))
    const openings = plan.openings.filter((o) => here.has(o.shapeId))
    for (const o of openings) {
      if (out.length > MAX_ISSUES) break
      const s = here.get(o.shapeId)!
      const beyond = Math.max(-o.offset, o.offset + o.width - wallLength(s, o.side))
      if (beyond > TOLERANCE)
        out.push({ key: `opening:${o.id}`, floorId: floor.id, shapeId: s.id, text: `${withArticle(o.kind)} de ${nameOf(s)} se sale ${centimeters(beyond)} cm de su pared` })
    }

    for (const t of plan.things) {
      if (out.length > MAX_ISSUES) break
      const s = t.shapeId === null ? undefined : here.get(t.shapeId)
      if (s && !fits(plan, t)) out.push({ key: `thing:${t.id}`, floorId: floor.id, shapeId: s.id, thingId: t.id, text: `${thingName(t)} no cabe en ${nameOf(s)}` })
    }

    // El mismo hueco apuntado desde las dos estancias.
    const walls = wallsOf(placed)
    const byId = new Map(placed.map((s) => [s.id, s]))
    const spot = (o: Opening) => {
      const s = byId.get(o.shapeId)!
      const from = (o.side === 'top' || o.side === 'bottom' ? s.x : s.y) + o.offset
      return { from, to: from + o.width }
    }
    for (const [i, a] of openings.entries()) {
      if (out.length > MAX_ISSUES) break
      const wall = byId.has(a.shapeId) && wallAt(walls, a)
      if (!wall || !wall.neighborId) continue
      for (const b of openings.slice(i + 1)) {
        if (b.shapeId !== wall.neighborId || wallAt(walls, b)?.neighborId !== a.shapeId) continue
        const [p, q] = [spot(a), spot(b)]
        if (Math.min(p.to, q.to) - Math.max(p.from, q.from) < Math.min(a.width, b.width) / 2) continue
        const what = a.kind === b.kind ? withArticle(a.kind) : 'El hueco'
        out.push({
          key: `double:${a.id}:${b.id}`,
          floorId: floor.id,
          shapeId: b.shapeId,
          text: `${what} entre ${nameOf(byId.get(a.shapeId)!)} y ${nameOf(byId.get(b.shapeId)!)} está ${what.startsWith('La') ? 'puesta' : 'puesto'} dos veces`,
        })
      }
    }
  }
  return out
}

/** Cómo se nombra un hueco visto desde una estancia: «Puerta a Cocina», «Ventana a la calle». */
export function openingTitle(kind: Opening['kind'], other: string | null): string {
  const name = OPENING_NAME[kind]
  return `${name[0].toUpperCase()}${name.slice(1)} ${other ? `a ${other}` : 'al exterior'}`
}

/* ─────────── Por comprobar ─────────── */

export type Check = { kind: 'size'; shapeId: string; axis: 'width' | 'depth' | 'height' } | { kind: 'opening'; shapeId: string; openingId: string } | { kind: 'floor' }

/** Lo que falta por medir con el metro en una planta: dos por tramo, una por hueco y su altura, una vez. */
export function unchecked(plan: Plan, floorId: string, nameOf: (s: Shape) => string): { key: string; text: string; value: string; check: Check }[] {
  const out: ReturnType<typeof unchecked> = []
  const floor = plan.floors.find((f) => f.id === floorId)
  if (!floor) return out
  const here = plan.shapes.filter((s) => s.floorId === floorId)
  const byId = new Map(here.map((s) => [s.id, s]))
  const walls = wallsOf(placedOn(here, floorId))
  const openings = new Map<string, Opening[]>(here.map((s) => [s.id, []]))
  for (const o of plan.openings) if (o.source !== 'measured') openings.get(o.shapeId)?.push(o)
  for (const s of here) {
    const pieces = here.filter((x) => roomKey(x) === roomKey(s))
    const name = pieces.length > 1 ? `${nameOf(s)}, tramo ${pieces.indexOf(s) + 1}` : nameOf(s)
    const add = (axis: 'width' | 'depth' | 'height', what: string, value: string) => out.push({ key: `${axis}:${s.id}`, text: `${name}, ${what}`, value, check: { kind: 'size', shapeId: s.id, axis } })
    if (s.widthSource !== 'measured') add('width', 'ancho', marked(s.width, s.widthSource))
    if (s.depthSource !== 'measured') add('depth', 'fondo', marked(s.depth, s.depthSource))
    if (s.height !== null && s.heightSource !== 'measured') add('height', 'altura', marked(s.height, s.heightSource ?? 'assumed'))
    for (const o of openings.get(s.id) ?? []) {
      const otherId = wallAt(walls, o)?.neighborId
      const other = otherId ? nameOf(byId.get(otherId)!) : null
      out.push({ key: `opening:${o.id}`, text: `${name}, ${openingTitle(o.kind, other).replace(/^./, (c) => c.toLowerCase())}`, value: marked(o.width, o.source), check: { kind: 'opening', shapeId: s.id, openingId: o.id } })
    }
  }
  if (here.length && floor.heightSource !== 'measured') out.push({ key: 'floor', text: 'Altura del suelo al techo', value: marked(floor.height, floor.heightSource), check: { kind: 'floor' } })
  return out
}
