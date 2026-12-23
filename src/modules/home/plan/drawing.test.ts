import { describe, expect, it } from 'vitest'
import { labelSpot, labelStyle, sceneOf, shapeAt, thingAt, thingsOf } from './drawing'
import { floor, FURNISHED, opening, shape, thing } from './samples'
import { drawThing } from './thingDrawing'
import { isKnownKind, kindOf, THING_KINDS } from './things'
import type { Plan, Side } from './types'
import { loadPlanPrefs, namer, ORPHAN, planSummary, roomSpoken, savePlanPrefs } from './view'

const A = shape('A', 'f', [0, 0, 3000, 2000])
const B = shape('B', 'f', [3100, 0, 2000, 2000])
const plan = (p: Partial<Plan>): Plan => ({ floors: [floor('f', 0)], shapes: [A, B], openings: [], things: [], ...p })

describe('El dibujo de una planta', () => {
  it('sin nada colocado no hay dibujo', () => {
    expect(sceneOf(plan({ shapes: [{ ...A, x: null, y: null }] }), 'f')).toBeNull()
  })

  it('cada hueco cae en su muro y en su sitio, sin espejos', () => {
    const at = (o: { side: Side; offset: number; width: number }) => sceneOf(plan({ openings: [opening('o', 'A', o.side, o.offset, o.width)] }), 'f')!.openings[0]
    // El muro con B mide 100 y el hueco se dibuja de 120: 10 a cada lado.
    expect(at({ side: 'right', offset: 300, width: 800 })).toMatchObject({ x: 2990, y: 300, width: 120, depth: 800 })
    expect(at({ side: 'left', offset: 300, width: 800 })).toMatchObject({ x: -300, y: 300, width: 300, depth: 800 })
    expect(at({ side: 'top', offset: 200, width: 800 })).toMatchObject({ x: 200, y: -300, width: 800, depth: 300 })
    expect(at({ side: 'bottom', offset: 200, width: 800 })).toMatchObject({ x: 200, y: 2000, width: 800, depth: 300 })
  })

  it('tocar da la estancia que hay debajo, y el muro ninguna', () => {
    const scene = sceneOf(plan({}), 'f')!
    expect(shapeAt(scene, 100, 100)).toBe('A')
    expect(shapeAt(scene, 3200, 100)).toBe('B')
    expect(shapeAt(scene, 3050, 100)).toBeNull()
  })

  it('la planta de abajo se corre para que la escalera coincida', () => {
    const low = shape('S0', 'f', [5000, 1000, 1000, 2000], { kind: 'stairs' })
    const high = shape('S1', 'g', [0, 0, 1000, 2000], { kind: 'stairs', overShapeId: 'S0' })
    const scene = sceneOf({ floors: [floor('f', 0), floor('g', 1)], shapes: [A, low, high], openings: [], things: [] }, 'g', { below: true })!
    expect(scene.ghost).toEqual([
      { x: -5000, y: -1000, width: 3000, depth: 2000 },
      { x: 0, y: 0, width: 1000, depth: 2000 },
    ])
  })

  it('una estancia en L lleva una sola etiqueta, en su tramo grande', () => {
    const small = shape('A2', 'f', [0, 2000, 1000, 1000], { groupId: A.groupId, locationId: A.locationId })
    expect(sceneOf(plan({ shapes: [small, A] }), 'f')!.labels.map((l) => l.id)).toEqual(['A'])
  })

  it('el nombre que no cabe pasa a ser un número', () => {
    const line = { name: 16, dims: 14 }
    expect(labelStyle({ width: 100, height: 40 }, { name: 60, dims: 90 }, line)).toBe('full')
    expect(labelStyle({ width: 80, height: 40 }, { name: 60, dims: 90 }, line)).toBe('name')
    expect(labelStyle({ width: 50, height: 40 }, { name: 60, dims: 90 }, line)).toBe('number')
    expect(labelStyle({ width: 100, height: 12 }, { name: 60, dims: 90 }, line)).toBe('number')
  })
})

