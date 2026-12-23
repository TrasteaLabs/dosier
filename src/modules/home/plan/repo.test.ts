import { beforeEach, describe, expect, it } from 'vitest'
import { createTestDb } from '../../../test/db'
import type { Db } from '../../../core/db/types'
import { createItem, createLocation, deleteItem, deleteLocation, listLocations, setItemStatus } from '../../inventory/repo'
import { floorOffsets, resizeShape, rotatePlan } from './geometry'
import {
  addOpening, addShape, addThing, changePlan, createFloor, deleteFloor, deleteOpening, deleteShape, importPlan, levelName, loadPlan, previousPlan, recoverPrevious,
  removeThing, renameRoom, restoreFloor, restoreShape, restoreThings, sendThing, undoChange, undoImport, updateFloor, updateShape,
} from './repo'
import { floor, FURNISHED, SAMPLE, shape, thing } from './samples'
import { dropThing } from './thingGeometry'
import type { Plan } from './types'

let db: Db
beforeEach(async () => {
  db = await createTestDb()
})

const measured = { kind: 'room', source: 'measured' } as const
const byId = (p: Plan) => ({ things: [...p.things].sort((a, b) => a.id.localeCompare(b.id)), floors: p.floors, shapes: [...p.shapes].sort((a, b) => a.id.localeCompare(b.id)), openings: [...p.openings].sort((a, b) => a.id.localeCompare(b.id)) })

describe('medir', () => {
  it('sin plantas, crea la baja; la primera estancia va al origen y la segunda queda por colocar', async () => {
    const a = await addShape(db, { floorId: null, room: { newRoom: 'Comedor' }, ...measured, width: 3420, depth: 2800 })
    const b = await addShape(db, { floorId: a.floorId, room: { label: 'Pasillo' }, ...measured, width: 900, depth: 4000 })
    const p = await loadPlan(db)
    expect(p.floors).toMatchObject([{ name: 'Planta baja', level: 0, height: 2500, heightSource: 'assumed' }])
    expect(p.shapes).toEqual([a, b])
    expect(p.shapes).toMatchObject([
      { x: 0, y: 0, width: 3420, widthSource: 'measured', label: null },
      { x: null, y: null, label: 'Pasillo', locationId: null },
    ])
    expect((await listLocations(db, 'home')).find((l) => l.id === a.locationId)?.name).toBe('Comedor')
  })
  it('otro tramo, o la misma habitación otra vez, es la misma estancia', async () => {
    const id = await createLocation(db, 'home', 'Comedor')
    const a = await addShape(db, { floorId: null, room: { locationId: id }, ...measured, width: 3000, depth: 2000 })
    const b = await addShape(db, { floorId: a.floorId, room: { pieceOf: a.id }, ...measured, width: 1000, depth: 1000 })
    const c = await addShape(db, { floorId: a.floorId, room: { locationId: id }, ...measured, width: 1000, depth: 1000 })
    expect([b.groupId, c.groupId, b.locationId]).toEqual([a.groupId, a.groupId, id])
  })
  it('la escalera de arriba va sola encima de la de abajo, si solo hay una', async () => {
    const down = await addShape(db, { floorId: null, room: { label: 'Escalera' }, kind: 'stairs', source: 'measured', width: 2000, depth: 1000 })
    const up = await createFloor(db, { name: '', level: 1 })
    const s = await addShape(db, { floorId: up, room: { label: 'Escalera' }, kind: 'stairs', source: 'measured', width: 2000, depth: 1000 })
    expect(s.overShapeId).toBe(down.id)
  })
  it('una planta por nivel; borrada, deja el sitio libre y vuelve con todo lo suyo', async () => {
    const id = await createFloor(db, { name: ' Abajo ', level: 0 })
    await expect(createFloor(db, { name: 'Otra', level: 0 })).rejects.toThrow()
    const s = await addShape(db, { floorId: id, room: { label: 'A' }, ...measured, width: 1000, depth: 1000 })
    await addOpening(db, { shapeId: s.id, side: 'top', kind: 'door', offset: 0, width: 800, height: 2000, sill: 0, source: 'measured' })
    await updateFloor(db, id, { height: 2700, heightSource: 'measured' })
    const before = await loadPlan(db)
    expect(before.floors[0]).toMatchObject({ name: 'Abajo', height: 2700, heightSource: 'measured' })
    await deleteFloor(db, id)
    expect(await loadPlan(db)).toEqual({ floors: [], shapes: [], openings: [], things: [] })
    await restoreFloor(db, id)
    expect(await loadPlan(db)).toEqual(before)
  })
  it('los nombres de las plantas', () => expect([-2, -1, 0, 1, 4].map(levelName)).toEqual(['Sótano 2', 'Sótano', 'Planta baja', 'Primera planta', 'Planta 4']))
})

