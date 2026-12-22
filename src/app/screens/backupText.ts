import { BackupError } from '../../core/backup'

/** «Creando copia… 45 %» */
export const percent = (verb: string, done: number, total: number) => (total ? `${verb} ${Math.min(100, Math.floor((done / total) * 100))} %` : verb)

/** Lo que se le dice a quien usa la app cuando falla una copia. */
export function backupErrorText(e: unknown, fallback: string): string {
  if (e instanceof BackupError) return e.message
  if (/ENOSPC|no space|quota/i.test(String(e))) return 'No queda sitio en el móvil. Tus datos no han cambiado.'
  return fallback
}
