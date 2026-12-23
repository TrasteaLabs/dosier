import { floorBelow, restsOn, roomsOf, TOLERANCE } from './geometry.ts'
import { settleThings } from './thingGeometry.ts'
import { isKnownKind, OTHER } from './things.ts'
import { isPut, isSized, LIMITS, ROTATIONS, SIDES, USUAL, type Floor, type Opening, type OpeningKind, type Plan, type PlanThing, type Shape, type ShapeKind, type Side, type Source } from './types.ts'
import { centimeters } from './units.ts'

/**
 * El fichero `dosier-plan` (docs/plano/formato.md): lo lee la app, los tests y `npm run plano` en el PC. Sin
 * dependencias. Del fichero no se copia nada tal cual: cada fila se monta campo a campo con lo que se ha comprobado, y
 * con identificadores propios.
 */

export const PLAN_FORMAT = 'dosier-plan'
export const PLAN_VERSION = 1
/** Topes: se miran antes de recorrer nada. */
export const FILE_LIMITS = { bytes: 1024 * 1024, floors: 20, rooms: 100, pieces: 20, openings: 40, things: 200, totalPieces: 200, totalThings: 1000, messages: 20 } as const

/** Una estancia del fichero, para casarla con una habitación de casa. */
export interface FileRoom {
  groupId: string
  floorId: string
  name: string
  kind: ShapeKind
  /** El id que traía, si salió de esta app. Puede no existir ya. */
  locationId: string | null
}
export type ReadResult = { ok: true; plan: Plan; rooms: FileRoom[]; notes: string[] } | { ok: false; errors: string[] }

const SOURCES: Source[] = ['measured', 'estimated', 'assumed']
const KINDS: ShapeKind[] = ['room', 'stairs', 'outdoor']
const OPENINGS: OpeningKind[] = ['door', 'window', 'gap']

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
/** Solo lo que trae el fichero, nunca lo heredado: con `__proto__` o `constructor` no se encuentra nada. */
const own = (o: Obj, key: string): unknown => (Object.hasOwn(o, key) ? o[key] : undefined)
const short = (v: unknown) => {
  const t = typeof v === 'string' ? `«${v}»` : Array.isArray(v) ? 'una lista' : isObj(v) ? 'un objeto' : String(v)
  return t.length > 40 ? `${t.slice(0, 39)}…` : t
}

/** Va apuntando lo que está mal, con el sitio donde está. */
class Checker {
  errors: string[] = []
  notes: string[] = []
  private add(list: string[], text: string) {
    if (list.length < FILE_LIMITS.messages) list.push(text)
    else if (list.length === FILE_LIMITS.messages) list.push('Y más.')
  }
  bad(at: string, text: string): null {
    this.add(this.errors, `${at}: ${text}`)
    return null
  }
  note(at: string, text: string) {
    this.add(this.notes, `${at}: ${text}`)
  }
  object(v: unknown, at: string, known: string[]): Obj | null {
    if (v === undefined) return this.bad(at, 'falta')
    if (!isObj(v)) return this.bad(at, `tiene que ser un objeto y es ${short(v)}`)
    for (const key of Object.keys(v)) if (!known.includes(key)) this.note(at, `el campo ${short(key)} no se usa`)
    return v
  }
  list(v: unknown, at: string, max: number): unknown[] {
    if (v === undefined) return []
    if (!Array.isArray(v)) return this.bad(at, `tiene que ser una lista y es ${short(v)}`) ?? []
    if (v.length > max) return this.bad(at, `trae ${v.length} y el tope es ${max}`) ?? []
    return v
  }
  number(v: unknown, at: string, { min, max }: { min: number; max: number }, unit = ' milímetros'): number | null {
    if (v === undefined) return this.bad(at, 'falta')
    if (typeof v !== 'number' || !Number.isFinite(v)) return this.bad(at, `tiene que ser un número y es ${short(v)}`)
    const n = Math.round(v) || 0
    return n < min || n > max ? this.bad(at, `es ${v} y tiene que estar entre ${min} y ${max}${unit}`) : n
  }
  oneOf<T extends string>(v: unknown, at: string, options: T[], fallback?: T): T | null {
    if (v === undefined && fallback) return fallback
    if (v === undefined) return this.bad(at, `falta. Vale ${options.join(', ')}`)
    return options.find((o) => o === v) ?? this.bad(at, `es ${short(v)} y vale ${options.join(', ')}`)
  }
  name(v: unknown, at: string, fallback?: string): string | null {
    if (v === undefined && fallback !== undefined) return fallback
    if (typeof v !== 'string') return this.bad(at, v === undefined ? 'falta' : `tiene que ser un texto y es ${short(v)}`)
    // Sin saltos de línea ni caracteres de control.
    const t = v.replace(/[\p{Cc}\p{Cf}]+/gu, ' ').replace(/\s+/g, ' ').trim()
    if (!t) return this.bad(at, 'está vacío')
    return t.length > LIMITS.name ? this.bad(at, `pasa de ${LIMITS.name} letras`) : t
  }
  measure(v: unknown, at: string, range: { min: number; max: number }): { mm: number; source: Source } | null {
    const o = this.object(v, at, ['mm', 'source'])
    if (!o) return null
    const mm = this.number(own(o, 'mm'), `${at}.mm`, range)
    const source = this.oneOf(own(o, 'source'), `${at}.source`, SOURCES)
    return mm === null || !source ? null : { mm, source }
  }
}

