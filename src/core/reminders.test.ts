import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestDb } from '../test/db'
import type { AppModule, UpcomingEntry } from './modules/types'
import { addDays } from './util'
import { getReminderSettings, planReminders, setReminderSettings, syncReminders, type Notifier, type PlannedReminder } from './reminders'

const NOW = new Date(2026, 11, 3, 9, 0) // 3 dic 2026, 9:00 (hora local)
const e = (key: string, date: string, kind = 'ITV', title = 'Coche', extra: Partial<UpcomingEntry> = {}): UpcomingEntry => ({
  key,
  date,
  kind,
  title,
  icon: 'event',
  to: `/x/${key}`,
  ...extra,
})
const local = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`
const ALL = [30, 7, 0]
const addDaysIso = addDays

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})
afterEach(() => {
  vi.useRealTimers()
})

describe('el plan de avisos', () => {
  it('a 30, 7 y 0 días, a las 10:00, con su texto', () => {
    const plan = planReminders([e('itv', '2027-01-20')], NOW, ALL)
    expect(plan.map((p) => [p.id, local(p.at)])).toEqual([
      [20261221, '2026-12-21 10:00'],
      [20270113, '2027-01-13 10:00'],
      [20270120, '2027-01-20 10:00'],
    ])
    expect(plan[1]).toMatchObject({ title: 'ITV · Coche', body: 'Vence el 20 ene · en 7 días', to: '/x/itv' })
    expect(plan[0].body).toBe('Vence el 20 ene · en 30 días')
    expect(plan[2].body).toBe('Vence hoy')
  })

  it('lo ya pasado no se programa: hoy antes de las 10 sí, después no', () => {
    expect(planReminders([e('a', '2026-12-03')], NOW, ALL).map((p) => p.id)).toEqual([20261203])
    expect(planReminders([e('a', '2026-12-03')], new Date(2026, 11, 3, 10, 0), ALL)).toEqual([])
    // Vence en 5 días: el de 30 y el de 7 ya pasaron.
    expect(planReminders([e('a', '2026-12-08')], NOW, ALL).map((p) => p.id)).toEqual([20261208])
    // Ya vencido: nada.
    expect(planReminders([e('a', '2026-11-30')], NOW, ALL)).toEqual([])
  })

  it('solo las antelaciones elegidas', () => {
    expect(planReminders([e('a', '2027-01-20')], NOW, [7]).map((p) => p.id)).toEqual([20270113])
    expect(planReminders([e('a', '2027-01-20')], NOW, [])).toEqual([])
  })

  it('varias cosas el mismo día: un solo aviso que las cuenta', () => {
    const plan = planReminders([e('itv', '2026-12-20'), e('seguro', '2026-12-20', 'Seguro', 'Moto'), e('gar', '2026-12-20', 'Garantía', 'Tele')], NOW, [7])
    expect(plan).toHaveLength(1)
    expect(plan[0]).toMatchObject({
      id: 20261213,
      title: '3 cosas vencen el 20 dic',
      body: 'Garantía · Tele, ITV · Coche y Seguro · Moto · en 7 días',
      to: '/vencimientos',
    })
    expect(plan[0].lines).toEqual(['Garantía · Tele · el 20 dic', 'ITV · Coche · el 20 dic', 'Seguro · Moto · el 20 dic'])
  })

  it('el mismo día, avisos de cosas que vencen en fechas distintas: uno, con las dos fechas', () => {
    // La ITV vence en 30 días y el seguro en 7: los dos avisos caen el 13 dic.
    const plan = planReminders([e('itv', '2027-01-12'), e('seguro', '2026-12-20', 'Seguro', 'Moto')], NOW, ALL).find((p) => p.id === 20261213)!
    expect(plan).toMatchObject({ title: '2 cosas vencen entre el 20 dic y el 12 ene', body: 'Seguro · Moto y ITV · Coche', to: '/vencimientos' })
  })

  it('lo que toca por kilómetros no se avisa (no tiene fecha)', () => {
    expect(planReminders([e('aceite', '2026-12-03', 'Cambio de aceite', 'Coche', { dueText: 'a los 90.000 km · faltan 500 km' })], NOW, ALL)).toEqual([])
  })

  it('recalcular dos veces da el mismo plan, y el orden de entrada no importa', () => {
    const list = [e('b', '2026-12-20', 'Seguro', 'Moto'), e('a', '2027-02-01'), e('c', '2026-12-20', 'Garantía', 'Tele')]
    const one = planReminders(list, NOW, ALL)
    expect(planReminders([...list].reverse(), NOW, ALL)).toEqual(one)
    expect(new Set(one.map((p) => p.id)).size).toBe(one.length)
  })
})

describe('reprogramar', () => {
  // Como el plugin: lo que sale (fire) deja de estar pendiente, y sin permiso no programa nada.
  const fakeNotifier = (granted = true) => {
    let scheduled: PlannedReminder[] = []
    const n: Notifier & { scheduled: () => PlannedReminder[]; fire: (id: number) => void; grant: (g: boolean) => void } = {
      pendingIds: async () => scheduled.map((p) => p.id),
      cancel: async (ids) => {
        scheduled = scheduled.filter((p) => !ids.includes(p.id))
      },
      schedule: async (list) => {
        if (!granted) return false
        scheduled = [...scheduled, ...list]
        return true
      },
      scheduled: () => scheduled,
      fire: (id) => {
        scheduled = scheduled.filter((p) => p.id !== id)
      },
      grant: (g) => {
        granted = g
      },
    }
    return n
  }
  const module = (entries: UpcomingEntry[]): AppModule => ({ id: 'm', name: 'M', upcoming: async () => entries })

  it('apagados por defecto: no se programa nada y se quita lo que hubiera', async () => {
    const db = await createTestDb()
    expect(await getReminderSettings(db)).toEqual({ enabled: false, offsets: ALL })
    const n = fakeNotifier()
    await n.schedule([{ id: 1, at: NOW, title: '', body: '', lines: [], to: '/' }])
    expect(await syncReminders(db, [module([e('a', '2027-01-20')])], n, NOW)).toEqual([])
    expect(n.scheduled()).toEqual([])
  })

  it('encendidos: lo programa, y repetirlo no duplica', async () => {
    const db = await createTestDb()
    await setReminderSettings(db, { enabled: true, offsets: [7, 0] })
    const n = fakeNotifier()
    const mods = [module([e('a', '2027-01-20')]), module([e('b', '2027-01-20', 'Seguro', 'Moto')])]
    await syncReminders(db, mods, n, NOW)
    const first = n.scheduled()
    expect(first.map((p) => p.id)).toEqual([20270113, 20270120])
    await syncReminders(db, mods, n, NOW)
    expect(n.scheduled()).toEqual(first)
  })

  it('al apagarlos, se cancela todo', async () => {
    const db = await createTestDb()
    await setReminderSettings(db, { enabled: true, offsets: ALL })
    const n = fakeNotifier()
    await syncReminders(db, [module([e('a', '2027-01-20')])], n, NOW)
    expect(n.scheduled()).toHaveLength(3)
    await setReminderSettings(db, { enabled: false, offsets: ALL })
    await syncReminders(db, [module([e('a', '2027-01-20')])], n, NOW)
    expect(n.scheduled()).toEqual([])
  })

  it('el aviso de hoy pasadas las 10 sale al minuto, y una sola vez', async () => {
    const db = await createTestDb()
    await setReminderSettings(db, { enabled: true, offsets: ALL })
    const n = fakeNotifier()
    const afternoon = new Date(2026, 11, 3, 16, 0)
    // Se apunta algo que vence hoy a las 16:00: sale a las 16:01.
    const mods = [module([e('a', '2026-12-03')])]
    await syncReminders(db, mods, n, afternoon)
    expect(n.scheduled().map((p) => [p.id, local(p.at)])).toEqual([[20261203, '2026-12-03 16:01']])
    // Reprogramar antes de que salga no lo pierde ni lo duplica.
    await syncReminders(db, mods, n, new Date(2026, 11, 3, 16, 0, 30))
    expect(n.scheduled().map((p) => p.id)).toEqual([20261203])
    // Ya salió (no está pendiente): abrir la app más tarde no lo repite, ni aunque se apunte otra cosa de hoy.
    n.fire(20261203)
    await syncReminders(db, mods, n, new Date(2026, 11, 3, 18, 0))
    await syncReminders(db, [module([e('a', '2026-12-03'), e('b', '2026-12-03')])], n, new Date(2026, 11, 3, 19, 0))
    expect(n.scheduled()).toEqual([])
  })

  it('el de las 10 que ya salió no se repite por la tarde', async () => {
    const db = await createTestDb()
    await setReminderSettings(db, { enabled: true, offsets: ALL })
    const n = fakeNotifier()
    const mods = [module([e('a', '2026-12-10')])]
    await syncReminders(db, mods, n, new Date(2026, 11, 2, 20, 0))
    expect(n.scheduled().map((p) => p.id)).toEqual([20261203, 20261210])
    n.fire(20261203) // salió a las 10
    await syncReminders(db, mods, n, new Date(2026, 11, 3, 17, 0))
    expect(n.scheduled().map((p) => p.id)).toEqual([20261210])
  })

  it('sin permiso no se apunta como programado: al devolverlo, el de hoy sale', async () => {
    const db = await createTestDb()
    await setReminderSettings(db, { enabled: true, offsets: ALL })
    const n = fakeNotifier(false)
    const mods = [module([e('a', '2026-12-03')])]
    await syncReminders(db, mods, n, new Date(2026, 11, 3, 16, 0))
    expect(n.scheduled()).toEqual([])
    n.grant(true)
    await syncReminders(db, mods, n, new Date(2026, 11, 3, 17, 0))
    expect(n.scheduled().map((p) => [p.id, local(p.at)])).toEqual([[20261203, '2026-12-03 17:01']])
  })

  it('programa también lo que vence más allá de la ventana del módulo', async () => {
    const db = await createTestDb()
    await setReminderSettings(db, { enabled: true, offsets: [30] })
    const n = fakeNotifier()
    // Un módulo que, como los de verdad, solo devuelve lo de los próximos 60 días.
    const far = e('lejos', '2027-03-13') // dentro de 100 días
    const windowed: AppModule = { id: 'm', name: 'M', upcoming: async (_db, today) => (far.date <= addDaysIso(today, 60) && far.date >= today ? [far] : []) }
    await syncReminders(db, [windowed], n, NOW)
    expect(n.scheduled().map((p) => p.id)).toEqual([20270211])
  })

  it('una antelación desconocida guardada se ignora', async () => {
    const db = await createTestDb()
    await setReminderSettings(db, { enabled: true, offsets: [7, 3] })
    expect((await getReminderSettings(db)).offsets).toEqual([7])
  })
})
