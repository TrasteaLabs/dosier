import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate'
import type { Db, Row, SqlValue } from './db/types'
import type { FileStore } from './files/types'
import type { BackupSpec } from './modules/types'
import { schemaVersion } from './db/migrate'

/**
 * Copia de seguridad: un .zip con
 *   manifest.json            versión del formato y de cada módulo
 *   data/<módulo>.json       todas las filas de sus tablas (incluidas las borradas lógicamente)
 *   files/<ruta interna>     los archivos adjuntos
 * Ver docs/decisiones/0004-copia-de-seguridad-desde-la-v1.md.
 */

export const BACKUP_FORMAT = 'personalos-backup'
export const BACKUP_FORMAT_VERSION = 1

export interface BackupModule {
  id: string
  backup: BackupSpec
}

export interface BackupManifest {
  format: typeof BACKUP_FORMAT
  formatVersion: number
  createdAt: string
  appVersion: string
  modules: Record<string, { version: number; schemaVersion: number; rows: number }>
  files: string[]
}

export interface ParsedBackup {
  manifest: BackupManifest
  data: Record<string, Record<string, Row[]>>
  files: Record<string, Uint8Array>
}

export class BackupError extends Error {}

export function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

export function bytesToBase64(bytes: Uint8Array): string {
  let bin = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode(...bytes.subarray(i, i + chunk))
  return btoa(bin)
}

const isSafeTable = (name: string) => /^[a-z][a-z0-9_]*$/.test(name)

export async function createBackup(
  db: Db,
  files: FileStore,
  modules: BackupModule[],
  appVersion: string,
  now: Date = new Date(),
): Promise<{ bytes: Uint8Array; manifest: BackupManifest }> {
  const zip: Zippable = {}
  const manifest: BackupManifest = {
    format: BACKUP_FORMAT,
    formatVersion: BACKUP_FORMAT_VERSION,
    createdAt: now.toISOString(),
    appVersion,
    modules: {},
    files: [],
  }

  for (const m of modules) {
    const tables: Record<string, Row[]> = {}
    let rows = 0
    for (const table of m.backup.tables) {
      if (!isSafeTable(table)) throw new BackupError(`Nombre de tabla no válido: ${table}`)
      tables[table] = await db.query(`SELECT * FROM ${table}`)
      rows += tables[table].length
    }
    manifest.modules[m.id] = { version: m.backup.version, schemaVersion: await schemaVersion(db, m.id), rows }
    zip[`data/${m.id}.json`] = strToU8(JSON.stringify({ tables }, null, 1))
  }

  // Adjuntos referenciados (también los de filas borradas lógicamente: se pueden restaurar).
  const paths = await db.query<{ storage_path: string }>('SELECT DISTINCT storage_path FROM core_attachments')
  for (const { storage_path: path } of paths) {
    if (!(await files.exists(path))) continue
    zip[`files/${path}`] = [await files.readBytes(path), { level: 0 }]
    manifest.files.push(path)
  }

  zip['manifest.json'] = strToU8(JSON.stringify(manifest, null, 2))
  return { bytes: zipSync(zip, { level: 6 }), manifest }
}

export function parseBackup(bytes: Uint8Array): ParsedBackup {
  let entries: Record<string, Uint8Array>
  try {
    entries = unzipSync(bytes)
  } catch {
    throw new BackupError('El archivo no es una copia de seguridad válida (no es un .zip).')
  }
  const rawManifest = entries['manifest.json']
  if (!rawManifest) throw new BackupError('El archivo no es una copia de seguridad de Dosier.')
  let manifest: BackupManifest
  try {
    manifest = JSON.parse(strFromU8(rawManifest))
  } catch {
    throw new BackupError('La copia de seguridad está dañada (manifest.json ilegible).')
  }
  if (manifest.format !== BACKUP_FORMAT) throw new BackupError('El archivo no es una copia de seguridad de Dosier.')
  if (manifest.formatVersion > BACKUP_FORMAT_VERSION) {
    throw new BackupError('Esta copia se hizo con una versión más nueva de la app. Actualiza la app para importarla.')
  }

  const data: ParsedBackup['data'] = {}
  for (const id of Object.keys(manifest.modules)) {
    const raw = entries[`data/${id}.json`]
    if (!raw) throw new BackupError(`La copia está incompleta: faltan los datos de «${id}».`)
    try {
      data[id] = JSON.parse(strFromU8(raw)).tables
    } catch {
      throw new BackupError(`La copia está dañada: los datos de «${id}» no se pueden leer.`)
    }
  }
  const files: ParsedBackup['files'] = {}
  for (const path of manifest.files) {
    const raw = entries[`files/${path}`]
    if (!raw) throw new BackupError(`La copia está incompleta: falta el archivo ${path}.`)
    files[path] = raw
  }
  return { manifest, data, files }
}

