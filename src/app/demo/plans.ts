import { adjustScale, flipPlan, rotatePlan } from '../../modules/home/plan/geometry'
import { floor, opening, SAMPLE, shape } from '../../modules/home/plan/samples'
import type { Plan } from '../../modules/home/plan/types'

const LONG: Plan = {
  floors: [floor('l', 0, { name: 'Planta baja con un nombre larguísimo' })],
  shapes: Array.from({ length: 24 }, (_, i) =>
    shape(`Estancia con un nombre que no cabe ${i + 1}`, 'l', [(i % 6) * 1700, Math.floor(i / 6) * 2100, 1600, 2000], { widthSource: i % 2 ? 'measured' : 'assumed' }),
  ),
  openings: [],
  things: [],
}
/** El tope del fichero: 200 tramos, en dos plantas, con puertas y ventanas. */
const LARGE: Plan = {
  floors: [floor('g0', 0, { name: 'Planta baja' }), floor('g1', 1, { name: 'Primera planta' })],
  shapes: Array.from({ length: 200 }, (_, i) => shape(`Sala ${i + 1}`, i < 100 ? 'g0' : 'g1', [(i % 10) * 2600, Math.floor((i % 100) / 10) * 3100, 2500, 3000])),
  openings: Array.from({ length: 200 }, (_, i) => [
    opening(`p${i}`, `Sala ${i + 1}`, 'right', 600),
    opening(`v${i}`, `Sala ${i + 1}`, 'top', 700, 1200, { kind: 'window', height: 1200, sill: 900 }),
  ]).flat(),
  things: [],
}
/** Un solape, una puerta que no cabe y una habitación que ya no existe. */
const BROKEN: Plan = {
  floors: [floor('b', 0, { name: 'Planta baja' })],
  shapes: [shape('Cocina', 'b', [0, 0, 3000, 3000]), shape('Baño', 'b', [2880, 0, 2000, 3000]), shape('x', 'b', [0, 3100, 4880, 1200], { locationId: 'ya-no-esta', label: null })],
  openings: [{ id: 'd', shapeId: 'Baño', side: 'bottom', kind: 'door', offset: 1500, width: 800, height: 2030, sill: 0, source: 'measured' }],
  things: [],
}
/** Una por estado: las usan la demo del plano y la de la maqueta. */
export const PLANS: Record<string, Plan> = {
  normal: SAMPLE,
  volteado: flipPlan(SAMPLE),
  girado: rotatePlan(SAMPLE),
  escala: adjustScale({ ...LONG, shapes: LONG.shapes.map((s) => ({ ...s, widthSource: 'estimated' })) }, { shapeId: LONG.shapes[0].id, axis: 'width', real: 2000 }),
  extremo: LONG,
  grande: LARGE,
  'por revisar': BROKEN,
  vacío: { floors: [], shapes: [], openings: [], things: [] },
}
