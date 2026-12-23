import { describe, expect, it } from 'vitest'
import { adjustScale, canAdjustScale, flipPlan, floorOffsets, innerArea, joinTo, moveShape, placeShape, resizeShape, rotatePlan, rotateShape, underOf, usualWall } from './geometry'
import { issuesOf, overlapOf } from './issues'
import { floor, opening, SAMPLE, shape } from './samples'
import { SIDES, type PlacedShape, type Plan, type Side } from './types'

const plan = (shapes: Plan['shapes'], openings: Plan['openings'] = [], floors = [floor('f0')]): Plan => ({ floors, shapes, openings })
const at = (p: Plan, id: string) => {
  const s = p.shapes.find((x) => x.id === id)!
  return [s.x, s.y, s.width, s.depth]
}
const name = (s: { label: string | null }) => s.label ?? 'Sin habitación'

describe('juntar', () => {
  const salon = { x: 1000, y: 2000, width: 4000, depth: 3000 }
  const size = { width: 2000, depth: 1000 }
  const cases: [Side, [number, number][]][] = [
    ['top', [[1000, 900], [2000, 900], [3000, 900]]],
    ['bottom', [[1000, 5100], [2000, 5100], [3000, 5100]]],
    ['left', [[-1100, 2000], [-1100, 3000], [-1100, 4000]]],
    ['right', [[5100, 2000], [5100, 3000], [5100, 4000]]],
  ]
  for (const [side, [start, center, end]] of cases)
    it(`por ${side}, en las tres alineaciones, deja un muro de 100 y no pisa`, () => {
      for (const [align, [x, y]] of [['start', start], ['center', center], ['end', end]] as const) {
        const p = joinTo(salon, side, align, size)
        expect(p).toEqual({ x, y })
        expect(overlapOf({ ...salon } as PlacedShape, { ...size, ...p } as PlacedShape)).toBe(0)
      }
    })
  it('con otro muro y corrida unos centímetros', () => {
    expect(joinTo(salon, 'right', 'start', size, { wall: 0, shift: 250 })).toEqual({ x: 5000, y: 2250 })
    expect(joinTo(salon, 'top', 'end', size, { wall: 200, shift: -50 })).toEqual({ x: 2950, y: 800 })
  })
})

describe('corregir una medida empuja lo que queda más allá', () => {
  // Una cruz: A en el centro, y una estancia a cada lado.
  const cross = () =>
    plan(
      [shape('A', 'f0', [0, 0, 3000, 3000]), shape('R', 'f0', [3100, 0, 1000, 3000]), shape('L', 'f0', [-1100, 0, 1000, 3000]), shape('T', 'f0', [0, -1100, 3000, 1000]), shape('B', 'f0', [0, 3100, 3000, 1000]), shape('otra', 'f1', [3100, 0, 10, 10]), shape('suelta', 'f0', [null, null, 10, 10])],
      [opening('arriba', 'A', 'top', 500), opening('lado', 'A', 'right', 500)],
    )
  it('hacia la derecha', () => {
    const p = resizeShape(cross(), 'A', 'width', 3120, 'end')
    expect([at(p, 'A'), at(p, 'R')]).toEqual([[0, 0, 3120, 3000], [3220, 0, 1000, 3000]])
    for (const id of ['L', 'T', 'B', 'otra', 'suelta']) expect(at(p, id), id).toEqual(at(cross(), id))
    expect(p.openings.map((o) => o.offset)).toEqual([500, 500])
  })
  it('hacia la izquierda: los huecos de arriba no se mueven de sitio', () => {
    const p = resizeShape(cross(), 'A', 'width', 3120, 'start')
    expect([at(p, 'A'), at(p, 'L'), at(p, 'R')]).toEqual([[-120, 0, 3120, 3000], [-1220, 0, 1000, 3000], [3100, 0, 1000, 3000]])
    expect(p.openings.map((o) => o.offset)).toEqual([620, 500])
  })
  it('hacia abajo y hacia arriba, también al encoger', () => {
    const down = resizeShape(cross(), 'A', 'depth', 2900, 'end')
    expect([at(down, 'A'), at(down, 'B'), at(down, 'T')]).toEqual([[0, 0, 3000, 2900], [0, 3000, 3000, 1000], [0, -1100, 3000, 1000]])
    const up = resizeShape(cross(), 'A', 'depth', 2900, 'start')
    expect([at(up, 'A'), at(up, 'T'), at(up, 'B')]).toEqual([[0, 100, 3000, 2900], [0, -1000, 3000, 1000], [0, 3100, 3000, 1000]])
    expect(up.openings.map((o) => o.offset)).toEqual([500, 400])
  })
  it('sin colocar, solo cambia la medida', () => {
    expect(at(resizeShape(cross(), 'suelta', 'width', 50, 'start'), 'suelta')).toEqual([null, null, 50, 10])
  })
  it('un tramo de una L empuja al otro y siguen pegados', () => {
    const l = plan([shape('L1', 'f0', [0, 0, 3000, 2000], { groupId: 'L' }), shape('L2', 'f0', [0, 2000, 1500, 1000], { groupId: 'L' })])
    expect(at(resizeShape(l, 'L1', 'depth', 2200, 'end'), 'L2')).toEqual([0, 2200, 1500, 1000])
  })
})

