import { beforeEach, describe, expect, it } from 'vitest'
import { createTestDb } from '../../test/db'
import type { Db } from '../../core/db/types'
import { createItem, listItems } from '../inventory/repo'
import { createVehicle, getVehicle, listVehicles, updateVehicle, upcomingVehicleDates, type VehicleDetails } from './repo'
import { addEvent } from './events'

let db: Db
beforeEach(async () => {
  db = await createTestDb()
})

const details = (over: Partial<VehicleDetails> = {}): VehicleDetails => ({
  vehicleType: 'car',
  plate: null,
  vin: null,
  trim: null,
  year: null,
  odometerKm: null,
  odometerDate: null,
  nextItv: null,
  insuranceUntil: null,
  ...over,
})

describe('vehículos', () => {
  it('crea el vehículo con sus datos y normaliza matrícula y bastidor', async () => {
    const id = await createVehicle(db, { name: 'León', brand: 'Seat' }, details({ plate: ' 1234  bcd ', vin: 'vss123' }))
    const v = await getVehicle(db, id)
    expect(v?.item).toMatchObject({ name: 'León', brand: 'Seat', kind: 'vehicle', module: 'vehicles' })
    expect(v?.details).toMatchObject({ plate: '1234 BCD', vin: 'VSS123', vehicleType: 'car' })
  })

  it('los vehículos no aparecen como cosas sueltas, sus accesorios sí cuelgan de ellos', async () => {
    const moto = await createVehicle(db, { name: 'MT-07' }, details({ vehicleType: 'motorcycle' }))
    await createItem(db, 'vehicles', { name: 'Casco', parentId: moto })
    expect(await listItems(db, { module: 'vehicles', parentId: moto })).toHaveLength(1)
    expect(await listVehicles(db)).toHaveLength(1)
  })

  it('actualiza datos y kilómetros', async () => {
    const id = await createVehicle(db, { name: 'León' }, details())
    await updateVehicle(db, id, { name: 'León FR' }, details({ year: 2019 }))
    await addEvent(db, id, { date: '2026-10-04', type: 'odometer', km: 84500 })
    const v = await getVehicle(db, id)
    expect(v?.item.name).toBe('León FR')
    expect(v?.details).toMatchObject({ year: 2019, odometerKm: 84500, odometerDate: '2026-10-04' })
  })

  it('guarda y actualiza los detalles extra (seguro, motor…)', async () => {
    const id = await createVehicle(db, { name: 'Clio', extra: [{ label: 'Seguro: nº de póliza', value: '012230779' }] }, details())
    expect((await getVehicle(db, id))?.item.extra).toEqual([{ label: 'Seguro: nº de póliza', value: '012230779' }])
    await updateVehicle(db, id, { name: 'Clio', extra: [{ label: 'Combustible', value: 'Gasolina' }] }, details())
    expect((await getVehicle(db, id))?.item.extra).toEqual([{ label: 'Combustible', value: 'Gasolina' }])
  })

  it('muestra ITV y seguro próximos, incluidos los ya vencidos', async () => {
    await createVehicle(db, { name: 'León' }, details({ nextItv: '2026-09-30', insuranceUntil: '2027-01-02' }))
    await createVehicle(db, { name: 'MT-07' }, details({ nextItv: '2026-10-27', insuranceUntil: '2027-08-01' }))
    const dates = await upcomingVehicleDates(db, '2026-10-04', 90)
    expect(dates.map((d) => `${d.vehicleName} ${d.kind}`)).toEqual(['León itv', 'MT-07 itv', 'León insurance'])
  })
})

describe('etiqueta ambiental y matriculación', () => {
  it('cambiar la matriculación actualiza el año si era el suyo; uno distinto se respeta', async () => {
    const id = await createVehicle(db, { name: 'Clio' }, details({ registrationDate: '2002-11-13' }))
    const save = async (over: Partial<VehicleDetails>) => {
      await updateVehicle(db, id, {}, { ...(await getVehicle(db, id))!.details, ...over })
      return (await getVehicle(db, id))!.details.year
    }
    expect(await save({ registrationDate: '2004-01-10' })).toBe(2004)
    // Un modelo de 2003 matriculado en 2004: lo ha puesto el usuario.
    expect(await save({ year: 2003 })).toBe(2003)
    expect(await save({ registrationDate: '2005-01-10' })).toBe(2003)
    // Los dos a la vez: manda lo escrito.
    expect(await save({ registrationDate: '2006-01-10', year: 2006 })).toBe(2006)
    expect(await save({ registrationDate: '2007-01-10', year: 2001 })).toBe(2001)
    expect(await save({ registrationDate: null })).toBe(2001)
  })

  it('guarda la etiqueta y la fecha de matriculación, y deduce el año si falta', async () => {
    const id = await createVehicle(db, { name: 'Clio' }, details({ ecoLabel: 'b', registrationDate: '2002-11-13' }))
    expect((await getVehicle(db, id))?.details).toMatchObject({ ecoLabel: 'b', registrationDate: '2002-11-13', year: 2002 })
    await updateVehicle(db, id, { name: 'Clio' }, details({ ecoLabel: 'none', year: 2001, registrationDate: '2002-11-13' }))
    expect((await getVehicle(db, id))?.details).toMatchObject({ ecoLabel: 'none', year: 2001 })
  })

  it('sin indicar, la etiqueta queda vacía; un valor desconocido se ignora', async () => {
    const a = await createVehicle(db, { name: 'A' }, details())
    const b = await createVehicle(db, { name: 'B' }, details({ ecoLabel: 'Z' as never }))
    expect((await getVehicle(db, a))?.details.ecoLabel).toBeNull()
    expect((await getVehicle(db, b))?.details.ecoLabel).toBeNull()
  })
})
