import { formatInt, relativeDays, shortDate } from '../../core/format'
import { daysBetween } from '../../core/util'
import { eventTypeInfo, kmLeftText, NEXT_KM_NOTICE, type NextDue, type VehicleEvent } from './events'

/** Lo que se lee de un apunte: su título si lo tiene; si no, su tipo. */
export const eventHeadline = (e: Pick<VehicleEvent, 'title' | 'type'>) => e.title ?? eventTypeInfo(e.type).label

export const isOpenFault = (e: Pick<VehicleEvent, 'type' | 'resolvedOn'>) => e.type === 'fault' && !e.resolvedOn

/** Línea de un apunte en el historial: fecha · kilómetros · (avería abierta o resuelta). */
export function eventLine(e: VehicleEvent, today: string): string {
  const parts = [shortDate(e.date, today)]
  if (e.km != null) parts.push(`${formatInt(e.km)} km`)
  if (e.type === 'fault') parts.push(e.resolvedOn ? `resuelta el ${shortDate(e.resolvedOn, today)}` : 'abierta')
  if (e.title && e.type !== 'other' && e.type !== 'fault' && e.type !== 'repair') parts.unshift(eventTypeInfo(e.type).label)
  return parts.join(' · ')
}

/** «Lo siguiente» de un apunte, en palabras: «el 4 oct 2027 o a los 100.000 km». */
export function nextText(e: Pick<VehicleEvent, 'nextDate' | 'nextKm'>, today: string): string | null {
  const parts = [
    ...(e.nextDate ? [`el ${shortDate(e.nextDate, today)}`] : []),
    ...(e.nextKm != null ? [`a los ${formatInt(e.nextKm)} km`] : []),
  ]
  return parts.length ? parts.join(' o ') : null
}

/** «el 4 oct 2027 o a los 100.000 km · faltan 600 km»: cuándo toca y, si está cerca o se ha pasado, cuánto. */
export function nextDueText(n: NextDue, today: string): string {
  const { nextDate } = n.event
  const status: string[] = []
  if (nextDate && (nextDate < today || daysBetween(today, nextDate) <= 60)) status.push(nextDate < today ? `venció ${relativeDays(nextDate, today)}` : relativeDays(nextDate, today))
  if (n.kmLeft != null && n.kmLeft <= NEXT_KM_NOTICE) status.push(kmLeftText(n.kmLeft))
  const when = nextText(n.event, today) ?? ''
  return [when.charAt(0).toUpperCase() + when.slice(1), ...status].join(' · ')
}