describe('voltear y girar', () => {
  const turns = (p: Plan, n: number): Plan => (n ? turns(rotatePlan(p), n - 1) : p)
  it('voltear dos veces, girar cuatro y las dos cosas juntas dos veces vuelven al original', () => {
    expect(flipPlan(flipPlan(SAMPLE))).toEqual(SAMPLE)
    expect(turns(SAMPLE, 4)).toEqual(SAMPLE)
    const both = (p: Plan) => rotatePlan(flipPlan(p))
    expect(both(both(SAMPLE))).toEqual(SAMPLE)
    expect(flipPlan(SAMPLE)).not.toEqual(SAMPLE)
    expect(turns(SAMPLE, 2)).not.toEqual(SAMPLE)
  })
  it('voltear lleva la puerta de la izquierda a la derecha, a la misma altura, y la de arriba al otro extremo', () => {
    const p = flipPlan(plan([shape('A', 'f0', [100, 0, 3000, 2000])], [opening('l', 'A', 'left', 300), opening('t', 'A', 'top', 300)]))
    expect(at(p, 'A')).toEqual([-3100, 0, 3000, 2000])
    expect(p.openings.map((o) => [o.side, o.offset])).toEqual([['right', 300], ['top', 1900]])
  })
  it('girar lleva cada pared a la siguiente, y las marcas con su medida', () => {
    const p = rotatePlan(plan([shape('A', 'f0', [0, 0, 3000, 2000], { widthSource: 'measured' })], SIDES.map((s) => opening(s, 'A', s, 300))))
    expect(at(p, 'A')).toEqual([-2000, 0, 2000, 3000])
    expect(p.shapes[0]).toMatchObject({ depthSource: 'measured', widthSource: 'estimated' })
    // Las de arriba y abajo miden 3 m; las otras, 2 m: 2000 - 300 - 800.
    expect(p.openings.map((o) => [o.side, o.offset])).toEqual([['right', 300], ['bottom', 900], ['left', 300], ['top', 900]])
  })
  it('girar una sola estancia no toca las demás ni su esquina', () => {
    const p = rotateShape(SAMPLE, 'Aseo')
    expect(at(p, 'Aseo')).toEqual([2100, 3100, 1500, 1700])
    expect(p.openings.find((o) => o.id === 'o3')).toMatchObject({ side: 'right', offset: 300 })
    expect(p.shapes.filter((s) => s.id !== 'Aseo')).toEqual(SAMPLE.shapes.filter((s) => s.id !== 'Aseo'))
  })
})