describe('deshacer lo traído', () => {
  it('vuelve el plano de antes y se van las habitaciones que creó, salvo la que ya tiene algo', async () => {
    const names = async () => (await listLocations(db, 'home')).map((l) => l.name)
    const before = await names()
    const made = await importPlan(db, SAMPLE, new Map([['Aseo', { name: 'Aseo', icon: 'door' }], ['Estudio', { name: 'Estudio', icon: 'door' }]]))
    expect(await names()).toEqual(expect.arrayContaining(['Aseo', 'Estudio']))
    const study = (await listLocations(db, 'home')).find((l) => l.name === 'Estudio')!
    await createItem(db, 'home', { name: 'Lámpara', locationId: study.id })
    await undoImport(db, made)
    expect((await loadPlan(db)).floors).toEqual([])
    expect((await names()).sort()).toEqual([...before, 'Estudio'].sort())
    // Y si se arrepiente, lo traído vuelve con sus nombres.
    await recoverPrevious(db)
    expect((await loadPlan(db)).shapes.find((s) => s.id === 'Aseo')).toMatchObject({ label: 'Aseo', locationId: null })
    expect((await loadPlan(db)).shapes.find((s) => s.id === 'Estudio')?.locationId).toBe(study.id)
  })
})

describe('cambiar', () => {
  beforeEach(() => importPlan(db, SAMPLE))
  it('lo guardado es lo que se importó', async () => expect(byId(await loadPlan(db))).toEqual(byId(SAMPLE)))
  it('corregir empuja, y deshacer lo deja igual', async () => {
    const change = await changePlan(db, (p) => resizeShape(p, 'Entrada', 'width', 2200, 'end'))
    expect((await loadPlan(db)).shapes.find((s) => s.id === 'Comedor')?.x).toBe(2300)
    expect(byId(await loadPlan(db))).toEqual(byId(change.after))
    await undoChange(db, change)
    expect(byId(await loadPlan(db))).toEqual(byId(SAMPLE))
  })
  it('girar toca tramos y huecos; deshacer no pisa lo que cambió después en otra cosa', async () => {
    const change = await changePlan(db, rotatePlan)
    expect((await loadPlan(db)).openings[0].side).toBe('right')
    await updateShape(db, 'Aseo', { label: 'Aseo pequeño' })
    await undoChange(db, change)
    expect((await loadPlan(db)).shapes.find((s) => s.id === 'Aseo')).toMatchObject({ label: 'Aseo pequeño', x: 2100 })
  })
  it('quitar y volver a poner; un hueco sin su tramo no se ve', async () => {
    await deleteShape(db, 'Entrada')
    expect((await loadPlan(db)).openings.map((o) => o.shapeId)).not.toContain('Entrada')
    await restoreShape(db, 'Entrada')
    await deleteOpening(db, 'o1')
    expect((await loadPlan(db)).openings.map((o) => o.id)).toEqual(['o2', 'o3', 'o4', 'o5'])
  })
  it('decir qué habitación es vale para todos sus tramos', async () => {
    const id = await createLocation(db, 'home', 'Comedor de verdad')
    await renameRoom(db, 'Comedor2', { locationId: id })
    expect((await loadPlan(db)).shapes.filter((s) => s.locationId === id).map((s) => s.id).sort()).toEqual(['Comedor', 'Comedor2'])
    // Quitar la habitación en Ajustes no la quita del plano.
    await deleteLocation(db, id, null)
    expect((await loadPlan(db)).shapes.filter((s) => s.locationId === id)).toHaveLength(2)
  })
})

