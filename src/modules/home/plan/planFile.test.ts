import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { issuesOf, MAX_ISSUES } from './issues'
import { applyMatch, matchRooms, NEW_ROOM, ONLY_PLAN } from './match'
import { countSources, FILE_LIMITS, readPlanFile, withoutMeasured, writePlanFile } from './planFile'
import { FURNISHED, SAMPLE, thing } from './samples'
import { THING_KINDS } from './things'
import type { Plan } from './types'
import { namer } from './view'

const nameOf = namer([])
const m = (mm: unknown, source: unknown = 'measured') => ({ mm, source })
const piece = (p: object = {}) => ({ shape: 'rect', position: { x: 0, y: 0, source: 'estimated' }, width: m(3000), depth: m(2000), ...p })
const room = (r: object = {}) => ({ key: 'salon', name: 'Salón', pieces: [piece()], ...r })
const file = (rooms: unknown[] = [room()], extra: object = {}) => ({ format: 'dosier-plan', version: 1, floors: [{ level: 0, name: 'Baja', rooms }], ...extra })
const read = (o: unknown) => readPlanFile(typeof o === 'string' ? o : JSON.stringify(o))
const good = (o: unknown) => {
  const r = read(o)
  if (!r.ok) throw new Error(r.errors.join('\n'))
  return r
}
const errors = (o: unknown) => {
  const r = read(o)
  return r.ok ? [] : r.errors
}

/** El plano sin sus identificadores, para comparar lo que cuenta. */
const bare = (plan: Plan) => writePlanFile(plan, nameOf)