describe('una planta sobre otra', () => {
  const offset = (p: Plan, id: string) => floorOffsets(p).get(id)
  it('la escalera alinea las dos plantas; sin relación, desfase cero', () => {
    expect(offset(SAMPLE, 'f0')).toEqual({ x: 0, y: 0 })
    expect(offset(SAMPLE, 'f1')).toEqual({ x: -500, y: 2600 })
    expect(offset({ ...SAMPLE, shapes: SAMPLE.shapes.map((s) => ({ ...s, overShapeId: null })) }, 'f1')).toEqual({ x: 0, y: 0 })
  })
  it('se encadena en tres plantas', () => {
    const p = plan(
      [shape('a', 'f0', [1000, 0, 10, 10]), shape('b', 'f1', [0, 0, 10, 10], { overShapeId: 'a' }), shape('b2', 'f1', [500, 0, 10, 10]), shape('c', 'f2', [0, 70, 10, 10], { overShapeId: 'b2' })],
      [],
      [floor('f2', 2), floor('f0', 0), floor('f1', 1)],
    )
    expect(offset(p, 'f2')).toEqual({ x: 1500, y: -70 })
  })
  it('corregir abajo no descoloca arriba: lo de arriba no se toca y sigue sobre su escalera', () => {
    const p = resizeShape(SAMPLE, 'Entrada', 'depth', 3300, 'end')
    expect(at(p, 'Escalera')).toEqual([0, 3400, 2000, 2400])
    const above = (x: Plan) => x.shapes.filter((s) => s.floorId === 'f1')
    expect(above(p)).toEqual(above(SAMPLE))
    expect(offset(p, 'f1')).toEqual({ x: -500, y: 2900 })
  })
  it('si el tramo de abajo ya no está, vale la escalera de abajo mientras solo haya una', () => {
    const lost = { ...SAMPLE, shapes: SAMPLE.shapes.map((s) => (s.id === 'Escalera' ? { ...s, id: 'nueva' } : s)) }
    const up = lost.shapes.find((s) => s.id === 'Escalera1')!
    expect(underOf(lost, up)?.id).toBe('nueva')
    const two = { ...lost, shapes: [...lost.shapes, shape('otra', 'f0', [9000, 0, 10, 10], { kind: 'stairs' })] }
    expect(underOf(two, up)).toBeNull()
  })
})

describe('escala', () => {
  const loose = plan(
    [shape('A', 'f0', [0, 0, 4000, 3000]), shape('B', 'f0', [4100, 0, 2000, 3000], { widthSource: 'assumed', height: 2400, heightSource: 'estimated' })],
    [opening('p', 'A', 'right', 1000), opening('q', 'A', 'top', 1000, 800, { source: 'assumed' })],
  )
  it('reajusta lo estimado y las posiciones; no toca lo supuesto ni las alturas', () => {
    const p = adjustScale(loose, { shapeId: 'A', axis: 'width', real: 4400 })
    expect(p.shapes[0]).toMatchObject({ width: 4400, widthSource: 'measured', depth: 3300, depthSource: 'estimated' })
    expect(p.shapes[1]).toMatchObject({ x: 4510, width: 2000, depth: 3300, height: 2400 })
    expect(p.openings[0]).toMatchObject({ offset: 1100, width: 880, height: 2030 })
    expect(p.openings[1]).toEqual(loose.openings[1])
  })
  it('no se ofrece en cuanto hay un ancho o un fondo tomado con metro', () => {
    expect(canAdjustScale(loose)).toBe(true)
    expect(canAdjustScale(SAMPLE)).toBe(false)
    const once = adjustScale(loose, { shapeId: 'A', axis: 'width', real: 4400 })
    expect(canAdjustScale(once)).toBe(false)
    expect(adjustScale(once, { shapeId: 'A', axis: 'depth', real: 9000 })).toBe(once)
    expect(canAdjustScale({ ...loose, shapes: [] })).toBe(false)
  })
})

