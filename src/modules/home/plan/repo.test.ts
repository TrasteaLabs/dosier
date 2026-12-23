import { beforeEach, describe, expect, it } from 'vitest'
import { createTestDb } from '../../../test/db'
import type { Db } from '../../../core/db/types'
import { createItem, createLocation, deleteLocation, listLocations } from '../../inventory/repo'
import { floorOffsets, resizeShape, rotatePlan } from './geometry'
import {
  addOpening, addShape, changePlan, createFloor, deleteFloor, deleteOpening, deleteShape, importPlan, levelName, loadPlan, previousPlan, recoverPrevious,
  renameRoom, restoreFloor, restoreShape, undoChange, undoImport, updateFloor, updateShape,
} from './repo'
import { floor, SAMPLE, shape } from './samples'
import type { Plan } from './types'

let db: Db
beforeEach(async () => {
  db = await createTestDb()
})

const measured = { kind: 'room', source: 'measured' } as const
const byId = (p: Plan) => ({ floors: p.floors, shapes: [...p.shapes].sort((a, b) => a.id.localeCompare(b.id)), openings: [...p.openings].sort((a, b) => a.id.localeCompare(b.id)) })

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
    expect(await loadPlan(db)).toEqual({ floors: [], shapes: [], openings: [] })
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
  const NEW: Plan = { floors: [floor('n0')], shapes: [shape('nueva', 'n0', [0, 0, 5000, 5000]), shape('esc', 'n0', [5100, 0, 2000, 2400], { kind: 'stairs' })], openings: [] }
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
    await importPlan(db, { floors: [floor('u1', 1)], shapes: [shape('sube', 'u1', [0, 0, 2000, 2400], { kind: 'stairs' })], openings: [] })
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
