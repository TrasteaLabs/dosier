import { describe, expect, it } from 'vitest'
import { adjustScale, flipPlan, footprint, moveShape, placedOn, resizeShape, rotatePlan, rotateShape } from './geometry'
import { issuesOf } from './issues'
import { floor, FURNISHED, shape, thing } from './samples'
import { centerOf, changeThing, dropThing, fits, freeRects, freeSpot, nudgeThing, settleThings, thingRect, turnThing } from './thingGeometry'
import { isPut, roomKey, type Plan, type PlanThing } from './types'

const plan = (shapes: Plan['shapes'], things: PlanThing[]): Plan => ({ floors: [floor('f')], shapes, openings: [], things })
const A = shape('A', 'f', [1000, 1000, 4000, 3000])
const B = shape('B', 'f', [5100, 1000, 2000, 3000])
const one = (p: Plan, id = 't') => p.things.find((t) => t.id === id)!
const at = (p: Plan, id = 't') => [one(p, id).shapeId, one(p, id).x, one(p, id).y]
const rect = (p: Plan, id = 't') => {
  const r = thingRect(p, one(p, id))!
  return [r.x, r.y, r.width, r.depth]
}
const name = (s: { label: string | null }) => s.label ?? ''
/** Una L: el tramo grande arriba y el pequeño debajo, a la derecha. */
const L = [shape('L1', 'f', [0, 0, 4000, 2000], { groupId: 'L' }), shape('L2', 'f', [2500, 2000, 1500, 2000], { groupId: 'L' })]

describe('el suelo de una estancia', () => {
  it('una L son dos rectángulos que se solapan', () => {
    expect(freeRects(L.map((s) => ({ x: s.x!, y: s.y!, width: s.width, depth: s.depth })))).toEqual([
      { x: 0, y: 0, width: 4000, depth: 2000 },
      { x: 2500, y: 0, width: 1500, depth: 4000 },
    ])
  })
  it('unos milímetros entre dos tramos son error de medir, no una pared', () => {
    expect(freeRects([{ x: 0, y: 0, width: 1000, depth: 1000 }, { x: 1010, y: 5, width: 1000, depth: 995 }])).toEqual([{ x: 0, y: 5, width: 2010, depth: 995 }])
  })
})