describe('importar sustituye planta a planta', () => {
  const NEW: Plan = { floors: [floor('n0')], shapes: [shape('nueva', 'n0', [0, 0, 5000, 5000]), shape('esc', 'n0', [5100, 0, 2000, 2400], { kind: 'stairs' })], openings: [], things: [] }
  const ids = async () => (await loadPlan(db)).floors.map((f) => f.id)

  it('solo cambia la que trae, y la escalera de arriba se apoya en la nueva', async () => {
    await importPlan(db, SAMPLE)
    await importPlan(db, NEW)
    const p = await loadPlan(db)
    expect(p.floors.map((f) => f.id)).toEqual(['n0', 'f1'])
    expect(floorOffsets(p).get('f1')).toEqual({ x: 4600, y: -500 })
  })
  it('«Recuperar» la devuelve entera, aunque se haya cerrado la app; repetirlo trae la importada', async () => {
    await importPlan(db, SAMPLE)
    expect(await previousPlan(db)).toBeNull()
    await importPlan(db, NEW)
    expect(await previousPlan(db)).toMatchObject({ levels: [0], floors: ['f0'] })
    // Lo que se cambie en el importado tampoco se pierde.
    await updateShape(db, 'nueva', { width: 5100 })
    await recoverPrevious(db)
    expect(byId(await loadPlan(db))).toEqual(byId(SAMPLE))
    await recoverPrevious(db)
    expect(await ids()).toEqual(['n0', 'f1'])
    expect((await loadPlan(db)).shapes.find((s) => s.id === 'nueva')?.width).toBe(5100)
  })
  it('deshacer la primera importación deja el plano vacío, y se puede volver atrás', async () => {
    await importPlan(db, NEW)
    await recoverPrevious(db)
    expect(await ids()).toEqual([])
    await recoverPrevious(db)
    expect(await ids()).toEqual(['n0'])
  })
  it('una planta de más que trajo el fichero se va al recuperar', async () => {
    await importPlan(db, NEW)
    await importPlan(db, { ...SAMPLE })
    await recoverPrevious(db)
    expect(await ids()).toEqual(['n0'])
  })
  it('si algo falla a mitad, no cambia nada', async () => {
    await importPlan(db, NEW)
    const before = await loadPlan(db)
    await expect(importPlan(db, { ...SAMPLE, openings: [...SAMPLE.openings, SAMPLE.openings[0]] })).rejects.toThrow()
    expect(await loadPlan(db)).toEqual(before)
    expect(await previousPlan(db)).toBeNull()
  })
  it('una planta de arriba suelta se apoya en la escalera que ya había', async () => {
    await importPlan(db, NEW)
    await importPlan(db, { floors: [floor('u1', 1)], shapes: [shape('sube', 'u1', [0, 0, 2000, 2400], { kind: 'stairs' })], openings: [], things: [] })
    expect((await loadPlan(db)).shapes.find((s) => s.id === 'sube')?.overShapeId).toBe('esc')
  })
  it('crea solo las habitaciones que se piden', async () => {
    const count = async () => (await listLocations(db, 'home')).filter((l) => l.kind === 'room').length
    await importPlan(db, SAMPLE)
    expect(await count()).toBe(0)
    await importPlan(db, NEW, new Map([['nueva', { name: 'Taller', icon: 'door' }]]))
    expect(await count()).toBe(1)
    expect((await loadPlan(db)).shapes.find((s) => s.id === 'nueva')).toMatchObject({ label: null, locationId: expect.any(String) })
  })
})

