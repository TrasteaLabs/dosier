import { beforeEach, describe, expect, it } from 'vitest'
import { createTestDb } from '../test/db'
import type { Db } from './db/types'
import { addLink, linksFrom, linksTo, parseRef, refKey, removeLink } from './links'
import { createPerson, getPerson, listPeople, removePerson, reorderPeople, restorePerson, updatePerson } from './people'

let db: Db
beforeEach(async () => {
  db = await createTestDb()
})

describe('personas de casa', () => {
  it('se crean en orden y con colores distintos si no se elige', async () => {
    const leo = await createPerson(db, ' Leo ')
    const inigo = await createPerson(db, 'Íñigo')
    await createPerson(db, 'Nora', 'pink')
    const people = await listPeople(db)
    expect(people.map((p) => p.name)).toEqual(['Leo', 'Íñigo', 'Nora'])
    expect(people[0].color).not.toBe(people[1].color)
    expect(people[2].color).toBe('pink')
    await reorderPeople(db, [inigo, leo])
    expect((await listPeople(db))[0].name).toBe('Íñigo')
  })

  it('no admite nombres vacíos y se edita sin perder lo no indicado', async () => {
    await expect(createPerson(db, '  ')).rejects.toThrow()
    const id = await createPerson(db, 'Nora', 'green')
    await updatePerson(db, id, { name: '', color: 'purple' })
    expect(await getPerson(db, id)).toMatchObject({ name: 'Nora', color: 'purple' })
  })

  it('el borrado es lógico y se puede deshacer', async () => {
    const id = await createPerson(db, 'Leo')
    await removePerson(db, id)
    expect(await listPeople(db)).toHaveLength(0)
    const [{ n }] = await db.query<{ n: number }>('SELECT COUNT(*) AS n FROM core_people')
    expect(n).toBe(1)
    await restorePerson(db, id)
    expect((await listPeople(db)).map((p) => p.name)).toEqual(['Leo'])
  })
})

describe('enlaces', () => {
  const doc = { module: 'documents', type: 'document', id: 'seguro' }
  const clio = { module: 'vehicles', type: 'vehicle', id: 'clio' }

  it('las referencias van y vuelven del texto', () => {
    expect(refKey(clio)).toBe('vehicles:vehicle:clio')
    expect(parseRef('vehicles:vehicle:clio')).toEqual(clio)
    expect(parseRef('mal')).toBeNull()
  })

  it('no duplica un enlace igual y se consulta desde los dos extremos', async () => {
    const a = await addLink(db, doc, clio)
    expect(await addLink(db, doc, clio)).toBe(a)
    expect((await linksFrom(db, doc)).map((l) => l.to)).toEqual([clio])
    expect((await linksTo(db, clio, 'documents')).map((l) => l.from)).toEqual([doc])
    expect(await linksTo(db, clio, 'inventory')).toHaveLength(0)
  })

  it('quitar un enlace es un borrado lógico', async () => {
    const id = await addLink(db, doc, clio)
    await removeLink(db, id)
    expect(await linksTo(db, clio)).toHaveLength(0)
    const [{ n }] = await db.query<{ n: number }>('SELECT COUNT(*) AS n FROM core_links')
    expect(n).toBe(1)
    // Se puede volver a enlazar.
    expect(await addLink(db, doc, clio)).not.toBe(id)
  })
})
