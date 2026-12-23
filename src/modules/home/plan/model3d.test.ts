import { describe, expect, it } from 'vitest'
import { floorOffsets, rotatePlan } from './geometry'
import { FROM, modelOf, splitAt, unplacedRooms, type Box, type HouseModel, type Piece, type PieceKind } from './model3d'
import { floor, opening, SAMPLE, shape } from './samples'
import { SIDES, USUAL, type Plan, type Side } from './types'

const plan = (shapes: Plan['shapes'], openings: Plan['openings'] = [], floors = [floor('f0')]): Plan => ({ floors, shapes, openings, things: [] })
const of = (m: HouseModel, kind: PieceKind) => m.pieces.filter((p) => p.kind === kind)
const volume = (list: Box[]) => list.reduce((n, p) => n + p.width * p.height * p.depth, 0)
const box = ({ x, y, z, width, height, depth }: Box) => [x, y, z, width, height, depth]
const inside = (p: Box, x: number, y: number, z: number) => x > p.x && x < p.x + p.width && y > p.y && y < p.y + p.height && z > p.z && z < p.z + p.depth
/** Qué hay en un punto de la maqueta. */
const at = (m: HouseModel, x: number, y: number, z: number) => m.pieces.filter((p) => inside(p, x, y, z)).map((p) => p.kind)
const clash = (a: Box, b: Box) =>
  Math.min(a.x + a.width, b.x + b.width) > Math.max(a.x, b.x) && Math.min(a.y + a.height, b.y + b.height) > Math.max(a.y, b.y) && Math.min(a.z + a.depth, b.z + b.depth) > Math.max(a.z, b.z)
const clashes = (list: Piece[]) => list.flatMap((a, i) => list.slice(i + 1).filter((b) => clash(a, b)).map((b) => [a, b]))

const W = USUAL.outerWall

describe('una estancia sola', () => {
  const m = modelOf(plan([shape('A', 'f0', [0, 0, 4000, 3000])]))!
  it('da un suelo y cuatro paredes con su grueso y su altura', () => {
    expect(of(m, 'floor').map(box)).toEqual([[0, -USUAL.slab, 0, 4000, USUAL.slab, 3000]])
    expect(of(m, 'wall').map(box)).toEqual([
      [-W, 0, -W, 4000 + 2 * W, 2500, W],
      [-W, 0, 0, W, 2500, 3000],
      [4000, 0, 0, W, 2500, 3000],
      [-W, 0, 3000, 4000 + 2 * W, 2500, W],
    ])
  })
  it('cada pared solo estorba desde su lado', () => {
    expect(of(m, 'wall').map((w) => w.hides)).toEqual([FROM.top, FROM.left, FROM.right, FROM.bottom])
  })
  it('un tabique que baja no deja muesca en la fachada', () => {
    const two = modelOf(plan([shape('A', 'f0', [0, 0, 3000, 3000]), shape('B', 'f0', [3100, 0, 3000, 3000])]))!
    const hides = (x: number, z: number) => two.pieces.find((p) => p.kind === 'wall' && inside(p, x, 1000, z))!.hides
    expect([hides(3050, 1500), hides(3050, -100), hides(3050, 3100)]).toEqual([FROM.left | FROM.right, FROM.top, FROM.bottom])
  })
  it('la altura es la suya o, si no la dice, la de su planta', () => {
    const low = modelOf(plan([shape('A', 'f0', [0, 0, 4000, 3000], { height: 2200 })]))!
    expect(new Set(of(low, 'wall').map((w) => w.height))).toEqual(new Set([2200]))
    const tall = modelOf(plan([shape('A', 'f0', [0, 0, 4000, 3000])], [], [floor('f0', 0, { height: 3100 })]))!
    expect(tall.bounds.height).toBe(3100 + USUAL.slab)
  })
})

