import type { Owner } from '../../core/attachments'
import type { Db } from '../../core/db/types'
import { getSetting, setSetting } from '../../core/settings'

/**
 * La vivienda en sí: fecha de compra y notas. Hay una sola vivienda; se guarda en ajustes.
 * Sus papeles (escrituras, hipoteca…) están en Documentos, enlazados a este dueño fijo.
 */
export interface Dwelling {
  name: string
  purchaseDate: string | null
  notes: string
}

const KEY = 'home.dwelling'
const DEFAULT: Dwelling = { name: 'Mi casa', purchaseDate: null, notes: '' }

export const DWELLING_OWNER: Owner = { module: 'home', type: 'dwelling', id: 'main' }

export async function getDwelling(db: Db): Promise<Dwelling> {
  return { ...DEFAULT, ...(await getSetting<Partial<Dwelling>>(db, KEY, {})) }
}

export async function saveDwelling(db: Db, d: Dwelling): Promise<void> {
  await setSetting(db, KEY, { ...d, name: d.name.trim() || DEFAULT.name, notes: d.notes.trim() })
}
