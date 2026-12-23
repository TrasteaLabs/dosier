import { beforeEach, describe, expect, it } from 'vitest'
import { createTestDb } from '../../../test/db'
import type { Db } from '../../../core/db/types'
import { homeModule } from '../module'
import { addShape } from './repo'

let db: Db
beforeEach(async () => {
  db = await createTestDb()
})

const entry = async () => (await homeModule.searchable!(db)).find((e) => e.key === 'home:plan')
const size = { kind: 'room', source: 'measured', width: 2000, depth: 3000 } as const

describe('el plano en el buscador', () => {
  it('sin plano no sale', async () => expect(await entry()).toBeUndefined())
  it('lleva las estancias que solo están en el plano, no las habitaciones', async () => {
    const a = await addShape(db, { floorId: null, room: { newRoom: 'Comedor' }, ...size })
    await addShape(db, { floorId: a.floorId, room: { label: 'Pasillo' }, ...size })
    expect(await entry()).toMatchObject({ to: '/hogar/plano', fields: [{ label: 'Estancia', value: 'Pasillo' }] })
    expect((await entry())!.fields).toHaveLength(1)
  })
})
