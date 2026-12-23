import type { Db } from '../../core/db/types'
import { formatDate, formatMoney } from '../../core/format'
import type { Owner } from '../../core/attachments'
import type { AppModule, LinkTarget, QuickFile } from '../../core/modules/types'
import type { Services } from '../../core/services'
import { addInsurance, frequencyInfo, insuranceRef, updateInsurance, type InsuranceInput, type InsuranceTerm } from './insurance'
import { vehicleRef, vehicleTitle, type Vehicle } from './repo'

/** «Hasta el 15 mar 2027»: cómo se nombra un periodo. */
export function termHeadline(t: Pick<InsuranceTerm, 'startsOn' | 'endsOn'>): string {
  if (t.endsOn) return `Hasta el ${formatDate(t.endsOn)}`
  return t.startsOn ? `Desde el ${formatDate(t.startsOn)}` : 'Sin fecha'
}

/** «35,00 € al mes» */
export const premiumText = (t: Pick<InsuranceTerm, 'premiumCents' | 'paymentFrequency'>) =>
  t.premiumCents == null ? null : `${formatMoney(t.premiumCents)} ${frequencyInfo(t.paymentFrequency).each}`

/**
 * El número al que llamar de lo escrito en «Teléfono de asistencia», o null si no hay ninguno («en la tarjeta»). Con
 * varios («900 000 000 / 600 000 000»), el primero; uno completo va antes que uno corto («24 h, 365 días: 900 000 000»).
 */
export function phoneToCall(text: string | null): string | null {
  const numbers = (text ?? '')
    .split(/\s[-–—]\s/)
    .flatMap((part) => part.match(/\+?\d[\d\s.()-]*/g) ?? [])
    .map((n) => n.replace(/[^\d+]/g, ''))
  const digits = (n: string) => n.replace('+', '').length
  return numbers.find((n) => digits(n) >= 9 && digits(n) <= 15) ?? numbers.find((n) => digits(n) >= 3 && digits(n) < 9) ?? null
}

/** «20,00 € más que el anterior», con lo del año. */
export function changeText(cents: number | null): string | null {
  if (cents == null) return null
  if (cents === 0) return 'Igual que el anterior'
  return `${formatMoney(Math.abs(cents))} ${cents > 0 ? 'más' : 'menos'} que el anterior`
}

/** Los papeles de cada periodo, por su id. Los guarda otro módulo: se piden por la capa de papeles. */
export async function papersByTerm(db: Db, modules: AppModule[], terms: InsuranceTerm[]): Promise<Record<string, LinkTarget[]>> {
  const providers = modules.flatMap((m) => (m.papers ? [m.papers] : []))
  const out: Record<string, LinkTarget[]> = {}
  for (const t of terms) out[t.id] = (await Promise.all(providers.map((p) => p.linkedTo(db, insuranceRef(t.id))))).flat()
  return out
}

/** Un papel que ya estaba guardado, con el módulo que lo guarda. */
export type ExistingPaper = LinkTarget & { module: string }

export interface TermToSave {
  vehicle: Vehicle
  /** El periodo que se corrige; null, uno nuevo (el primero o una renovación). */
  id: string | null
  input: InsuranceInput
  /** Papeles nuevos: se guardan juntos, como un documento de tipo «Seguro». */
  files: QuickFile[]
  /** Papeles que ya estaban guardados. */
  existing: ExistingPaper[]
}

/**
 * Guarda un periodo con sus papeles, todo o nada. Cada papel queda enlazado al vehículo, para que salga en su bloque
 * «Papeles», y al periodo, para saber de qué año es.
 */
export async function saveTerm({ db, files, modules }: Services, p: TermToSave): Promise<string> {
  return db.transaction(async (tx) => {
    const vehicleId = p.vehicle.item.id
    if (p.id) await updateInsurance(tx, p.id, p.input)
    const id = p.id ?? (await addInsurance(tx, vehicleId, p.input))
    const targets: Owner[] = [vehicleRef(vehicleId), insuranceRef(id)]
    if (p.files.length) {
      const provider = modules.find((m) => m.papers)?.papers
      if (!provider) throw new Error('No hay dónde guardar el papel')
      const title = ['Seguro', vehicleTitle(p.vehicle.item), p.input.endsOn?.slice(0, 4)].filter(Boolean).join(' · ')
      await provider.create({ db: tx, files }, { title, type: 'insurance', issuer: p.input.insurer, personId: p.vehicle.item.personId, files: p.files }, targets)
    }
    for (const paper of p.existing) {
      const provider = modules.find((m) => m.id === paper.module)?.papers
      for (const target of targets) await provider?.link(tx, paper.ref, target)
    }
    return id
  })
}
