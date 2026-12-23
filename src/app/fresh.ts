import type { Db } from '../core/db/types'
import { REMINDERS_SCHEDULED_KEY } from '../core/reminders'

/**
 * Lo que solo existe si lo ha puesto el usuario, también borrado (lo de serie no cuenta: los tipos y categorías de
 * serie, la casa entera y «Guardado»). Si no hay nada, la app está recién instalada (encargo 004, la mudanza). La lista
 * de avisos programados es lo único que la app escribe por su cuenta en los ajustes, y solo si hay algo que avisar.
 */
const USER_DATA = [
  'SELECT COUNT(*) AS n FROM core_people',
  'SELECT COUNT(*) AS n FROM core_attachments',
  'SELECT COUNT(*) AS n FROM core_web_links',
  `SELECT COUNT(*) AS n FROM core_settings WHERE key <> '${REMINDERS_SCHEDULED_KEY}'`,
  'SELECT COUNT(*) AS n FROM inv_items',
  "SELECT COUNT(*) AS n FROM inv_locations WHERE kind = 'room'",
  'SELECT COUNT(*) AS n FROM inv_categories WHERE builtin = 0',
  'SELECT COUNT(*) AS n FROM home_floors',
  'SELECT COUNT(*) AS n FROM doc_folders',
  'SELECT COUNT(*) AS n FROM doc_documents',
  'SELECT COUNT(*) AS n FROM doc_types WHERE builtin = 0',
] as const

/** ¿La app está sin estrenar? Entonces Inicio ofrece traer una copia de la app de antes. */
export async function isFreshInstall(db: Db): Promise<boolean> {
  for (const sql of USER_DATA) {
    const [row] = await db.query<{ n: number }>(sql)
    if (Number(row?.n ?? 0) > 0) return false
  }
  return true
}
