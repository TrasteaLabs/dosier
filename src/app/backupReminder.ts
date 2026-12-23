import { LAST_BACKUP_KEY } from '../core/backup'
import type { Db } from '../core/db/types'
import { getSetting } from '../core/settings'
import { daysBetween, localDay } from '../core/util'

/**
 * El recordatorio de la copia en Inicio (encargo 005): una línea neutra si hace 30 días o más de la última copia (o de
 * lo primero que se guardó, si no hay ninguna) y desde entonces se ha creado o cambiado algo. Los ajustes no cuentan, ni
 * lo que trae la app de serie.
 */
export const BACKUP_REMINDER_DAYS = 30

const WATCHED = [
  'core_attachments',
  'core_links',
  'core_people',
  'core_web_links',
  'inv_items',
  "inv_locations WHERE kind = 'room'",
  'inv_categories WHERE builtin = 0',
  'home_floors',
  'home_room_shapes',
  'home_openings',
  'veh_details',
  'veh_events',
  'doc_folders',
  'doc_documents',
  'doc_types WHERE builtin = 0',
] as const

export interface BackupState {
  /** Última copia guardada fuera (marca ISO), o null si no hay ninguna. */
  last: string | null
  /** Cuándo se guardó lo primero y cuándo se cambió algo por última vez (marcas ISO). */
  first: string | null
  changed: string | null
}

export async function backupState(db: Db): Promise<BackupState> {
  const last = await getSetting<string | null>(db, LAST_BACKUP_KEY, null)
  const [row] = await db.query<{ first: string | null; changed: string | null }>(
    `SELECT MIN(created_at) AS first, MAX(updated_at) AS changed FROM (${WATCHED.map((t) => `SELECT created_at, updated_at FROM ${t}`).join(' UNION ALL ')})`,
  )
  return { last, first: row?.first ?? null, changed: row?.changed ?? null }
}

/** El texto de la línea, o null si no hace falta recordar nada. */
export function backupReminder(s: BackupState, today: string): string | null {
  const since = s.last ?? s.first
  if (!since || !s.changed) return null
  const days = daysBetween(localDay(since), today)
  if (days < BACKUP_REMINDER_DAYS) return null
  if (!s.last) return 'Aún no has hecho ninguna copia'
  return s.changed > s.last ? `Hace ${days} días de tu última copia` : null
}
