import type { Database, SqlJsStatic } from 'sql.js'
import type { Driver, Row, SqlValue } from './types'

/** Driver sobre sql.js (SQLite compilado a WebAssembly). Se usa en los tests. */
export function sqljsDriver(SQL: SqlJsStatic, data?: Uint8Array): Driver & { raw: Database } {
  const raw = new SQL.Database(data)
  raw.exec('PRAGMA foreign_keys = ON')
  return {
    raw,
    async query(sql: string, params: SqlValue[]) {
      const stmt = raw.prepare(sql)
      try {
        stmt.bind(params)
        const rows: Row[] = []
        while (stmt.step()) rows.push(stmt.getAsObject() as Row)
        return rows
      } finally {
        stmt.free()
      }
    },
    async run(sql: string, params: SqlValue[]) {
      raw.run(sql, params)
    },
    async exec(sql: string) {
      raw.exec(sql)
    },
    async begin() {
      raw.exec('BEGIN')
    },
    async commit() {
      raw.exec('COMMIT')
    },
    async rollback() {
      raw.exec('ROLLBACK')
    },
  }
}
