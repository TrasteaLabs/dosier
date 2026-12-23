import type { IconName } from '../../../core/ui/symbols/Icon'
import { iconFor } from '../../../core/ui/icons'
import { displayName } from '../../../core/format'
import type { Category, Item, Location } from '../../inventory/repo'
import { innerArea } from './geometry'
import { thingLabel } from './issues'
import { kindOf } from './things'
import { isPlaced, type PlacedShape, type Plan, type PlanThing, type Shape, type Side, type Source } from './types'
import { area, marked, spoken } from './units'

/** Cómo se llama y se cuenta cada estancia en las pantallas del plano. */

export type NameOf = (s: Pick<Shape, 'locationId' | 'label' | 'kind'>) => string

export const SIDE_NAME: Record<Side, string> = { top: 'Arriba', right: 'Derecha', bottom: 'Abajo', left: 'Izquierda' }

export const ORPHAN = 'Sin habitación'

export function namer(locations: Location[]): NameOf {
  const names = new Map(locations.map((l) => [l.id, l.name]))
  return (s) => (s.locationId ? (names.get(s.locationId) ?? ORPHAN) : (s.label ?? (s.kind === 'stairs' ? 'Escalera' : s.kind === 'outdoor' ? 'Exterior' : 'Sin nombre')))
}

/** Cómo se llama y qué icono lleva cada mueble o cosa. Una cosa guardada lleva los suyos; con tamaño, el de su tipo. */
export interface ThingLook {
  nameOf: (t: PlanThing) => string
  iconOf: (t: PlanThing) => IconName
}
export function thingLooks(items: Item[], categories: Category[]): ThingLook {
  const byId = new Map(items.map((i) => [i.id, i]))
  const icons = new Map(categories.map((c) => [c.id, iconFor(c.icon)]))
  const itemOf = (t: PlanThing) => (t.itemId ? byId.get(t.itemId) : undefined)
  return {
    nameOf: (t) => {
      const item = itemOf(t)
      return item ? displayName(item.name, item.createdAt) : thingLabel(t)
    },
    iconOf: (t) => {
      const item = itemOf(t)
      return item && t.width === null ? itemIcon(item, icons) : kindOf(t.type).icon
    },
  }
}
/** El de su categoría, como en su ficha. */
export const itemIcon = (item: Item, icons: Map<string, IconName>): IconName => (item.categoryId && icons.get(item.categoryId)) || 'package_2'

/** Estaba en una habitación que se quitó en Ajustes. */
export const isOrphan = (s: Shape, locations: Location[]) => !!s.locationId && !locations.some((l) => l.id === s.locationId)

export function roomIconOf(s: Shape, locations: Location[]): IconName {
  const l = s.locationId && locations.find((x) => x.id === s.locationId)
  if (l) return iconFor(l.icon)
  return s.kind === 'stairs' ? 'stairs' : s.kind === 'outdoor' ? 'deck' : 'square_foot'
}

/** «3,42 × ≈ 2,80» */
export const dims = (s: Pick<Shape, 'width' | 'depth' | 'widthSource' | 'depthSource'>) => `${marked(s.width, s.widthSource)} × ${marked(s.depth, s.depthSource)}`

const surface = (shapes: Shape[]) => area(shapes.reduce((n, s) => n + s.width * s.depth, 0))

/** El rótulo de una estancia en una planta: sus medidas, o su superficie si tiene varios tramos colocados. */
export const roomDims = (shapes: Shape[]) => (shapes.filter(isPlaced).length > 1 ? surface(shapes) : dims(shapes.find(isPlaced) ?? shapes[0]))

const WORST: Source[] = ['assumed', 'estimated', 'measured']
const worst = (sources: Source[]) => WORST.find((w) => sources.includes(w))!

/**
 * Lo que mide de punta a punta una estancia de varios tramos, a lo ancho o a lo hondo. Si ningún tramo llega de un lado
 * al otro sale de sumarlos, y entonces cuenta también dónde está cada uno: nunca es «con metro».
 */