describe('arrastrar', () => {
  const sofa = plan([A, B], [thing('t', 'A', [2000, 1500, 2000, 900])])
  it('va donde se suelta', () => expect(at(dropThing(sofa, 't', 'f', { x: 3200, y: 2600 }))).toEqual(['A', 2200, 1600]))
  it('se pega a cada pared cuando queda cerca, y a dos en un rincón', () => {
    expect(rect(dropThing(sofa, 't', 'f', { x: 2060, y: 2600 }))).toEqual([1000, 2150, 2000, 900])
    expect(rect(dropThing(sofa, 't', 'f', { x: 3940, y: 2600 }))).toEqual([3000, 2150, 2000, 900])
    expect(rect(dropThing(sofa, 't', 'f', { x: 3000, y: 1530 }))).toEqual([2000, 1000, 2000, 900])
    expect(rect(dropThing(sofa, 't', 'f', { x: 3000, y: 3470 }))).toEqual([2000, 3100, 2000, 900])
    expect(rect(dropThing(sofa, 't', 'f', { x: 2080, y: 1500 }))).toEqual([1000, 1000, 2000, 900])
    expect(rect(dropThing(sofa, 't', 'f', { x: 2060, y: 2600 }, 0))).toEqual([1060, 2150, 2000, 900])
  })
  it('no sale de su estancia, ni por el muro ni por la calle', () => {
    expect(rect(dropThing(sofa, 't', 'f', { x: 5050, y: 2600 }))).toEqual([3000, 2150, 2000, 900])
    expect(rect(dropThing(sofa, 't', 'f', { x: -9000, y: -9000 }))).toEqual([1000, 1000, 2000, 900])
  })
  it('pasa a otra si se suelta dentro de ella, y allí tampoco se sale', () => {
    const p = dropThing(sofa, 't', 'f', { x: 5200, y: 2600 })
    expect(at(p)).toEqual(['B', 1000, 1600])
    expect(rect(p)).toEqual([5100, 2150, 2000, 900])
  })
  it('girada, lo que cuenta es lo que ocupa', () => {
    const p = turnThing(sofa, 't')
    expect(one(p).rotation).toBe(90)
    expect(footprint(one(p))).toEqual({ width: 900, depth: 2000 })
    expect(rect(dropThing(p, 't', 'f', { x: 0, y: 0 }))).toEqual([1000, 1000, 900, 2000])
  })
  it('se pega al lado de otro mueble, pero a una alfombra no', () => {
    const next = (type: string) => plan([A], [thing('t', 'A', [3000, 2000, 500, 500]), thing('o', 'A', [1500, 2000, 1000, 500], { type })])
    expect(rect(dropThing(next('table'), 't', 'f', { x: 3300, y: 3040 }))).toEqual([3000, 2750, 500, 500])
    expect(rect(dropThing(next('rug'), 't', 'f', { x: 3300, y: 3040 }))).toEqual([3050, 2790, 500, 500])
    // Lejos del otro, sus lados no atraen.
    expect(rect(dropThing(next('table'), 't', 'f', { x: 3300, y: 1700 }))).toEqual([3050, 1450, 500, 500])
  })
  it('en una L no se sale por la esquina de dentro, y puede ir a caballo de los dos tramos', () => {
    const p = plan(L, [thing('t', 'L1', [1000, 1000, 1000, 1000])])
    expect(at(dropThing(p, 't', 'f', { x: 3400, y: 2100 }, 0))).toEqual(['L2', 900, 100])
    expect(rect(dropThing(p, 't', 'f', { x: 2600, y: 1900 }, 0))).toEqual([2100, 1000, 1000, 1000])
    expect(fits(p, thing('x', 'L1', [2700, 1900, 1000, 1000]))).toBe(false)
  })
  it('lo que no cabe se queda centrado y se avisa', () => {
    const p = dropThing(plan([A, B], [thing('t', 'A', [2000, 1500, 3000, 900], { type: 'wardrobe' })]), 't', 'f', { x: 6000, y: 2600 })
    expect(at(p)).toEqual(['B', 1000, 1600])
    expect(issuesOf(p, name)).toEqual([{ key: 'thing:t', floorId: 'f', shapeId: 'B', thingId: 't', text: 'Armario no cabe en B' }])
    expect(settleThings(p)).toBe(p)
  })
  it('una marca no se mete en la pared', () => {
    expect(at(dropThing(plan([A], [thing('t', 'A', [500, 500, null, null])]), 't', 'f', { x: 0, y: 2500 }))).toEqual(['A', 100, 1500])
  })
  it('sin cambios devuelve el mismo plano', () => {
    expect(dropThing(sofa, 't', 'f', { x: 3000, y: 2500 })).toBe(sofa)
    expect(dropThing(sofa, 'otra', 'f', { x: 0, y: 0 })).toBe(sofa)
  })
})

describe('mover con flechas', () => {
  it('de 5 en 5 cm, y contra la pared se queda', () => {
    let p = plan([A], [thing('t', 'A', [1080, 1500, 2000, 900])])
    p = nudgeThing(p, 't', -50, 0)
    expect(at(p)).toEqual(['A', 1030, 1500])
    p = nudgeThing(p, 't', -50, 0)
    expect(at(p)).toEqual(['A', 1000, 1500])
    expect(nudgeThing(p, 't', -50, 0)).toBe(p)
  })
  it('en el rincón de una L no se escurre hacia un lado', () => {
    const p = plan(L, [thing('t', 'L1', [2980, 1500, 1000, 1000])])
    expect(nudgeThing(p, 't', 0, 50)).toBe(p)
    expect(at(nudgeThing(nudgeThing(p, 't', 50, 0), 't', 0, 50))).toEqual(['L1', 3030, 1550])
  })
})

