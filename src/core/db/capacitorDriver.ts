import { Capacitor } from '@capacitor/core'
import { CapacitorSQLite, SQLiteConnection, type SQLiteDBConnection } from '@capacitor-community/sqlite'
import type { Driver, Row, SqlValue } from './types'

const DB_NAME = 'personalos'

/**
 * Driver sobre @capacitor-community/sqlite (SQLite nativo de Android). En el navegador se usa
 * webDriver (sql.js + IndexedDB).
 */
export async function capacitorDriver(): Promise<Driver> {
  if (!Capacitor.isNativePlatform()) {
    const { webDriver } = await import('./webDriver')
    return webDriver()
  }
  const sqlite = new SQLiteConnection(CapacitorSQLite)

  const consistent = (await sqlite.checkConnectionsConsistency()).result
  const exists = (await sqlite.isConnection(DB_NAME, false)).result
  const conn: SQLiteDBConnection =
    consistent && exists
      ? await sqlite.retrieveConnection(DB_NAME, false)
      : await sqlite.createConnection(DB_NAME, false, 'no-encryption', 1, false)
  await conn.open()
  await conn.execute('PRAGMA foreign_keys = ON;', false)

  return {
    async query(sql: string, params: SqlValue[]) {
      const res = await conn.query(sql, params)
      return (res.values ?? []) as Row[]
    },
    async run(sql: string, params: SqlValue[]) {
      await conn.run(sql, params, false)
    },
    async exec(sql: string) {
      await conn.execute(sql, false)
    },
    async begin() {
      await conn.beginTransaction()
    },
    async commit() {
      await conn.commitTransaction()
    },
    async rollback() {
      await conn.rollbackTransaction()
    },
  }
}
