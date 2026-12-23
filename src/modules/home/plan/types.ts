/**
 * El plano de la casa (decisiones 0021 y 0023): plantas, tramos, huecos y lo que hay dentro. Todo en milímetros enteros. En cada planta, `x` crece
 * hacia la derecha e `y` hacia abajo, como en el dibujo. Un tramo es el rectángulo interior de una estancia, sin muros.
 */

/** De dónde sale una medida: con el metro, de un vídeo o un plano sin comprobar, o la de costumbre. */
export type Source = 'measured' | 'estimated' | 'assumed'
export type ShapeKind = 'room' | 'stairs' | 'outdoor'
export type Side = 'top' | 'right' | 'bottom' | 'left'
export type OpeningKind = 'door' | 'window' | 'gap'

export const SIDES: Side[] = ['top', 'right', 'bottom', 'left']
export const OPPOSITE: Record<Side, Side> = { top: 'bottom', right: 'left', bottom: 'top', left: 'right' }

export interface Floor {
  id: string
  name: string
  /** 0 la baja, 1 la primera, -1 el sótano. */
  level: number
  height: number
  heightSource: Source
}

export interface Shape {
  id: string
  floorId: string
  /** Los tramos de una misma estancia comparten grupo (una estancia en L son dos). */
  groupId: string
  /** La habitación del inventario; vacía si la estancia solo existe en el plano. */
  locationId: string | null
  label: string | null
  kind: ShapeKind
  /** Vacías las dos: sin colocar todavía. */
  x: number | null
  y: number | null
  positionSource: Source
  width: number
  depth: number
  /** Si no, la de su planta. */
  height: number | null
  widthSource: Source
  depthSource: Source
  heightSource: Source | null
  /** El tramo de la planta de abajo sobre el que va: alinea las dos plantas. */
  overShapeId: string | null
  /** Cuánto se aparta su esquina de la del tramo sobre el que va. Cero, una encima de la otra. */
  overX: number
  overY: number
}

export interface Opening {
  id: string
  shapeId: string
  side: Side
  kind: OpeningKind
  /** Desde la esquina de menor coordenada de su pared: la izquierda (arriba y abajo) o la de arriba (a los lados). */
  offset: number
  width: number
  height: number
  sill: number
  source: Source
}

/** Cuánto se ha girado una cosa, hacia la derecha. */
export type Rotation = 0 | 90 | 180 | 270
export const ROTATIONS: Rotation[] = [0, 90, 180, 270]

/** Algo puesto en el plano: un mueble suelto o una cosa guardada (decisión 0023). */
export interface PlanThing {
  id: string
  /** El tramo en el que está. Vacío: por colocar. */
  shapeId: string | null
  /** Su centro, contado desde la esquina de su tramo: así va con él. */
  x: number | null
  y: number | null
  positionSource: Source
  /** La cosa del inventario; vacía si es un mueble suelto. */
  itemId: string | null
  /** Un tipo del catálogo (things.ts). */
  type: string
  label: string | null
  /** Vacías las dos: una marca, un punto con su icono. Son las de antes de girarla. */
  width: number | null
  depth: number | null
  /** Si no, la de costumbre de su tipo. */
  height: number | null
  rotation: Rotation
  sizeSource: Source
}

export type PutThing = PlanThing & { shapeId: string; x: number; y: number }
export const isPut = (t: PlanThing): t is PutThing => t.shapeId !== null && t.x !== null && t.y !== null
export type SizedThing = PlanThing & { width: number; depth: number }
export const isSized = (t: PlanThing): t is SizedThing => t.width !== null && t.depth !== null

export interface Plan {
  floors: Floor[]
  shapes: Shape[]
  openings: Opening[]
  things: PlanThing[]
}

export type PlacedShape = Shape & { x: number; y: number }
export const isPlaced = (s: Shape): s is PlacedShape => s.x !== null && s.y !== null

/** Lo que identifica a una estancia dentro de su planta: su habitación o, si no tiene, su grupo. */
export const roomKey = (s: Pick<Shape, 'floorId' | 'locationId' | 'groupId'>) => `${s.floorId}:${s.locationId ?? s.groupId}`

export const EMPTY_PLAN: Plan = { floors: [], shapes: [], openings: [], things: [] }

/** Las medidas de costumbre, cuando nadie ha dicho otra. */
export const USUAL = {
  floorHeight: 2500,
  wall: 100,
  outerWall: 300,
  /** El forjado entre dos plantas: solo se ve en 3D. */
  slab: 300,
  door: { width: 800, height: 2030, sill: 0 },
  window: { width: 1200, height: 1200, sill: 900 },
  gap: { width: 900, height: 2100, sill: 0 },
} as const

/** Entre qué valores tiene sentido una medida: lo comprueban las hojas y el fichero. */
export const LIMITS = {
  room: { min: 100, max: 100_000 },
  height: { min: 500, max: 20_000 },
  opening: { min: 100, max: 30_000 },
  sill: { min: 0, max: 20_000 },
  offset: { min: -100_000, max: 100_000 },
  position: { min: -1_000_000, max: 1_000_000 },
  level: { min: -9, max: 99 },
  thing: { min: 50, max: 20_000 },
  thingHeight: { min: 5, max: 10_000 },
  name: 60,
} as const
