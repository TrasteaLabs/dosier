import { beforeEach, describe, expect, it } from 'vitest'
import { createTestDb } from '../../test/db'
import type { Db } from '../../core/db/types'
import { addEvent, listEvents, yearSummary } from './events'
import { addInsurance, deleteInsurance, listInsurance, type InsuranceInput } from './insurance'
import { createVehicle } from './repo'
import { historyYears, insuranceCosts } from './yearCosts'

let db: Db
let car: string
beforeEach(async () => {
  db = await createTestDb()
  car = await createVehicle(db, { name: 'Coche' })
})

const costs = async () => insuranceCosts(await listInsurance(db, car))
const years = async () => historyYears(await listEvents(db, car), await costs())
const summary = async (year: number) => yearSummary(await listEvents(db, car), await costs(), year)
const insure = (input: InsuranceInput) => addInsurance(db, car, input)
/** Año, total y parte del seguro. */
const totals = async () => (await years()).map((y) => [y.year, y.spentCents, y.insuranceCents])

describe('el seguro en los gastos del año', () => {
  it('sin seguro, solo cuentan los apuntes', async () => {
    await addEvent(db, car, { date: '2026-02-01', type: 'service', costCents: 10_000 })
    await addEvent(db, car, { date: '2026-05-01', type: 'odometer', km: 1_000 })
    expect(await totals()).toEqual([[2026, 10_000, 0]])
    expect(await summary(2026)).toMatchObject({ spentCents: 10_000, insuranceCents: 0, previousSpentCents: null })
  })

  it('cuenta entero en el año en que empieza, aunque acabe en el siguiente', async () => {
    await insure({ premiumCents: 42_000, startsOn: '2026-12-31', endsOn: '2027-12-31' })
    expect(await totals()).toEqual([[2026, 42_000, 42_000]])
    expect(await summary(2027)).toMatchObject({ spentCents: 0, insuranceCents: 0, previousSpentCents: 42_000 })
  })

  it('sin fecha de inicio, un año antes de la de fin', async () => {
    await insure({ premiumCents: 42_000, endsOn: '2027-03-15' })
    await insure({ premiumCents: 40_000, endsOn: '2024-02-29' })
    expect((await costs()).map((c) => c.date)).toEqual(['2026-03-15', '2023-02-28'])
    expect(await totals()).toEqual([
      [2026, 42_000, 42_000],
      [2023, 40_000, 40_000],
    ])
  })

  it('no cuentan el que no tiene cuota, el que no tiene ninguna fecha ni el borrado', async () => {
    await insure({ insurer: 'Aseguradora de ejemplo', startsOn: '2026-03-15', endsOn: '2027-03-15' })
    await insure({ premiumCents: 42_000 })
    await deleteInsurance(db, await insure({ premiumCents: 42_000, startsOn: '2026-03-15' }))
    expect(await totals()).toEqual([])
    expect(await summary(2026)).toMatchObject({ spentCents: 0, insuranceCents: 0, previousSpentCents: null })
  })

  it('dos que empiezan el mismo año suman los dos', async () => {
    await insure({ premiumCents: 42_000, startsOn: '2026-01-10', endsOn: '2026-06-10' })
    await insure({ premiumCents: 50_000, startsOn: '2026-06-10', endsOn: '2027-06-10' })
    expect(await totals()).toEqual([[2026, 92_000, 92_000]])
  })

  it('pagado cada mes, cuenta lo de todo el año', async () => {
    await insure({ premiumCents: 3_500, paymentFrequency: 'monthly', startsOn: '2026-03-15' })
    expect((await summary(2026)).spentCents).toBe(42_000)
  })

  it('un año con seguro y sin apuntes también sale, y se ordena por fecha entre los apuntes', async () => {
    await addEvent(db, car, { date: '2026-02-01', type: 'service', costCents: 10_000 })
    await addEvent(db, car, { date: '2026-08-01', type: 'repair', costCents: 5_000 })
    await insure({ premiumCents: 40_000, startsOn: '2025-03-15', endsOn: '2026-03-15' })
    await insure({ premiumCents: 42_000, startsOn: '2026-03-15', endsOn: '2027-03-15' })
    expect(await totals()).toEqual([
      [2026, 57_000, 42_000],
      [2025, 40_000, 40_000],
    ])
    expect((await years())[0].entries.map((e) => e.date)).toEqual(['2026-08-01', '2026-03-15', '2026-02-01'])
    expect(await summary(2026)).toMatchObject({ spentCents: 57_000, insuranceCents: 42_000, previousSpentCents: 40_000 })
  })
})
