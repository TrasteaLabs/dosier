import type { Floor, Opening, Plan, PlanThing, Shape } from './types.ts'

/** Piezas inventadas para los tests y la demo de diseño. */
export const floor = (id: string, level = 0, patch: Partial<Floor> = {}): Floor => ({ id, name: id, level, height: 2500, heightSource: 'assumed', ...patch })

export const shape = (id: string, floorId: string, [x, y, width, depth]: [number | null, number | null, number, number], patch: Partial<Shape> = {}): Shape => ({
  id, floorId, groupId: id, locationId: null, label: id, kind: 'room', x, y, positionSource: 'estimated', width, depth, height: null,
  widthSource: 'estimated', depthSource: 'estimated', heightSource: null, overShapeId: null, overX: 0, overY: 0, ...patch,
})

export const opening = (id: string, shapeId: string, side: Opening['side'], offset: number, width = 800, patch: Partial<Opening> = {}): Opening => ({
  id, shapeId, side, kind: 'door', offset, width, height: 2030, sill: 0, source: 'estimated', ...patch,
})

export const thing = (id: string, shapeId: string | null, [x, y, width, depth]: [number | null, number | null, number | null, number | null], patch: Partial<PlanThing> = {}): PlanThing => ({
  id, shapeId, x, y, positionSource: 'estimated', itemId: null, type: 'other', label: null, width, depth, height: null, rotation: 0, sizeSource: 'assumed', ...patch,
})

/** Una casa inventada de dos plantas, con una estancia en L, escalera en las dos y algo por colocar. */
export const SAMPLE: Plan = {
  floors: [floor('f0', 0, { name: 'Planta baja' }), floor('f1', 1, { name: 'Primera planta', height: 2600, heightSource: 'measured' })],
  shapes: [
    shape('Entrada', 'f0', [0, 0, 2000, 3000], { widthSource: 'measured', depthSource: 'measured' }),
    shape('Comedor', 'f0', [2100, 0, 4200, 3000], { widthSource: 'measured' }),
    shape('Comedor2', 'f0', [4000, 3000, 2300, 1600], { groupId: 'Comedor', label: 'Comedor', depthSource: 'assumed' }),
    shape('Aseo', 'f0', [2100, 3100, 1700, 1500]),
    shape('Escalera', 'f0', [0, 3100, 2000, 2400], { kind: 'stairs' }),
    shape('Patio', 'f0', [6600, 0, 2500, 4600], { kind: 'outdoor' }),
    shape('Escalera1', 'f1', [500, 500, 2000, 2400], { kind: 'stairs', label: 'Escalera', overShapeId: 'Escalera' }),
    shape('Estudio', 'f1', [2600, 500, 3600, 2400], { widthSource: 'measured', depthSource: 'measured' }),
    shape('Vestidor', 'f1', [null, null, 1800, 1600], { depthSource: 'measured' }),
  ],
  openings: [
    opening('o1', 'Entrada', 'top', 600, 900, { source: 'measured' }),
    opening('o2', 'Entrada', 'right', 1200),
    opening('o3', 'Aseo', 'top', 300, 700, { source: 'assumed' }),
    opening('o4', 'Comedor', 'top', 1500, 1400, { kind: 'window', height: 1200, sill: 900 }),
    opening('o5', 'Escalera1', 'right', 800, 900, { kind: 'gap' }),
  ],
  things: [],
}

/** La misma, con muebles: pegados a la pared, girados, a caballo de la L y uno por colocar. */
export const FURNISHED: Plan = {
  ...SAMPLE,
  things: [
    thing('mesa', 'Comedor', [2000, 1500, 1400, 800], { type: 'table' }),
    thing('silla1', 'Comedor', [1700, 850, 450, 500], { type: 'chair', rotation: 180 }),
    thing('silla2', 'Comedor', [2300, 2150, 450, 500], { type: 'chair' }),
    thing('sofa', 'Comedor2', [1150, 1150, 2000, 900], { type: 'sofa', rotation: 180, sizeSource: 'measured' }),
    thing('alfombra', 'Comedor2', [1150, 100, 1600, 1200], { type: 'rug' }),
    thing('armario', 'Entrada', [300, 750, 1500, 600], { type: 'wardrobe', rotation: 270 }),
    thing('perchero', 'Entrada', [1800, 2800, null, null], { label: 'Perchero' }),
    thing('inodoro', 'Aseo', [300, 1160, 380, 680], { type: 'toilet', rotation: 180, sizeSource: 'estimated' }),
    thing('lavabo', 'Aseo', [1200, 225, 600, 450], { type: 'washbasin' }),
    thing('escritorio', 'Estudio', [700, 300, 1400, 600], { type: 'desk', sizeSource: 'measured' }),
    thing('cama', 'Estudio', [2600, 1400, 900, 2000], { type: 'single-bed', rotation: 180 }),
    thing('caja', 'Vestidor', [500, 500, 600, 600], { label: 'Baúl' }),
    thing('suelta', null, [null, null, 800, 300], { type: 'bookcase' }),
  ],
}
