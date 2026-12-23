import type { Size } from '../../../core/ui/zoom'
import { splitAt, FROM, type Box, type HouseModel, type ModelRoom, type Piece } from './model3d'

/**
 * Quien mira la maqueta: dónde está, qué cae en cada punto de la pantalla y qué paredes le estorban. Son cuentas, sin la
 * biblioteca que pinta, y así se prueban. En milímetros, con los ejes de model3d.ts.
 */

type Vec = [number, number, number]
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const along = (p: Vec, d: Vec, k: number): Vec => [p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k]
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))
const deg = (n: number) => (n * Math.PI) / 180

export interface Orbit {
  /** Cuánto se ha girado alrededor. A 0 se mira desde abajo del plano: lo de la derecha, a la derecha. */
  turn: number
  /** Cuánto se mira desde arriba: a 90 grados, como el plano. */
  tilt: number
  /** 1, la casa entera. */
  zoom: number
  /** Lo que se aparta del centro de la casa el punto que se mira. */
  x: number
  z: number
}

export const ZOOM = { min: 0.7, max: 6 }
/** Nunca llega a ras de suelo, y menos por debajo. */
export const TILT = { min: deg(12), max: deg(90) }
const TAN = Math.tan(deg(16))
const MARGIN = 1.06

/** La vista de inicio: en esquina. Con varias plantas, más de lado, para ver también las de abajo. */
export const homeOrbit = (floors: number): Orbit => ({ turn: deg(28), tilt: deg(floors > 1 ? 30 : 52), zoom: 1, x: 0, z: 0 })

export interface Camera {
  eye: Vec
  target: Vec
  right: Vec
  up: Vec
  /** De lo que se mira a quien mira. */
  back: Vec
  distance: number
  /** La tangente de medio campo de visión, de alto. */
  tan: number
  size: Size
}

function axes(turn: number, tilt: number): { right: Vec; up: Vec; back: Vec } {
  const [s, c, h, v] = [Math.sin(turn), Math.cos(turn), Math.cos(tilt), Math.sin(tilt)]
  return { right: [c, 0, -s], up: [-s * v, h, -c * v], back: [s * h, v, c * h] }
}

/** Desde dónde se ve la casa entera, tal como está al empezar. */
function homeDistance(b: Box, home: Orbit, aspect: number): number {
  const { right, up, back } = axes(home.turn, home.tilt)
  let far = 0
  for (const x of [-1, 1])
    for (const y of [-1, 1])
      for (const z of [-1, 1]) {
        const p: Vec = [(x * b.width) / 2, (y * b.height) / 2, (z * b.depth) / 2]
        far = Math.max(far, dot(p, back) + Math.max(Math.abs(dot(p, up)) / TAN, Math.abs(dot(p, right)) / (TAN * aspect)) * MARGIN)
      }
  return far
}

export function cameraOf(bounds: Box, home: Orbit, orbit: Orbit, size: Size): Camera {
  const ax = axes(orbit.turn, orbit.tilt)
  const distance = homeDistance(bounds, home, size.width / size.height) / orbit.zoom
  const target: Vec = [bounds.x + bounds.width / 2 + orbit.x, bounds.y + bounds.height / 2, bounds.z + bounds.depth / 2 + orbit.z]
  return { ...ax, distance, target, eye: along(target, ax.back, distance), tan: TAN, size }
}

/** No deja bajar del suelo, alejarse hasta perder la casa ni mirar fuera de ella. */
export const clampOrbit = (o: Orbit, b: Box): Orbit => ({
  turn: o.turn,
  tilt: clamp(o.tilt, TILT.min, TILT.max),
  zoom: clamp(o.zoom, ZOOM.min, ZOOM.max),
  x: clamp(o.x, -b.width / 2, b.width / 2),
  z: clamp(o.z, -b.depth / 2, b.depth / 2),
})

/** Un dedo: de lado a lado de la pantalla, media vuelta. La casa sigue al dedo. */
export const turnBy = (o: Orbit, dx: number, dy: number, size: Size): Orbit => {
  const k = Math.PI / Math.min(size.width, size.height)
  return { ...o, turn: o.turn - dx * k, tilt: o.tilt + dy * k }
}