describe('El fichero del plano', () => {
  it('lo que se exporta vuelve igual, con la L, la escalera y lo que está por colocar', () => {
    const text = writePlanFile(SAMPLE, nameOf)
    const { plan, rooms, notes } = good(text)
    expect(bare(plan)).toBe(text)
    expect(notes).toEqual([])
    expect(rooms.map((r) => r.name)).toEqual(['Entrada', 'Comedor', 'Aseo', 'Escalera', 'Patio', 'Escalera', 'Estudio', 'Vestidor'])
    const [low, high] = plan.shapes.filter((s) => s.kind === 'stairs')
    expect(high.overShapeId).toBe(low.id)
    expect(plan.shapes.find((s) => s.label === 'Vestidor')).toMatchObject({ x: null, y: null })
  })

  it('nombres larguísimos o iguales, y una escalera corregida: lo que sale se puede volver a traer', () => {
    const long = 'Habitación de nombre interminable '.repeat(3)
    const plan: Plan = {
      ...SAMPLE,
      shapes: SAMPLE.shapes.map((s) => (s.id === 'Escalera1' ? { ...s, overX: 200, overY: -30 } : s.kind === 'room' ? { ...s, label: long } : s)),
    }
    const back = good(bare(plan)).plan
    expect(back.shapes.map((s) => [s.x, s.width, s.overX, s.overY])).toEqual(plan.shapes.map((s) => [s.x, s.width, s.overX, s.overY]))
    expect(bare(back)).toBe(bare(plan))
  })
  it('un fichero lleno de tramos encimados da unos pocos avisos, no miles', () => {
    const rooms = Array.from({ length: 10 }, (_, i) => room({ key: `r${i}`, pieces: Array.from({ length: 20 }, () => piece()) }))
    expect(issuesOf(good(file(rooms)).plan, nameOf).length).toBe(MAX_ISSUES + 1)
  })
  it('los muebles y las cosas vuelven iguales, en su sitio, con su giro y de dónde salen sus medidas', () => {
    const things = [...FURNISHED.things, thing('radio', 'Comedor', [900, 2800, null, null], { itemId: 'i1', label: 'Radio' }), thing('tele', 'Estudio', [1800, 2300, 1000, 100], { type: 'tv', height: 600, itemId: 'i2', positionSource: 'measured' })]
    const text = writePlanFile({ ...FURNISHED, things }, nameOf)
    const { plan, notes } = good(text)
    expect(notes).toEqual([])
    expect(bare(plan)).toBe(text)
    // Lo que está por colocar no sale.
    expect(plan.things).toHaveLength(things.length - 1)
    const label = (id: string | null) => plan.shapes.find((s) => s.id === id)?.label
    expect(plan.things.map((t) => [label(t.shapeId), t.x, t.y, t.width, t.rotation, t.sizeSource])).toContainEqual(['Entrada', 300, 750, 1500, 270, 'assumed'])
    expect(plan.things.find((t) => t.itemId === 'i1')).toMatchObject({ label: 'Radio', width: null, depth: null })
    expect(plan.things.find((t) => t.itemId === 'i2')).toMatchObject({ type: 'tv', height: 600, positionSource: 'measured' })
    expect(new Set(plan.things.map((t) => t.id)).size).toBe(plan.things.length)
  })
  it('un plano sin muebles se escribe como antes', () => {
    expect(writePlanFile(SAMPLE, nameOf)).not.toContain('things')
  })
  it('un tipo que no se conoce es una caja; una cosa repetida, un mueble más; lo que se sale, se mete dentro. Y se dice', () => {
    const t = (o: object) => ({ type: 'sofa', position: { x: 1500, y: 450 }, width: 2000, depth: 900, source: 'estimated', ...o })
    const { plan, notes } = good(file([room({ pieces: [piece({ things: [t({ type: 'piano', name: 'Piano', itemId: 'a' }), t({ itemId: 'a', position: { x: 1500, y: 300 } })] })] })]))
    expect(plan.things).toMatchObject([{ type: 'other', label: 'Piano', itemId: 'a', positionSource: 'estimated' }, { type: 'sofa', itemId: null, y: 450 }])
    expect(notes).toEqual([expect.stringContaining('«piano» no es ninguno de los tipos'), expect.stringContaining('things[1]: se sale 15 cm de su estancia')])
  })
  it('los identificadores son propios: ninguno sale del fichero', () => {
    const { plan, rooms } = good(file([room({ locationId: 'x' })]))
    expect(plan.shapes[0].id).not.toBe('salon')
    expect(plan.shapes[0].locationId).toBeNull()
    expect(rooms[0].locationId).toBe('x')
  })

  it('una escalera con la misma key en dos plantas va una encima de otra, vengan en el orden que vengan', () => {
    const stairs = room({ key: 'esc', name: undefined, kind: 'stairs' })
    const { plan } = good({ ...file(), floors: [{ level: 1, name: 'Alta', rooms: [stairs] }, { level: 0, name: 'Baja', rooms: [stairs] }] })
    expect(plan.floors.map((f) => f.level)).toEqual([0, 1])
    const of = (level: number) => plan.shapes.find((s) => s.floorId === plan.floors[level].id)!
    expect(of(1).overShapeId).toBe(of(0).id)
    expect(of(0)).toMatchObject({ overShapeId: null, label: 'Escalera' })
  })

  it('lo que falta y tiene un valor de costumbre lo lleva, y dice que es supuesto', () => {
    const { plan } = good(file([room({ pieces: [piece({ openings: [{ side: 'top', kind: 'window', offset: 100, width: 900, source: 'estimated' }] })] })]))
    expect(plan.floors[0]).toMatchObject({ height: 2500, heightSource: 'assumed' })
    expect(plan.openings[0]).toMatchObject({ height: 1200, sill: 900 })
  })

  it('pegado de un chat, con su envoltorio', () => {
    expect(good(`Aquí lo tienes:\n\`\`\`json\n${JSON.stringify(file())}\n\`\`\`\n`).plan.shapes).toHaveLength(1)
  })

  it('un campo que no se conoce se dice, pero no estorba', () => {
    expect(good(file([room({ color: 'azul' })])).notes).toEqual(['floors[0].rooms[0]: el campo «color» no se usa'])
  })

  it('un hueco que se sale o una estancia que pisa a otra no son errores: los avisa el plano', () => {
    expect(errors(file([room({ pieces: [piece({ openings: [{ side: 'top', kind: 'door', offset: -200, width: 9000, source: 'measured' }] })] }), room({ key: 'b' })]))).toEqual([])
  })
})

