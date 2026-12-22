import { expect, it } from 'vitest'
import { LAST_BACKUP_KEY } from '../core/backup'
import { setSetting } from '../core/settings'
import { createItem } from '../modules/inventory/repo'
import { createTestDb } from '../test/db'
import { backupReminder, backupState } from './backupReminder'

const day = (d: string) => `${d}T10:00:00.000Z`

it('nunca se ha hecho: a los 30 días de lo primero que se guardó', () => {
  const s = { last: null, first: day('2026-11-01'), changed: day('2026-11-01') }
  expect(backupReminder(s, '2026-11-30')).toBeNull()
  expect(backupReminder(s, '2026-12-01')).toBe('Aún no has hecho ninguna copia')
})

it('con una copia: a los 30 días, y solo si hay algo nuevo desde entonces', () => {
  const s = { last: day('2026-11-01'), first: day('2026-10-01'), changed: day('2026-11-02') }
  expect(backupReminder(s, '2026-11-30')).toBeNull()
  expect(backupReminder(s, '2026-12-01')).toBe('Hace 30 días de tu última copia')
  expect(backupReminder({ ...s, changed: day('2026-10-20') }, '2027-06-01')).toBeNull()
})

it('ni lo de serie ni los ajustes cuentan como algo guardado; una cosa, sí', async () => {
  const db = await createTestDb()
  await setSetting(db, 'reminders', { enabled: true })
  expect(await backupState(db)).toEqual({ last: null, first: null, changed: null })
  expect(backupReminder(await backupState(db), '2099-01-01')).toBeNull()
  await createItem(db, 'home', { name: 'Horno' })
  await setSetting(db, LAST_BACKUP_KEY, '2026-11-01T10:00:00.000Z')
  const s = await backupState(db)
  expect(s.last).toBe('2026-11-01T10:00:00.000Z')
  expect(s.first).not.toBeNull()
  expect(s.changed).not.toBeNull()
})
