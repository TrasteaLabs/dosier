import { beforeEach, describe, expect, it } from 'vitest'
import { createTestDb } from '../../test/db'
import type { Db } from '../../core/db/types'
import { createVehicle, EMPTY_VEHICLE_DETAILS, getVehicle, updateVehicle, type VehicleDetails } from './repo'
import {
  addEvent,
  addItvPassed,
  deleteEvent,
  lastItvOn,
  listEvents,
  nextItvDate,
  proposeNextItv,
  odometerConflict,
  odometerReadings,
  restoreEvent,
  updateEvent,
  upcomingNext,
  vehicleNext,
  yearSummary,
} from './events'
import { nextDueText } from './eventText'
import { dismissDue } from '../../core/reminders'

let db: Db
beforeEach(async () => {
  db = await createTestDb()
})

const details = (over: Partial<VehicleDetails> = {}): VehicleDetails => ({ ...EMPTY_VEHICLE_DETAILS, ...over })
const odometer = async (id: string) => {
  const d = (await getVehicle(db, id))!.details
  return { km: d.odometerKm, date: d.odometerDate }
}

describe('historial: apuntes', () => {
  it('guarda un apunte con todos sus datos y lo lista del más reciente al más antiguo', async () => {
    const id = await createVehicle(db, { name: 'Coche' })
    await addEvent(db, id, { date: '2026-03-01', type: 'fuel', km: 80_000, costCents: 6_500 })
    const e = await addEvent(db, id, {
      date: '2026-10-04',
      type: 'service',
      title: ' Revisión de los 85.000 ',
      km: 84_500,
      costCents: 23_990,
      place: 'Taller Centro',
      notes: 'Filtros',
      nextDate: '2027-10-04',
      nextKm: 100_000,
    })
    const list = await listEvents(db, id)
    expect(list.map((x) => x.type)).toEqual(['service', 'fuel'])
    expect(list[0]).toMatchObject({
      id: e,
      vehicleId: id,
      title: 'Revisión de los 85.000',
      km: 84_500,
      costCents: 23_990,
      place: 'Taller Centro',
      notes: 'Filtros',
      nextDate: '2027-10-04',
      nextKm: 100_000,
      resolvedOn: null,
    })
  })

  it('una avería queda abierta hasta que se resuelve', async () => {
    const id = await createVehicle(db, { name: 'Coche' })
    const e = await addEvent(db, id, { date: '2026-11-02', type: 'fault', title: 'Ruido al frenar' })
    expect((await listEvents(db, id))[0].resolvedOn).toBeNull()
    await updateEvent(db, e, { date: '2026-11-02', type: 'fault', title: 'Ruido al frenar', resolvedOn: '2026-11-20' })
    expect((await listEvents(db, id))[0].resolvedOn).toBe('2026-11-20')
  })

  it('el borrado es lógico y se puede deshacer', async () => {
    const id = await createVehicle(db, { name: 'Coche' })
    const e = await addEvent(db, id, { date: '2026-11-02', type: 'repair', costCents: 10_000 })
    const deletedAt = await deleteEvent(db, e)
    expect(await listEvents(db, id)).toEqual([])
    expect(await db.query('SELECT id FROM veh_events WHERE id = ?', [e])).toHaveLength(1)
    await restoreEvent(db, e, deletedAt!)
    expect(await listEvents(db, id)).toHaveLength(1)
  })
})