describe('Un fichero que no vale dice qué le pasa y dónde', () => {
  const opening = (o: object) => file([room({ pieces: [piece({ openings: [{ side: 'top', kind: 'door', offset: 0, width: 800, source: 'measured', ...o }] })] })])
  const put = (o: object) => file([room({ pieces: [piece({ things: [{ type: 'sofa', position: { x: 1500, y: 450 }, width: 2000, depth: 900, source: 'estimated', ...o }] })] })])
  const one = (p: object) => file([room({ pieces: [piece(p)] })])
  const at = 'floors[0].rooms[0] (Salón)'
  it.each<[string, unknown, string]>([
    ['vacío', '', 'Aquí no hay ningún plano'],
    ['otra cosa', 'hola', 'Aquí no hay ningún plano'],
    ['cortado', '{"format":"dosier-plan"', 'Aquí no hay ningún plano'],
    ['mal escrito', '{"format": dosier}', 'a medias o mal escrito'],
    ['otro formato', { format: 'personalos-backup' }, 'No es un plano de Dosier'],
    ['una lista', '[{}]', 'No es un plano de Dosier'],
    ['versión nueva', file([], { version: 2 }), 'versión más nueva de Dosier'],
    ['sin versión', { ...file(), version: undefined }, '"version" tiene que ser 1'],
    ['sin plantas', file([], { floors: [] }), 'no trae ninguna planta'],
    ['plantas que no son lista', file([], { floors: {} }), 'floors: tiene que ser una lista'],
    ['nivel repetido', file([], { floors: [{ level: 0, name: 'a' }, { level: 0, name: 'b' }] }), 'floors[1].level: ya hay otra planta con el nivel 0'],
    ['sin nombre de planta', file([], { floors: [{ level: 0 }] }), 'floors[0].name: falta'],
    ['estancia sin nombre', file([room({ name: undefined })]), 'floors[0].rooms[0].name: falta'],
    ['nombre larguísimo', file([room({ name: 'a'.repeat(61) })]), 'pasa de 60 letras'],
    ['sin key', file([room({ key: undefined })]), `${at}.key: falta`],
    ['key repetida', file([room(), room()]), 'floors[0].rooms[1] (Salón).key: «salon» ya está en esta planta'],
    ['sin tramos', file([room({ pieces: [] })]), `${at}.pieces: no trae ningún tramo`],
    ['tipo raro', file([room({ kind: 'piscina' })]), 'es «piscina» y vale room, stairs, outdoor'],
    ['no rectangular', one({ shape: 'polygon' }), `${at}.pieces[0].shape: tiene que ser "rect"`],
    ['en metros', one({ width: m(3.4) }), `${at}.pieces[0].width.mm: es 3.4 y tiene que estar entre 100 y 100000 milímetros`],
    ['un número suelto', one({ width: 3000 }), `${at}.pieces[0].width: tiene que ser un objeto y es 3000`],
    ['un texto', one({ width: m('3000') }), 'tiene que ser un número y es «3000»'],
    ['sin marca', one({ depth: { mm: 3000 } }), `${at}.pieces[0].depth.source: falta. Vale measured, estimated, assumed`],
    ['marca rara', one({ depth: m(3000, 'medido') }), 'es «medido» y vale measured, estimated, assumed'],
    ['media posición', one({ position: { x: 0 } }), `${at}.pieces[0].position.y: falta`],
    ['encima de nada', one({ over: { key: 'esc' } }), 'no hay ningún tramo 0 de «esc» en la planta de abajo'],
    ['lado raro', opening({ side: 'norte' }), 'es «norte» y vale top, right, bottom, left'],
    ['muebles que no son lista', one({ things: {} }), `${at}.pieces[0].things: tiene que ser una lista`],
    ['mueble sin tipo', put({ type: undefined }), `${at}.pieces[0].things[0].type: falta`],
    ['mueble sin sitio', put({ position: undefined }), 'things[0].position: falta'],
    ['mueble con media posición', put({ position: { x: 3 } }), 'things[0].position.y: falta'],
    ['mueble con ancho y sin fondo', put({ depth: undefined }), 'things[0].depth: falta'],
    ['mueble en metros', put({ width: 2.1 }), 'things[0].width: es 2.1 y tiene que estar entre 50 y 20000 milímetros'],
    ['mueble con el alto de otra cosa', put({ height: 90000 }), 'things[0].height: es 90000'],
    ['mueble torcido', put({ rotation: 45 }), 'things[0].rotation: es 45 y vale 0, 90, 180, 270'],
    ['mueble sin marca', put({ source: undefined }), 'things[0].source: falta. Vale measured, estimated, assumed'],
    ['mueble con nombre larguísimo', put({ name: 'a'.repeat(61) }), 'things[0].name: pasa de 60 letras'],
    ['demasiados muebles', one({ things: Array.from({ length: 201 }, () => 1) }), 'trae 201 y el tope es 200'],
    ['hueco sin ancho', opening({ width: undefined }), `${at}.pieces[0].openings[0].width: falta`],
  ])('%s', (_, o, text) => {
    expect(errors(o).join('\n')).toContain(text)
  })

  it('enorme, larguísimo o muy anidado, ni se recorre', () => {
    expect(errors(' '.repeat(FILE_LIMITS.bytes + 1))).toEqual([expect.stringContaining('pasa de 1 MB')])
    expect(errors(file(Array.from({ length: 101 }, (_, i) => room({ key: `r${i}` })))).join()).toContain('trae 101 y el tope es 100')
    const many = { ...file(), floors: Array.from({ length: 20 }, (_, l) => ({ level: l, name: `P${l}`, rooms: Array.from({ length: 100 }, (_, i) => room({ key: `r${i}` })) })) }
    expect(errors(many)).toEqual(['Trae más de 200 tramos.'])
    expect(errors(`{"format":"dosier-plan","version":1,"floors":${'['.repeat(200_000)}${']'.repeat(200_000)}}`).length).toBeGreaterThan(0)
    // Con mil fallos, solo se cuentan los primeros.
    expect(errors(file(Array.from({ length: 90 }, () => 7))).length).toBe(FILE_LIMITS.messages + 1)
  })

  it('con __proto__ y constructor no se cuela nada', () => {
    const text = JSON.stringify(file()).replace('"key":"salon"', '"__proto__":{"key":"colado","kind":"stairs"},"constructor":{"name":"x"},"key":"__proto__"')
    const r = good(text)
    expect(r.rooms[0]).toMatchObject({ kind: 'room', name: 'Salón' })
    expect(r.notes).toHaveLength(2)
    expect(({} as Record<string, unknown>).key).toBeUndefined()
    // Heredado no es traído: sin `key` propia, falta.
    expect(errors(JSON.stringify(file()).replace('"key":"salon"', '"__proto__":{"key":"colado"}')).join()).toContain('key: falta')
    expect(errors(file([room({ pieces: [piece({ over: { key: 'constructor' } })] })])).join()).toContain('no hay ningún tramo')
  })
})

