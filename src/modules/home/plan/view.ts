import type { IconName } from '../../../core/ui/symbols/Icon'
import { iconFor } from '../../../core/ui/icons'
import { displayName } from '../../../core/format'
import type { Category, Item, Location } from '../../inventory/repo'
import { innerArea } from './geometry'
import { thingLabel } from './issues'
import { kindOf } from './things'
import type { Plan, PlanThing, Shape, Side } from './types'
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

/** «3,42 × ≈ 2,80 m · 9,6 m²», con sus dos tramos si es una L. */
export const roomLine = (shapes: Shape[]) => `${shapes.map(dims).join(' + ')} m · ${area(shapes.reduce((n, s) => n + s.width * s.depth, 0))}`

/** Lo mismo, dicho. */
export function roomSpoken(shapes: Shape[]): string {
  const one = (s: Shape) => `ancho ${spoken(s.width, s.widthSource)}; fondo ${spoken(s.depth, s.depthSource)}`
  const each = shapes.length > 1 ? shapes.map((s, i) => `Tramo ${i + 1}: ${one(s)}`).join('. ') : one(shapes[0])
  return `${each}. ${area(shapes.reduce((n, s) => n + s.width * s.depth, 0)).replace('m²', 'metros cuadrados')}`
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