describe('kilómetros en el tiempo', () => {
  it('la última lectura sale siempre del apunte más reciente con kilómetros', async () => {
    const id = await createVehicle(db, { name: 'Coche' })
    await addEvent(db, id, { date: '2026-05-01', type: 'odometer', km: 80_000 })
    expect(await odometer(id)).toEqual({ km: 80_000, date: '2026-05-01' })
    // Un apunte anterior en fecha no la cambia, aunque se apunte después.
    await addEvent(db, id, { date: '2026-01-10', type: 'service', km: 78_000 })
    expect(await odometer(id)).toEqual({ km: 80_000, date: '2026-05-01' })
    // Un apunte sin kilómetros tampoco.
    await addEvent(db, id, { date: '2026-06-01', type: 'repair' })
    expect(await odometer(id)).toEqual({ km: 80_000, date: '2026-05-01' })
    const last = await addEvent(db, id, { date: '2026-11-03', type: 'fuel', km: 84_500 })
    expect(await odometer(id)).toEqual({ km: 84_500, date: '2026-11-03' })
    // Borrar el más reciente la devuelve a la anterior.
    const deletedAt = await deleteEvent(db, last)
    expect(await odometer(id)).toEqual({ km: 80_000, date: '2026-05-01' })
    await restoreEvent(db, last, deletedAt!)
    expect(await odometer(id)).toEqual({ km: 84_500, date: '2026-11-03' })
  })

  it('cambiar la fecha o los kilómetros de un apunte la recalcula, y sin lecturas queda vacía', async () => {
    const id = await createVehicle(db, { name: 'Coche' })
    const a = await addEvent(db, id, { date: '2026-05-01', type: 'odometer', km: 80_000 })
    await updateEvent(db, a, { date: '2026-05-01', type: 'odometer', km: 80_100 })
    expect(await odometer(id)).toEqual({ km: 80_100, date: '2026-05-01' })
    await deleteEvent(db, a)
    expect(await odometer(id)).toEqual({ km: null, date: null })
  })

  it('el mismo día, manda el apuntado después', async () => {
    const id = await createVehicle(db, { name: 'Coche' })
    await addEvent(db, id, { date: '2026-05-01', type: 'odometer', km: 80_000 })
    await new Promise((r) => setTimeout(r, 5))
    await addEvent(db, id, { date: '2026-05-01', type: 'fuel', km: 80_250 })
    expect((await odometer(id)).km).toBe(80_250)
  })

  it('un vehículo dado de alta con kilómetros tiene su primera lectura en el historial', async () => {
    const id = await createVehicle(db, { name: 'Coche' }, details({ odometerKm: 12_000, odometerDate: '2026-02-01' }))
    expect((await listEvents(db, id)).map((e) => [e.type, e.km, e.date])).toEqual([['odometer', 12_000, '2026-02-01']])
    expect(await odometer(id)).toEqual({ km: 12_000, date: '2026-02-01' })
  })

  it('editar los datos del vehículo no toca la última lectura', async () => {
    const id = await createVehicle(db, { name: 'Coche' })
    await addEvent(db, id, { date: '2026-05-01', type: 'odometer', km: 80_000 })
    await updateVehicle(db, id, { name: 'Coche' }, details({ plate: '1234 BCD' }))
    expect(await odometer(id)).toEqual({ km: 80_000, date: '2026-05-01' })
  })

  it('una lectura que no cuadra con otra se acepta, pero se dice con cuál', async () => {
    const id = await createVehicle(db, { name: 'Coche' })
    const nov = await addEvent(db, id, { date: '2026-11-03', type: 'odometer', km: 84_500 })
    await addEvent(db, id, { date: '2026-06-01', type: 'odometer', km: 70_000 })
    // Menos kilómetros que una lectura anterior.
    expect(await odometerConflict(db, id, '2026-12-01', 84_000)).toEqual({ date: '2026-11-03', km: 84_500, relation: 'less' })
    // Más kilómetros que una posterior.
    expect(await odometerConflict(db, id, '2026-05-01', 75_000)).toEqual({ date: '2026-06-01', km: 70_000, relation: 'more' })
    expect(await odometerConflict(db, id, '2026-12-01', 85_000)).toBeNull()
    expect(await odometerConflict(db, id, '2026-08-01', 75_000)).toBeNull()
    // Al corregir un apunte no se compara consigo mismo.
    expect(await odometerConflict(db, id, '2026-11-03', 84_000, nov)).toBeNull()
  })

  it('las lecturas salen en orden de fecha, una por apunte con kilómetros', async () => {
    const id = await createVehicle(db, { name: 'Coche' })
    await addEvent(db, id, { date: '2026-11-03', type: 'fuel', km: 84_500 })
    await addEvent(db, id, { date: '2026-06-01', type: 'odometer', km: 70_000 })
    await addEvent(db, id, { date: '2026-07-01', type: 'repair' })
    expect((await odometerReadings(db, id)).map((r) => r.km)).toEqual([70_000, 84_500])
  })
})