describe('dos estancias vecinas', () => {
  const pair = (gap: number, patch = {}) => plan([shape('A', 'f0', [0, 0, 3000, 3000]), shape('B', 'f0', [3000 + gap, 0, 2000, 3000], patch)])
  it('levantan una sola pared entre ellas, que toma la mayor altura', () => {
    const m = modelOf(pair(100, { height: 3200 }))!
    const between = of(m, 'wall').filter((w) => inside(w, 3050, 1000, 1500))
    expect(between.map((w) => [w.x, w.width, w.y, w.height])).toEqual([[3000, 100, 0, 3200]])
    expect(between[0].hides).toBe(FROM.left | FROM.right)
    expect(at(m, -100, 2700, 1500)).toEqual([])
    expect(at(m, -100, 2400, 1500)).toEqual(['wall'])
  })
  for (const gap of [0, 40, -60, 1, 3, 41, 59, -1, -41, -101])
    it(`separadas ${gap}, sigue habiendo una pared, y una sola`, () => {
      const m = modelOf(pair(gap))!
      const middle = 3000 + gap / 2
      expect(at(m, middle, 1000, 1500)).toEqual(['wall'])
      expect(clashes(m.pieces)).toEqual([])
      expect(of(m, 'wall').filter((w) => inside({ ...w, width: w.width + 400, x: w.x - 200 }, middle, 1000, 1500))).toHaveLength(1)
    })
})

describe('los huecos', () => {
  for (const gap of [100, 60, 59, 41, 1, 0, -1, -41, -101])
    it(`la puerta entre dos estancias separadas ${gap} se abre de lado a lado, la apunte la que la apunte`, () => {
      const shapes = [shape('A', 'f0', [0, 0, 3000, 3000]), shape('B', 'f0', [3000 + gap, 0, 2000, 3000])]
      for (const [id, side] of [['A', 'right'], ['B', 'left']] as const) {
        const m = modelOf(plan(shapes, [opening('d', id, side, 1000, 800)]))!
        expect(of(m, 'wall').filter((w) => w.y < 1000 && w.z < 1400 && w.z + w.depth > 1400 && w.x > 0 && w.x + w.width < 5000 + gap)).toEqual([])
      }
    })
  it('el cristal baja cuando baja su pared, aunque enfrente de él no haya nada', () => {
    const m = modelOf(plan([shape('A', 'f0', [0, 3000, 7000, 3000]), shape('B', 'f0', [0, 0, 3000, 1500])], [opening('v', 'A', 'top', 5000, 1200, { kind: 'window', sill: 900 })]))!
    const [glass] = of(m, 'glass')
    const wall = of(m, 'wall').find((w) => inside(w, 5500, 500, 2900))!
    expect(wall.hides).toBe(FROM.top | FROM.bottom)
    expect(glass.hides).toBe(wall.hides)
  })
  const doorAt = (side: Side) => ({ top: [900, -150], bottom: [900, 3150], left: [-150, 900], right: [4150, 900] })[side]
  for (const side of SIDES)
    it(`una puerta descentrada por ${side} cae donde dice el plano, sin espejo`, () => {
      const m = modelOf(plan([shape('A', 'f0', [0, 0, 4000, 3000])], [opening('d', 'A', side, 500, 800)]))!
      const [x, z] = doorAt(side)
      expect(at(m, x, 1000, z), 'el hueco').toEqual([])
      expect(at(m, x, 2200, z), 'el dintel').toEqual(['wall'])
      expect(at(m, x, -100, z), 'el umbral').toEqual(['base'])
      const flat = side === 'top' || side === 'bottom'
      const mirror = flat ? [4000 - 900, z] : [x, 3000 - 900]
      expect(at(m, mirror[0], 1000, mirror[1]), 'el espejo').toEqual(['wall'])
      const others = SIDES.filter((s) => s !== side).map(doorAt)
      for (const [ox, oz] of others) expect(at(m, ox, 1000, oz)).toEqual(['wall'])
    })
  it('una ventana deja antepecho, dintel y cristal, y las piezas suman la pared menos el hueco', () => {
    const room = shape('A', 'f0', [0, 0, 4000, 3000])
    const [solid, m] = [modelOf(plan([room]))!, modelOf(plan([room], [opening('v', 'A', 'top', 500, 1200, { kind: 'window', sill: 900, height: 1200 })]))!]
    expect([at(m, 1000, 500, -100), at(m, 1000, 1500, -100), at(m, 1000, 2300, -100)]).toEqual([['wall'], [], ['wall']])
    expect(of(m, 'glass').map(box)).toEqual([[500, 900, -170, 1200, 1200, 40]])
    expect(volume(of(solid, 'wall')) - volume(of(m, 'wall'))).toBe(1200 * 1200 * W)
  })
  it('un hueco más alto que la pared la corta entera, y el que se sale de ella no molesta', () => {
    const m = modelOf(plan([shape('A', 'f0', [0, 0, 4000, 3000])], [opening('g', 'A', 'left', 500, 900, { kind: 'gap', height: 4000 }), opening('x', 'A', 'top', 3800, 900), opening('y', 'A', 'bottom', 9000, 900)]))!
    expect(at(m, -100, 2400, 900)).toEqual([])
    expect([at(m, 3900, 1000, -100), at(m, 4100, 1000, -100)]).toEqual([[], ['wall']])
    expect(clashes(m.pieces)).toEqual([])
  })
  it('la misma ventana apuntada desde las dos estancias lleva un cristal', () => {
    const w = { kind: 'window' as const, sill: 900, height: 1000 }
    const m = modelOf(plan([shape('A', 'f0', [0, 0, 3000, 3000]), shape('B', 'f0', [3100, 0, 3000, 3000])], [opening('1', 'A', 'right', 500, 900, w), opening('2', 'B', 'left', 520, 900, w)]))!
    expect(of(m, 'glass')).toHaveLength(1)
  })
})

