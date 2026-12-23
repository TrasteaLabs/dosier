import type { Db } from './db/types'
import { formatDayMonth, relativeDays, shortDate } from './format'
import type { AppModule, UpcomingEntry } from './modules/types'
import { getSetting, setSetting } from './settings'
import { addDays, todayIso } from './util'

/**
 * Avisos del móvil para lo que vence (encargo 003, decisión 0016). El núcleo no sabe de qué
 * son: se alimenta de lo que ya devuelve `upcoming` de cada módulo. Cada vez que cambian los
 * datos o se abre la app se cancela todo lo programado y se vuelve a programar, así que
 * repetirlo no duplica nada. Apagados por defecto; todo se programa en el propio móvil.
 */

/** Con cuánta antelación se puede avisar, en días (el usuario elige cuáles). */
export const REMINDER_OFFSETS = [30, 7, 0] as const
/** Hora del aviso. Alarma no exacta: puede llegar a lo largo de la mañana. */
export const REMINDER_HOUR = 10

export interface ReminderSettings {
  enabled: boolean
  offsets: number[]
}

export const REMINDERS_KEY = 'reminders'
export const DEFAULT_REMINDERS: ReminderSettings = { enabled: false, offsets: [...REMINDER_OFFSETS] }

export async function getReminderSettings(db: Db): Promise<ReminderSettings> {
  const s = await getSetting<Partial<ReminderSettings>>(db, REMINDERS_KEY, {})
  const offsets = Array.isArray(s.offsets) ? REMINDER_OFFSETS.filter((o) => s.offsets!.includes(o)) : [...REMINDER_OFFSETS]
  return { enabled: s.enabled === true, offsets }
}

export async function setReminderSettings(db: Db, s: ReminderSettings): Promise<void> {
  await setSetting(db, REMINDERS_KEY, { enabled: s.enabled, offsets: REMINDER_OFFSETS.filter((o) => s.offsets.includes(o)) })
}

export interface PlannedReminder {
  /** Uno por día como mucho: el día del aviso como número (20261218). */
  id: number
  at: Date
  title: string
  body: string
  /** Una línea por cosa (la vista desplegada de Android enseña hasta cinco). */
  lines: string[]
  /** Lo que cuenta, con cuándo vence cada cosa. */
  items: { label: string; date: string }[]
  /** Pantalla que abre al tocarlo: la ficha si es una sola cosa; si no, la lista de lo que vence. */
  to: string
}