describe('«lo siguiente» en los vencimientos', () => {
  const today = '2026-12-03'

  it('por fecha: dentro de la ventana, fuera, y ya pasada', async () => {
    const id = await createVehicle(db, { name: 'Coche' })
    await addEvent(db, id, { date: '2025-12-01', type: 'service', nextDate: '2026-12-20' })
    await addEvent(db, id, { date: '2026-01-01', type: 'tyres', nextDate: '2027-06-01' })
    await addEvent(db, id, { date: '2025-11-01', type: 'battery', nextDate: '2026-11-01' })
    const entries = await upcomingNext(db, today, 90)
    expect(entries.map((e) => [e.kind, e.date])).toEqual([
      ['Batería', '2026-11-01'],
      ['Revisión', '2026-12-20'],
    ])
    expect(entries[0]).toMatchObject({ title: 'Coche', to: `/vehiculos/${id}` })
    expect(entries.every((e) => !e.dueText)).toBe(true)
  })

  it('por kilómetros: a 1.001 no, a 1.000, a 0 y pasado sí', async () => {
    const make = async (name: string, current: number) => {
      const id = await createVehicle(db, { name })
      await addEvent(db, id, { date: '2026-01-01', type: 'oil', km: 75_000, nextKm: 90_000 })
      await addEvent(db, id, { date: '2026-11-01', type: 'odometer', km: current })
      return id
    }
    await make('A 1.001', 88_999)
    await make('A 1.000', 89_000)
    await make('A 0', 90_000)
    await make('Pasado', 90_400)
    const entries = await upcomingNext(db, today, 90)
    expect(entries.map((e) => e.title).sort()).toEqual(['A 0', 'A 1.000', 'Pasado'])
    const byTitle = Object.fromEntries(entries.map((e) => [e.title, e]))
    expect(byTitle['A 1.000']).toMatchObject({ kind: 'Cambio de aceite', date: '2027-01-02', dueText: 'faltan 1000 km', overdue: false })
    expect(byTitle['A 0']).toMatchObject({ date: today, dueText: 'ya toca', overdue: true })
    expect(byTitle.Pasado.dueText).toBe('pasado por 400 km')
  })

  it('sin lectura de kilómetros, lo que toca por kilómetros no sale', async () => {
    const id = await createVehicle(db, { name: 'Coche' })
    await addEvent(db, id, { date: '2026-01-01', type: 'oil', nextKm: 90_000 })
    expect(await upcomingNext(db, today, 90)).toEqual([])
  })

  it('un apunte posterior del mismo tipo sustituye al «siguiente» del anterior', async () => {
    const id = await createVehicle(db, { name: 'Coche' })
    await addEvent(db, id, { date: '2025-12-01', type: 'service', nextDate: '2026-12-01' })
    expect(await upcomingNext(db, today, 90)).toHaveLength(1)
    await addEvent(db, id, { date: '2026-12-02', type: 'service', nextDate: '2027-12-02' })
    expect(await upcomingNext(db, today, 90)).toEqual([])
    // Otro tipo no lo sustituye.
    await addEvent(db, id, { date: '2026-12-02', type: 'oil' })
    await addEvent(db, id, { date: '2025-12-01', type: 'brakes', nextDate: '2026-12-10' })
    expect((await upcomingNext(db, today, 90)).map((e) => e.kind)).toEqual(['Frenos'])
  })

  it('en las reparaciones, solo la del mismo título sustituye', async () => {
    const id = await createVehicle(db, { name: 'Coche' })
    await addEvent(db, id, { date: '2025-12-01', type: 'repair', title: 'Correa', nextDate: '2026-12-20' })
    await addEvent(db, id, { date: '2026-12-02', type: 'repair', title: 'Pinchazo' })
    expect(await upcomingNext(db, today, 90)).toHaveLength(1)
    await addEvent(db, id, { date: '2026-12-02', type: 'repair', title: ' correa ' })
    expect(await upcomingNext(db, today, 90)).toEqual([])
  })

  it('por fecha y por kilómetros a la vez, manda lo más urgente', async () => {
    const make = async (name: string, nextDate: string, current: number) => {
      const id = await createVehicle(db, { name })
      await addEvent(db, id, { date: '2026-01-01', type: 'oil', km: 75_000, nextDate, nextKm: 90_000 })
      await addEvent(db, id, { date: '2026-11-01', type: 'odometer', km: current })
    }
    await make('Pasado de km', '2027-02-20', 90_400)
    await make('Pasado de fecha', '2026-11-20', 89_900)
    await make('Fecha cerca, km lejos', '2026-12-10', 80_000)
    await make('Fecha cerca, km casi', '2026-12-10', 89_010)
    await make('Fecha lejos, km casi', '2027-02-20', 89_900)
    const by = Object.fromEntries((await upcomingNext(db, today, 90)).map((e) => [e.title, e]))
    expect(Object.keys(by)).toHaveLength(5)
    // El que manda por kilómetros guarda su fecha: es la que avisa en el móvil.
    expect(by['Pasado de km']).toMatchObject({ date: today, dueText: 'pasado por 400 km', remindDate: '2027-02-20' })
    expect(by['Pasado de fecha']).toMatchObject({ date: '2026-11-20' })
    expect(by['Pasado de fecha'].dueText).toBeUndefined()
    expect(by['Fecha cerca, km lejos'].dueText).toBeUndefined()
    expect(by['Fecha cerca, km casi'].dueText).toBeUndefined()
    expect(by['Fecha lejos, km casi'].dueText).toBe('faltan 100 km')
  })

  it('un vehículo sin nombre sale con su marca y modelo', async () => {
    const id = await createVehicle(db, { name: '', brand: 'Seat', model: 'León' })
    await addEvent(db, id, { date: '2025-12-01', type: 'service', nextDate: '2026-12-20' })
    const bare = await createVehicle(db, { name: ' ' })
    await addEvent(db, bare, { date: '2025-12-01', type: 'service', nextDate: '2026-12-21' })
    const [a, b] = await upcomingNext(db, today, 90)
    expect(a.title).toBe('Seat León')
    expect(b.title).toMatch(/^Sin nombre · añadido el /)
  })

  it('en la ficha sale todo lo que toca, falte lo que falte, y lo más urgente primero', async () => {
    const id = await createVehicle(db, { name: 'Coche' })
    await addEvent(db, id, { date: '2026-01-01', type: 'tyres', nextDate: '2028-06-01' })
    await addEvent(db, id, { date: '2026-01-02', type: 'service', nextDate: '2027-01-20', nextKm: 95_000 })
    await addEvent(db, id, { date: '2026-01-03', type: 'oil', km: 75_000, nextKm: 85_000 })
    await addEvent(db, id, { date: '2026-01-04', type: 'brakes', nextKm: 84_000 })
    await addEvent(db, id, { date: '2026-11-01', type: 'odometer', km: 84_400 })
    const other = await createVehicle(db, { name: 'Moto' })
    await addEvent(db, other, { date: '2026-01-01', type: 'oil', nextDate: '2026-12-10' })
    const next = await vehicleNext(db, id, today)
    expect(next.map((n) => [n.kind, nextDueText(n, today)])).toEqual([
      ['Frenos', 'A los 84.000 km · pasado por 400 km'],
      ['Cambio de aceite', 'A los 85.000 km · faltan 600 km'],
      ['Revisión', 'El 20 ene 2027 o a los 95.000 km · en 48 días'],
      ['Neumáticos', 'El 1 jun 2028'],
    ])
  })

  it('en la ficha, sin lectura de kilómetros sale al final, y lo que ya no hace falta no sale', async () => {
    const id = await createVehicle(db, { name: 'Coche' })
    await addEvent(db, id, { date: '2026-01-01', type: 'oil', nextKm: 90_000 })
    await addEvent(db, id, { date: '2026-01-01', type: 'service', nextDate: '2026-12-01' })
    expect((await vehicleNext(db, id, today)).map((n) => n.kind)).toEqual(['Revisión', 'Cambio de aceite'])
    await dismissDue(db, (await upcomingNext(db, today, 90))[0])
    expect((await vehicleNext(db, id, today)).map((n) => n.kind)).toEqual(['Cambio de aceite'])
  })

  it('los apuntes borrados y los vehículos de baja no avisan', async () => {
    const a = await createVehicle(db, { name: 'A' })
    const e = await addEvent(db, a, { date: '2025-12-01', type: 'service', nextDate: '2026-12-20' })
    await deleteEvent(db, e)
    const b = await createVehicle(db, { name: 'B' })
    await addEvent(db, b, { date: '2025-12-01', type: 'service', nextDate: '2026-12-20' })
    await db.run(`UPDATE inv_items SET status = 'sold' WHERE id = ?`, [b])
    expect(await upcomingNext(db, today, 90)).toEqual([])
  })
})