/** Resumen legible de lo que contiene una copia, para confirmarlo antes de importar. */
export function summarizeBackup(b: ParsedBackup) {
  const total = (table: string) =>
    Object.values(b.data).reduce((n, tables) => n + (tables[table]?.filter((r) => r.deleted_at == null).length ?? 0), 0)
  return {
    createdAt: b.manifest.createdAt,
    items: total('inv_items'),
    documents: total('doc_documents'),
    attachments: total('core_attachments'),
    files: b.manifest.files.length,
  }
}

/**
 * Sustituye todos los datos por los de la copia. Todo o nada: si algo falla, la base de
 * datos queda como estaba. Los archivos se escriben antes y los sobrantes se borran después.
 */
export async function restoreBackup(db: Db, files: FileStore, modules: BackupModule[], backup: ParsedBackup): Promise<void> {
  const known = new Map(modules.map((m) => [m.id, m]))

  // Comprobaciones previas: nada se toca si la copia no encaja.
  for (const [id, info] of Object.entries(backup.manifest.modules)) {
    const m = known.get(id)
    if (!m) continue // Módulo que esta versión de la app ya no tiene: se ignora.
    if (info.version > m.backup.version) {
      throw new BackupError('Esta copia se hizo con una versión más nueva de la app. Actualiza la app para importarla.')
    }
  }

  // 1. Archivos (nombres únicos por UUID: no pisan nada que no sea el mismo archivo).
  for (const [path, bytes] of Object.entries(backup.files)) {
    await files.save({ kind: 'base64', data: bytesToBase64(bytes) }, path.replace(/^attachments\//, ''))
  }

  // 2. Datos, en una sola transacción.
  await db.transaction(async (tx) => {
    await tx.exec('PRAGMA defer_foreign_keys = ON')
    // Se vacían en orden inverso (hijos antes que padres) y se rellenan en orden.
    for (const m of [...modules].reverse()) {
      for (const table of [...m.backup.tables].reverse()) await tx.run(`DELETE FROM ${table}`)
    }
    for (const m of modules) {
      // Un módulo que la copia no trae (es anterior a él) se trata como su versión 0.
      const fromVersion = backup.manifest.modules[m.id]?.version ?? 0
      let tables = backup.data[m.id] ?? {}
      if (fromVersion < m.backup.version && m.backup.upgrade) tables = m.backup.upgrade(tables, fromVersion)
      for (const table of m.backup.tables) {
        const rows = tables[table] ?? []
        if (!rows.length) continue
        const columns = new Set((await tx.query<{ name: string }>(`PRAGMA table_info(${table})`)).map((c) => c.name))
        for (const row of rows) {
          const cols = Object.keys(row).filter((c) => columns.has(c))
          await tx.run(
            `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
            cols.map((c) => row[c] as SqlValue),
          )
        }
      }
    }
    for (const m of modules) await m.backup.afterRestore?.(tx, backup.manifest.modules[m.id]?.version ?? 0)
  })

  // 3. Archivos que ya no referencia nadie.
  const referenced = new Set(
    (await db.query<{ storage_path: string }>('SELECT DISTINCT storage_path FROM core_attachments')).map((r) => r.storage_path),
  )
  for (const path of await files.list()) {
    if (!referenced.has(path)) await files.remove(path)
  }
}