const fail = (error: string): ReadResult => ({ ok: false, errors: [error] })

export function readPlanFile(text: string, newId: () => string = () => crypto.randomUUID()): ReadResult {
  if (text.length > FILE_LIMITS.bytes) return fail('El fichero pasa de 1 MB. Un plano ocupa mucho menos.')
  // Pegado de un chat, puede venir entre otras cosas (```json, una frase): cuenta lo que va entre la primera llave y la última.
  const json = text.slice(Math.max(0, text.indexOf('{')), text.lastIndexOf('}') + 1)
  if (!json) return fail('Aquí no hay ningún plano: tiene que empezar por una llave.')
  let data: unknown
  try {
    data = JSON.parse(json)
  } catch (e) {
    return fail(`El texto está a medias o mal escrito (${e instanceof Error ? e.message : 'JSON'}).`)
  }
  if (!isObj(data) || own(data, 'format') !== PLAN_FORMAT) return fail(`No es un plano de Dosier: falta "format": "${PLAN_FORMAT}".`)
  const version = own(data, 'version')
  if (typeof version === 'number' && version > PLAN_VERSION) return fail('El plano está hecho para una versión más nueva de Dosier. Actualiza la app.')
  if (version !== PLAN_VERSION) return fail(`"version" tiene que ser ${PLAN_VERSION}.`)

  const c = new Checker()
  c.object(data, 'Fichero', ['format', 'version', 'floors', 'notes'])
  const plan: Plan = { floors: [], shapes: [], openings: [], things: [] }
  const rooms: FileRoom[] = []
  /** Planta → `key` → sus tramos. */
  const byKey = new Map<string, Map<string, { kind: ShapeKind; pieces: string[] }>>()
  /** Dónde venía escrita cada cosa, para decir cuál no cabe donde pone. */
  const thingAt = new Map<string, string>()
  const overs: { shape: Shape; key: string; piece: number; at: string }[] = []

  const floorList = c.list(own(data, 'floors'), 'floors', FILE_LIMITS.floors)
  if (!floorList.length && !c.errors.length) c.bad('floors', 'no trae ninguna planta')
  for (const [fi, rawFloor] of floorList.entries()) {
    const at = `floors[${fi}]`
    const f = c.object(rawFloor, at, ['level', 'name', 'height', 'rooms'])
    if (!f) continue
    const level = c.number(own(f, 'level'), `${at}.level`, LIMITS.level, '')
    const name = c.name(own(f, 'name'), `${at}.name`)
    const height = own(f, 'height') === undefined ? { mm: USUAL.floorHeight as number, source: 'assumed' as Source } : c.measure(own(f, 'height'), `${at}.height`, LIMITS.height)
    if (level !== null && plan.floors.some((x) => x.level === level)) c.bad(`${at}.level`, `ya hay otra planta con el nivel ${level}`)
    const floor: Floor = { id: newId(), name: name ?? '', level: level ?? 0, height: height?.mm ?? 0, heightSource: height?.source ?? 'assumed' }
    plan.floors.push(floor)
    const keys = new Map<string, { kind: ShapeKind; pieces: string[] }>()
    byKey.set(floor.id, keys)

    for (const [ri, rawRoom] of c.list(own(f, 'rooms'), `${at}.rooms`, FILE_LIMITS.rooms).entries()) {
      let rat = `${at}.rooms[${ri}]`
      const r = c.object(rawRoom, rat, ['key', 'name', 'kind', 'locationId', 'pieces'])
      if (!r) continue
      const kind = c.oneOf(own(r, 'kind'), `${rat}.kind`, KINDS, 'room')
      const roomName = c.name(own(r, 'name'), `${rat}.name`, kind === 'stairs' ? 'Escalera' : undefined)
      if (roomName) rat = `${rat} (${roomName})`
      const key = c.name(own(r, 'key'), `${rat}.key`)
      if (key && keys.has(key)) c.bad(`${rat}.key`, `«${key}» ya está en esta planta`)
      const locationId = own(r, 'locationId')
      const groupId = newId()
      const pieces: string[] = []
      if (key && kind) keys.set(key, { kind, pieces })
      if (roomName && kind) rooms.push({ groupId, floorId: floor.id, name: roomName, kind, locationId: typeof locationId === 'string' && locationId.length <= 100 ? locationId : null })

      const pieceList = c.list(own(r, 'pieces'), `${rat}.pieces`, FILE_LIMITS.pieces)
      if (own(r, 'pieces') === undefined || (Array.isArray(own(r, 'pieces')) && !pieceList.length)) c.bad(`${rat}.pieces`, 'no trae ningún tramo')
      if (plan.shapes.length + pieceList.length > FILE_LIMITS.totalPieces) return fail(`Trae más de ${FILE_LIMITS.totalPieces} tramos.`)
      for (const [pi, rawPiece] of pieceList.entries()) {
        const pat = `${rat}.pieces[${pi}]`
        const p = c.object(rawPiece, pat, ['shape', 'position', 'width', 'depth', 'height', 'over', 'openings', 'things'])
        if (!p) continue
        if (own(p, 'shape') !== 'rect') c.bad(`${pat}.shape`, 'tiene que ser "rect"')
        const position = own(p, 'position') === undefined ? null : c.object(own(p, 'position'), `${pat}.position`, ['x', 'y', 'source'])
        const x = position && c.number(own(position, 'x'), `${pat}.position.x`, LIMITS.position)
        const y = position && c.number(own(position, 'y'), `${pat}.position.y`, LIMITS.position)
        const positionSource = position && c.oneOf(own(position, 'source'), `${pat}.position.source`, SOURCES, 'estimated')
        const width = c.measure(own(p, 'width'), `${pat}.width`, LIMITS.room)
        const depth = c.measure(own(p, 'depth'), `${pat}.depth`, LIMITS.room)
        const ownHeight = own(p, 'height') === undefined ? null : c.measure(own(p, 'height'), `${pat}.height`, LIMITS.height)
        const shape: Shape = {
          id: newId(),
          floorId: floor.id,
          groupId,
          locationId: null,
          label: roomName,
          kind: kind ?? 'room',
          x: x === null || y === null ? null : x,
          y: x === null || y === null ? null : y,
          positionSource: positionSource ?? 'estimated',
          width: width?.mm ?? 0,
          depth: depth?.mm ?? 0,
          height: ownHeight?.mm ?? null,
          widthSource: width?.source ?? 'estimated',
          depthSource: depth?.source ?? 'estimated',
          heightSource: ownHeight?.source ?? null,
          overShapeId: null,
          overX: 0,
          overY: 0,
        }
        plan.shapes.push(shape)
        pieces.push(shape.id)
        if (own(p, 'over') !== undefined) {
          const over = c.object(own(p, 'over'), `${pat}.over`, ['key', 'piece', 'dx', 'dy'])
          const overKey = over && c.name(own(over, 'key'), `${pat}.over.key`)
          const piece = over && (own(over, 'piece') === undefined ? 0 : c.number(own(over, 'piece'), `${pat}.over.piece`, { min: 0, max: FILE_LIMITS.pieces - 1 }, ''))
          const apart = (k: 'dx' | 'dy') => (over && own(over, k) !== undefined ? c.number(own(over, k), `${pat}.over.${k}`, LIMITS.position) : 0) ?? 0
          shape.overX = apart('dx')
          shape.overY = apart('dy')
          if (overKey && piece !== null) overs.push({ shape, key: overKey, piece, at: `${pat}.over` })
        }

        for (const [oi, rawOpening] of c.list(own(p, 'openings'), `${pat}.openings`, FILE_LIMITS.openings).entries()) {
          const oat = `${pat}.openings[${oi}]`
          const o = c.object(rawOpening, oat, ['side', 'kind', 'offset', 'width', 'height', 'sill', 'source'])
          if (!o) continue
          const side = c.oneOf<Side>(own(o, 'side'), `${oat}.side`, SIDES)
          const what = c.oneOf(own(o, 'kind'), `${oat}.kind`, OPENINGS)
          const usual = USUAL[what ?? 'door']
          const optional = (key: 'height' | 'sill', range: { min: number; max: number }) => (own(o, key) === undefined ? usual[key] : c.number(own(o, key), `${oat}.${key}`, range))
          const opening = {
            offset: c.number(own(o, 'offset'), `${oat}.offset`, LIMITS.offset),
            width: c.number(own(o, 'width'), `${oat}.width`, LIMITS.opening),
            height: optional('height', LIMITS.height),
            sill: optional('sill', LIMITS.sill),
            source: c.oneOf(own(o, 'source'), `${oat}.source`, SOURCES),
          }
          if (side && what && opening.offset !== null && opening.width !== null && opening.height !== null && opening.sill !== null && opening.source)
            plan.openings.push({ id: newId(), shapeId: shape.id, side, kind: what, offset: opening.offset, width: opening.width, height: opening.height, sill: opening.sill, source: opening.source } satisfies Opening)
        }

        const thingList = c.list(own(p, 'things'), `${pat}.things`, FILE_LIMITS.things)
        if (plan.things.length + thingList.length > FILE_LIMITS.totalThings) return fail(`Trae más de ${FILE_LIMITS.totalThings} muebles y cosas.`)
        for (const [ti, rawThing] of thingList.entries()) {
          const t = readThing(c, rawThing, `${pat}.things[${ti}]`)
          if (!t) continue
          // Una cosa guardada está en un solo sitio: repetida, la segunda es un mueble más.
          if (t.itemId && plan.things.some((x) => x.itemId === t.itemId)) t.itemId = null
          const thing: PlanThing = { id: newId(), shapeId: shape.id, ...t }
          plan.things.push(thing)
          thingAt.set(thing.id, `${pat}.things[${ti}]`)
        }
      }
    }
  }

  // Lo que va encima de lo de abajo, ya con todas las plantas leídas (pueden venir en cualquier orden).
  const below = (s: Shape) => {
    const floor = floorBelow(plan.floors, plan.floors.find((f) => f.id === s.floorId)!)
    return floor && byKey.get(floor.id)!
  }
  for (const o of overs) {
    const target = below(o.shape)?.get(o.key)?.pieces[o.piece]
    if (target) o.shape.overShapeId = target
    else c.bad(o.at, `no hay ningún tramo ${o.piece} de «${o.key}» en la planta de abajo`)
  }
  for (const keys of byKey.values())
    for (const [key, { kind, pieces }] of keys) {
      const first = plan.shapes.find((s) => s.id === pieces[0])
      const under = first && below(first)?.get(key)
      if (!under || overs.some((o) => pieces.includes(o.shape.id))) continue
      // La misma escalera en dos plantas: basta con que lleven la misma `key`.
      if (kind === 'stairs' && under.kind === 'stairs' && under.pieces.length) first.overShapeId = under.pieces[0]
      else c.note(`key «${key}»`, 'está en dos plantas, y eso solo une escaleras')
    }

  if (c.errors.length) return { ok: false, errors: c.errors }
  plan.floors.sort((a, b) => a.level - b.level)
  const inside = settleThings(plan)
  const corner = new Map(plan.shapes.map((s) => [s.id, { x: s.x ?? 0, y: s.y ?? 0 }]))
  const center = (t: PlanThing) => ({ x: corner.get(t.shapeId!)!.x + t.x!, y: corner.get(t.shapeId!)!.y + t.y! })
  for (const [i, t] of plan.things.entries()) {
    const [from, to] = [center(t), center(inside.things[i])]
    const off = Math.hypot(from.x - to.x, from.y - to.y)
    if (off > TOLERANCE) c.note(thingAt.get(t.id)!, `se sale ${centimeters(Math.round(off / 10) * 10)} cm de su estancia. Se mete dentro`)
  }
  return { ok: true, plan: inside, rooms, notes: c.notes }
}

