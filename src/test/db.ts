import initSqlJs, { type SqlJsStatic } from 'sql.js'
import { createRequire } from 'node:module'
import { createDb } from '../core/db/createDb'
import { migrate } from '../core/db/migrate'
import { sqljsDriver } from '../core/db/sqljsDriver'
import type { Db } from '../core/db/types'
import { titleFromFileName, type NewAttachment } from '../core/attachments'
import { extensionFor, type FileStore } from '../core/files/types'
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

/** Un adjunto como lo guardaban las versiones anteriores: solo con las columnas que ya tenía la 0.1. */
export async function addOldAttachment(db: Db, files: FileStore, input: NewAttachment): Promise<void> {
  const id = crypto.randomUUID()
  const { path, size } = await files.save(input.source, `${id}.${extensionFor(input.fileName, input.mimeType)}`)
  const now = new Date().toISOString()
  await db.run(
    `INSERT INTO core_attachments
     (id, owner_module, owner_type, owner_id, kind, title, file_name, mime_type, size_bytes, storage_path, is_cover, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, input.owner.module, input.owner.type, input.owner.id, input.kind, titleFromFileName(input.fileName), input.fileName, input.mimeType, size, path, input.cover ? 1 : 0, now, now],
  )
}
