import { describe, expect, it } from 'vitest'
import { flipPlan, placedOn } from './geometry'
import { unchecked } from './issues'
import { floor, opening, SAMPLE, shape } from './samples'
import type { Opening, PlacedShape, Side } from './types'
import { neighborsAt, offsetFromLeft, openingsAround, wallAt, wallsOf } from './walls'

const placed = (...s: ReturnType<typeof shape>[]) => s as PlacedShape[]
const side = (shapes: PlacedShape[], id: string, s: Side) => wallsOf(shapes).filter((w) => w.shapeId === id && w.side === s).map((w) => [w.from, w.to, w.neighborId, w.thickness])

describe('las paredes', () => {
  const a = shape('A', 'f', [0, 0, 4000, 3000])
  it('un lado compartido entero, y por el otro lado también', () => {
    const list = placed(a, shape('B', 'f', [4100, 0, 2000, 3000]))
    expect(side(list, 'A', 'right')).toEqual([[0, 3000, 'B', 100]])
    expect(side(list, 'B', 'left')).toEqual([[0, 3000, 'A', 100]])
  })
  it('compartido en parte: el resto da al exterior', () => {
    const list = placed(a, shape('B', 'f', [1000, 3150, 2000, 1000]))
    expect(side(list, 'A', 'bottom')).toEqual([[0, 1000, null, 300], [1000, 3000, 'B', 150], [3000, 4000, null, 300]])
    expect(side(list, 'B', 'top')).toEqual([[0, 2000, 'A', 150]])
  })
  it('exterior si no hay nadie, o si está demasiado lejos', () => {
    expect(side(placed(a), 'A', 'top')).toEqual([[0, 4000, null, 300]])
    expect(side(placed(a, shape('B', 'f', [4600, 0, 1000, 3000])), 'A', 'right')).toEqual([[0, 3000, null, 300]])
  })
  it('dos vecinas en un lado: el canto del muro que las separa no es exterior', () => {
    const list = placed(a, shape('B', 'f', [0, -1100, 1950, 1000]), shape('C', 'f', [2050, -1100, 1950, 1000]))
    expect(side(list, 'A', 'top')).toEqual([[0, 2050, 'B', 100], [2050, 4000, 'C', 100]])
    expect(neighborsAt(wallsOf(list), 'A', 'top')).toEqual(['B', 'C'])
  })
  it('unos milímetros de más o de menos no parten la pared', () => {
    expect(side(placed(a, shape('B', 'f', [4100, 12, 2000, 2975])), 'A', 'right')).toEqual([[0, 3000, 'B', 100]])
  })
  it('entre los tramos de una estancia en L no hay pared', () => {
    const open = wallsOf(placedOn(SAMPLE.shapes, 'f0')).filter((w) => w.open)
    expect(open.map((w) => [w.shapeId, w.side, w.from, w.to]).sort()).toEqual([['Comedor', 'bottom', 1900, 4200], ['Comedor2', 'top', 0, 2300]])
  })
  it('un hueco está en el trozo de su mitad, y fuera de la pared no está en ninguno', () => {
    const walls = wallsOf(placed(a, shape('B', 'f', [1000, 3100, 2000, 1000])))
    expect(wallAt(walls, opening('o', 'A', 'bottom', 1200))?.neighborId).toBe('B')
    expect(wallAt(walls, opening('o', 'A', 'bottom', 100))?.neighborId).toBeNull()
    expect(wallAt(walls, opening('o', 'A', 'bottom', 4200))).toBeNull()
  })
})

describe('puertas descentradas (para cazar el plano en espejo)', () => {
  const room = shape('A', 'f', [0, 0, 4000, 3000]) as PlacedShape
  /** En qué punto de la casa queda el centro de la puerta. */
  const point = (o: Pick<Opening, 'side' | 'offset' | 'width'>, s: PlacedShape) => {
    const along = o.offset + o.width / 2
    return { top: [s.x + along, s.y], bottom: [s.x + along, s.y + s.depth], left: [s.x, s.y + along], right: [s.x + s.width, s.y + along] }[o.side]
  }
  // Una puerta de 1 m a 20 cm de la esquina izquierda, vista desde dentro. Mirando a la pared de arriba, la izquierda
  // es la izquierda del dibujo; a la derecha, lo de arriba; a la de abajo, la derecha; a la izquierda, lo de abajo.
  const expected: Record<Side, number[]> = { top: [700, 0], right: [4000, 700], bottom: [3300, 3000], left: [0, 2300] }
  for (const s of ['top', 'right', 'bottom', 'left'] as const)
    it(`en la pared ${s}`, () => {
      const length = s === 'top' || s === 'bottom' ? 4000 : 3000
      const offset = offsetFromLeft(length, s, 200, 1000)
      expect(point({ side: s, offset, width: 1000 }, room)).toEqual(expected[s])
      // Y de vuelta, lo que se tecleó.
      expect(offsetFromLeft(length, s, offset, 1000)).toBe(200)
      // Volteada, la puerta queda en el punto simétrico.
      const flipped = flipPlan({ floors: [], shapes: [room], openings: [opening('o', 'A', s, offset, 1000)], things: [] })
      expect(point(flipped.openings[0], flipped.shapes[0] as PlacedShape)).toEqual([-expected[s][0] || 0, expected[s][1]])
    })
})

describe('Los huecos de una estancia', () => {
  const plan = { floors: [floor('f')], shapes: [shape('A', 'f', [0, 0, 3000, 2000]), shape('B', 'f', [3100, 0, 2000, 2000])], openings: [opening('puerta', 'A', 'right', 500), opening('ventana', 'B', 'right', 500, 900, { kind: 'window', source: 'measured' })], things: [] }
  const nameOf = (s: { id: string }) => s.id

  it('se ven desde las dos, apuntados una sola vez', () => {
    expect(openingsAround(plan, 'A').map((x) => [x.opening.id, x.otherId])).toEqual([['puerta', 'B']])
    expect(openingsAround(plan, 'B').map((x) => [x.opening.id, x.otherId])).toEqual([['puerta', 'A'], ['ventana', null]])
  })

  it('por comprobar: dos por tramo, una por hueco y la altura una vez', () => {
    expect(unchecked(plan, 'f', nameOf).map((u) => [u.text, u.value])).toEqual([
      ['A, ancho', '≈ 3,00'],
      ['A, fondo', '≈ 2,00'],
      ['A, puerta a B', '≈ 0,80'],
      ['B, ancho', '≈ 2,00'],
      ['B, fondo', '≈ 2,00'],
      ['Altura del suelo al techo', '¿2,50?'],
    ])
    const done = { ...plan, floors: [floor('f', 0, { heightSource: 'measured' })], openings: [], shapes: plan.shapes.map((s) => ({ ...s, widthSource: 'measured' as const, depthSource: 'measured' as const })) }
    expect(unchecked(done, 'f', nameOf)).toEqual([])
  })
})