describe('resumen del año', () => {
  it('kilómetros y gasto de este año, con el del anterior', async () => {
    const id = await createVehicle(db, { name: 'Coche' })
    await addEvent(db, id, { date: '2025-03-01', type: 'repair', costCents: 30_000 })
    await addEvent(db, id, { date: '2025-12-20', type: 'odometer', km: 70_000 })
    await addEvent(db, id, { date: '2026-02-01', type: 'fuel', km: 71_000, costCents: 6_000 })
    await addEvent(db, id, { date: '2026-11-03', type: 'service', km: 84_500, costCents: 24_000 })
    const s = yearSummary(await listEvents(db, id), [], 2026)
    expect(s).toEqual({ year: 2026, km: 14_500, kmSince: null, mismatch: false, spentCents: 30_000, insuranceCents: 0, previousSpentCents: 30_000 })
  })

  it('sin lectura anterior, cuenta desde la primera del año; con una sola, no hay cifra', async () => {
    const id = await createVehicle(db, { name: 'Coche' })
    await addEvent(db, id, { date: '2026-02-01', type: 'odometer', km: 71_000 })
    expect(yearSummary(await listEvents(db, id), [], 2026).km).toBeNull()
    await addEvent(db, id, { date: '2026-06-01', type: 'odometer', km: 76_000 })
    expect(yearSummary(await listEvents(db, id), [], 2026)).toEqual({
      year: 2026,
      km: 5_000,
      kmSince: '2026-02-01',
      mismatch: false,
      spentCents: 0,
      insuranceCents: 0,
      previousSpentCents: null,
    })
  })

  it('una lectura anterior lejana al 1 de enero no cuenta: se empieza por la primera del año y se dice desde cuándo', async () => {
    const id = await createVehicle(db, { name: 'Coche' })
    await addEvent(db, id, { date: '2023-05-01', type: 'odometer', km: 20_000 })
    await addEvent(db, id, { date: '2026-03-12', type: 'odometer', km: 80_000 })
    expect(yearSummary(await listEvents(db, id), [], 2026)).toMatchObject({ km: null, kmSince: null, mismatch: false })
    await addEvent(db, id, { date: '2026-09-01', type: 'odometer', km: 86_000 })
    expect(yearSummary(await listEvents(db, id), [], 2026)).toMatchObject({ km: 6_000, kmSince: '2026-03-12' })
    // A 30 días justos del 1 de enero sí vale; a 31, no.
    const near = await addEvent(db, id, { date: '2025-12-02', type: 'odometer', km: 78_000 })
    expect(yearSummary(await listEvents(db, id), [], 2026)).toMatchObject({ km: 8_000, kmSince: null })
    await updateEvent(db, near, { date: '2025-12-01', type: 'odometer', km: 78_000 })
    expect(yearSummary(await listEvents(db, id), [], 2026)).toMatchObject({ km: 6_000, kmSince: '2026-03-12' })
  })

  it('con lecturas que bajan no sale una cifra negativa', async () => {
    const id = await createVehicle(db, { name: 'Coche' })
    await addEvent(db, id, { date: '2026-02-01', type: 'odometer', km: 71_000 })
    await addEvent(db, id, { date: '2026-06-01', type: 'odometer', km: 1_200 })
    expect(yearSummary(await listEvents(db, id), [], 2026)).toMatchObject({ km: null, kmSince: null, mismatch: true })
  })
})

