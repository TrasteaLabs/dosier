import { beforeEach, describe, expect, it } from 'vitest'
import { createTestDb } from '../../test/db'
import type { Db } from '../../core/db/types'
import { createVehicle, EMPTY_VEHICLE_DETAILS, getVehicle, updateVehicle } from './repo'
import {
  addInsurance,
  convertInsuranceDates,
  deleteInsurance,
  getInsurance,
  listInsurance,
  listInsurers,
  restoreInsurance,
  updateInsurance,
  yearlyCents,
  yearlyChange,
  type InsuranceInput,
} from './insurance'

let db: Db
let car: string
beforeEach(async () => {
  db = await createTestDb()
  car = await createVehicle(db, { name: 'Coche' })
})

const until = async (id = car) => (await getVehicle(db, id))!.details.insuranceUntil
const ends = async () => (await listInsurance(db, car)).map((t) => t.endsOn)

describe('el seguro, año a año', () => {
  it('guarda un periodo con todos sus datos', async () => {
    const id = await addInsurance(db, car, {
      insurer: ' Aseguradora de ejemplo ',
      policyNumber: 'EJ-0001/22',
      coverage: 'comprehensive',
      excessCents: 30_000,
      assistancePhone: '900 000 000',
      premiumCents: 10_550,
      paymentFrequency: 'quarterly',
      startsOn: '2026-03-15',
      endsOn: '2027-03-15',
      notes: 'Con coche de sustitución',
    })
    expect(await getInsurance(db, id)).toMatchObject({
      vehicleId: car,
      insurer: 'Aseguradora de ejemplo',
      policyNumber: 'EJ-0001/22',
      coverage: 'comprehensive',
      excessCents: 30_000,
      assistancePhone: '900 000 000',
      premiumCents: 10_550,
      paymentFrequency: 'quarterly',
      startsOn: '2026-03-15',
      endsOn: '2027-03-15',
      notes: 'Con coche de sustitución',
    })
    expect(await listInsurers(db)).toEqual(['Aseguradora de ejemplo'])
  })

  it('sin periodos no hay fecha; con uno sin fecha, tampoco', async () => {
    expect(await until()).toBeNull()
    const id = await addInsurance(db, car, { insurer: 'Aseguradora de ejemplo' })
    expect(await until()).toBeNull()
    expect((await listInsurance(db, car))[0].id).toBe(id)
  })

  it('basta con la fecha de fin, y renovar añade otro sin tocar el anterior', async () => {
    const first = await addInsurance(db, car, { endsOn: '2026-03-15' })
    const before = await getInsurance(db, first)
    await addInsurance(db, car, { endsOn: '2027-03-15', premiumCents: 40_000 })
    expect(await until()).toBe('2027-03-15')
    expect(await getInsurance(db, first)).toEqual(before)
    expect(await ends()).toEqual(['2027-03-15', '2026-03-15'])
  })

  it('manda el que acaba más tarde, no el último apuntado; uno sin fecha no lo quita', async () => {
    await addInsurance(db, car, { endsOn: '2027-03-15' })
    await addInsurance(db, car, { endsOn: '2025-03-15' })
    await addInsurance(db, car, { insurer: 'Otra' })
    expect(await until()).toBe('2027-03-15')
    expect(await ends()).toEqual(['2027-03-15', '2025-03-15', null])
  })

  it('dos que acaban el mismo día: el vigente es el último que entró, y al borrarlo queda la misma fecha', async () => {
    await addInsurance(db, car, { insurer: 'Primera', endsOn: '2027-03-15' })
    const second = await addInsurance(db, car, { insurer: 'Segunda', endsOn: '2027-03-15' })
    await db.run(`UPDATE veh_insurance_terms SET created_at = '2026-03-01T10:00:00.000Z'`)
    expect((await listInsurance(db, car)).map((t) => t.insurer)).toEqual(['Segunda', 'Primera'])
    await deleteInsurance(db, second)
    expect((await listInsurance(db, car)).map((t) => t.insurer)).toEqual(['Primera'])
    expect(await until()).toBe('2027-03-15')
  })

  it('borrar el vigente devuelve la fecha del anterior, y deshacerlo, la suya', async () => {
    const old = await addInsurance(db, car, { endsOn: '2026-03-15' })
    const current = await addInsurance(db, car, { endsOn: '2027-03-15' })
    const deletedAt = await deleteInsurance(db, current)
    expect(await until()).toBe('2026-03-15')
    await restoreInsurance(db, current, deletedAt!)
    expect(await until()).toBe('2027-03-15')
    // Borrados los dos, se queda sin fecha.
    await deleteInsurance(db, old)
    await deleteInsurance(db, current)
    expect(await until()).toBeNull()
    expect(await db.query('SELECT id FROM veh_insurance_terms')).toHaveLength(2)
  })

  it('corregir una fecha hacia atrás cambia el vigente; quitarla, también', async () => {
    await addInsurance(db, car, { endsOn: '2026-03-15' })
    const wrong = await addInsurance(db, car, { endsOn: '2072-03-15' })
    await updateInsurance(db, wrong, { endsOn: '2027-03-15' })
    expect(await until()).toBe('2027-03-15')
    await updateInsurance(db, wrong, { endsOn: '2025-03-15' })
    expect(await until()).toBe('2026-03-15')
    await updateInsurance(db, wrong, { endsOn: null })
    expect(await until()).toBe('2026-03-15')
  })

  it('editar otros datos del vehículo no toca la fecha, aunque traigan una vieja', async () => {
    await addInsurance(db, car, { endsOn: '2027-03-15' })
    await updateVehicle(db, car, { name: 'Coche' }, { ...EMPTY_VEHICLE_DETAILS, plate: '0000 AEI', insuranceUntil: '2020-01-01' })
    expect(await until()).toBe('2027-03-15')
  })

  it('un vehículo dado de alta con fecha tiene su primer periodo, y cada vehículo lleva los suyos', async () => {
    const moto = await createVehicle(db, { name: 'Moto' }, { ...EMPTY_VEHICLE_DETAILS, insuranceUntil: '2027-01-02' })
    await addInsurance(db, car, { endsOn: '2028-03-15' })
    expect(await until(moto)).toBe('2027-01-02')
    expect((await listInsurance(db, moto)).map((t) => t.endsOn)).toEqual(['2027-01-02'])
  })

  it('un periodo borrado no vuelve al repetir la conversión', async () => {
    await deleteInsurance(db, await addInsurance(db, car, { endsOn: '2027-03-15' }))
    await db.run(`UPDATE veh_details SET insurance_until = '2027-03-15' WHERE item_id = ?`, [car])
    await convertInsuranceDates(db)
    expect(await listInsurance(db, car)).toEqual([])
  })
})