/** Dos dedos: lo que hay debajo se va con ellos, sobre el suelo. */
export function panBy(o: Orbit, cam: Camera, dx: number, dy: number): Orbit {
  const mm = (2 * cam.distance * cam.tan) / cam.size.height
  // Casi a ras de suelo, un dedo que sube no se lleva la casa a kilómetros.
  const deep = (dy * mm) / Math.max(0.35, Math.sin(o.tilt))
  const [s, c] = [Math.sin(o.turn), Math.cos(o.turn)]
  return { ...o, x: o.x - dx * mm * c - deep * s, z: o.z + dx * mm * s - deep * c }
}

/** El giro equivalente más cercano a `near`, para volver por el camino corto. */
export function nearestTurn(turn: number, near: number): number {
  return turn + Math.round((near - turn) / (2 * Math.PI)) * 2 * Math.PI
}

export interface Dot {
  x: number
  y: number
}

/** Dónde cae un punto en la pantalla. null si queda detrás de quien mira. */
export function project(cam: Camera, p: Vec): Dot | null {
  const v = along(p, cam.target, -1)
  const depth = cam.distance - dot(v, cam.back)
  if (depth <= 1) return null
  const k = cam.size.height / (2 * cam.tan * depth)
  return { x: cam.size.width / 2 + dot(v, cam.right) * k, y: cam.size.height / 2 - dot(v, cam.up) * k }
}

export interface Ray {
  from: Vec
  dir: Vec
}
/** Hacia dónde se mira por un punto de la pantalla. */
export function rayAt(cam: Camera, p: Dot): Ray {
  const k = (2 * cam.tan) / cam.size.height
  const dir = along(along([-cam.back[0], -cam.back[1], -cam.back[2]], cam.right, (p.x - cam.size.width / 2) * k), cam.up, (cam.size.height / 2 - p.y) * k)
  return { from: cam.eye, dir }
}

/** A qué distancia entra el rayo en la caja, en veces `dir`, o Infinity si no la toca. */
export function hit({ from, dir }: Ray, b: Box): number {
  let near = 0
  let far = Infinity
  const lows = [b.x, b.y, b.z]
  const sizes = [b.width, b.height, b.depth]
  for (let i = 0; i < 3; i++) {
    if (!dir[i]) {
      if (from[i] < lows[i] || from[i] > lows[i] + sizes[i]) return Infinity
      continue
    }
    const [a, c] = [(lows[i] - from[i]) / dir[i], (lows[i] + sizes[i] - from[i]) / dir[i]]
    near = Math.max(near, Math.min(a, c))
    far = Math.min(far, Math.max(a, c))
  }
  return near <= far ? near : Infinity
}

/* ─────────── Las paredes que estorban ─────────── */

/** Lo que queda de una pared que estorba: marca la estancia sin tapar el suelo. */
export const LOW_WALL = 400
/** Por debajo de esto, una pared se ve de canto y no estorba. */
const EDGE = 0.26
/** Al volver, un poco más: que no suba y baje con el dedo quieto en el límite. */
const EDGE_BACK = 0.18

/** Desde qué lados se mira (suma de `FROM`): las paredes que tapen algo desde ahí, bajan. */
export function sidesSeen(turn: number, before = 0): number {
  const [s, c] = [Math.sin(turn), Math.cos(turn)]
  const on = (bit: number, n: number) => (n > (before & bit ? EDGE_BACK : EDGE) ? bit : 0)
  return on(FROM.right, s) | on(FROM.left, -s) | on(FROM.bottom, c) | on(FROM.top, -c)
}

const [ACROSS, ALONG] = [FROM.left | FROM.right, FROM.top | FROM.bottom]
/** Si estorba una pared que tapa desde `hides`. Un tabique, con estancia a los dos lados, estorba siempre. */
export const isLowered = (hides: number, sides: number) => (hides & sides) !== 0 || (hides & ACROSS) === ACROSS || (hides & ALONG) === ALONG

