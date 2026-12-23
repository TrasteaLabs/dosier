import { addYears } from '../../core/util'
import type { VehicleEvent } from './events'
import { yearlyCents, type InsuranceTerm } from './insurance'

/**
 * Lo que cuesta un vehículo cada año: sus apuntes y su seguro (encargo 007, arreglo 1). Es el único sitio que suma, para
 * que el resumen del año y la lista del historial den siempre la misma cifra.
 */

/** El seguro de un periodo como gasto: entero en el año en que empieza. */
export interface InsuranceCost {
  term: InsuranceTerm
  /** Cuándo empieza el periodo; sin esa fecha, un año antes de que acabe. */
  date: string
  cents: number
}

/** Los periodos que cuentan: con cuota y con alguna fecha. Del más reciente al más antiguo. */
export function insuranceCosts(terms: InsuranceTerm[]): InsuranceCost[] {
  const out: InsuranceCost[] = []
  for (const term of terms) {
    const cents = yearlyCents(term)
    const date = term.startsOn ?? (term.endsOn ? addYears(term.endsOn, -1) : null)
    if (cents != null && date) out.push({ term, date, cents })
  }
  return out.sort((a, b) => b.date.localeCompare(a.date))
}

export type HistoryEntry = { date: string; event: VehicleEvent } | { date: string; insurance: InsuranceCost }

export interface HistoryYear {
  year: number
  /** Los apuntes y el seguro del año, del más reciente al más antiguo. */
  entries: HistoryEntry[]
  /** Todo lo gastado, con el seguro. */
  spentCents: number
  /** La parte que es seguro. */
  insuranceCents: number
}

/** El historial por años, del más reciente al más antiguo. Solo salen los años con algo. */
export function historyYears(events: VehicleEvent[], insurance: InsuranceCost[]): HistoryYear[] {
  const entries: HistoryEntry[] = [...events.map((event) => ({ date: event.date, event })), ...insurance.map((i) => ({ date: i.date, insurance: i }))]
  const years = new Map<number, HistoryYear>()
  // El orden es estable: el mismo día, los apuntes siguen como venían y el seguro va detrás.
  for (const entry of entries.sort((a, b) => b.date.localeCompare(a.date))) {
    const year = Number(entry.date.slice(0, 4))
    const y = years.get(year) ?? { year, entries: [], spentCents: 0, insuranceCents: 0 }
    years.set(year, y)
    y.entries.push(entry)
    if ('insurance' in entry) y.insuranceCents += entry.insurance.cents
    y.spentCents += 'insurance' in entry ? entry.insurance.cents : (entry.event.costCents ?? 0)
  }
  return [...years.values()]
}