describe('estancias en L, exteriores y lo que no está colocado', () => {
  for (const gap of [0, 100])
    it(`una L con los tramos a ${gap}: sin pared en medio y con las esquinas cerradas`, () => {
      const m = modelOf(plan([shape('L1', 'f0', [0, 0, 4000, 3000], { groupId: 'L' }), shape('L2', 'f0', [2000, 3000 + gap, 2000, 1500], { groupId: 'L' })]))!
      for (const x of [2050, 3000, 3950]) for (const z of [2950, 3000 + gap / 2, 3050 + gap]) expect(at(m, x, 1000, z + 1), `${x},${z}`).toEqual([])
      expect(at(m, 3000, -100, 2999 + gap / 2), 'suelo seguido').toEqual(['floor'])
      for (const [x, z] of [[-1, -1], [4001, -1], [-1, 3001], [1999, 3001], [1999, 4501 + gap], [4001, 4501 + gap], [4001, 3001]]) expect(at(m, x, 1000, z), `${x},${z}`).toEqual(['wall'])
      expect(m.rooms).toHaveLength(1)
      expect(m.rooms[0]).toMatchObject({ shapeIds: ['L1', 'L2'], spot: { id: 'L1' } })
    })
  it('un exterior es suelo sin paredes, y dos juntos tampoco las tienen', () => {
    const m = modelOf(plan([shape('P', 'f0', [0, 0, 3000, 3000], { kind: 'outdoor' }), shape('Q', 'f0', [3100, 0, 3000, 3000], { kind: 'outdoor' })]))!
    expect(m.pieces.map((p) => p.kind)).toEqual(['floor', 'floor'])
  })
  it('entre la casa y el exterior, solo la pared de la casa, con su altura', () => {
    const m = modelOf(plan([shape('A', 'f0', [0, 0, 3000, 3000]), shape('P', 'f0', [3200, 0, 3000, 3000], { kind: 'outdoor', height: 5000 })]))!
    expect(at(m, 3100, 2400, 1500)).toEqual(['wall'])
    expect(m.bounds.height).toBe(2500 + USUAL.slab)
    expect(at(m, 6300, 100, 1500)).toEqual([])
  })
  it('lo no colocado no sale, y se cuenta por estancias', () => {
    const p = plan([shape('A', 'f0', [0, 0, 3000, 3000]), shape('B', 'f0', [null, null, 1000, 1000]), shape('B2', 'f0', [null, null, 1000, 1000], { groupId: 'B' })])
    expect(modelOf(p)!.rooms.map((r) => r.key)).toEqual(['f0:A'])
    expect([unplacedRooms(p), unplacedRooms(p, 'f0'), unplacedRooms(p, 'f1')]).toEqual([1, 1, 0])
    expect(modelOf(plan([shape('B', 'f0', [null, null, 1000, 1000])]))).toBeNull()
    expect(modelOf(SAMPLE, 'no-existe')).toBeNull()
  })
})