describe('Los muebles en el dibujo', () => {
  const reach = { mark: 300, thing: 100 }
  it('van en su sitio y girados; lo que está por colocar o en una estancia sin sitio, no', () => {
    const at = thingsOf(FURNISHED, 'f0').find((t) => t.id === 'armario')
    expect(at).toMatchObject({ x: 300, y: 750, width: 1500, depth: 600, rotation: 270, box: { x: 0, y: 0, width: 600, depth: 1500 } })
    expect(thingsOf(FURNISHED, 'f1').map((t) => t.id).sort()).toEqual(['cama', 'escritorio'])
  })
  it('las alfombras, debajo; las marcas, encima; y lo pequeño sobre lo grande', () => {
    const ids = thingsOf(FURNISHED, 'f0').map((t) => t.id)
    expect([ids[0], ids.at(-1)]).toEqual(['alfombra', 'perchero'])
    expect(ids.indexOf('silla1')).toBeGreaterThan(ids.indexOf('mesa'))
  })
  it('tocar da lo más pequeño de lo que hay; cerca vale, y la alfombra solo si no hay otra cosa', () => {
    const list = thingsOf(plan({ things: [thing('mesa', 'A', [1500, 1000, 1400, 800]), thing('bandeja', 'A', [1500, 1000, 300, 300]), thing('tapiz', 'A', [1500, 1000, 2600, 1800], { type: 'rug' }), thing('marca', 'A', [2900, 100, null, null])] }), 'f')
    expect(thingAt(list, 1500, 1000, reach)).toBe('bandeja')
    expect(thingAt(list, 1000, 800, reach)).toBe('mesa')
    expect(thingAt(list, 750, 1000, reach)).toBe('mesa')
    expect(thingAt(list, 300, 200, reach)).toBe('tapiz')
    expect(thingAt(list, 2700, 200, reach)).toBe('marca')
    expect(thingAt(list, 50, 1950, reach)).toBeNull()
  })
  it('el nombre de la estancia se aparta del mueble, y si no puede lo dice', () => {
    const room = { x: 0, y: 0, width: 3000, depth: 3000 }
    const text = { width: 1000, depth: 400 }
    expect(labelSpot(room, text, [])).toEqual({ x: 1500, y: 1500, over: false })
    const moved = labelSpot(room, text, [{ x: 1000, y: 1000, width: 1000, depth: 1000 }])
    expect(moved.over).toBe(false)
    expect(Math.abs(moved.y - 1500)).toBeGreaterThanOrEqual(700)
    expect(labelSpot(room, text, [room]).over).toBe(true)
  })
  it('cada tipo tiene su dibujo, dentro de su marco, a cualquier medida', () => {
    for (const k of THING_KINDS)
      for (const [w, d] of [[k.width, k.depth], [k.width * 3, k.depth], [60, 60]]) {
        const marks = drawThing(k.id, w, d)
        expect(marks.length, k.id).toBeGreaterThan(k.id === 'other' ? 0 : 1)
        expect(marks.length, k.id).toBeLessThan(30)
        for (const m of marks) {
          const [x1, y1, x2, y2] = m.as === 'line' ? [m.x1, m.y1, m.x2, m.y2] : m.as === 'rect' ? [m.x, m.y, m.x + m.width, m.y + m.height] : [m.cx - m.rx, m.cy - m.ry, m.cx + m.rx, m.cy + m.ry]
          for (const [n, top] of [[x1, w], [x2, w], [y1, d], [y2, d]]) expect(n >= -0.5 && n <= top + 0.5, `${k.id} ${JSON.stringify(m)}`).toBe(true)
        }
      }
  })
  it('un tipo desconocido es una caja', () => {
    expect([kindOf('nave-espacial').id, isKnownKind('nave-espacial'), isKnownKind('sofa')]).toEqual(['other', false, true])
    expect(new Set(THING_KINDS.map((k) => k.id)).size).toBe(THING_KINDS.length)
  })
})

describe('Cómo se cuenta', () => {
  it('la habitación que se quitó se dice, y lo que solo está en el plano lleva su nombre', () => {
    const nameOf = namer([])
    expect(nameOf({ locationId: 'x', label: null, kind: 'room' })).toBe(ORPHAN)
    expect(nameOf({ locationId: null, label: 'Pasillo', kind: 'room' })).toBe('Pasillo')
    expect(nameOf({ locationId: null, label: null, kind: 'stairs' })).toBe('Escalera')
  })

  it('al lector de pantalla se le dice de dónde sale cada medida', () => {
    expect(roomSpoken([{ ...A, widthSource: 'measured', depthSource: 'estimated' }])).toBe('ancho 3,00 metros, con metro; fondo 2,00 metros, estimado. 6,0 metros cuadrados')
  })

  it('el resumen de Casa, y nada si el plano está vacío', () => {
    expect(planSummary(plan({ floors: [floor('f', 0, { name: 'Planta baja' })] }))).toBe('Planta baja · 10,0 m²')
    expect(planSummary(plan({ shapes: [] }))).toBeNull()
  })

  it('la planta que se miraba se recuerda, y lo que no se entiende no rompe nada', () => {
    let kept = ''
    savePlanPrefs({ level: -1, below: true, whole: true, things: false }, { setItem: (_, v) => void (kept = v) })
    expect(loadPlanPrefs({ getItem: () => kept })).toEqual({ level: -1, below: true, whole: true, things: false })
    expect(loadPlanPrefs({ getItem: () => '{"level":"x"}' })).toEqual({ level: 0, below: false, whole: false, things: true })
    // Lo guardado por la 0.10.0, que no conocía «Toda la casa».
    expect(loadPlanPrefs({ getItem: () => '{"level":1,"below":true}' })).toEqual({ level: 1, below: true, whole: false, things: true })
    expect(loadPlanPrefs({ getItem: () => 'roto' })).toEqual({ level: 0, below: false, whole: false, things: true })
  })
})
