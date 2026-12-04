import { isTagColor, TAG_COLORS, type TagColor } from './colors'
import type { Db } from './db/types'
import { newId, nowIso } from './util'

/**
 * Personas de casa (nombre y color). Son del núcleo porque las usan Documentos y los
 * módulos que vengan. Ver docs/decisiones/0009-modulo-documentos.md.
 */
export interface Person {
  id: string
  name: string
  color: TagColor
  position: number
}

interface PersonRow {
  id: string
  name: string
  color: string
  position: number
}

const fromRow = (r: PersonRow): Person => ({ ...r, color: isTagColor(r.color) ? r.color : 'blue' })

export async function listPeople(db: Db): Promise<Person[]> {
  const rows = await db.query<PersonRow>(
    'SELECT id, name, color, position FROM core_people WHERE deleted_at IS NULL ORDER BY position, name',
  )
  return rows.map(fromRow)
}

export async function getPerson(db: Db, id: string): Promise<Person | null> {
  const rows = await db.query<PersonRow>(
    'SELECT id, name, color, position FROM core_people WHERE id = ? AND deleted_at IS NULL',
    [id],
  )
  return rows[0] ? fromRow(rows[0]) : null
}

export async function createPerson(db: Db, name: string, color?: TagColor): Promise<string> {
  const trimmed = name.trim()
  if (!trimmed) throw new Error('La persona necesita un nombre')
  const id = newId()
  const now = nowIso()
  const [{ next, count }] = await db.query<{ next: number; count: number }>(
    'SELECT COALESCE(MAX(position), -1) + 1 AS next, COUNT(*) AS count FROM core_people WHERE deleted_at IS NULL',
  )
  // Sin color elegido, el siguiente de la lista para que no se repitan.
  const chosen = color ?? TAG_COLORS[count % TAG_COLORS.length]
  await db.run(
    'INSERT INTO core_people (id, name, color, position, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
    [id, trimmed, chosen, next, now, now],
  )
  return id
}

export async function updatePerson(db: Db, id: string, patch: { name?: string; color?: TagColor }): Promise<void> {
  const current = await getPerson(db, id)
  if (!current) return
  await db.run('UPDATE core_people SET name = ?, color = ?, updated_at = ? WHERE id = ?', [
    patch.name?.trim() || current.name,
    patch.color && isTagColor(patch.color) ? patch.color : current.color,
    nowIso(),
    id,
  ])
}

export async function reorderPeople(db: Db, orderedIds: string[]): Promise<void> {
  await db.transaction(async (tx) => {
    const now = nowIso()
    for (const [index, id] of orderedIds.entries()) {
      await tx.run('UPDATE core_people SET position = ?, updated_at = ? WHERE id = ?', [index, now, id])
    }
  })
}

/**
 * Borrado lógico. Lo que tuviera asignada a esa persona conserva el id: deja de mostrarse
 * su nombre, pero no se pierde nada y se puede restaurar.
 */
export async function removePerson(db: Db, id: string): Promise<void> {
  const now = nowIso()
  await db.run('UPDATE core_people SET deleted_at = ?, updated_at = ? WHERE id = ?', [now, now, id])
}

export async function restorePerson(db: Db, id: string): Promise<void> {
  await db.run('UPDATE core_people SET deleted_at = NULL, updated_at = ? WHERE id = ?', [nowIso(), id])
}