describe('dos plantas con escalera', () => {
  const m = modelOf(SAMPLE)!
  const up = 2500 + USUAL.slab
  const shift = floorOffsets(SAMPLE).get('f1')!
  it('se apilan a su altura y con lo que se aparta una de otra', () => {
    expect(m.floors).toEqual([{ id: 'f0', elevation: 0 }, { id: 'f1', elevation: up }])
    const study = m.pieces.find((p) => p.shapeId === 'Estudio')!
    expect(box(study)).toEqual([2600 + shift.x, up - USUAL.slab, 500 + shift.y, 3600, USUAL.slab, 2400])
    expect(shift).toEqual({ x: -500, y: 2600 })
  })
  it('la escalera sube a lo largo del lado largo hasta la planta de arriba, y allí hay hueco', () => {
    const steps = of(m, 'step')
    expect(new Set(steps.map((s) => s.shapeId))).toEqual(new Set(['Escalera']))
    for (const [i, s] of steps.entries()) {
      expect([s.x, s.width]).toEqual([0, 2000])
      if (i) expect(s.y + s.height).toBeGreaterThan(steps[i - 1].y + steps[i - 1].height)
      if (i) expect(s.z).toBe(steps[i - 1].z + steps[i - 1].depth)
    }
    expect(steps[0].z).toBe(3100)
    expect(steps.at(-1)!.z + steps.at(-1)!.depth).toBe(5500)
    const top = steps.at(-1)!.y + steps.at(-1)!.height
    expect(up - top).toBeGreaterThan(0)
    expect(up - top).toBeLessThanOrEqual(200)
    expect(m.pieces.some((p) => p.kind === 'floor' && p.shapeId === 'Escalera1')).toBe(false)
  })
  it('una planta sola va a ras de suelo; la de arriba, con el suelo de su escalera', () => {
    const first = modelOf(SAMPLE, 'f1')!
    expect(first.bounds.y).toBe(-USUAL.slab)
    expect(new Set(first.pieces.map((p) => p.floorId))).toEqual(new Set(['f1']))
    expect(first.pieces.some((p) => p.kind === 'floor' && p.shapeId === 'Escalera1')).toBe(true)
    expect(of(first, 'step')).toEqual([])
    expect(of(modelOf(SAMPLE, 'f0')!, 'step').length).toBe(of(m, 'step').length)
  })
  it('una escalera sin otra planta sube la altura de la suya', () => {
    const lone = modelOf(plan([shape('E', 'f0', [0, 0, 3000, 1000], { kind: 'stairs' })]))!
    const steps = of(lone, 'step')
    expect(steps[0].x).toBe(0)
    expect(Math.max(...steps.map((s) => s.y + s.height))).toBeGreaterThan(2500 - 200)
    expect(Math.max(...steps.map((s) => s.y + s.height))).toBeLessThan(2500)
  })
  it('en dos tramos, sube seguida del primero al segundo', () => {
    const l = modelOf(plan([shape('E1', 'f0', [1000, 0, 2000, 900], { kind: 'stairs', groupId: 'E' }), shape('E2', 'f0', [0, 0, 1000, 2500], { kind: 'stairs', groupId: 'E' })]))!
    const steps = of(l, 'step')
    const tops = steps.map((s) => s.y + s.height)
    expect(tops).toEqual([...tops].sort((a, b) => a - b))
    expect(steps[0].x).toBeGreaterThan(steps.filter((s) => s.shapeId === 'E1').at(-1)!.x)
  })
  it('en tres plantas, la de en medio recibe y sube', () => {
    const e = (id: string, f: string, over: string | null = null) => shape(id, f, [0, 0, 1000, 2500], { kind: 'stairs', overShapeId: over })
    const three = modelOf(plan([e('a', 'f0'), e('b', 'f1', 'a'), e('c', 'f2', 'b')], [], [floor('f0'), floor('f1', 1), floor('f2', 2)]))!
    expect(new Set(of(three, 'step').map((s) => s.shapeId))).toEqual(new Set(['a', 'b']))
    expect(of(three, 'floor').map((f) => f.shapeId)).toEqual(['a'])
  })
})

