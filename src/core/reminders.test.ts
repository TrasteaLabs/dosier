import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestDb } from '../test/db'
import type { AppModule, UpcomingEntry } from './modules/types'
import { addDays } from './util'
import {
  collectUpcoming,
  dismissDue,
  getReminderSettings,
  nextReminder,
  nextReminderText,
  isOverdue,
  planReminders,
  setReminderSettings,
  syncReminders,
  turnOnReminders,
  undismissDue,
  type Notifier,
  type PlannedReminder,
} from './reminders'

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
    await n.schedule([{ id: 1, at: NOW, title: '', body: '', lines: [], items: [], to: '/' }])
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

  it('al encenderlos, un primer aviso cuenta lo que ya vence antes de la primera antelación, y una sola vez', async () => {
    const db = await createTestDb()
    await turnOnReminders(db, { enabled: true, offsets: ALL }, '2026-12-03')
    const n = fakeNotifier()
    const mods = [module([e('itv', '2026-12-13'), e('seguro', '2026-12-28', 'Seguro', 'Moto'), e('dni', '2027-01-20', 'DNI', 'Marta'), e('viejo', '2026-11-01')])]
    await syncReminders(db, mods, n, NOW)
    const first = n.scheduled().find((p) => p.id === 20261203)!
    expect(first).toMatchObject({ title: '2 cosas vencen entre el 13 dic y el 28 dic', body: 'ITV · Coche y Seguro · Moto', to: '/vencimientos' })
    expect(local(first.at)).toBe('2026-12-03 9:01')
    // Otro cambio antes de que salga: sigue pendiente, una vez.
    await syncReminders(db, mods, n, new Date(2026, 11, 3, 9, 0, 20))
    expect(n.scheduled().filter((p) => p.id === 20261203)).toHaveLength(1)
    n.fire(20261203)
    // Ya ha salido: ni se repite ni vuelve a sonar a las 10 con lo mismo, aunque hoy tocara algo.
    await syncReminders(db, [module([e('itv', '2026-12-10')])], n, new Date(2026, 11, 3, 9, 5))
    expect(n.scheduled().some((p) => p.id === 20261203)).toBe(false)
    // Al día siguiente no hay primer aviso.
    await syncReminders(db, mods, n, new Date(2026, 11, 4, 9, 0))
    expect(n.scheduled().some((p) => p.id === 20261204)).toBe(false)
  })

  it('el primer aviso cuenta también lo que vence justo en la primera antelación', async () => {
    const db = await createTestDb()
    await turnOnReminders(db, { enabled: true, offsets: ALL }, '2026-12-03')
    const n = fakeNotifier()
    await syncReminders(db, [module([e('itv', '2026-12-13'), e('justo', '2027-01-02', 'Seguro', 'Moto')])], n, NOW)
    expect(n.scheduled().find((p) => p.id === 20261203)!.body).toBe('ITV · Coche y Seguro · Moto')
  })

  it('al encenderlos sin nada cercano, no sale ningún primer aviso', async () => {
    const db = await createTestDb()
    await turnOnReminders(db, { enabled: true, offsets: [7] }, '2026-12-03')
    const n = fakeNotifier()
    await syncReminders(db, [module([e('a', '2026-12-20'), e('b', '2026-11-01')])], n, NOW)
    expect(n.scheduled().map((p) => p.id)).toEqual([20261213])
  })

  it('lo que urge por kilómetros pero tiene fecha avisa por su fecha', () => {
    const plan = planReminders([e('aceite', '2026-12-03', 'Aceite', 'Coche', { dueText: 'a los 90.000 km · ya toca', remindDate: '2026-12-20' })], NOW, [7])
    expect(plan.map((p) => [p.id, p.body])).toEqual([[20261213, 'Vence el 20 dic · en 7 días']])
  })

  describe('el próximo aviso, en Ajustes', () => {
    const next = async (entries: UpcomingEntry[], offsets = ALL, now = NOW, enabled = true) => {
      const db = await createTestDb()
      await setReminderSettings(db, { enabled, offsets })
      const n = fakeNotifier()
      const mods = [module(entries)]
      const text = async (at: Date) => {
        const r = await nextReminder(db, mods, n, at)
        return r && nextReminderText(r, at)
      }
      const before = await text(now)
      // Lo que se dice es lo que se programa, antes y después de programarlo.
      const plan = await syncReminders(db, mods, n, now)
      expect(await nextReminder(db, mods, n, now)).toEqual(plan[0] ?? null)
      expect(await text(now)).toEqual(before)
      return { before, text, n }
    }

    it('ninguno, o los avisos apagados', async () => {
      expect((await next([])).before).toBeNull()
      expect((await next([e('viejo', '2026-11-01')])).before).toBeNull()
      expect((await next([e('itv', '2027-01-20')], ALL, NOW, false)).before).toBeNull()
    })

    it('uno: de qué es, cuándo llega y cuándo vence', async () => {
      expect((await next([e('itv', '2027-01-20')])).before).toEqual({ title: 'ITV · Coche', text: 'Llega el 21 dic, hacia las 10:00 · vence el 20 ene 2027' })
      expect((await next([e('itv', '2026-12-03')])).before).toEqual({ title: 'ITV · Coche', text: 'Llega hoy, hacia las 10:00 · vence hoy' })
      // El primero manda, aunque lo suyo venza después.
      expect((await next([e('itv', '2027-01-20'), e('dni', '2027-01-05', 'DNI', 'Marta')], [30, 0])).before?.title).toBe('DNI · Marta')
    })

    it('varios el mismo día: uno que los cuenta', async () => {
      expect((await next([e('itv', '2026-12-20'), e('seguro', '2026-12-20', 'Seguro', 'Moto')], [7])).before).toEqual({
        title: 'ITV · Coche y Seguro · Moto',
        text: 'Llega el 13 dic, hacia las 10:00 · vencen el 20 dic',
      })
      // Con fechas distintas, solo cuándo llega.
      expect((await next([e('itv', '2027-01-12'), e('seguro', '2026-12-20', 'Seguro', 'Moto')])).before).toEqual({
        title: 'Seguro · Moto y ITV · Coche',
        text: 'Llega el 13 dic, hacia las 10:00',
      })
    })

    it('el de hoy pasadas las 10 llega en un momento, y cuando ya salió se dice el siguiente', async () => {
      const afternoon = new Date(2026, 11, 3, 16, 0)
      const { before, text, n } = await next([e('itv', '2027-01-02')], ALL, afternoon)
      expect(before).toEqual({ title: 'ITV · Coche', text: 'Llega en un momento · vence el 2 ene 2027' })
      n.fire(20261203)
      expect(await text(new Date(2026, 11, 3, 16, 5))).toEqual({ title: 'ITV · Coche', text: 'Llega el 26 dic, hacia las 10:00 · vence el 2 ene 2027' })
    })
  })

  it('una antelación desconocida guardada se ignora', async () => {
    const db = await createTestDb()
    await setReminderSettings(db, { enabled: true, offsets: [7, 3] })
    expect((await getReminderSettings(db)).offsets).toEqual([7])
  })
})

