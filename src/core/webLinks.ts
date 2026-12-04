import type { Owner } from './attachments'
import type { Db } from './db/types'
import { newId, nowIso } from './util'

/**
 * Enlaces web de una ficha (el manual en la web del fabricante, la página del pedido).
 * Varios por ficha, con título. Se abren en el navegador del móvil: la app no se conecta.
 */
export interface WebLink {
  id: string
  owner: Owner
  title: string
  url: string
  position: number
  createdAt: string
}

interface WebLinkRow {
  id: string
  owner_module: string
  owner_type: string
  owner_id: string
  title: string
  url: string
  position: number
  created_at: string
}

const fromRow = (r: WebLinkRow): WebLink => ({
  id: r.id,
  owner: { module: r.owner_module, type: r.owner_type, id: r.owner_id },
  title: r.title,
  url: r.url,
  position: r.position,
  createdAt: r.created_at,
})

/** «fabricante.example/manual» → «https://fabricante.example/manual». null si no parece una dirección. */
export function normalizeUrl(text: string): string | null {
  const t = text.trim()
  if (!t || /\s/.test(t)) return null
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`
  try {
    const u = new URL(withScheme)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
    if (!u.hostname.includes('.') && u.hostname !== 'localhost') return null
    return u.toString()
  } catch {
    return null
  }
}

/** Primera dirección web que aparece en un texto (lo que llega al compartir un enlace). */
export function findUrl(text: string): string | null {
  const m = text.match(/https?:\/\/\S+/i) ?? text.match(/(?:^|\s)(www\.\S+)/i)
  return m ? normalizeUrl(m[1] ?? m[0]) : null
}

/** Título por defecto: el dominio sin «www.». */
export function titleFromUrl(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

export async function listWebLinks(db: Db, owner: Owner): Promise<WebLink[]> {
  const rows = await db.query<WebLinkRow>(
    `SELECT * FROM core_web_links WHERE owner_module = ? AND owner_type = ? AND owner_id = ? AND deleted_at IS NULL
     ORDER BY position, created_at`,
    [owner.module, owner.type, owner.id],
  )
  return rows.map(fromRow)
}

export async function addWebLink(db: Db, owner: Owner, input: { url: string; title?: string }): Promise<string> {
  const url = normalizeUrl(input.url)
  if (!url) throw new Error('La dirección no es válida')
  const id = newId()
  const now = nowIso()
  const [{ next }] = await db.query<{ next: number }>(
    `SELECT COALESCE(MAX(position), -1) + 1 AS next FROM core_web_links
     WHERE owner_module = ? AND owner_type = ? AND owner_id = ? AND deleted_at IS NULL`,
    [owner.module, owner.type, owner.id],
  )
  await db.run(
    `INSERT INTO core_web_links (id, owner_module, owner_type, owner_id, title, url, position, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, owner.module, owner.type, owner.id, input.title?.trim() || titleFromUrl(url), url, next, now, now],
  )
  return id
}

export async function updateWebLink(db: Db, id: string, input: { url?: string; title?: string }): Promise<void> {
  const rows = await db.query<WebLinkRow>('SELECT * FROM core_web_links WHERE id = ? AND deleted_at IS NULL', [id])
  const current = rows[0]
  if (!current) return
  const url = input.url === undefined ? current.url : normalizeUrl(input.url)
  if (!url) throw new Error('La dirección no es válida')
  await db.run('UPDATE core_web_links SET title = ?, url = ?, updated_at = ? WHERE id = ?', [
    input.title === undefined ? current.title : input.title.trim() || titleFromUrl(url),
    url,
    nowIso(),
    id,
  ])
}

/** Borrado lógico. */
export async function removeWebLink(db: Db, id: string): Promise<void> {
  const now = nowIso()
  await db.run('UPDATE core_web_links SET deleted_at = ?, updated_at = ? WHERE id = ?', [now, now, id])
}

export async function restoreWebLink(db: Db, id: string): Promise<void> {
  await db.run('UPDATE core_web_links SET deleted_at = NULL, updated_at = ? WHERE id = ?', [nowIso(), id])
}
