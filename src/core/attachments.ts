import type { Db } from './db/types'
import { extensionFor, type FileSource, type FileStore } from './files/types'
import { newId, nowIso } from './util'

export interface Owner {
  module: string
  type: string
  id: string
}

export interface Attachment {
  id: string
  owner: Owner
  kind: string
  title: string
  fileName: string
  mimeType: string
  sizeBytes: number
  storagePath: string
  /** Foto principal de su ficha (como mucho una por ficha). */
  isCover: boolean
  createdAt: string
}

interface AttachmentRow {
  id: string
  owner_module: string
  owner_type: string
  owner_id: string
  kind: string
  title: string
  file_name: string
  mime_type: string
  size_bytes: number
  storage_path: string
  is_cover: number
  created_at: string
}

const fromRow = (r: AttachmentRow): Attachment => ({
  id: r.id,
  owner: { module: r.owner_module, type: r.owner_type, id: r.owner_id },
  kind: r.kind,
  title: r.title,
  fileName: r.file_name,
  mimeType: r.mime_type,
  sizeBytes: r.size_bytes,
  storagePath: r.storage_path,
  isCover: !!r.is_cover,
  createdAt: r.created_at,
})

export const isImage = (a: Pick<Attachment, 'mimeType'>) => a.mimeType.startsWith('image/')

/** Título por defecto a partir del nombre de archivo: sin extensión y con guiones como espacios. */
export function titleFromFileName(fileName: string): string {
  const base = fileName.replace(/\.[a-z0-9]{1,8}$/i, '').replace(/[_-]+/g, ' ').trim()
  return base ? base.charAt(0).toUpperCase() + base.slice(1) : 'Archivo'
}

export async function listAttachments(db: Db, owner: Owner): Promise<Attachment[]> {
  const rows = await db.query<AttachmentRow>(
    `SELECT * FROM core_attachments
     WHERE owner_module = ? AND owner_type = ? AND owner_id = ? AND deleted_at IS NULL
     ORDER BY created_at`,
    [owner.module, owner.type, owner.id],
  )
  return rows.map(fromRow)
}

export async function countAttachments(db: Db, owner: Owner): Promise<number> {
  const rows = await db.query<{ n: number }>(
    `SELECT COUNT(*) AS n FROM core_attachments
     WHERE owner_module = ? AND owner_type = ? AND owner_id = ? AND deleted_at IS NULL`,
    [owner.module, owner.type, owner.id],
  )
  return rows[0]?.n ?? 0
}

export async function getAttachment(db: Db, id: string): Promise<Attachment | null> {
  const rows = await db.query<AttachmentRow>('SELECT * FROM core_attachments WHERE id = ? AND deleted_at IS NULL', [id])
  return rows[0] ? fromRow(rows[0]) : null
}

export interface NewAttachment {
  owner: Owner
  kind: string
  title?: string
  fileName: string
  mimeType: string
  source: FileSource
  /** Marcarla como foto principal de la ficha (sustituye a la anterior). */
  cover?: boolean
}