describe('Casar con las habitaciones de casa', () => {
  const rooms = (...names: string[]) => good(file(names.map((name, i) => room({ key: `k${i}`, name })))).rooms
  const loc = (id: string, name: string) => ({ id, name })
  const values = (r: ReturnType<typeof rooms>, l: ReturnType<typeof loc>[]) => [...matchRooms(r, l).values()]

  it('por el nombre, sin mirar tildes ni mayúsculas; lo que no casa no crea nada', () => {
    expect(values(rooms('salon', 'Pasillo'), [loc('1', 'Salón')])).toEqual(['1', ONLY_PLAN])
  })

  it('si hay dos que se llaman igual, en casa o en el fichero, se pregunta', () => {
    expect(values(rooms('Baño'), [loc('1', 'Baño'), loc('2', 'Baño')])).toEqual([null])
    expect(values(rooms('Baño', 'baño'), [loc('1', 'Baño')])).toEqual([null, null])
  })

  it('el id manda sobre el nombre, si la habitación sigue existiendo', () => {
    const [a, b] = rooms('Baño', 'Baño')
    a.locationId = '2'
    expect(values([a, b], [loc('1', 'Baño'), loc('2', 'Aseo')])).toEqual(['2', '1'])
    a.locationId = 'ya no está'
    expect(values([a], [loc('1', 'Baño')])).toEqual(['1'])
  })

  it('al aplicarlo, la habitación da el nombre; lo nuevo sale aparte', () => {
    const { plan, rooms } = good(file([room(), room({ key: 'b', name: 'Trastero' }), room({ key: 'c', name: 'Pasillo' })]))
    const [a, b, c] = rooms.map((r) => r.groupId)
    const done = applyMatch(plan, rooms, new Map([[a, '1'], [b, NEW_ROOM], [c, null]]))
    expect(done.plan.shapes.map((s) => [s.locationId, s.label])).toEqual([['1', null], [null, 'Trastero'], [null, 'Pasillo']])
    expect(done.newRooms).toEqual([b])
  })
})

it('cuántas medidas hay de cada clase, y bajarlas si no se tomaron con metro', () => {
  const { plan } = good(file([room({ pieces: [piece({ depth: m(2000, 'estimated'), openings: [{ side: 'top', kind: 'door', offset: 0, width: 800, source: 'measured' }] })] })]))
  expect(countSources(plan)).toEqual({ measured: 2, estimated: 1, assumed: 1 })
  expect(countSources(withoutMeasured(plan))).toEqual({ measured: 0, estimated: 3, assumed: 1 })
})

it('el ejemplo público vale, no tiene avisos y no deja nada sin colocar', () => {
  const text = readFileSync('docs/plano/ejemplo.json', 'utf8')
  const { plan, notes } = good(text)
  expect(notes).toEqual([])
  expect(issuesOf(plan, nameOf)).toEqual([])
  expect(plan.shapes.every((s) => s.x !== null)).toBe(true)
  expect(plan.shapes.filter((s) => s.overShapeId)).toHaveLength(1)
  expect(plan.things.length).toBeGreaterThan(3)
  expect(plan.things.every((t) => t.itemId === null)).toBe(true)
})

it('la guía del formato dice los mismos tipos y las mismas medidas que la app', () => {
  const guide = readFileSync('docs/plano/formato.md', 'utf8')
  for (const k of THING_KINDS) expect(guide).toContain(`| \`${k.id}\` | ${k.name} | ${k.width} × ${k.depth} |`)
})