it('se parte por la altura de corte', () => {
  const wall = { kind: 'wall', floorId: 'f', shapeId: null, hides: 0, x: 0, y: 1000, z: 0, width: 10, height: 2500, depth: 10 } as Piece
  const parts = (cut: number) => {
    const { low, high } = splitAt(wall, 1000, cut)
    return [low && [low.y, low.height], high && [high.y, high.height]]
  }
  expect(parts(400)).toEqual([[1000, 400], [1400, 2100]])
  expect(parts(3000)).toEqual([[1000, 2500], null])
  expect(splitAt({ ...wall, y: 2000 }, 1000, 400)).toMatchObject({ low: null, high: { y: 2000, height: 2500 } })
})

/* ─────────── Casas al azar ─────────── */

function random(seed: number) {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}

/** Una casa en cuadrícula, con muros distintos, tramos de una misma estancia, escaleras, patios, huecos y faltas. */
function house(seed: number): Plan {
  const next = random(seed)
  const int = (a: number, b: number) => a + Math.floor(next() * (b - a + 1))
  const floors = Array.from({ length: int(1, 3) }, (_, i) => floor(`f${i}`, i, { height: int(22, 32) * 100 }))
  const shapes: Plan['shapes'] = []
  const openings: Plan['openings'] = []
  for (const f of floors) {
    const [cols, rows] = [int(1, 4), int(1, 3)]
    const widths = Array.from({ length: cols }, () => int(9, 45) * 100)
    const depths = Array.from({ length: rows }, () => int(9, 45) * 100)
    const [wx, wz] = [[0, 70, 100, 150, 300][int(0, 4)], [0, 70, 100, 150, 300][int(0, 4)]]
    let z = int(-20, 20) * 100
    for (let r = 0; r < rows; r++) {
      let x = 0
      for (let c = 0; c < cols; c++) {
        const id = `${f.id}-${r}-${c}`
        const kind = next() < 0.12 ? 'outdoor' : next() < 0.15 ? 'stairs' : 'room'
        const left = shapes.find((s) => s.id === `${f.id}-${r}-${c - 1}`)
        const joined = left && kind === 'room' && left.kind === 'room' && next() < 0.2
        if (next() > 0.12)
          shapes.push(shape(id, f.id, [x + int(-1, 1) * 10, z, widths[c] - int(0, 2) * 100, depths[r] - int(0, 2) * 100], { kind, height: next() < 0.2 ? int(20, 45) * 100 : null, groupId: joined ? left.groupId : id }))
        x += widths[c] + wx
      }
      z += depths[r] + wz
    }
  }
  for (const s of shapes)
    for (let i = int(0, 2); i > 0; i--) {
      const kind = (['door', 'window', 'gap'] as const)[int(0, 2)]
      openings.push(opening(`${s.id}-o${i}`, s.id, SIDES[int(0, 3)], int(-2, 25) * 100, int(4, 20) * 100, { kind, sill: kind === 'window' ? 900 : 0, height: int(9, 24) * 100 }))
    }
  return { floors, shapes, openings, things: [] }
}

