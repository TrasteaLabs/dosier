import { strFromU8, strToU8 } from 'fflate'
import type { Db, Row, SqlValue } from './db/types'
import type { FileStore } from './files/types'
import type { BackupSpec } from './modules/types'
import { schemaVersion } from './db/migrate'
import { buffered, memorySink, memorySource, type ByteSink, type ByteSource } from './files/bytes'
import { setSetting } from './settings'
import { newId } from './util'
import { openZip, ZipError, zipWriter, type ZipReader } from './zip'

/**
 * Copia de seguridad: un .zip con
 *   manifest.json            versión del formato y de cada módulo
 *   data/<módulo>.json       todas las filas de sus tablas (incluidas las borradas lógicamente)
 *   files/<ruta interna>     los archivos adjuntos
 * Se hace y se trae por trozos, archivo a archivo: nunca está entera en memoria.
 * Ver docs/decisiones/0004-copia-de-seguridad-desde-la-v1.md y 0018-la-copia-por-trozos.md.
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

/** Una copia abierta: sus datos, ya leídos, y sus archivos, que se leen de uno en uno al restaurar. */
export interface ParsedBackup {
  manifest: BackupManifest
  data: Record<string, Record<string, Row[]>>
  file(path: string): { size: number; stream(onChunk: (bytes: Uint8Array) => Promise<void>): Promise<void> }
}

export class BackupError extends Error {}

/** Cuándo se guardó la última copia fuera de la app (marca ISO). La copia que se importa también cuenta. */
export const LAST_BACKUP_KEY = 'backup.lastExport'

const isSafeTable = (name: string) => /^[a-z][a-z0-9_]*$/.test(name)

/** Solo archivos sueltos de la carpeta de adjuntos: una copia manipulada no puede escribir en otro sitio. */
const isSafePath = (path: string) => /^attachments\/[^/\\]+$/.test(path) && !path.includes('..')

/** Escribe la copia en `out`, archivo a archivo. Si falla, no queda nada a medias. */
export async function writeBackup(
  db: Db,
  files: FileStore,
  modules: BackupModule[],
  appVersion: string,
  out: ByteSink,
  now: Date = new Date(),
  onProgress?: (done: number, total: number) => void,
): Promise<BackupManifest> {
  const manifest: BackupManifest = {
    format: BACKUP_FORMAT,
    formatVersion: BACKUP_FORMAT_VERSION,
    createdAt: now.toISOString(),
    appVersion,
    modules: {},
    files: [],
  }
  const sink = buffered(out)
  const zip = zipWriter(sink)
  try {
    // Los datos, de una sentada: lo que se guarde mientras tanto no deja una ficha sin sus papeles.
    const { data, paths } = await db.transaction(async (tx) => {
      const data: Record<string, Record<string, Row[]>> = {}
      for (const m of modules) {
        const tables: Record<string, Row[]> = {}
        let rows = 0
        for (const table of m.backup.tables) {
          if (!isSafeTable(table)) throw new BackupError(`Nombre de tabla no válido: ${table}`)
          tables[table] = await tx.query(`SELECT * FROM ${table}`)
          rows += tables[table].length
        }
        manifest.modules[m.id] = { version: m.backup.version, schemaVersion: await schemaVersion(tx, m.id), rows }
        data[m.id] = tables
      }
      // Adjuntos referenciados (también los de filas borradas lógicamente: se pueden restaurar).
      const paths = await tx.query<{ storage_path: string }>('SELECT DISTINCT storage_path FROM core_attachments')
      return { data, paths: paths.map((r) => r.storage_path) }
    })
    for (const [id, tables] of Object.entries(data)) await zip.add(`data/${id}.json`, strToU8(JSON.stringify({ tables }, null, 1)))

    const sizes = new Map<string, number>()
    for (const path of paths) {
      const stat = await files.stat(path)
      if (stat) sizes.set(path, stat.size)
    }
    const total = [...sizes.values()].reduce((n, s) => n + s, 0)
    let done = 0
    for (const path of sizes.keys()) {
      await zip.addFile(`files/${path}`, await files.source(path), (n) => onProgress?.((done += n), total))
      manifest.files.push(path)
    }

    await zip.add('manifest.json', strToU8(JSON.stringify(manifest, null, 2)))
    await zip.finish()
    await sink.close()
  } catch (e) {
    await sink.abort().catch(() => {})
    throw e instanceof ZipError ? new BackupError(e.message) : e
  }
  return manifest
}

/** La copia entera en memoria: para los tests y los generadores de datos. La app usa `writeBackup`. */
export async function createBackup(
  db: Db,
  files: FileStore,
  modules: BackupModule[],
  appVersion: string,
  now: Date = new Date(),
): Promise<{ bytes: Uint8Array; manifest: BackupManifest }> {
  const sink = memorySink()
  const manifest = await writeBackup(db, files, modules, appVersion, sink, now)
  return { bytes: sink.bytes(), manifest }
}