describe('ITV pasada y la próxima de la ficha', () => {
  const nextItv = async (id: string) => (await getVehicle(db, id))!.details.nextItv
  const itv = (date: string) => ({ date, type: 'itv' as const })

  it('la más reciente cambia la próxima; una antigua, no', async () => {
    const id = await createVehicle(db, { name: 'Coche' }, details({ nextItv: '2026-11-01' }))
    expect(await lastItvOn(db, id)).toBeNull()
    await addItvPassed(db, id, itv('2026-10-20'), '2027-10-20')
    expect(await nextItv(id)).toBe('2027-10-20')
    expect(await lastItvOn(db, id)).toBe('2026-10-20')
    await addItvPassed(db, id, itv('2022-10-20'), '2024-10-20')
    expect(await nextItv(id)).toBe('2027-10-20')
    expect(await lastItvOn(db, id)).toBe('2026-10-20')
  })

  it('borrar el apunte devuelve la que había, y deshacer el borrado, la otra', async () => {
    const id = await createVehicle(db, { name: 'Coche' }, details({ nextItv: '2026-11-01' }))
    const e = await addItvPassed(db, id, itv('2026-10-20'), '2027-10-20')
    const old = await addItvPassed(db, id, itv('2022-10-20'), '2024-10-20')
    await deleteEvent(db, old)
    expect(await nextItv(id)).toBe('2027-10-20')
    const deletedAt = await deleteEvent(db, e)
    expect(await nextItv(id)).toBe('2026-11-01')
    await restoreEvent(db, e, deletedAt!)
    expect(await nextItv(id)).toBe('2027-10-20')
  })

  it('sin fecha antes, al borrar queda sin fecha; y deshacer la devuelve', async () => {
    const id = await createVehicle(db, { name: 'Coche' })
    const e = await addItvPassed(db, id, itv('2026-10-20'), '2027-10-20')
    const deletedAt = await deleteEvent(db, e)
    expect(await nextItv(id)).toBeNull()
    await restoreEvent(db, e, deletedAt!)
    expect(await nextItv(id)).toBe('2027-10-20')
  })

  it('una fecha cambiada a mano después no se toca', async () => {
    const id = await createVehicle(db, { name: 'Coche' }, details({ nextItv: '2026-11-01' }))
    const e = await addItvPassed(db, id, itv('2026-10-20'), '2027-10-20')
    await updateVehicle(db, id, {}, details({ nextItv: '2027-09-15' }))
    const deletedAt = await deleteEvent(db, e)
    expect(await nextItv(id)).toBe('2027-09-15')
    await restoreEvent(db, e, deletedAt!)
    expect(await nextItv(id)).toBe('2027-09-15')
  })

  it('corregirlo a otro tipo también devuelve la que había', async () => {
    const id = await createVehicle(db, { name: 'Coche' }, details({ nextItv: '2026-11-01' }))
    const e = await addItvPassed(db, id, itv('2026-10-20'), '2027-10-20')
    await updateEvent(db, e, { date: '2026-10-21', type: 'itv' })
    expect(await nextItv(id)).toBe('2027-10-20')
    await updateEvent(db, e, { date: '2026-10-21', type: 'service' })
    expect(await nextItv(id)).toBe('2026-11-01')
  })

  it('apuntada dos veces, borrar una deja la de la otra; y al borrar las dos vuelve la de antes', async () => {
    for (const order of [[0, 1], [1, 0]]) {
      const id = await createVehicle(db, { name: 'Coche' }, details({ nextItv: '2026-11-01' }))
      const twice = [await addItvPassed(db, id, itv('2026-10-20'), '2027-10-20'), await addItvPassed(db, id, itv('2026-10-20'), '2027-10-20')]
      await deleteEvent(db, twice[order[0]])
      expect(await nextItv(id)).toBe('2027-10-20')
      const deletedAt = await deleteEvent(db, twice[order[1]])
      expect(await nextItv(id)).toBe('2026-11-01')
      await restoreEvent(db, twice[order[1]], deletedAt!)
      expect(await nextItv(id)).toBe('2027-10-20')
    }
  })

  it('dos apuntadas en el mismo milisegundo: manda la que entró después, sea cual sea su id', async () => {
    for (const ids of [['a', 'b'], ['b', 'a']]) {
      const id = await createVehicle(db, { name: 'Coche' }, details({ nextItv: '2026-11-01' }))
      const [first, second] = ids.map((x) => `${id}-${x}`)
      for (const [as, next] of [[first, '2027-10-20'], [second, '2027-11-20']]) {
        const e = await addItvPassed(db, id, itv('2026-10-20'), next)
        await db.run(`UPDATE veh_events SET id = ?, created_at = '2026-10-20T10:00:00.000Z' WHERE id = ?`, [as, e])
      }
      const firstGone = await deleteEvent(db, first)
      expect(await nextItv(id)).toBe('2027-11-20')
      await restoreEvent(db, first, firstGone!)
      const secondGone = await deleteEvent(db, second)
      expect(await nextItv(id)).toBe('2027-10-20')
      await restoreEvent(db, second, secondGone!)
      expect(await nextItv(id)).toBe('2027-11-20')
      await deleteEvent(db, second)
      await deleteEvent(db, first)
      expect(await nextItv(id)).toBe('2026-11-01')
    }
  })

  it('dos seguidas, borradas primero la antigua y luego la reciente: vuelve la de antes de las dos', async () => {
    const id = await createVehicle(db, { name: 'Coche' }, details({ nextItv: '2025-11-01' }))
    const a = await addItvPassed(db, id, itv('2025-10-20'), '2026-10-20')
    const b = await addItvPassed(db, id, itv('2026-10-20'), '2027-10-20')
    await deleteEvent(db, a)
    expect(await nextItv(id)).toBe('2027-10-20')
    await deleteEvent(db, b)
    expect(await nextItv(id)).toBe('2025-11-01')
  })

  describe('apuntada con el día equivocado, otra con el bueno y se borra la primera', () => {
    const wrongThenRight = async (next: string | null) => {
      const id = await createVehicle(db, { name: 'Coche' }, details({ nextItv: next }))
      const wrong = await addItvPassed(db, id, itv('2026-12-20'), '2027-12-20')
      // La hoja dice que ya hay una más reciente: la próxima no cambia todavía.
      const right = await addItvPassed(db, id, itv('2026-10-20'), null)
      expect(await nextItv(id)).toBe('2027-12-20')
      return { id, wrong, right }
    }

    it('la próxima pasa a ser la de la buena, y deshacer cualquiera de los dos borrados la devuelve', async () => {
      const { id, wrong, right } = await wrongThenRight('2026-11-01')
      const first = await deleteEvent(db, wrong)
      expect(await nextItv(id)).toBe('2027-10-20')
      await restoreEvent(db, wrong, first!)
      expect(await nextItv(id)).toBe('2027-12-20')
      await deleteEvent(db, wrong)
      expect(await nextItv(id)).toBe('2027-10-20')
      // Sin ninguna de las dos, la de antes.
      const second = await deleteEvent(db, right)
      expect(await nextItv(id)).toBe('2026-11-01')
      await restoreEvent(db, right, second!)
      expect(await nextItv(id)).toBe('2027-10-20')
    })

    it('también si no había próxima, si la primera se corrige a otra cosa o si se apuntó mal dos veces', async () => {
      const a = await wrongThenRight(null)
      await deleteEvent(db, a.wrong)
      expect(await nextItv(a.id)).toBe('2027-10-20')
      const b = await wrongThenRight('2026-11-01')
      await updateEvent(db, b.wrong, { date: '2026-12-20', type: 'other' })
      expect(await nextItv(b.id)).toBe('2027-10-20')
      for (const order of [0, 1]) {
        const c = await wrongThenRight('2026-11-01')
        const again = await addItvPassed(db, c.id, itv('2026-12-21'), '2027-12-21')
        for (const e of order ? [again, c.wrong] : [c.wrong, again]) await deleteEvent(db, e)
        expect(await nextItv(c.id)).toBe('2027-10-20')
      }
    })

    it('con una ITV de verdad de otro año antes', async () => {
      const id = await createVehicle(db, { name: 'Coche' })
      await addItvPassed(db, id, itv('2025-10-25'), '2026-10-25')
      const wrong = await addItvPassed(db, id, itv('2026-12-20'), '2027-12-20')
      await addItvPassed(db, id, itv('2026-10-20'), null)
      await deleteEvent(db, wrong)
      expect(await nextItv(id)).toBe('2027-10-20')
    })

    it('no adelanta la que había ni pisa una puesta a mano, y una ITV de antes de la primera no cuenta', async () => {
      const kept = await wrongThenRight('2027-11-30')
      await deleteEvent(db, kept.wrong)
      expect(await nextItv(kept.id)).toBe('2027-11-30')
      const byHand = await wrongThenRight('2026-11-01')
      await updateVehicle(db, byHand.id, {}, details({ nextItv: '2027-09-15' }))
      await deleteEvent(db, byHand.wrong)
      expect(await nextItv(byHand.id)).toBe('2027-09-15')
      // La de antes de la 0.7 ya estaba al poner a mano la próxima: esa manda.
      const id = await createVehicle(db, { name: 'Coche' }, details({ nextItv: '2027-04-20' }))
      await addEvent(db, id, itv('2026-10-20'))
      await deleteEvent(db, await addItvPassed(db, id, itv('2026-12-22'), '2027-12-22'))
      expect(await nextItv(id)).toBe('2027-04-20')
    })
  })

  it('una ITV antigua añadida después no pisa la próxima puesta a mano al borrar la reciente', async () => {
    const id = await createVehicle(db, { name: 'Coche' }, details({ nextItv: '2026-12-25' }))
    const e = await addItvPassed(db, id, itv('2026-12-20'), '2027-12-20')
    await addItvPassed(db, id, itv('2025-12-26'), null)
    const deletedAt = await deleteEvent(db, e)
    expect(await nextItv(id)).toBe('2026-12-25')
    await restoreEvent(db, e, deletedAt!)
    expect(await nextItv(id)).toBe('2027-12-20')
  })

  it('la próxima de la buena va con el mismo plazo que se aceptó en la equivocada', async () => {
    // Un coche de menos de 10 años al que se le puso un año, y uno con un plazo de seis meses.
    for (const [accepted, expected] of [['2027-12-20', '2027-10-20'], ['2028-12-20', '2028-10-20'], ['2027-06-20', '2027-04-20']]) {
      const id = await createVehicle(db, { name: 'Coche' }, details({ year: 2024, nextItv: '2026-11-01' }))
      const wrong = await addItvPassed(db, id, itv('2026-12-20'), accepted)
      await addItvPassed(db, id, itv('2026-10-20'), null)
      await deleteEvent(db, wrong)
      expect(await nextItv(id)).toBe(expected)
    }
  })

  it('la equivocada se corrige a un día anterior a otra y se borra la otra: queda la suya, con su día bueno', async () => {
    const id = await createVehicle(db, { name: 'Coche' }, details({ nextItv: '2026-11-01' }))
    const first = await addItvPassed(db, id, itv('2026-12-20'), '2027-12-20')
    const other = await addItvPassed(db, id, itv('2026-10-20'), null)
    await updateEvent(db, first, itv('2026-10-15'), null)
    expect(await nextItv(id)).toBe('2027-10-20')
    const deletedAt = await deleteEvent(db, other)
    expect(await nextItv(id)).toBe('2027-10-15')
    await restoreEvent(db, other, deletedAt!)
    expect(await nextItv(id)).toBe('2027-10-20')
    // Sin ninguna de las dos, la de antes, se borren en el orden que se borren.
    await deleteEvent(db, first)
    expect(await nextItv(id)).toBe('2027-10-20')
    await deleteEvent(db, other)
    expect(await nextItv(id)).toBe('2026-11-01')
  })

  it('corregida a un día anterior a la que se apuntó después de ella, y borrada esa, tampoco vuelve el día malo', async () => {
    const id = await createVehicle(db, { name: 'Coche' }, details({ nextItv: '2025-11-01' }))
    const first = await addItvPassed(db, id, itv('2025-12-20'), '2026-12-20')
    const second = await addItvPassed(db, id, itv('2026-10-20'), '2027-10-20')
    await updateEvent(db, first, itv('2025-10-20'), null)
    expect(await nextItv(id)).toBe('2027-10-20')
    await deleteEvent(db, second)
    expect(await nextItv(id)).toBe('2026-10-20')
    await deleteEvent(db, first)
    expect(await nextItv(id)).toBe('2025-11-01')
  })

  it('corregir una ITV que no calculó la próxima deja la puesta a mano, y vuelve al borrar la reciente', async () => {
    // La hoja enseña y conserva la de la ficha; o se escribe a mano al apuntar la ITV.
    for (const [had, first, set] of [['2026-11-01', '2025-10-20', '2026-11-01'], [null, '2025-10-20', '2026-11-15']] as const) {
      const id = await createVehicle(db, { name: 'Coche' }, details({ nextItv: had }))
      const a = await addItvPassed(db, id, itv(first), set)
      const b = await addItvPassed(db, id, itv('2026-10-20'), '2027-10-20')
      await updateEvent(db, a, itv('2025-10-22'), null)
      expect(await nextItv(id)).toBe('2027-10-20')
      await deleteEvent(db, b)
      expect(await nextItv(id)).toBe(set)
    }
  })

  it('una puesta a mano entre dos ITV vuelve al corregir la segunda a un día anterior a la primera', async () => {
    const id = await createVehicle(db, { name: 'Coche' })
    await addItvPassed(db, id, itv('2025-10-20'), '2026-10-20')
    await updateVehicle(db, id, {}, details({ nextItv: '2026-12-31' }))
    const b = await addItvPassed(db, id, itv('2026-10-20'), '2027-10-20')
    await updateEvent(db, b, itv('2024-10-20'), null)
    expect(await nextItv(id)).toBe('2026-12-31')
  })

  it('corregida a años atrás, borrar la reciente devuelve la de la ficha', async () => {
    const id = await createVehicle(db, { name: 'Coche' }, details({ nextItv: '2026-11-01' }))
    const a = await addItvPassed(db, id, itv('2026-10-20'), '2027-10-20')
    const b = await addItvPassed(db, id, itv('2026-12-20'), '2027-12-20')
    await updateEvent(db, a, itv('2024-10-20'), null)
    await deleteEvent(db, b)
    expect(await nextItv(id)).toBe('2026-11-01')
  })

  it('la buena cuenta aunque haya otra de semanas antes, y al borrarlas todas no queda ninguna', async () => {
    const id = await createVehicle(db, { name: 'Coche' })
    const a = await addItvPassed(db, id, itv('2026-10-05'), '2027-10-05')
    const wrong = await addItvPassed(db, id, itv('2026-12-20'), '2027-12-20')
    const right = await addItvPassed(db, id, itv('2026-10-20'), null)
    await deleteEvent(db, wrong)
    expect(await nextItv(id)).toBe('2027-10-20')
    await deleteEvent(db, a)
    expect(await nextItv(id)).toBe('2027-10-20')
    await deleteEvent(db, right)
    expect(await nextItv(id)).toBeNull()
  })

  it('una fecha puesta a mano entre dos ITV vuelve al borrar la segunda', async () => {
    const id = await createVehicle(db, { name: 'Coche' })
    await addItvPassed(db, id, itv('2025-10-20'), '2026-10-20')
    await updateVehicle(db, id, {}, details({ nextItv: '2026-09-15' }))
    const b = await addItvPassed(db, id, itv('2026-09-10'), '2027-09-10')
    await deleteEvent(db, b)
    expect(await nextItv(id)).toBe('2026-09-15')
  })

  it('corregir la fecha con la próxima nueva la cambia, y borrarla después devuelve la de antes', async () => {
    const id = await createVehicle(db, { name: 'Coche' }, details({ nextItv: '2026-11-01' }))
    const e = await addItvPassed(db, id, itv('2027-10-20'), '2028-10-20')
    await updateEvent(db, e, itv('2026-10-20'), '2027-10-20')
    expect(await nextItv(id)).toBe('2027-10-20')
    await deleteEvent(db, e)
    expect(await nextItv(id)).toBe('2026-11-01')
  })

  it('corregida a una fecha anterior a otra ITV, la próxima pasa a ser la de esa', async () => {
    const id = await createVehicle(db, { name: 'Coche' })
    await addItvPassed(db, id, itv('2025-10-20'), '2026-10-20')
    const wrong = await addItvPassed(db, id, itv('2026-03-01'), '2027-03-01')
    await updateEvent(db, wrong, itv('2023-03-01'), null)
    expect(await nextItv(id)).toBe('2026-10-20')
  })

  it('corregida a una fecha anterior a otra ITV de antes de la 0.7, vuelve la que había, y borrarla no la cambia', async () => {
    const id = await createVehicle(db, { name: 'Coche' }, details({ nextItv: '2027-10-20' }))
    await addEvent(db, id, itv('2026-10-20'))
    const wrong = await addItvPassed(db, id, itv('2026-12-22'), '2027-12-22')
    await updateEvent(db, wrong, itv('2022-10-20'), null)
    expect(await nextItv(id)).toBe('2027-10-20')
    await deleteEvent(db, wrong)
    expect(await nextItv(id)).toBe('2027-10-20')
  })

  it('un apunte de otro tipo corregido a ITV pone la próxima', async () => {
    const id = await createVehicle(db, { name: 'Coche' }, details({ nextItv: '2026-11-01' }))
    const e = await addEvent(db, id, { date: '2026-10-20', type: 'service' })
    await updateEvent(db, e, itv('2026-10-20'), '2027-10-20')
    expect(await nextItv(id)).toBe('2027-10-20')
    await deleteEvent(db, e)
    expect(await nextItv(id)).toBe('2026-11-01')
  })
})