/** Un mueble o una cosa. Sin `width` ni `depth`, es una marca. */
function readThing(c: Checker, raw: unknown, at: string): Omit<PlanThing, 'id' | 'shapeId'> | null {
  const o = c.object(raw, at, ['type', 'name', 'position', 'width', 'depth', 'height', 'rotation', 'source', 'itemId'])
  if (!o) return null
  const type = c.name(own(o, 'type'), `${at}.type`)
  const label = own(o, 'name') === undefined ? null : c.name(own(o, 'name'), `${at}.name`)
  const known = !!type && isKnownKind(type)
  if (type && !known) c.note(`${at}.type`, `${short(type)} no es ninguno de los tipos. Se pone como una caja`)
  const position = c.object(own(o, 'position'), `${at}.position`, ['x', 'y', 'source'])
  const x = position && c.number(own(position, 'x'), `${at}.position.x`, LIMITS.offset)
  const y = position && c.number(own(position, 'y'), `${at}.position.y`, LIMITS.offset)
  const positionSource = position && c.oneOf(own(position, 'source'), `${at}.position.source`, SOURCES, 'estimated')
  const sized = own(o, 'width') !== undefined || own(o, 'depth') !== undefined
  const width = sized ? c.number(own(o, 'width'), `${at}.width`, LIMITS.thing) : null
  const depth = sized ? c.number(own(o, 'depth'), `${at}.depth`, LIMITS.thing) : null
  const source = c.oneOf(own(o, 'source'), `${at}.source`, SOURCES, sized ? undefined : 'assumed')
  const height = own(o, 'height') === undefined ? null : c.number(own(o, 'height'), `${at}.height`, LIMITS.thingHeight)
  const turned = own(o, 'rotation') === undefined ? 0 : own(o, 'rotation')
  const rotation = ROTATIONS.find((r) => r === turned) ?? c.bad(`${at}.rotation`, `es ${short(turned)} y vale ${ROTATIONS.join(', ')}`)
  const itemId = own(o, 'itemId')
  if (!type || x === null || y === null || !positionSource || !source || rotation === null) return null
  return { x, y, positionSource, itemId: typeof itemId === 'string' && itemId && itemId.length <= 100 ? itemId : null, type: known ? type : OTHER, label, width, depth, height, rotation, sizeSource: source }
}

