import type { Db } from './db/types'
import { nowIso, parseJson } from './util'

export async function getSetting<T>(db: Db, key: string, fallback: T): Promise<T> {
  const rows = await db.query<{ value: string }>(
    'SELECT value FROM core_settings WHERE key = ? AND deleted_at IS NULL',
    [key],
  )
  return rows.length ? parseJson<T>(rows[0].value, fallback) : fallback
}

export async function setSetting(db: Db, key: string, value: unknown): Promise<void> {
  const now = nowIso()
  await db.run(
    `INSERT INTO core_settings (key, value, created_at, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, deleted_at = NULL`,
    [key, JSON.stringify(value), now, now],
  )
}