describe('la estancia cambia y lo de dentro va con ella', () => {
  const things = [thing('izq', 'A', [300, 1500, 600, 600]), thing('der', 'A', [3700, 1500, 600, 600]), thing('medio', 'A', [2000, 1500, 600, 600]), thing('otro', 'B', [300, 300, 600, 600])]
  const p = plan([A, B], things)
  const house = (q: Plan) => Object.fromEntries(q.things.map((t) => [t.id, centerOf(q, t)!.x]))
  it('mover la estancia se la lleva', () => {
    expect(house(moveShape(p, 'A', 50, 0))).toEqual({ ...house(p), izq: 1350, der: 4750, medio: 3050 })
  })
  it('corregir por un lado mueve lo pegado a esa pared y deja lo demás en su sitio', () => {
    expect(house(resizeShape(p, 'A', 'width', 4200, 'end'))).toEqual({ izq: 1300, der: 4900, medio: 3000, otro: 5600 })
    expect(house(resizeShape(p, 'A', 'width', 4200, 'start'))).toEqual({ izq: 1100, der: 4700, medio: 3000, otro: 5400 })
  })
  it('al encoger mete lo que se queda fuera; lo que ya no cabe se avisa', () => {
    const q = settleThings(resizeShape(plan([A], [thing('t', 'A', [3000, 1500, 1500, 600])]), 'A', 'width', 2000, 'end'))
    expect(rect(q)).toEqual([1500, 2200, 1500, 600])
    const r = settleThings(resizeShape(q, 'A', 'width', 1200, 'end'))
    expect(issuesOf(r, name).map((i) => i.text)).toEqual(['Otro no cabe en A'])
    expect(r.things).toHaveLength(1)
  })
  it('cambiarle la medida o girarla tampoco la saca', () => {
    const q = plan([A], [thing('t', 'A', [300, 300, 600, 600])])
    expect(rect(changeThing(q, 't', { width: 1000 }))).toEqual([1000, 1000, 1000, 600])
    expect(rect(turnThing(changeThing(q, 't', { width: 1000 }), 't'))).toEqual([1200, 1000, 600, 1000])
  })
  it('voltear dos veces y girar cuatro vuelven al original, con los muebles dentro', () => {
    expect(settleThings(FURNISHED)).toBe(FURNISHED)
    expect(flipPlan(flipPlan(FURNISHED))).toEqual(FURNISHED)
    let q = FURNISHED
    for (let i = 0; i < 4; i++) {
      q = rotatePlan(q)
      expect(settleThings(q)).toBe(q)
    }
    expect(q).toEqual(FURNISHED)
    expect(settleThings(flipPlan(q))).toEqual(flipPlan(q))
    expect(at(rotateShape(FURNISHED, 'Entrada'), 'armario')).toEqual(['Entrada', 2250, 300])
    expect(one(rotateShape(FURNISHED, 'Entrada'), 'armario').rotation).toBe(0)
    expect(rotateShape(FURNISHED, 'Entrada').things.filter((t) => t.shapeId !== 'Entrada')).toEqual(FURNISHED.things.filter((t) => t.shapeId !== 'Entrada'))
  })
  it('la escala corrige lo estimado y dónde está; lo de costumbre y lo medido, no', () => {
    const q = adjustScale(plan([A], [thing('v', 'A', [1000, 1000, 500, 500], { sizeSource: 'estimated' }), thing('c', 'A', [2000, 1000, 500, 500]), thing('m', 'A', [3000, 1000, 500, 500], { sizeSource: 'measured' })]), { shapeId: 'A', axis: 'width', real: 4400 })
    expect(q.things.map((t) => [t.x, t.width])).toEqual([[1100, 550], [2200, 500], [3300, 500]])
  })
})

describe('poner algo nuevo', () => {
  it('va al centro, y si está ocupado a lo más cerca sin pisar', () => {
    const fresh = thing('n', null, [null, null, 800, 800])
    expect(freeSpot(plan([A], []), 'A', fresh)).toEqual({ shapeId: 'A', x: 2000, y: 1500 })
    let q = plan([A], [])
    for (let i = 0; i < 12; i++) q = { ...q, things: [...q.things, { ...fresh, id: `n${i}`, ...freeSpot(q, 'A', fresh) }] }
    const rects = q.things.map((t) => thingRect(q, t)!)
    for (const [i, a] of rects.entries()) for (const b of rects.slice(i + 1)) expect(Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > 1 && Math.min(a.y + a.depth, b.y + b.depth) - Math.max(a.y, b.y) > 1).toBe(false)
    expect(settleThings(q)).toBe(q)
  })
  it('llena la estancia, el centro; y sobre una alfombra se puede', () => {
    const full = plan([A], [thing('x', 'A', [2000, 1500, 4000, 3000])])
    expect(freeSpot(full, 'A', thing('n', null, [null, null, 800, 800]))).toEqual({ shapeId: 'A', x: 2000, y: 1500 })
    expect(freeSpot(plan([A], [thing('x', 'A', [2000, 1500, 2000, 2000], { type: 'rug' })]), 'A', thing('n', null, [null, null, 800, 800]))).toEqual({ shapeId: 'A', x: 2000, y: 1500 })
  })
  it('dos cosas sin medida no caen una encima de otra, y si no caben separadas, más juntas', () => {
    const mark = thing('n', null, [null, null, null, null])
    const fill = (width: number, depth: number, n: number) => {
      let q = plan([shape('S', 'f', [0, 0, width, depth])], [])
      for (let i = 0; i < n; i++) q = { ...q, things: [...q.things, { ...mark, id: `n${i}`, ...freeSpot(q, 'S', mark) }] }
      const far = q.things.flatMap((a, i) => q.things.slice(i + 1).map((b) => Math.max(Math.abs(a.x! - b.x!), Math.abs(a.y! - b.y!))))
      return Math.min(...far)
    }
    expect(fill(4000, 3000, 6)).toBeGreaterThanOrEqual(695)
    expect(fill(900, 900, 3)).toBeGreaterThanOrEqual(195)
  })
  it('en una L cae en el tramo grande, y en una estancia sin colocar también tiene sitio', () => {
    expect(freeSpot(plan(L, []), 'L2', thing('n', null, [null, null, 800, 800]))).toEqual({ shapeId: 'L1', x: 2000, y: 1000 })
    expect(freeSpot(plan([shape('S', 'f', [null, null, 1000, 2000])], []), 'S', thing('n', null, [null, null, null, null]))).toEqual({ shapeId: 'S', x: 500, y: 1000 })
  })
})

