import type { Owner } from './attachments'
import type { Db } from './db/types'
import { newId, nowIso } from './util'

/**
 * Enlaces entre fichas de módulos distintos (p. ej. el seguro → el coche). Así un módulo no
 * lee las tablas de otro. Cada extremo se guarda como `módulo:tipo:id`.
 * Ver docs/decisiones/0007-app-contenedor-de-modulos.md.
 */
export type Ref = Owner

export interface Link {
  id: string
  from: Ref
  to: Ref
  relation: string
  note: string | null
  createdAt: string
}

interface LinkRow {
  id: string
  from_ref: string
  to_ref: string
  relation: string
  note: string | null
  created_at: string
}

export const refKey = (r: Ref): string => `${r.module}:${r.type}:${r.id}`

export function parseRef(key: string): Ref | null {
  const [module, type, ...rest] = key.split(':')
  const id = rest.join(':')
  return module && type && id ? { module, type, id } : null
}

const fromRow = (r: LinkRow): Link | null => {
  const from = parseRef(r.from_ref)
  const to = parseRef(r.to_ref)
  return from && to ? { id: r.id, from, to, relation: r.relation, note: r.note, createdAt: r.created_at } : null
}

const rowsToLinks = (rows: LinkRow[]) => rows.map(fromRow).filter((l): l is Link => l !== null)

/** Crea el enlace si no existe ya uno igual (mismos extremos y relación). Devuelve su id. */
export async function addLink(db: Db, from: Ref, to: Ref, relation = 'related', note?: string): Promise<string> {
  const existing = await db.query<{ id: string }>(
    'SELECT id FROM core_links WHERE from_ref = ? AND to_ref = ? AND relation = ? AND deleted_at IS NULL LIMIT 1',
    [refKey(from), refKey(to), relation],
  )
  if (existing[0]) return existing[0].id
  const id = newId()
  const now = nowIso()
  await db.run(
    'INSERT INTO core_links (id, from_ref, to_ref, relation, note, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [id, refKey(from), refKey(to), relation, note?.trim() || null, now, now],
  )
  return id
}

/** Enlaces que salen de una ficha. */
export async function linksFrom(db: Db, from: Ref): Promise<Link[]> {
  return rowsToLinks(
    await db.query<LinkRow>('SELECT * FROM core_links WHERE from_ref = ? AND deleted_at IS NULL ORDER BY created_at', [
      refKey(from),
    ]),
  )
}

/** Enlaces que llegan a una ficha, opcionalmente solo desde un módulo y tipo. */
export async function linksTo(db: Db, to: Ref, fromModule?: string, fromType?: string): Promise<Link[]> {
  const links = rowsToLinks(
    await db.query<LinkRow>('SELECT * FROM core_links WHERE to_ref = ? AND deleted_at IS NULL ORDER BY created_at', [
      refKey(to),
    ]),
  )
  return links.filter((l) => (!fromModule || l.from.module === fromModule) && (!fromType || l.from.type === fromType))
}

/** Borrado lógico de un enlace. */
export async function removeLink(db: Db, id: string): Promise<void> {
  const now = nowIso()
  await db.run('UPDATE core_links SET deleted_at = ?, updated_at = ? WHERE id = ?', [now, now, id])
}