const at = (day: string) => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d, REMINDER_HOUR, 0, 0, 0)
}
const label = (e: UpcomingEntry) => `${e.kind} · ${e.title}`
const listText = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`)

/** El aviso de hoy que llega tarde (pasadas las 10) sale al minuto. */
export const CATCH_UP_MS = 60_000
const dayId = (day: string) => Number(day.replace(/-/g, ''))

/**
 * Qué avisos tocan, con el reloj dado: a 30 y 7 días y el mismo día (los que elija el usuario),
 * a las 10:00. Lo ya pasado no se programa; lo que vence por kilómetros, tampoco (no tiene
 * fecha). Si el mismo día tocan varias cosas, un solo aviso que las cuenta.
 * Con `catchUpToday`, el aviso de hoy pasadas las 10 (se acaba de apuntar algo, o se acaban de
 * encender) sale al minuto en vez de perderse.
 */
export function planReminders(all: UpcomingEntry[], now: Date, offsets: readonly number[], catchUpToday = false): PlannedReminder[] {
  const today = todayIso(now)
  const entries = withDate(all)
  const byDay = new Map<string, UpcomingEntry[]>()
  for (const e of entries) {
    for (const off of new Set(offsets)) {
      const day = addDays(e.date, -off)
      if (at(day) <= now && !(catchUpToday && day === today)) continue
      const list = byDay.get(day) ?? []
      if (!list.some((x) => x.key === e.key)) list.push(e)
      byDay.set(day, list)
    }
  }
  return [...byDay.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, list]) => reminderFor(day, list, at(day) <= now ? new Date(now.getTime() + CATCH_UP_MS) : at(day)))
}

/** Lo que se puede avisar: con fecha, aunque en la lista mande su kilometraje. */
const withDate = (all: UpcomingEntry[]) =>
  all.filter((e) => !e.dueText || e.remindDate).map((e) => (e.dueText ? { ...e, date: e.remindDate!, dueText: undefined } : e))

/** El aviso de un día, con todo lo que cuenta. */
function reminderFor(day: string, list: UpcomingEntry[], fireAt: Date): PlannedReminder {
  const items = [...list].sort((a, b) => a.date.localeCompare(b.date) || label(a).localeCompare(label(b), 'es') || a.key.localeCompare(b.key))
  const when = (date: string) => (date === day ? 'hoy' : `el ${formatDayMonth(date)}`)
  const rel = (date: string) => (date === day ? '' : ` · ${relativeDays(date, day)}`)
  const first = items[0].date
  const last = items[items.length - 1].date
  let title: string
  let body: string
  if (items.length === 1) {
    title = label(items[0])
    body = `Vence ${when(first)}${rel(first)}`
  } else if (first === last) {
    title = `${items.length} cosas vencen ${when(first)}`
    body = `${listText(items.map(label))}${rel(first)}`
  } else {
    title = `${items.length} cosas vencen entre ${when(first)} y el ${formatDayMonth(last)}`
    body = listText(items.map(label))
  }
  return {
    id: dayId(day),
    at: fireAt,
    title,
    body,
    items: items.map((e) => ({ label: label(e), date: e.date })),
    lines: items.slice(0, 5).map((e) => `${label(e)} · ${when(e.date)}`),
    to: items.length === 1 ? items[0].to : '/vencimientos',
  }
}

/**
 * El primer aviso, al encenderlos: lo que ya vence en menos días que la mayor antelación elegida se quedaría sin su
 * aviso (el de 30 días ya pasó). null si no hay nada así.
 */
function firstReminder(all: UpcomingEntry[], now: Date, offsets: readonly number[]): PlannedReminder | null {
  const today = todayIso(now)
  const limit = addDays(today, Math.max(...offsets))
  // La que vence justo en el límite tiene hoy su propio aviso: si sale este, va dentro (uno al día como mucho).
  const list = [...new Map(withDate(all).map((e) => [e.key, e])).values()].filter((e) => e.date >= today && e.date <= limit)
  return list.some((e) => e.date < limit) ? reminderFor(today, list, new Date(now.getTime() + CATCH_UP_MS)) : null
}

/** «Ya no hace falta»: por la clave de cada vencimiento, cuál se quitó (su fecha). Es del usuario: entra en la copia. */
export const DISMISSED_KEY = 'dismissed_due'
const markOf = (e: Pick<UpcomingEntry, 'mark' | 'date'>) => e.mark ?? e.date
const getDismissed = (db: Db) => getSetting<Record<string, string>>(db, DISMISSED_KEY, {})

/** Ya ha vencido (hoy todavía no). */
export const isOverdue = (e: UpcomingEntry, today: string) => (e.dueText ? !!e.overdue : e.date < today)

/** Deja de salir en Inicio, en la lista y en los avisos, hasta que cambie su fecha. */
export async function dismissDue(db: Db, e: UpcomingEntry): Promise<void> {
  await db.transaction(async (tx) => setSetting(tx, DISMISSED_KEY, { ...(await getDismissed(tx)), [e.key]: markOf(e) }))
}

/** Dice si algo que vence se quitó con «Ya no hace falta» (y sigue siendo lo mismo). */
export async function dismissedDue(db: Db): Promise<(e: Pick<UpcomingEntry, 'key' | 'mark' | 'date'>) => boolean> {
  const dismissed = await getDismissed(db)
  return (e) => dismissed[e.key] === markOf(e)
}

export async function undismissDue(db: Db, e: UpcomingEntry): Promise<void> {
  await db.transaction(async (tx) => {
    const { [e.key]: _, ...rest } = await getDismissed(tx)
    await setSetting(tx, DISMISSED_KEY, rest)
  })
}

/** Todo lo que vence, de todos los módulos, sin lo que «ya no hace falta». Lo usan Inicio, la lista y los avisos. */
export async function collectUpcoming(db: Db, modules: AppModule[], today: string): Promise<UpcomingEntry[]> {
  const dismissed = await dismissedDue(db)
  const all = (await Promise.all(modules.map((m) => (m.upcoming ? m.upcoming(db, today) : [])))).flat()
  return all.filter((e) => !dismissed(e))
}

/** Lo que hace falta del sistema de avisos del móvil (en los tests, uno de mentira). */
export interface Notifier {
  pendingIds(): Promise<number[]>
  cancel(ids: number[]): Promise<void>
  /** Programa la lista; false si no se pudo (sin permiso de Android). */
  schedule(list: PlannedReminder[]): Promise<boolean>
}

/**
 * Lo que vence, también más allá de la ventana de cada módulo (60 o 90 días): se piden las ventanas
 * siguientes como si hoy fuera más adelante. Así el aviso de 30 días de algo que vence dentro de
 * 100 queda programado aunque no se abra la app en semanas.
 */
const HORIZON_STEPS = [0, 60, 120, 180]
async function collectForReminders(db: Db, modules: AppModule[], today: string): Promise<UpcomingEntry[]> {
  const seen = new Map<string, UpcomingEntry>()
  for (const step of HORIZON_STEPS)
    for (const e of await collectUpcoming(db, modules, addDays(today, step))) seen.set(`${e.key}|${e.remindDate ?? e.date}`, e)
  return [...seen.values()]
}

/** Los avisos que dejó programados la última vista (sus días): para saber si el de hoy ya salió. */
export const REMINDERS_SCHEDULED_KEY = 'reminders_scheduled'
/** El día en que se encendieron: ese día sale el primer aviso. */
const REMINDERS_FIRST_KEY = 'reminders_first'

/** Encender los avisos: además de guardarlo, hoy sale un primer aviso con lo que ya está cerca. */
export async function turnOnReminders(db: Db, s: ReminderSettings, today: string): Promise<void> {
  await db.transaction(async (tx) => {
    await setReminderSettings(tx, { ...s, enabled: true })
    await setSetting(tx, REMINDERS_FIRST_KEY, today)
  })
}

/**
 * Los avisos que tocan ahora, con los avisos encendidos. `todayShown`: el de hoy ya salió, y no se repite. Si no, y ya
 * pasaron las 10, sale al minuto.
 */
async function currentPlan(db: Db, modules: AppModule[], settings: ReminderSettings, todayShown: boolean, now: Date): Promise<PlannedReminder[]> {
  if (!settings.enabled || !settings.offsets.length) return []
  const today = todayIso(now)
  const entries = await collectForReminders(db, modules, today)
  const plan = planReminders(entries, now, settings.offsets, !todayShown)
  const isFirst = !todayShown && (await getSetting<string | null>(db, REMINDERS_FIRST_KEY, null)) === today
  const first = isFirst ? firstReminder(entries, now, settings.offsets) : null
  // Uno al día como mucho: el primero ya cuenta lo de hoy, y uno que ya salió no se repite a las 10.
  return first || todayShown ? [...(first ? [first] : []), ...plan.filter((p) => p.id !== dayId(today))] : plan
}

/** El de hoy ya salió: estaba programado y ya no está pendiente. */
const shownToday = (scheduled: number[], pending: number[], now: Date) => {
  const id = dayId(todayIso(now))
  return scheduled.includes(id) && !pending.includes(id)
}

/**
 * El próximo aviso que va a llegar (Ajustes › Avisos), o null si no hay ninguno o están apagados. Solo mira:
 * sale de las mismas cuentas con que se programan.
 */
export async function nextReminder(db: Db, modules: AppModule[], notifier: Pick<Notifier, 'pendingIds'>, now: Date = new Date()): Promise<PlannedReminder | null> {
  const [settings, scheduled, pending] = await Promise.all([getReminderSettings(db), getSetting<number[]>(db, REMINDERS_SCHEDULED_KEY, []), notifier.pendingIds()])
  return (await currentPlan(db, modules, settings, shownToday(scheduled, pending, now), now))[0] ?? null
}

/** Llega en un momento: su hora ya pasó o es ya. */
export const isReminderSoon = (r: PlannedReminder, now: Date) => r.at.getTime() - now.getTime() <= CATCH_UP_MS

/** Cómo se cuenta el próximo aviso: de qué es, cuándo llega y cuándo vence. */
export function nextReminderText(r: PlannedReminder, now: Date): { title: string; text: string } {
  const today = todayIso(now)
  const day = todayIso(r.at)
  // La alarma no es exacta: «hacia las 10:00».
  const hour = `hacia las ${r.at.getHours()}:${String(r.at.getMinutes()).padStart(2, '0')}`
  const when = isReminderSoon(r, now) ? 'Llega en un momento' : day === today ? `Llega hoy, ${hour}` : `Llega el ${shortDate(day, today)}, ${hour}`
  const dates = [...new Set(r.items.map((i) => i.date))]
  const due = dates.length > 1 ? null : dates[0] === today ? 'vence hoy' : `${r.items.length > 1 ? 'vencen' : 'vence'} el ${shortDate(dates[0], today)}`
  return { title: listText(r.items.map((i) => i.label)), text: [when, due].filter(Boolean).join(' · ') }
}

/**
 * Recalcula y reprograma todo: cancela lo programado y, si están encendidos, vuelve a poner lo que toca.
 * El aviso de hoy, si ya pasaron las 10, sale al minuto, salvo que ya saliera (estaba programado y ya
 * no está pendiente): así abrir la app por la tarde no lo repite.
 */
export async function syncReminders(db: Db, modules: AppModule[], notifier: Notifier, now: Date = new Date()): Promise<PlannedReminder[]> {
  const settings = await getReminderSettings(db)
  const todayId = dayId(todayIso(now))
  const before = await getSetting<number[]>(db, REMINDERS_SCHEDULED_KEY, [])
  const pending = await notifier.pendingIds()
  const todayShown = shownToday(before, pending, now)
  // Al apagarlos se cancela también lo que ya pasó su hora y Android aún no ha enseñado (las alarmas
  // no exactas se retrasan unos minutos). Encendidos, eso se deja salir: es el aviso de hoy.
  const toCancel = settings.enabled ? pending : [...new Set([...pending, ...before])]
  if (toCancel.length) await notifier.cancel(toCancel)
  let plan = await currentPlan(db, modules, settings, todayShown, now)
  // Sin permiso no queda nada programado: no se apunta, para que el de hoy salga si se devuelve el permiso.
  if (plan.length && !(await notifier.schedule(plan))) plan = []
  // Se recuerda que el de hoy ya salió aunque hoy ya no toque nada más.
  const ids = plan.map((p) => p.id)
  if (todayShown) ids.push(todayId)
  if (ids.join() !== before.join()) await setSetting(db, REMINDERS_SCHEDULED_KEY, ids)
  return plan
}