describe('superficie y avisos', () => {
  it('cuenta los dos tramos de una L y no la escalera ni lo de fuera', () => {
    expect(innerArea(SAMPLE.shapes.filter((s) => s.floorId === 'f0'))).toBe(2000 * 3000 + 4200 * 3000 + 2300 * 1600 + 1700 * 1500)
  })
  it('la casa de muestra no tiene avisos', () => expect(issuesOf(SAMPLE, name)).toEqual([]))
  it('dos que se pisan se dicen con nombre y centímetros; unos milímetros, no', () => {
    const near = (x: number) => issuesOf(plan([shape('Baño', 'f0', [0, 0, 2000, 2000]), shape('Pasillo', 'f0', [x, 500, 3000, 1000])]), name).map((i) => i.text)
    expect(near(1880)).toEqual(['Baño y Pasillo se pisan 12 cm'])
    expect(near(1985)).toEqual([])
    expect(near(2000)).toEqual([])
  })
  it('un hueco que no cabe', () => {
    const p = plan([shape('Baño', 'f0', [0, 0, 2000, 2000])], [opening('a', 'Baño', 'left', 1500), opening('b', 'Baño', 'top', -50, 800, { kind: 'gap' }), opening('c', 'Baño', 'top', 1200)])
    expect(issuesOf(p, name).map((i) => i.text)).toEqual(['La puerta de Baño se sale 30 cm de su pared', 'El paso de Baño se sale 5 cm de su pared'])
  })
  it('la misma puerta apuntada desde las dos estancias; dos puertas distintas en la misma pared, no', () => {
    const rooms = [shape('Baño', 'f0', [0, 0, 2000, 3000]), shape('Pasillo', 'f0', [2100, 500, 1000, 3000])]
    const doors = (b: number) => issuesOf(plan(rooms, [opening('a', 'Baño', 'right', 1000), opening('b', 'Pasillo', 'left', b)]), name).map((i) => i.text)
    expect(doors(500)).toEqual(['La puerta entre Baño y Pasillo está puesta dos veces'])
    expect(doors(1500)).toEqual([])
  })
  it('mover corre solo esa estancia', () => {
    expect(at(moveShape(SAMPLE, 'Aseo', 10, -100), 'Aseo')).toEqual([2110, 3000, 1700, 1500])
    expect(moveShape(SAMPLE, 'Vestidor', 10, 0).shapes.at(-1)).toEqual(SAMPLE.shapes.at(-1))
  })
})

describe('Colocar con toques', () => {
  const plan = { floors: [floor('f')], shapes: [shape('A', 'f', [0, 0, 4000, 3000]), shape('B', 'f', [null, null, 2000, 1000], { widthSource: 'measured' })], openings: [opening('o', 'B', 'top', 200)] }
  const at = (p: ReturnType<typeof placeShape>) => p.shapes[1]

  it('la pega a la vecina, con su muro y lo que se corra', () => {
    expect(at(placeShape(plan, 'B', { neighborId: 'A', side: 'right', align: 'end' }))).toMatchObject({ x: 4100, y: 2000, positionSource: 'estimated' })
    expect(at(placeShape(plan, 'B', { neighborId: 'A', side: 'bottom', align: 'start', wall: 0, shift: 300 }))).toMatchObject({ x: 300, y: 3000 })
  })

  it('girada, cambia ancho por fondo con sus marcas y se lleva sus huecos', () => {
    const p = placeShape(plan, 'B', { neighborId: 'A', side: 'right', align: 'start', turned: true })
    expect(at(p)).toMatchObject({ x: 4100, y: 0, width: 1000, depth: 2000, depthSource: 'measured', widthSource: 'estimated' })
    expect(p.openings[0]).toMatchObject({ side: 'right', offset: 200 })
  })

  it('sin vecina colocada no hace nada', () => {
    expect(placeShape(plan, 'A', { neighborId: 'B', side: 'right', align: 'start' })).toBe(plan)
    expect(placeShape(plan, 'A', { neighborId: 'A', side: 'right', align: 'start' })).toBe(plan)
  })

  it('entre dos tramos de la misma estancia no hay muro', () => {
    const [a, b] = plan.shapes
    expect(usualWall(a, b)).toBe(100)
    expect(usualWall(a, { ...b, groupId: a.groupId })).toBe(0)
  })
})
