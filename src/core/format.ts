import { daysBetween, todayIso } from './util'

const dateFmt = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const dateLongFmt = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
const dayMonthFmt = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const weekdayFmt = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })
const moneyFmt = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' })
const intFmt = new Intl.NumberFormat('es-ES')

const parse = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}
const stripDot = (s: string) => s.replace(/\./g, '')

/** «15 nov 2024» */
export const formatDate = (iso: string) => stripDot(dateFmt.format(parse(iso)))
/** «15 de noviembre de 2024» */
export const formatDateLong = (iso: string) => dateLongFmt.format(parse(iso))
/** «15 nov» */
export const formatDayMonth = (iso: string) => stripDot(dayMonthFmt.format(parse(iso)))
/** «3 nov» este año; «3 nov 2025» otro año. */
export const shortDate = (date: string, today: string) => (date.slice(0, 4) === today.slice(0, 4) ? formatDayMonth(date) : formatDate(date))
/** «Domingo, 4 de octubre» */
export function formatToday(now: Date = new Date()) {
  const s = weekdayFmt.format(now)
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export const formatMoney = (cents: number) => moneyFmt.format(cents / 100)
export const formatInt = (n: number) => intFmt.format(n)

/** «hoy», «mañana», «en 23 días», «en 3 meses», «ayer», «hace 5 días», «hace 2 meses». */
export function relativeDays(date: string, today: string): string {
  const d = daysBetween(today, date)
  if (d === 0) return 'hoy'
  if (d === 1) return 'mañana'
  if (d === -1) return 'ayer'
  const abs = Math.abs(d)
  let amount: string
  if (abs < 60) amount = `${abs} días`
  else if (abs < 365 * 2) {
    const months = Math.round(abs / 30.44)
    amount = months === 1 ? '1 mes' : `${months} meses`
  } else amount = `${Math.round(abs / 365.25)} años`
  return d > 0 ? `en ${amount}` : `hace ${amount}`
}

/** Meses y días que quedan, para la garantía: «13 meses», «20 días», «vence hoy». */
export function remaining(date: string, today: string): string {
  const d = daysBetween(today, date)
  if (d < 0) return 'vencida'
  if (d === 0) return 'vence hoy'
  if (d < 60) return d === 1 ? '1 día' : `${d} días`
  const months = Math.round(d / 30.44)
  return months === 1 ? '1 mes' : `${months} meses`
}

/** «quedan 13 meses», «queda 1 día», «vence hoy». */
export function remainingText(date: string, today: string): string {
  const left = remaining(date, today)
  return daysBetween(today, date) <= 0 ? left : `${left.startsWith('1 ') ? 'queda' : 'quedan'} ${left}`
}

/** «549,90» / «549.90» / «1.299,00 €» → céntimos. Devuelve null si no es un importe válido. */
export function parseMoney(text: string): number | null {
  let t = text.replace(/[€\s]/g, '')
  if (!t) return null
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.')
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '')
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null
  return Math.round(parseFloat(t) * 100)
}

/** Céntimos → texto editable («549,9» → «549,90»). */
export const moneyInput = (cents: number | null) => (cents == null ? '' : (cents / 100).toFixed(2).replace('.', ','))

/**
 * Nombre para enseñar en pantalla: el que tiene o, si se guardó sin nombre (solo una foto o
 * un archivo), «Sin nombre · añadida el 3 dic». En los datos no se inventa ninguno.
 */
export function displayName(name: string | null | undefined, createdAt: string, gender: 'f' | 'm' = 'f'): string {
  const t = name?.trim()
  if (t) return t
  // createdAt es una marca ISO en UTC: la fecha que se enseña es la local.
  const local = new Date(createdAt)
  const iso = Number.isNaN(local.getTime()) ? createdAt.slice(0, 10) : todayIso(local)
  return `Sin nombre · ${gender === 'f' ? 'añadida' : 'añadido'} el ${formatDayMonth(iso)}`
}

/** «1 cosa», «3 cosas». */
export const countLabel = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${formatInt(n)} ${many}`)