function span(shapes: PlacedShape[], axis: 'x' | 'y') {
  const size = axis === 'x' ? 'width' : 'depth'
  const from = Math.min(...shapes.map((s) => s[axis]))
  const mm = Math.max(...shapes.map((s) => s[axis] + s[size])) - from
  const sizes = shapes.map((s) => s[`${size}Source`])
  const whole = shapes.some((s) => s[axis] === from && s[size] === mm)
  return { mm, source: worst(whole ? sizes : [...sizes, ...shapes.map((s) => s.positionSource), 'estimated']) }
}

/** null si queda algún tramo por colocar o no están todos en la misma planta. */
function ends(shapes: Shape[]) {
  const placed = shapes.filter(isPlaced)
  if (placed.length < shapes.length || placed.some((s) => s.floorId !== placed[0].floorId)) return null
  return { width: span(placed, 'x'), depth: span(placed, 'y') }
}

/** «3,42 × ≈ 2,80 m · 9,6 m²». Con varios tramos, lo que mide de punta a punta. */
export function roomLine(shapes: Shape[]) {
  if (shapes.length === 1) return `${dims(shapes[0])} m · ${surface(shapes)}`
  const all = ends(shapes)
  const size = all ? `${marked(all.width.mm, all.width.source)} × ${marked(all.depth.mm, all.depth.source)} m de punta a punta` : `${shapes.length} tramos`
  return `${size} · ${surface(shapes)}`
}

/** Lo mismo, dicho. */
export function roomSpoken(shapes: Shape[]): string {
  const said = surface(shapes).replace('m²', 'metros cuadrados')
  const both = (width: { mm: number; source: Source }, depth: { mm: number; source: Source }) => `ancho ${spoken(width.mm, width.source)}; fondo ${spoken(depth.mm, depth.source)}`
  if (shapes.length === 1) {
    const [s] = shapes
    return `${both({ mm: s.width, source: s.widthSource }, { mm: s.depth, source: s.depthSource })}. ${said}`
  }
  const all = ends(shapes)
  return `${all ? `De punta a punta, ${both(all.width, all.depth)}` : `${shapes.length} tramos`}. ${said}`
}

/** Para la fila de Casa: «Planta baja y Primera planta · 82,3 m²». */
export function planSummary(plan: Plan): string | null {
  if (!plan.shapes.length) return null
  const names = plan.floors.map((f) => f.name)
  return `${names.length > 2 ? `${names.length} plantas` : names.join(' y ')} · ${area(innerArea(plan.shapes))}`
}

export const floorArea = (plan: Plan, floorId: string) => area(innerArea(plan.shapes.filter((s) => s.floorId === floorId)))

/* ─────────── Lo que se recuerda de la vista ─────────── */

export interface PlanPrefs {
  /** La planta que se miraba, por su nivel. */
  level: number
  /** La de abajo, en gris. */
  below: boolean
  /** En 3D, todas las plantas a la vez. */
  whole: boolean
  /** Los muebles y las cosas, a la vista. */
  things: boolean
}
const KEY = 'dosier.plano'

/** El tramo con el que se vuelve de la maqueta al plano. Va de una pantalla a otra, sin guardarse. */
let handed: string | null = null
export const handToPlan = (shapeId: string | null) => void (handed = shapeId)
export const handedToPlan = () => handed

export function loadPlanPrefs(storage: Pick<Storage, 'getItem'> = localStorage): PlanPrefs {
  try {
    const raw = JSON.parse(storage.getItem(KEY) ?? '{}') as Partial<PlanPrefs>
    return { level: Number.isInteger(raw.level) ? raw.level! : 0, below: raw.below === true, whole: raw.whole === true, things: raw.things !== false }
  } catch {
    return { level: 0, below: false, whole: false, things: true }
  }
}

export function savePlanPrefs(prefs: PlanPrefs, storage: Pick<Storage, 'setItem'> = localStorage) {
  try {
    storage.setItem(KEY, JSON.stringify(prefs))
  } catch {
    // Sin almacenamiento (modo privado): se pierde la preferencia, nada más.
  }
}