/** Abre una copia: lee sus datos y comprueba que están todos sus archivos, sin traerlos a memoria. */
export async function openBackup(source: ByteSource): Promise<ParsedBackup> {
  let zip: ZipReader
  try {
    zip = await openZip(source)
  } catch (e) {
    if (e instanceof ZipError) throw new BackupError('El archivo no es una copia de seguridad válida (no es un .zip, o está cortado).')
    throw e
  }
  if (!zip.entries.has('manifest.json')) throw new BackupError('El archivo no es una copia de seguridad de Dosier.')
  let manifest: BackupManifest
  try {
    manifest = JSON.parse(strFromU8(await zip.read('manifest.json')))
  } catch {
    throw new BackupError('La copia de seguridad está dañada (manifest.json ilegible).')
  }
  if (manifest.format !== BACKUP_FORMAT) throw new BackupError('El archivo no es una copia de seguridad de Dosier.')
  if (manifest.formatVersion > BACKUP_FORMAT_VERSION) {
    throw new BackupError('Esta copia se hizo con una versión más nueva de la app. Actualiza la app para importarla.')
  }

  const data: ParsedBackup['data'] = {}
  for (const id of Object.keys(manifest.modules)) {
    if (!zip.entries.has(`data/${id}.json`)) throw new BackupError(`La copia está incompleta: faltan los datos de «${id}».`)
    try {
      data[id] = JSON.parse(strFromU8(await zip.read(`data/${id}.json`))).tables
    } catch {
      throw new BackupError(`La copia está dañada: los datos de «${id}» no se pueden leer.`)
    }
  }
  for (const path of manifest.files) {
    if (!isSafePath(path)) throw new BackupError(`La copia está dañada: «${path}» no es un archivo suyo.`)
    if (!zip.entries.has(`files/${path}`)) throw new BackupError(`La copia está incompleta: falta el archivo ${path}.`)
  }
  return {
    manifest,
    data,
    file: (path) => ({
      size: zip.entries.get(`files/${path}`)!.size,
      stream: async (onChunk) => {
        try {
          await zip.stream(`files/${path}`, onChunk)
        } catch (e) {
          throw e instanceof ZipError ? new BackupError('La copia está dañada: uno de sus archivos no se puede leer. Tus datos no han cambiado.') : e
        }
      },
    }),
  }
}

export const parseBackup = (bytes: Uint8Array) => openBackup(memorySource(bytes))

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

let restoring = 0
/** ¿Hay una importación en marcha? La limpieza de archivos sueltos espera. */
export const isRestoring = () => restoring > 0

/**
 * Una importación de principio a fin, también la copia de lo de ahora. Mientras dura no se guarda nada más
 * (useDbMutation): lo que entrara después de esa copia lo borraría la importación.
 */
export async function whileRestoring<T>(fn: () => Promise<T>): Promise<T> {
  restoring++
  try {
    return await fn()
  } finally {
    restoring--
  }
}

/**
 * Sustituye todos los datos por los de la copia. Todo o nada: si algo falla, la base de datos y los archivos quedan
 * como estaban. Los archivos se escriben antes, sin tocar nunca uno que ya exista, y los que sobran se borran después.
 * `external`: la copia viene de fuera de la app, así que pasa a ser la última copia hecha.
 */
export async function restoreBackup(
  db: Db,
  files: FileStore,
  modules: BackupModule[],
  backup: ParsedBackup,
  opts: { external?: boolean; onProgress?: (done: number, total: number) => void } = {},
): Promise<void> {
  const known = new Map(modules.map((m) => [m.id, m]))

  // Comprobaciones previas: nada se toca si la copia no encaja.
  for (const [id, info] of Object.entries(backup.manifest.modules)) {
    const m = known.get(id)
    if (!m) continue // Módulo que esta versión de la app ya no tiene: se ignora.
    if (info.version > m.backup.version) {
      throw new BackupError('Esta copia se hizo con una versión más nueva de la app. Actualiza la app para importarla.')
    }
  }

  restoring++
  const written: string[] = []
  try {
    // 1. Archivos. El que ya está, con su mismo tamaño, se queda; si el tamaño no cuadra, el de la copia entra con otro
    // nombre y el de aquí no se toca hasta el final.
    const renamed = new Map<string, string>()
    const paths = backup.manifest.files
    const total = paths.reduce((n, p) => n + backup.file(p).size, 0)
    let done = 0
    for (const path of paths) {
      const { size, stream } = backup.file(path)
      const here = await files.stat(path)
      if (here?.size === size) {
        opts.onProgress?.((done += size), total)
        continue
      }
      const name = path.replace(/^attachments\//, '')
      const target = here ? await files.create(`${newId()}${/\.[a-z0-9]{1,8}$/i.exec(name)?.[0] ?? ''}`) : await files.create(name)
      const sink = buffered(target)
      try {
        await stream(async (b) => {
          await sink.write(b)
          opts.onProgress?.((done += b.length), total)
        })
        await sink.close()
      } catch (e) {
        await sink.abort().catch(() => {})
        throw e
      }
      written.push(target.path)
      if (target.path !== path) renamed.set(path, target.path)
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
      for (const [from, to] of renamed) await tx.run('UPDATE core_attachments SET storage_path = ? WHERE storage_path = ?', [to, from])
      if (opts.external) await setSetting(tx, LAST_BACKUP_KEY, backup.manifest.createdAt)
    })
  } catch (e) {
    for (const path of written) await files.remove(path).catch(() => {})
    throw e
  } finally {
    restoring--
  }

  // 3. Archivos que ya no referencia nadie. Si algo falla aquí, los datos ya están: se limpiarán otro día.
  try {
    const referenced = await referencedFiles(db)
    for (const path of await files.list()) {
      if (!referenced.has(path)) await files.remove(path)
    }
  } catch (e) {
    console.error(e)
  }
}

/** Archivos con alguna fila que los nombra, también las borradas (se pueden deshacer y viajan en la copia). */
export async function referencedFiles(db: Db): Promise<Set<string>> {
  const rows = await db.query<{ storage_path: string }>('SELECT DISTINCT storage_path FROM core_attachments')
  return new Set(rows.map((r) => r.storage_path))
}