describe('«Ya no hace falta»', () => {
  const mod = (list: UpcomingEntry[]) => [{ id: 'x', name: 'x', upcoming: async () => list } as unknown as AppModule]
  const keys = async (db: Awaited<ReturnType<typeof createTestDb>>, list: UpcomingEntry[]) => (await collectUpcoming(db, mod(list), '2026-12-03')).map((x) => x.key)

  it('deja de salir; con una fecha nueva vuelve, y se puede deshacer', async () => {
    const db = await createTestDb()
    const itv = e('itv', '2026-11-01')
    const seguro = e('seguro', '2026-11-05')
    await dismissDue(db, itv)
    expect(await keys(db, [itv, seguro])).toEqual(['seguro'])
    expect(await keys(db, [e('itv', '2027-11-01'), seguro])).toEqual(['itv', 'seguro'])
    await dismissDue(db, seguro)
    expect(await keys(db, [itv, seguro])).toEqual([])
    await undismissDue(db, itv)
    expect(await keys(db, [itv, seguro])).toEqual(['itv'])
  })

  it('lo que toca por kilómetros se recuerda por sus kilómetros, no por el día de hoy', async () => {
    const db = await createTestDb()
    const oil = (day: string, km: string) => e('aceite', day, 'Aceite', 'Coche', { dueText: `a los ${km} km`, mark: `|${km}`, overdue: true })
    await dismissDue(db, oil('2026-12-03', '90000'))
    expect(await keys(db, [oil('2026-12-04', '90000')])).toEqual([])
    expect(await keys(db, [oil('2026-12-04', '105000')])).toEqual(['aceite'])
  })

  it('vencido es ayer o antes, o pasado de kilómetros; hoy, no', () => {
    expect(isOverdue(e('a', '2026-12-02'), '2026-12-03')).toBe(true)
    expect(isOverdue(e('a', '2026-12-03'), '2026-12-03')).toBe(false)
    expect(isOverdue(e('a', '2026-12-04'), '2026-12-03')).toBe(false)
    expect(isOverdue(e('a', '2028-02-28'), '2028-02-29')).toBe(true)
    expect(isOverdue(e('a', '2026-12-03', 'x', 'x', { dueText: 'faltan 500 km' }), '2026-12-03')).toBe(false)
    expect(isOverdue(e('a', '2026-12-03', 'x', 'x', { dueText: 'ya toca', overdue: true }), '2026-12-03')).toBe(true)
  })
})