/* ─────────── Escribir ─────────── */

const slug = (name: string) =>
  name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'estancia'

/**
 * El plano, en el mismo formato. Cada estancia lleva el id de su habitación, y cada cosa guardada el suyo: al traerlo de
 * vuelta casan sin dudas. `itemName` da el nombre de una cosa guardada. Lo que está por colocar no sale.
 */
export function writePlanFile(plan: Plan, nameOf: (s: Shape) => string, isKnown: (locationId: string) => boolean = () => true, itemName: (t: PlanThing) => string | null = (t) => t.label): string {
  const used = new Set<string>()
  const where = new Map<string, { key: string; piece: number }>()
  const measure = (mm: number, source: Source) => ({ mm, source })
  // Primero las claves de todas: un tramo puede ir encima de otro de una planta que se escribe después.
  const floors = plan.floors.map((floor) => ({
    floor,
    rooms: roomsOf(plan.shapes, floor.id).map(({ shapes }) => {
      // Con sitio para el número, dentro de lo que admite el lector.
      const base = slug(nameOf(shapes[0])).slice(0, LIMITS.name - 5).replace(/-$/, '')
      let key = base
      for (let n = 2; used.has(key); n++) key = `${base}-${n}`
      used.add(key)
      shapes.forEach((s, piece) => where.set(s.id, { key, piece }))
      return { key, shapes }
    }),
  }))
  const thingsOf = (s: Shape) => {
    const things = plan.things.filter(isPut).filter((t) => t.shapeId === s.id)
    if (!things.length) return {}
    return {
      things: things.map((t) => {
        const name = (t.itemId ? itemName(t) : t.label)?.slice(0, LIMITS.name).trim()
        return {
          type: t.type,
          ...(name ? { name } : {}),
          position: { x: t.x, y: t.y, source: t.positionSource },
          ...(isSized(t) ? { width: t.width, depth: t.depth } : {}),
          ...(t.height === null ? {} : { height: t.height }),
          ...(t.rotation ? { rotation: t.rotation } : {}),
          ...(isSized(t) ? { source: t.sizeSource } : {}),
          ...(t.itemId ? { itemId: t.itemId } : {}),
        }
      }),
    }
  }
  const file = {
    format: PLAN_FORMAT,
    version: PLAN_VERSION,
    floors: floors.map(({ floor, rooms }) => ({
      level: floor.level,
      name: floor.name,
      height: measure(floor.height, floor.heightSource),
      rooms: rooms.map(({ key, shapes }) => ({
        key,
        name: nameOf(shapes[0]).slice(0, LIMITS.name),
        ...(shapes[0].locationId && isKnown(shapes[0].locationId) ? { locationId: shapes[0].locationId } : {}),
        kind: shapes[0].kind,
        pieces: shapes.map((s) => {
          const over = restsOn(plan, s)
          return {
            shape: 'rect',
            ...(s.x === null || s.y === null ? {} : { position: { x: s.x, y: s.y, source: s.positionSource } }),
            width: measure(s.width, s.widthSource),
            depth: measure(s.depth, s.depthSource),
            ...(s.height === null ? {} : { height: measure(s.height, s.heightSource ?? 'assumed') }),
            ...(over && over.shape.floorId === floorBelow(plan.floors, floor)?.id
              ? { over: { ...where.get(over.shape.id)!, ...(over.x || over.y ? { dx: over.x, dy: over.y } : {}) } }
              : {}),
            openings: plan.openings.filter((o) => o.shapeId === s.id).map(({ side, kind, offset, width, height, sill, source }) => ({ side, kind, offset, width, height, sill, source })),
            ...thingsOf(s),
          }
        }),
      })),
    })),
  }
  return `${JSON.stringify(file, null, 2)}\n`
}

