import type { Db, Driver, Row, SqlValue } from './types'

/**
 * Envuelve un driver con una cola: las operaciones se ejecutan de una en una y una
 * transacción bloquea al resto hasta terminar. Así dos pantallas que escriben a la vez
 * no pueden intercalar sentencias dentro de una transacción ajena.
 */
export function createDb(driver: Driver): Db {
  let queue: Promise<unknown> = Promise.resolve()

  function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const result = queue.then(task, task)
    queue = result.catch(() => undefined)
    return result
  }

  const isWrite = (sql: string) => !/^\s*(select|pragma|with\s[\s\S]*?\sselect)\b/i.test(sql)

  const db: Db = {
    query: <T = Row>(sql: string, params: SqlValue[] = []) =>
      enqueue(() => driver.query(sql, params) as Promise<T[]>),
    run: (sql, params = []) =>
      enqueue(async () => {
        await driver.run(sql, params)
        if (isWrite(sql)) driver.afterWrite?.()
      }),
    exec: (sql) =>
      enqueue(async () => {
        await driver.exec(sql)
        driver.afterWrite?.()
      }),
    transaction: (fn) =>
      enqueue(async () => {
        await driver.begin()
        // Dentro de la transacción se usa el driver directamente: la cola ya está tomada.
        const tx: Db = {
          query: <T = Row>(sql: string, params: SqlValue[] = []) => driver.query(sql, params) as Promise<T[]>,
          run: (sql, params = []) => driver.run(sql, params),
          exec: (sql) => driver.exec(sql),
          transaction: (inner) => inner(tx),
        }
        try {
          const value = await fn(tx)
          await driver.commit()
          driver.afterWrite?.()
          return value
        } catch (error) {
          await driver.rollback()
          throw error
        }
      }),
  }
  return db
}
