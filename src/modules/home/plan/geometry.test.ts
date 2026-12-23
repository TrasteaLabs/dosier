import { describe, expect, it } from 'vitest'
import { adjustScale, canAdjustScale, flipPlan, floorOffsets, innerArea, joinTo, moveShape, placeShape, resizeShape, rotatePlan, rotateShape, underOf, usualWall } from './geometry'
import { clashesOf, issuesOf, overlapOf } from './issues'
import { floor, opening, SAMPLE, shape } from './samples'
import { SIDES, type PlacedShape, type Plan, type Side } from './types'

const plan = (shapes: Plan['shapes'], openings: Plan['openings'] = [], floors = [floor('f0')]): Plan => ({ floors, shapes, openings, things: [] })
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

  // Dos filas alineadas: A y B a un lado del muro, C y D al otro, y E más allá de las dos.
  const rows = () =>
    plan([
      shape('A', 'f0', [0, 0, 4600, 3800]), shape('B', 'f0', [0, 3900, 4600, 2200]),
      shape('C', 'f0', [4700, 0, 2100, 3800]), shape('D', 'f0', [4700, 3900, 2100, 2200]), shape('E', 'f0', [6900, 0, 1000, 6100]),
    ])
  const xs = (p: Plan) => p.shapes.map((s) => s.x)
  for (const size of [4800, 4400])
    it(`corregir a ${size} dos estancias alineadas empuja una sola vez, en cualquier orden`, () => {
      for (const order of [['A', 'B'], ['B', 'A']]) {
        const p = order.reduce((q, id) => resizeShape(q, id, 'width', size, 'end'), rows())
        const d = size - 4600
        expect(xs(p)).toEqual([0, 0, 4700 + d, 4700 + d, 6900 + d])
        expect(issuesOf(p, name)).toEqual([])
      }
    })
  it('lo mismo hacia la izquierda y hacia abajo', () => {
    const mirror = (p: Plan) => flipPlan(p)
    const left = ['A', 'B'].reduce((q, id) => resizeShape(q, id, 'width', 4800, 'start'), mirror(rows()))
    expect(mirror(left)).toEqual(['A', 'B'].reduce((q, id) => resizeShape(q, id, 'width', 4800, 'end'), rows()))
    const turned = ['A', 'B'].reduce((q, id) => resizeShape(q, id, 'depth', 4800, 'end'), rotatePlan(rows()))
    expect(turned).toEqual(rotatePlan(['A', 'B'].reduce((q, id) => resizeShape(q, id, 'width', 4800, 'end'), rows())))
  })
  it('a medias, ninguna pisa a otra ni se come un muro', () => {
    for (const size of [4800, 4400]) {
      const p = resizeShape(rows(), 'A', 'width', size, 'end')
      expect(issuesOf(p, name)).toEqual([])
      const s = Object.fromEntries(p.shapes.map((x) => [x.id, x as PlacedShape]))
      for (const [a, b] of [['A', 'C'], ['B', 'D'], ['C', 'E'], ['D', 'E']]) expect(s[b].x - s[a].x - s[a].width, `${size} ${a}-${b}`).toBeGreaterThanOrEqual(100)
    }
  })
  it('los dos tramos de una L contra la misma vecina, y la L empujada, que se corre entera', () => {
    const l = plan([
      shape('L1', 'f0', [0, 0, 3000, 2000], { groupId: 'L' }), shape('L2', 'f0', [0, 2000, 3000, 1000], { groupId: 'L' }), shape('V', 'f0', [3100, 0, 1000, 3000]),
      shape('M1', 'f0', [4200, 0, 2000, 3000], { groupId: 'M' }), shape('M2', 'f0', [4200, 3000, 1000, 2000], { groupId: 'M' }),
    ])
    const p = ['L1', 'L2'].reduce((q, id) => resizeShape(q, id, 'width', 3150, 'end'), l)
    expect(xs(p)).toEqual([0, 0, 3250, 4350, 4350])
  })
  it('una L con un tramo al lado del otro, en cualquier orden', () => {
    const side = plan([shape('S', 'f0', [0, 0, 3900, 3000]), shape('K', 'f0', [0, 3100, 2000, 1400]), shape('P', 'f0', [2100, 3100, 1900, 1400], { groupId: 'L' }), shape('Q', 'f0', [4000, 0, 2000, 4500], { groupId: 'L' })])
    const under = plan([shape('A', 'f0', [0, 0, 3000, 2000]), shape('M1', 'f0', [3100, 0, 1000, 3500], { groupId: 'M' }), shape('M2', 'f0', [0, 2100, 3100, 1400], { groupId: 'M' })])
    const run = (p: Plan, steps: [string, number][]) => [steps, [...steps].reverse()].map((list) => xs(list.reduce((q, [id, w]) => resizeShape(q, id, 'width', w, 'end'), p)))
    expect(run(side, [['S', 4200], ['K', 2300]])).toEqual([[0, 0, 2400, 4300], [0, 0, 2400, 4300]])
    expect(run(under, [['A', 3200], ['M2', 3300]])).toEqual([[0, 3300, 0], [0, 3300, 0]])
  })
  it('un tabique de 7 cm sigue siendo de 7', () => {
    const thin = plan([shape('A', 'f0', [0, 0, 3000, 2000]), shape('B', 'f0', [0, 2070, 3000, 2000]), shape('C', 'f0', [3070, 0, 1000, 4070])])
    expect(xs(['A', 'B'].reduce((q, id) => resizeShape(q, id, 'width', 3200, 'end'), thin))).toEqual([0, 0, 3270])
  })
  it('un muro grueso se conserva', () => {
    const p = resizeShape(plan([shape('A', 'f0', [0, 0, 3000, 3000]), shape('R', 'f0', [3400, 0, 1000, 3000])]), 'A', 'width', 3050, 'end')
    expect(xs(p)).toEqual([0, 3450])
  })
  it('una distancia tomada con metro no cambia: se conserva desde la esquina que se midió', () => {
    const doors = SIDES.map((s) => opening(s, 'A', s, 500, 800, { source: 'measured' }))
    const one = plan([shape('A', 'f0', [0, 0, 3000, 3000])], doors)
    const said = (p: Plan) => p.openings.map((o) => (o.side === 'top' || o.side === 'right' ? o.offset : p.shapes[0][o.side === 'bottom' ? 'width' : 'depth'] - o.offset - o.width))
    for (const axis of ['width', 'depth'] as const) for (const grow of ['start', 'end'] as const) expect(said(resizeShape(one, 'A', axis, 3200, grow)), `${axis} ${grow}`).toEqual(said(one))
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
  it('corregir una escalera por el lado que las alinea no mueve lo demás, ni abajo ni arriba', () => {
    // Dónde cae cada cosa de arriba en la casa.
    const seen = (p: Plan) => p.shapes.filter((s) => s.floorId === 'f1' && s.x !== null).map((s) => [s.id, s.x! + offset(p, 'f1')!.x, s.y! + offset(p, 'f1')!.y])
    for (const axis of ['width', 'depth'] as const) {
      const low = resizeShape(SAMPLE, 'Escalera', axis, 2600, 'start')
      expect(seen(low), axis).toEqual(seen(SAMPLE))
      const high = resizeShape(low, 'Escalera1', axis, 2600, 'start')
      expect(seen(high).filter(([id]) => id === 'Estudio')).toEqual(seen(SAMPLE).filter(([id]) => id === 'Estudio'))
      // Corregidas las dos igual, vuelven a ir una encima de la otra.
      expect(high.shapes.find((s) => s.id === 'Escalera1')).toMatchObject({ overX: 0, overY: 0 })
      // Y voltear o girar no cambia cómo caen: dos y cuatro veces, como estaba.
      expect(flipPlan(flipPlan(low))).toEqual(low)
      expect([1, 2, 3, 4].reduce((p) => rotatePlan(p), low)).toEqual(low)
      const mid = (p: Plan) => p.shapes.filter((s) => s.x !== null).map((s) => { const o = offset(p, s.floorId)!; return [s.x! + o.x + s.width / 2, s.y! + o.y + s.depth / 2] })
      const [a, b] = [mid(low), mid(flipPlan(low))]
      expect(b.map(([x]) => Math.round(b[0][0] - x) || 0)).toEqual(a.map(([x]) => Math.round(x - a[0][0]) || 0))
    }
  })
  it('sin el tramo de abajo, lo que no es escalera no se apoya en nada', () => {
    const p = { ...SAMPLE, shapes: SAMPLE.shapes.map((s) => (s.id === 'Estudio' ? { ...s, overShapeId: 'ya no está' } : s)) }
    expect(underOf(p, p.shapes.find((s) => s.id === 'Estudio')!)).toBeNull()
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
  it('no deja nada más pequeño de lo que admite el fichero', () => {
    const p = adjustScale(plan([shape('A', 'f0', [0, 0, 4000, 3000]), shape('B', 'f0', [4100, 0, 120, 3000])], [opening('p', 'A', 'right', 0, 110)]), { shapeId: 'A', axis: 'width', real: 2000 })
    expect([p.shapes[1].width, p.openings[0].width]).toEqual([100, 100])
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
    const p = plan([shape('Baño', 'f0', [0, 0, 2000, 2000]), shape('Pasillo', 'f0', [1880, 500, 3000, 1000]), shape('Lejos', 'f0', [9000, 0, 100, 100])])
    expect(['Pasillo', 'Lejos'].map((id) => clashesOf(p, id, name).map((i) => i.text))).toEqual([['Baño y Pasillo se pisan 12 cm'], []])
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
  const plan = { floors: [floor('f')], shapes: [shape('A', 'f', [0, 0, 4000, 3000]), shape('B', 'f', [null, null, 2000, 1000], { widthSource: 'measured' })], openings: [opening('o', 'B', 'top', 200)], things: [] }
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