/** Lo que tapa a la vista: suelos, peldaños y paredes a toda su altura. Las bajadas y los cristales, no. */
export function solidsSeen(model: HouseModel, sides: number): { piece: Piece; box: Box }[] {
  const elevations = new Map(model.floors.map((f) => [f.id, f.elevation]))
  return model.pieces.flatMap((piece) => {
    if (piece.kind === 'glass' || (piece.kind === 'wall' && isLowered(piece.hides, sides))) return []
    const box = piece.kind === 'wall' ? splitAt(piece, elevations.get(piece.floorId)!, LOW_WALL).high : piece
    return box ? [{ piece, box }] : []
  })
}

/** Qué tramo se toca en un punto de la pantalla. */
export function shapeUnder(solids: ReturnType<typeof solidsSeen>, cam: Camera, p: Dot): string | null {
  const ray = rayAt(cam, p)
  let best: { at: number; id: string | null } = { at: Infinity, id: null }
  for (const { piece, box } of solids) {
    const at = hit(ray, box)
    if (at < best.at) best = { at, id: piece.shapeId }
  }
  return best.id
}

/** Dónde se mira si una estancia se ve: en el centro y a medio camino de cada esquina. */
const LOOKS = [[0.5, 0.5], [0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]] as const

/** Si algo tapa una estancia lo bastante como para que su nombre confunda. Lo suyo (sus peldaños) no cuenta. */
export function isHidden(solids: ReturnType<typeof solidsSeen>, cam: Camera, room: ModelRoom): boolean {
  const { x, y, z, width, depth } = room.spot
  const covered = ([a, b]: readonly [number, number]) => {
    const dir = along([x + width * a, y + 1, z + depth * b], cam.eye, -1)
    return solids.some(({ piece, box }) => !(piece.shapeId && room.shapeIds.includes(piece.shapeId)) && hit({ from: cam.eye, dir }, box) < 1)
  }
  return covered(LOOKS[0]) || LOOKS.filter(covered).length > 1
}

/* ─────────── Los rótulos ─────────── */

/** De la más cercana a la más lejana: si dos rótulos chocan, gana la de delante. */
export function nearestFirst(cam: Camera, rooms: ModelRoom[]): ModelRoom[] {
  const far = ({ spot: s }: ModelRoom) => {
    const v = along([s.x + s.width / 2, s.y, s.z + s.depth / 2], cam.eye, -1)
    return dot(v, v)
  }
  return [...rooms].sort((a, b) => far(a) - far(b))
}

/**
 * Lo que cabe en el suelo de una estancia tal como se ve: su centro y el hueco que hay ahí para un texto de esa altura de
 * renglón. Las paredes bajadas de delante tapan un poco de suelo: se cuenta lo que queda a la vista.
 */
export function labelRoom(cam: Camera, room: ModelRoom, line: number): (Dot & { width: number; height: number }) | null {
  const { x, y, z, width, depth } = room.spot
  const quads: Dot[][] = []
  for (const top of room.kind === 'room' ? [y, y + LOW_WALL] : [y]) {
    const corners = ([[x, z], [x + width, z], [x + width, z + depth], [x, z + depth]] as const).map(([cx, cz]) => project(cam, [cx, top, cz]))
    if (corners.some((c) => !c)) return null
    quads.push(corners as Dot[])
  }
  const all = quads.flat()
  const middle = { x: all.reduce((n, c) => n + c.x, 0) / all.length, y: all.reduce((n, c) => n + c.y, 0) / all.length }
  /** Cuánto hay a cada lado del centro a la altura `at`, en los dos contornos. */
  const half = (at: number) =>
    Math.min(
      ...quads.map((quad) => {
        const xs = quad.flatMap((a, i) => {
          const b = quad[(i + 1) % 4]
          return a.y === b.y || (at - a.y) * (at - b.y) > 0 ? [] : [a.x + ((at - a.y) / (b.y - a.y)) * (b.x - a.x)]
        })
        return xs.length < 2 ? 0 : Math.max(0, Math.min(middle.x - Math.min(...xs), Math.max(...xs) - middle.x))
      }),
    )
  const top = Math.max(...quads.map((q) => Math.min(...q.map((c) => c.y))))
  const bottom = Math.min(...quads.map((q) => Math.max(...q.map((c) => c.y))))
  return {
    ...middle,
    width: 2 * Math.min(half(middle.y - line / 2), half(middle.y + line / 2)),
    height: Math.max(0, 2 * Math.min(middle.y - top, bottom - middle.y)),
  }
}