/* ─────────── De dónde salen las medidas ─────────── */

/** Cuántas medidas hay de cada clase, contando como «Por comprobar»: dos por tramo, una por hueco y las alturas. */
export function countSources(plan: Plan): Record<Source, number> {
  const all = [
    ...plan.shapes.flatMap((s) => [s.widthSource, s.depthSource, ...(s.height !== null ? [s.heightSource ?? 'assumed'] : [])]),
    ...plan.openings.map((o) => o.source),
    ...plan.floors.map((f) => f.heightSource),
  ]
  const count = (x: Source) => all.filter((s) => s === x).length
  return { measured: count('measured'), estimated: count('estimated'), assumed: count('assumed') }
}

/** No las tomó con el metro: todas bajan a estimadas. */
export function withoutMeasured(plan: Plan): Plan {
  const down = <T extends Source | null>(s: T) => (s === 'measured' ? 'estimated' : s) as T
  return {
    floors: plan.floors.map((f) => ({ ...f, heightSource: down(f.heightSource) })),
    shapes: plan.shapes.map((s) => ({ ...s, widthSource: down(s.widthSource), depthSource: down(s.depthSource), heightSource: down(s.heightSource), positionSource: down(s.positionSource) })),
    openings: plan.openings.map((o) => ({ ...o, source: down(o.source) })),
    things: plan.things.map((t) => ({ ...t, sizeSource: down(t.sizeSource), positionSource: down(t.positionSource) })),
  }
}