describe('próxima ITV que propone la app', () => {
  it('al corregir la fecha recalcula la suya, pero respeta la puesta a mano', () => {
    const v = (nextItv: string | null) => ({ vehicleType: 'car' as const, registrationDate: '2005-06-15', year: 2005, nextItv })
    const e = (date: string, itvSet: string | null, itvBefore: string | null) => ({ type: 'itv' as const, date, itvSet, itvBefore })
    // Nueva: la calculada, sin adelantar la que hay.
    expect(proposeNextItv(v('2026-11-01'), null, '2026-10-20', null)).toEqual({ next: '2027-10-20', kept: false })
    expect(proposeNextItv(v('2028-01-01'), null, '2026-10-20', null)).toEqual({ next: '2028-01-01', kept: true })
    // La fecha era un error, y la próxima, la que salía de ella.
    expect(proposeNextItv(v('2028-10-20'), e('2027-10-20', '2028-10-20', '2026-11-01'), '2026-10-20', null)).toEqual({ next: '2027-10-20', kept: false })
    // Puesta a mano al apuntarla, o en la ficha después (aunque sea antes de la calculada).
    expect(proposeNextItv(v('2027-11-01'), e('2026-10-20', '2027-11-01', '2026-11-01'), '2026-10-21', null)).toEqual({ next: '2027-11-01', kept: true })
    expect(proposeNextItv(v('2027-09-15'), e('2026-10-20', '2027-10-20', '2026-11-01'), '2026-10-21', null)).toEqual({ next: '2027-09-15', kept: true })
    // Era historia y pasa a ser la más reciente: la calculada.
    expect(proposeNextItv(v('2027-10-20'), e('2022-10-20', '2027-12-22', '2027-10-20'), '2026-11-20', '2026-10-20')).toEqual({ next: '2027-11-20', kept: false })
  })

  it('coche: cada 2 años hasta los 10, después cada año', () => {
    expect(nextItvDate({ vehicleType: 'car', registrationDate: '2018-06-15', year: 2018 }, '2026-06-10')).toBe('2028-06-10')
    expect(nextItvDate({ vehicleType: 'car', registrationDate: '2016-06-15', year: 2016 }, '2026-06-10')).toBe('2027-06-10')
    expect(nextItvDate({ vehicleType: 'car', registrationDate: '2002-11-13', year: 2002 }, '2026-11-10')).toBe('2027-11-10')
  })

  it('moto: cada 2 años', () => {
    expect(nextItvDate({ vehicleType: 'motorcycle', registrationDate: '2010-01-01', year: 2010 }, '2026-03-01')).toBe('2028-03-01')
  })

  it('sin fecha de matriculación usa el año, y sin nada propone un año (se enseña y se puede cambiar)', () => {
    expect(nextItvDate({ vehicleType: 'car', registrationDate: null, year: 2020 }, '2026-03-01')).toBe('2028-03-01')
    expect(nextItvDate({ vehicleType: 'car', registrationDate: null, year: null }, '2026-03-01')).toBe('2027-03-01')
  })
})