describe('muebles y cosas', () => {
  const things = async () => (await loadPlan(db)).things
  const rows = async () => (await db.query<{ n: number }>('SELECT count(*) AS n FROM home_plan_things'))[0].n
  const NEW: Plan = { floors: [floor('n0')], shapes: [shape('nueva', 'n0', [0, 0, 5000, 5000]), shape('esc', 'n0', [5100, 0, 2000, 2400], { kind: 'stairs' })], openings: [], things: [] }

  /** La casa de muestra con muebles, y dos cosas guardadas: una en su habitación y otra en una que solo está en el plano. */
  async function furnished() {
    const room = await createLocation(db, 'home', 'Comedor')
    const tv = await createItem(db, 'home', { name: 'Tele', locationId: room })
    const robot = await createItem(db, 'home', { name: 'Robot', locationId: null })
    const plan: Plan = {
      ...FURNISHED,
      shapes: FURNISHED.shapes.map((s) => (s.groupId === 'Comedor' ? { ...s, locationId: room, label: null } : s)),
      things: [...FURNISHED.things, thing('tele', 'Comedor2', [1100, 1500, 1200, 100], { itemId: tv, type: 'tv', rotation: 180, sizeSource: 'measured' }), thing('robot', 'Entrada', [1700, 200, null, null], { itemId: robot })],
    }
    await importPlan(db, plan)
    return { room, tv, robot, plan }
  }
  const noIds = (p: Plan) => ({ ...p, things: p.things.map((t) => (t.itemId ? { ...t, id: '' } : t)) })
  const of = async (item: string) => (await things()).filter((t) => t.itemId === item)

  it('lo guardado es lo que se puso', async () => {
    const { plan } = await furnished()
    expect(await things()).toEqual(plan.things)
  })
  it('poner un mueble y una cosa; deshacer los quita; una cosa que ya estaba no se repite', async () => {
    const { tv } = await furnished()
    const before = await loadPlan(db)
    const table = await addThing(db, 'Patio', { type: 'table', label: ' Mesa del patio ', width: 1200, depth: 800 })
    expect(table.thing).toMatchObject({ shapeId: 'Patio', x: 1250, y: 2300, label: 'Mesa del patio', width: 1200, sizeSource: 'assumed' })
    await table.undo(db)
    expect(await loadPlan(db)).toEqual(before)
    const again = await addThing(db, 'Patio', { itemId: tv })
    expect(await of(tv)).toMatchObject([{ id: 'tele', shapeId: 'Patio', width: 1200 }])
    await again.undo(db)
    expect(await loadPlan(db)).toEqual(before)
    await expect(addThing(db, 'no-esta', { type: 'table' })).rejects.toThrow()
  })
  it('quitar y volver a poner; la cosa sigue en el inventario', async () => {
    const { tv } = await furnished()
    const before = await loadPlan(db)
    const gone = await removeThing(db, 'tele')
    expect(await of(tv)).toEqual([])
    await restoreThings(db, gone)
    expect(await loadPlan(db)).toEqual(before)
    expect(await removeThing(db, 'no-esta')).toEqual([])
  })
  it('mover se guarda y se deshace; corregir la estancia también', async () => {
    await furnished()
    const before = await loadPlan(db)
    const move = await changePlan(db, (p) => dropThing(p, 'mesa', 'f0', { x: 1000, y: 1000 }))
    expect((await things()).find((t) => t.id === 'mesa')?.shapeId).toBe('Entrada')
    await undoChange(db, move)
    const fix = await changePlan(db, (p) => resizeShape(p, 'Aseo', 'width', 900, 'end'))
    expect((await things()).find((t) => t.id === 'lavabo')).toMatchObject({ x: 600 })
    await undoChange(db, fix)
    expect(await loadPlan(db)).toEqual(before)
  })
  it('quitar la estancia deja lo suyo por colocar; volver a ponerla lo deja donde estaba, salvo lo que ya se colocó', async () => {
    const { tv } = await furnished()
    const before = await loadPlan(db)
    await deleteShape(db, 'Comedor2')
    expect((await things()).filter((t) => t.shapeId === null).map((t) => t.id)).toEqual(['sofa', 'alfombra', 'suelta', 'tele'])
    await restoreShape(db, 'Comedor2')
    expect(await loadPlan(db)).toEqual(before)
    await deleteShape(db, 'Comedor2')
    await changePlan(db, (p) => sendThing(p, 'tele', 'Patio'))
    await restoreShape(db, 'Comedor2')
    expect(await of(tv)).toMatchObject([{ shapeId: 'Patio' }])
    expect((await things()).find((t) => t.id === 'sofa')?.shapeId).toBe('Comedor2')
  })
  it('quitar la planta se lleva los muebles sueltos y deja las cosas por colocar; vuelve todo a su sitio', async () => {
    const { tv, robot } = await furnished()
    const before = await loadPlan(db)
    // Tres veces: ni se pierde nada ni se acumulan copias.
    for (let i = 0; i < 3; i++) {
      await deleteFloor(db, 'f0')
      const left = await things()
      expect(left.filter((t) => t.itemId).map((t) => [t.itemId, t.shapeId]).sort()).toEqual([[tv, null], [robot, null]].sort())
      expect(left.filter((t) => !t.itemId).map((t) => t.id)).toEqual(['escritorio', 'cama', 'caja', 'suelta'])
      await restoreFloor(db, 'f0')
      expect(byId(await loadPlan(db)).shapes).toEqual(byId(before).shapes)
      expect(await things()).toEqual(before.things)
    }
    expect(await db.query('SELECT item_id FROM home_plan_things WHERE deleted_at IS NULL AND shape_id IS NULL AND item_id IS NOT NULL')).toEqual([])
    // Y quitarla del plano no deja que asome una copia de antes.
    await removeThing(db, 'tele')
    expect(await of(tv)).toEqual([])
  })

  describe('traer un fichero encima', () => {
    it('ninguna cosa guardada se pierde: a su habitación si viene, y si no por colocar', async () => {
      const { room, tv, robot } = await furnished()
      await importPlan(db, { ...NEW, shapes: NEW.shapes.map((s) => (s.id === 'nueva' ? { ...s, locationId: room, label: null } : s)) })
      expect(await of(tv)).toMatchObject([{ shapeId: 'nueva', x: 2500, y: 2500, width: 1200, rotation: 180, type: 'tv', positionSource: 'assumed' }])
      expect(await of(robot)).toMatchObject([{ shapeId: null }])
      expect((await things()).map((t) => t.id)).not.toContain('sofa')
      expect((await things()).map((t) => t.id)).toContain('cama')
    })
    it('una habitación que se crea al traerlo no cuenta, y las vendidas o borradas tampoco se pierden', async () => {
      const { tv, robot } = await furnished()
      await setItemStatus(db, tv, 'sold')
      await deleteItem(db, robot)
      await importPlan(db, NEW, new Map([['nueva', { name: 'Comedor', icon: 'door' }]]))
      expect([await of(tv), await of(robot)]).toMatchObject([[{ shapeId: null }], [{ shapeId: null }]])
    })
    it('recuperar las devuelve a su sitio exacto, y repetirlo las deja como las trajo', async () => {
      const { tv, robot } = await furnished()
      const before = await loadPlan(db)
      await importPlan(db, NEW)
      const after = await loadPlan(db)
      for (let i = 0; i < 3; i++) {
        await recoverPrevious(db)
        expect(byId(await loadPlan(db))).toEqual(byId(before))
        expect(await things()).toEqual(before.things)
        await recoverPrevious(db)
        // Las que esperan por colocar son otras filas, con lo mismo.
        expect(noIds(await loadPlan(db))).toEqual(noIds(after))
      }
      expect([(await of(tv)).length, (await of(robot)).length]).toEqual([1, 1])
    })
    it('dos veces seguidas: sale una sola vez cada una, y recuperar vuelve a lo de la primera', async () => {
      const { tv, room } = await furnished()
      const second = (n: string): Plan => ({ floors: [floor(n)], shapes: [shape(`${n}s`, n, [0, 0, 5000, 5000], { locationId: room, label: null })], openings: [], things: [thing(`${n}t`, `${n}s`, [500, 500, 600, 600])] })
      await importPlan(db, second('a'))
      await changePlan(db, (p) => dropThing(p, p.things.find((t) => t.itemId === tv)!.id, 'a', { x: 3000, y: 700 }, 0))
      const first = await loadPlan(db)
      await importPlan(db, second('b'))
      expect(await of(tv)).toMatchObject([{ shapeId: 'bs' }])
      expect((await things()).map((t) => t.id)).toContain('bt')
      expect((await things()).map((t) => t.id)).not.toContain('at')
      await recoverPrevious(db)
      expect(byId(await loadPlan(db))).toEqual(byId(first))
      expect(await of(tv)).toMatchObject([{ shapeId: 'as', x: 3000, y: 700 }])
    })
    it('si el fichero ya la trae, vale el sitio del fichero; una cosa que no existe se queda en mueble suelto', async () => {
      const { tv } = await furnished()
      await importPlan(db, { ...NEW, things: [thing('ft', 'nueva', [600, 50, 1200, 100], { itemId: tv }), thing('fx', 'nueva', [3000, 3000, 600, 600], { itemId: 'no-existe', label: 'Baúl' })] })
      expect(await of(tv)).toMatchObject([{ id: 'ft', x: 600, y: 50 }])
      expect((await things()).find((t) => t.id === 'fx')).toMatchObject({ itemId: null, label: 'Baúl' })
    })
    it('si la trae y además estaba en otra planta, sale donde dice el fichero, y al recuperar donde estaba', async () => {
      const { robot } = await furnished()
      await changePlan(db, (p) => sendThing(p, 'robot', 'Estudio'))
      await importPlan(db, { ...NEW, things: [thing('fr', 'nueva', [600, 600, null, null], { itemId: robot })] })
      expect(await of(robot)).toMatchObject([{ id: 'fr' }])
      await recoverPrevious(db)
      expect(await of(robot)).toMatchObject([{ id: 'robot', shapeId: 'Estudio' }])
    })
    it('deshacer lo traído también las devuelve, y no borra ninguna fila', async () => {
      await furnished()
      const before = await loadPlan(db)
      const count = await rows()
      const made = await importPlan(db, NEW, new Map([['nueva', { name: 'Taller', icon: 'door' }]]))
      await undoImport(db, made)
      expect(byId(await loadPlan(db))).toEqual(byId(before))
      expect(await things()).toEqual(before.things)
      expect(await rows()).toBeGreaterThan(count)
    })
    it('lo que esperaba por colocar tampoco se pierde: ni al traer un fichero, ni al quitar la planta', async () => {
      const { tv, robot } = await furnished()
      await deleteShape(db, 'Comedor2')
      await deleteShape(db, 'Entrada')
      await deleteFloor(db, 'f0')
      expect([await of(tv), await of(robot)]).toMatchObject([[{ shapeId: null, type: 'tv', width: 1200 }], [{ shapeId: null }]])
      await restoreFloor(db, 'f0')
      await importPlan(db, NEW)
      expect([await of(tv), await of(robot)]).toMatchObject([[{ shapeId: null, type: 'tv', width: 1200 }], [{ shapeId: null }]])
      await recoverPrevious(db)
      expect([await of(tv), await of(robot)]).toMatchObject([[{ shapeId: null }], [{ shapeId: null }]])
    })
    it('lo colocado después de traerlo espera por colocar al recuperar, y repetirlo lo devuelve a su sitio', async () => {
      await furnished()
      const radio = await createItem(db, 'home', { name: 'Radio', locationId: null })
      await importPlan(db, NEW)
      await addThing(db, 'nueva', { itemId: radio })
      const [placed] = await of(radio)
      for (let i = 0; i < 2; i++) {
        await recoverPrevious(db)
        expect(await of(radio)).toMatchObject([{ shapeId: null }])
        await recoverPrevious(db)
        expect(await of(radio)).toEqual([placed])
      }
      // Y aunque se traiga otro encima.
      await recoverPrevious(db)
      await importPlan(db, { ...NEW, floors: [floor('m0')], shapes: [shape('otra', 'm0', [0, 0, 3000, 3000])] })
      expect(await of(radio)).toMatchObject([{ shapeId: null }])
    })
    it('quitar la planta traída y deshacerlo no tapa el sitio de antes: recuperar la devuelve a él', async () => {
      const { tv } = await furnished()
      const [before] = await of(tv)
      await importPlan(db, NEW)
      await addThing(db, 'nueva', { itemId: tv })
      await deleteFloor(db, 'n0')
      await restoreFloor(db, 'n0')
      expect(await of(tv)).toMatchObject([{ shapeId: 'nueva' }])
      await recoverPrevious(db)
      expect(await of(tv)).toEqual([before])
    })
    it('quitar la estancia donde la puso el fichero la deja por colocar, no en su sitio de antes en otra planta', async () => {
      const { robot } = await furnished()
      await changePlan(db, (p) => sendThing(p, 'robot', 'Estudio'))
      await importPlan(db, { ...NEW, things: [thing('fr', 'nueva', [600, 600, null, null], { itemId: robot })] })
      // Sin depender de que el reloj avance entre una cosa y otra.
      await db.run("UPDATE home_plan_things SET updated_at = '2026-01-01T00:00:00.000Z' WHERE id = 'robot'")
      await deleteShape(db, 'nueva')
      expect(await of(robot)).toMatchObject([{ id: 'fr', shapeId: null }])
      await restoreShape(db, 'nueva')
      await deleteFloor(db, 'n0')
      expect(await of(robot)).toMatchObject([{ shapeId: null }])
      await restoreFloor(db, 'n0')
      expect(await of(robot)).toMatchObject([{ id: 'fr', shapeId: 'nueva' }])
    })
    it('va a un tramo colocado de su habitación; si no hay ninguno, por colocar', async () => {
      const { room, tv } = await furnished()
      const mine = { locationId: room, label: null, groupId: 'g' }
      const loose = shape('suelto', 'n0', [null, null, 2000, 2000], mine)
      await importPlan(db, { ...NEW, shapes: [loose, shape('puesto', 'n0', [0, 0, 3000, 3000], mine)] })
      expect(await of(tv)).toMatchObject([{ shapeId: 'puesto' }])
      await importPlan(db, { ...NEW, floors: [floor('m0')], shapes: [{ ...loose, id: 'otro', floorId: 'm0' }] })
      expect(await of(tv)).toMatchObject([{ shapeId: null }])
    })
    it('una fila que se sale se mete en su estancia al traerla', async () => {
      await importPlan(db, { ...NEW, things: [thing('fuera', 'nueva', [4900, 9000, 600, 600])] })
      expect(await things()).toMatchObject([{ shapeId: 'nueva', x: 4700, y: 4700 }])
    })
  })
})