describe('casas al azar', () => {
  // Por tandas, para que ninguna se acerque al tope de tiempo de un test en un equipo ocupado.
  it.each([1, 51, 101, 151, 201])('ninguna pieza pisa a otra ni se sale de su planta, y las esquinas quedan cerradas (desde la %i)', (first) => {
    let seen = 0
    for (let seed = first; seed < first + 50; seed++) {
      const one = house(seed)
      for (const p of [one, rotatePlan(one)]) {
        for (const f of p.floors) {
          const m = modelOf(p, f.id)
          if (!m) continue
          seen++
          const here = p.shapes.filter((s) => s.floorId === f.id)
          const solid = m.pieces.filter((x) => x.kind !== 'step' && x.kind !== 'glass')
          expect(clashes(solid), `casa ${seed}`).toEqual([])
          for (const q of m.pieces) expect([q.width > 0, q.height > 0, q.depth > 0], `casa ${seed}`).toEqual([true, true, true])
          const reach = [Math.min(...here.map((s) => s.x!)) - 500, Math.max(...here.map((s) => s.x! + s.width)) + 500, Math.min(...here.map((s) => s.y!)) - 500, Math.max(...here.map((s) => s.y! + s.depth)) + 500]
          for (const q of solid) expect(q.x >= reach[0] && q.x + q.width <= reach[1] && q.z >= reach[2] && q.z + q.depth <= reach[3], `casa ${seed}`).toBe(true)
          expect(of(m, 'wall').filter((w) => !w.hides), `casa ${seed}`).toEqual([])
          const flat = (s: Plan['shapes'][number]): Box => ({ x: s.x!, y: 0, z: s.y!, width: s.width, height: 1, depth: s.depth })
          const shared = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.z + a.depth, b.z + b.depth) - Math.max(a.z, b.z))
          const area = here.reduce((n, s, i) => n + s.width * s.depth - here.slice(i + 1).reduce((k, o) => k + shared(flat(s), flat(o)), 0), 0)
          expect(of(m, 'floor').reduce((n, q) => n + q.width * q.depth, 0), `casa ${seed}`).toBeGreaterThanOrEqual(area)
          // Un milímetro más allá de cada esquina de dentro hay pared, otra estancia o el paso entre dos tramos.
          for (const s of here.filter((x) => x.kind !== 'outdoor'))
            for (const [x, z] of [[s.x! - 1, s.y! - 1], [s.x! + s.width + 1, s.y! - 1], [s.x! - 1, s.y! + s.depth + 1], [s.x! + s.width + 1, s.y! + s.depth + 1]])
              expect(solid.some((q) => inside(q, x, q.kind === 'wall' ? q.y + 1 : -1, z)), `casa ${seed}, esquina de ${s.id}`).toBe(true)
        }
        // Repetirlo da lo mismo, y levantar toda la casa es apilar sus plantas.
        const whole = modelOf(p)
        expect(modelOf(p)).toEqual(whole)
        if (!whole) continue
        for (const { id } of whole.floors) {
          const alone = modelOf(p, id)!
          expect(of(whole, 'wall').filter((w) => w.floorId === id), `casa ${seed}`).toHaveLength(of(alone, 'wall').length)
          expect(volume(whole.pieces.filter((w) => w.floorId === id && w.kind === 'wall'))).toBeCloseTo(volume(of(alone, 'wall')), -1)
        }
      }
    }
    expect(seen).toBeGreaterThan(80)
  })
})

it('con el tope de 200 tramos y ninguna línea repetida, se levanta al momento', () => {
  const shapes = Array.from({ length: 200 }, (_, i) => shape(`S${i}`, 'f0', [(i % 14) * 2600 + i * 3, Math.floor(i / 14) * 3100 + i * 7, 2500, 3000]))
  const openings = shapes.flatMap((s) => [opening(`${s.id}p`, s.id, 'right', 600), opening(`${s.id}v`, s.id, 'top', 700, 1200, { kind: 'window', sill: 900 })])
  const start = performance.now()
  expect(modelOf(plan(shapes, openings))!.rooms).toHaveLength(200)
  const ms = performance.now() - start
  expect(ms).toBeLessThan(3000)
})