/** Guarda el archivo en el almacén y lo registra. Si falla el registro, se borra el archivo. */
export async function addAttachment(db: Db, files: FileStore, input: NewAttachment): Promise<Attachment> {
  const id = newId()
  const { path, size } = await files.save(input.source, `${id}.${extensionFor(input.fileName, input.mimeType)}`)
  const now = nowIso()
  const title = input.title?.trim() || titleFromFileName(input.fileName)
  try {
    await db.run(
      `INSERT INTO core_attachments
       (id, owner_module, owner_type, owner_id, kind, title, file_name, mime_type, size_bytes, storage_path, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, input.owner.module, input.owner.type, input.owner.id, input.kind, title, input.fileName, input.mimeType, size, path, now, now],
    )
  } catch (error) {
    await files.remove(path)
    throw error
  }
  if (input.cover) await setCover(db, id, true)
  return (await getAttachment(db, id))!
}

/**
 * Adjunta varios archivos de una vez (lo capturado al añadir o lo recibido de otra app). Con
 * `coverFirstImage`, la primera imagen pasa a ser la foto principal si la ficha aún no tiene.
 */
export async function addFiles(
  db: Db,
  files: FileStore,
  owner: Owner,
  list: { fileName: string; mimeType: string; source: FileSource; title?: string }[],
  opts: { kind: (f: { fileName: string; mimeType: string }) => string; coverFirstImage?: boolean },
): Promise<Attachment[]> {
  const out: Attachment[] = []
  let cover = !!opts.coverFirstImage && !(await getCover(db, owner))
  for (const f of list) {
    const isPhoto = f.mimeType.startsWith('image/')
    out.push(
      await addAttachment(db, files, {
        owner,
        kind: opts.kind(f),
        title: f.title,
        fileName: f.fileName,
        mimeType: f.mimeType,
        source: f.source,
        cover: cover && isPhoto,
      }),
    )
    if (isPhoto) cover = false
  }
  return out
}

/** Marca (o desmarca) una imagen como foto principal de su ficha. Solo puede haber una. */
export async function setCover(db: Db, id: string, cover: boolean): Promise<void> {
  const a = await getAttachment(db, id)
  if (!a) return
  const now = nowIso()
  await db.transaction(async (tx) => {
    if (cover) {
      await tx.run(
        `UPDATE core_attachments SET is_cover = 0, updated_at = ?
         WHERE owner_module = ? AND owner_type = ? AND owner_id = ? AND is_cover = 1 AND id <> ?`,
        [now, a.owner.module, a.owner.type, a.owner.id, id],
      )
    }
    await tx.run('UPDATE core_attachments SET is_cover = ?, updated_at = ? WHERE id = ?', [cover ? 1 : 0, now, id])
  })
}

/** Fotos principales de las fichas de un tipo, por id de la ficha. */
export async function listCovers(db: Db, module: string, type: string): Promise<Map<string, Attachment>> {
  const rows = await db.query<AttachmentRow>(
    `SELECT * FROM core_attachments
     WHERE owner_module = ? AND owner_type = ? AND is_cover = 1 AND deleted_at IS NULL`,
    [module, type],
  )
  return new Map(rows.map((r) => [r.owner_id, fromRow(r)]))
}

export async function getCover(db: Db, owner: Owner): Promise<Attachment | null> {
  const rows = await db.query<AttachmentRow>(
    `SELECT * FROM core_attachments
     WHERE owner_module = ? AND owner_type = ? AND owner_id = ? AND is_cover = 1 AND deleted_at IS NULL LIMIT 1`,
    [owner.module, owner.type, owner.id],
  )
  return rows[0] ? fromRow(rows[0]) : null
}

export async function updateAttachment(db: Db, id: string, patch: { title?: string; kind?: string }): Promise<void> {
  const current = await getAttachment(db, id)
  if (!current) return
  await db.run('UPDATE core_attachments SET title = ?, kind = ?, updated_at = ? WHERE id = ?', [
    patch.title?.trim() || current.title,
    patch.kind ?? current.kind,
    nowIso(),
    id,
  ])
}

/** Borrado lógico: el archivo se conserva (y viaja en la copia de seguridad). */
export async function removeAttachment(db: Db, id: string): Promise<void> {
  const now = nowIso()
  await db.run('UPDATE core_attachments SET deleted_at = ?, updated_at = ? WHERE id = ?', [now, now, id])
}

/** Deshace el borrado. Si era la foto principal y ya hay otra, vuelve como una más. */
export async function restoreAttachment(db: Db, id: string): Promise<void> {
  await db.run(
    `UPDATE core_attachments SET deleted_at = NULL, updated_at = ?,
       is_cover = CASE WHEN EXISTS (
         SELECT 1 FROM core_attachments o WHERE o.owner_module = core_attachments.owner_module AND o.owner_type = core_attachments.owner_type
           AND o.owner_id = core_attachments.owner_id AND o.is_cover = 1 AND o.deleted_at IS NULL AND o.id <> core_attachments.id
       ) THEN 0 ELSE is_cover END
     WHERE id = ?`,
    [nowIso(), id],
  )
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB']
  let value = bytes / 1024
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit++
  }
  return `${value.toLocaleString('es-ES', { maximumFractionDigits: value < 10 ? 1 : 0 })} ${units[unit]}`
}
