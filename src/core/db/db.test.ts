import { describe, expect, it } from 'vitest'
import { emptyTestDb, createTestDb } from '../../test/db'
import { migrate, schemaVersion } from './migrate'
import { migrationPlan } from '../../app/modules'

describe('base de datos', () => {
  it('deshace la transacción entera si algo falla', async () => {
    const db = await emptyTestDb()
    await db.exec('CREATE TABLE t (v TEXT)')
    await expect(
      db.transaction(async (tx) => {
        await tx.run('INSERT INTO t VALUES (?)', ['a'])
        throw new Error('fallo')
      }),
    ).rejects.toThrow('fallo')
    expect(await db.query('SELECT * FROM t')).toEqual([])
  })

  it('no intercala operaciones ajenas dentro de una transacción', async () => {
    const db = await emptyTestDb()
    await db.exec('CREATE TABLE t (v TEXT)')
    const order: string[] = []
    const tx = db.transaction(async (t) => {
      await t.run('INSERT INTO t VALUES (?)', ['tx-1'])
      await new Promise((r) => setTimeout(r, 10))
      order.push('tx')
      await t.run('INSERT INTO t VALUES (?)', ['tx-2'])
    })
    const outside = db.run('INSERT INTO t VALUES (?)', ['fuera']).then(() => order.push('fuera'))
    await Promise.all([tx, outside])
    expect(order).toEqual(['tx', 'fuera'])
    expect((await db.query<{ v: string }>('SELECT v FROM t')).map((r) => r.v)).toEqual(['tx-1', 'tx-2', 'fuera'])
  })

  it('sigue funcionando tras un error', async () => {
    const db = await emptyTestDb()
    await expect(db.query('SELECT * FROM no_existe')).rejects.toThrow()
    expect(await db.query<{ n: number }>('SELECT 1 AS n')).toEqual([{ n: 1 }])
  })
})

describe('migraciones', () => {
  it('aplica todas y no repite ninguna', async () => {
    const db = await createTestDb()
    await migrate(db, migrationPlan) // segunda vez: no debe fallar ni duplicar
    expect(await schemaVersion(db, 'core')).toBe(5)
    expect(await schemaVersion(db, 'inventory')).toBe(2)
    expect(await schemaVersion(db, 'vehicles')).toBe(5)
    expect(await schemaVersion(db, 'documents')).toBe(4)
    expect(await schemaVersion(db, 'home')).toBe(2)
    const [{ n }] = await db.query<{ n: number }>('SELECT COUNT(*) AS n FROM core_migrations')
    expect(n).toBe(18)
  })

  it('rechaza versiones duplicadas', async () => {
    const db = await emptyTestDb()
    const m = { version: 1, description: 'x', sql: 'SELECT 1' }
    await expect(migrate(db, [{ module: 'x', migrations: [m, m] }])).rejects.toThrow('duplicadas')
  })

  it('una migración fallida no deja rastro', async () => {
    const db = await emptyTestDb()
    await expect(
      migrate(db, [{ module: 'x', migrations: [{ version: 1, description: 'x', sql: 'CREATE TABLE a (v); SELECT * FROM nada;' }] }]),
    ).rejects.toThrow()
    expect(await schemaVersion(db, 'x')).toBe(0)
    expect(await db.query(`SELECT name FROM sqlite_master WHERE name = 'a'`)).toEqual([])
  })
})
