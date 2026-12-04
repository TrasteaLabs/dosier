import initSqlJs, { type SqlJsStatic } from 'sql.js'
import { createRequire } from 'node:module'
import { createDb } from '../core/db/createDb'
import { migrate } from '../core/db/migrate'
import { sqljsDriver } from '../core/db/sqljsDriver'
import type { Db } from '../core/db/types'
import { migrationPlan } from '../app/modules'

const require = createRequire(import.meta.url)
let SQL: SqlJsStatic | undefined

/** Base de datos SQLite en memoria con todas las migraciones aplicadas. */
export async function createTestDb(): Promise<Db> {
  SQL ??= await initSqlJs({ locateFile: (file) => require.resolve(`sql.js/dist/${file}`) })
  const db = createDb(sqljsDriver(SQL))
  await migrate(db, migrationPlan)
  return db
}

export async function emptyTestDb(): Promise<Db> {
  SQL ??= await initSqlJs({ locateFile: (file) => require.resolve(`sql.js/dist/${file}`) })
  return createDb(sqljsDriver(SQL))
}