/* ─────────── Al azar ─────────── */

function dice(seed: number) {
  let s = seed
  const next = () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return { int: (a: number, b: number) => a + Math.floor(next() * (b - a + 1)), pick: <T>(list: readonly T[]) => list[Math.floor(next() * list.length)] }
}

describe('mover, girar y corregir en cualquier orden', () => {
  it.each([1, 41, 81])('ni pierde ni duplica nada, y nada queda fuera de su estancia sin aviso (desde la %i)', (first) => {
    for (let seed = first; seed < first + 40; seed++) {
      const { int, pick } = dice(seed)
      let p = FURNISHED
      const ids = p.things.map((t) => t.id)
      for (let step = 0; step < 25; step++) {
        const t = pick(p.things)
        const s = pick(p.shapes)
        const doing = int(0, 8)
        if (doing <= 2) p = dropThing(p, t.id, pick(p.floors).id, { x: int(-1000, 9000), y: int(-1000, 6000) }, pick([0, 100, 200]))
        else if (doing === 3) p = turnThing(p, t.id)
        else if (doing === 4) p = nudgeThing(p, t.id, ...(pick([[50, 0], [-50, 0], [0, 50], [0, -50]]) as [number, number]))
        else if (doing === 5) p = settleThings(resizeShape(p, s.id, pick(['width', 'depth'] as const), int(8, 45) * 100, pick(['start', 'end'] as const)))
        else if (doing === 6) p = settleThings(pick([flipPlan, rotatePlan, (q: Plan) => rotateShape(q, s.id)])(p))
        else if (doing === 7) p = settleThings(moveShape(p, s.id, int(-10, 10) * 50, 0))
        else p = changeThing(p, t.id, { width: int(1, 30) * 100, depth: int(1, 30) * 100 })

        const said = `semilla ${seed}, paso ${step}, ${doing}`
        expect(p.things.map((x) => x.id), said).toEqual(ids)
        const warned = new Set(issuesOf(p, name).map((i) => i.thingId))
        for (const x of p.things) {
          // La que estaba por colocar puede seguir así; las demás, nunca.
          if (x.shapeId === null && x.id === 'suelta') continue
          if (!isPut(x)) throw new Error(said)
          expect(Number.isInteger(x.x) && Number.isInteger(x.y), said).toBe(true)
          const own = p.shapes.find((y) => y.id === x.shapeId)!
          const c = centerOf(p, x)
          if (!c) continue
          // Su centro cae en su estancia, y si no cabe entera se avisa.
          const room = placedOn(p.shapes, own.floorId).filter((y) => roomKey(y) === roomKey(own))
          expect(room.some((y) => c.x >= y.x - 1 && c.x <= y.x + y.width + 1 && c.y >= y.y - 1 && c.y <= y.y + y.depth + 1), said).toBe(true)
          expect(warned.has(x.id) || warned.size > 30, said).toBe(!fits(p, x))
        }
        expect(settleThings(p), said).toBe(p)
      }
    }
  })
})