describe('lo que cuesta', () => {
  it('al año, según cada cuánto se paga; sin decirlo, la cuota es la del año', () => {
    const cost = (paymentFrequency: InsuranceInput['paymentFrequency'], premiumCents: number | null = 10_050) =>
      yearlyCents({ premiumCents, paymentFrequency: paymentFrequency ?? null })
    expect(cost('yearly')).toBe(10_050)
    expect(cost('half_yearly')).toBe(20_100)
    expect(cost('quarterly')).toBe(40_200)
    expect(cost('monthly')).toBe(120_600)
    expect(cost(null)).toBe(10_050)
    expect(cost('monthly', null)).toBeNull()
    expect(cost('monthly', 0)).toBe(0)
  })

  it('la diferencia se hace con lo del año, y sin cuota en uno de los dos no hay', async () => {
    await addInsurance(db, car, { endsOn: '2024-03-15', premiumCents: 36_000 })
    await addInsurance(db, car, { endsOn: '2025-03-15' })
    await addInsurance(db, car, { endsOn: '2026-03-15', premiumCents: 40_000, paymentFrequency: 'yearly' })
    await addInsurance(db, car, { endsOn: '2027-03-15', premiumCents: 3_500, paymentFrequency: 'monthly' })
    const list = await listInsurance(db, car)
    expect(list.map((t, i) => yearlyChange(t, list[i + 1]))).toEqual([2_000, null, null, null])
  })
})
