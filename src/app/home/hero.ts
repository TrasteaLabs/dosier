import type { UpcomingEntry } from '../../core/modules/types'
import { shortDate } from '../../core/format'
import { isOverdue } from '../../core/reminders'
import { ATTENTION_DAYS, daysBetween } from '../../core/util'

/**
 * Los vencimientos en Inicio (encargos 002 y 006): una línea discreta que nombra lo primero que vence y abre la lista.
 * Salen todos los que dan los módulos (cada uno decide con cuánta antelación avisa).
 */

/**
 * Lo que vence, en el orden en que importa: primero lo ya vencido (lo más antiguo antes), luego lo más cercano. Lo que
 * toca por kilómetros va por la fecha en que se calcula que tocará. Dos el mismo día, por título y luego por clave, para
 * que el orden no cambie de una vez a otra.
 */
export function sortUpcoming(entries: UpcomingEntry[], today: string): UpcomingEntry[] {
  const late = (e: UpcomingEntry) => (isOverdue(e, today) ? 0 : 1)
  return [...entries].sort((a, b) => late(a) - late(b) || a.date.localeCompare(b.date) || a.title.localeCompare(b.title, 'es') || a.key.localeCompare(b.key))
}

/** Qué vence y de qué es: «ITV» de «Coche». Un documento vence él mismo: primero su título y después su tipo. */
export function dueNames(e: UpcomingEntry): { what: string; of: string | null } {
  if (!e.itself) return { what: e.kind, of: e.title }
  return { what: e.title, of: e.kind === e.title ? null : e.kind }
}

/** «venció el 3 dic», «vence mañana», «vence el 14 mar 2027»; por uso, «faltan 600 km». */
export function dueWhen(e: UpcomingEntry, today: string): string {
  if (e.dueText) return e.dueText
  const d = daysBetween(today, e.date)
  if (d < 0) return d === -1 ? 'venció ayer' : `venció el ${shortDate(e.date, today)}`
  return d === 0 ? 'vence hoy' : d === 1 ? 'vence mañana' : `vence el ${shortDate(e.date, today)}`
}

export interface DueLine {
  /** Lo primero que vence: «ITV · Coche, vence mañana». */
  text: string
  /** Cuántas más hay detrás: «y 6 más». */
  more: string | null
  /** Algo vence en 30 días o menos, o ya venció: lleva el punto cálido. */
  attention: boolean
}

/**
 * La línea de Inicio. null si no vence nada. Lo que toca por kilómetros solo la encabeza si ya toca, o si no hay otra
 * cosa: mientras falten kilómetros se cuenta en «y N más».
 */
export function dueLine(entries: UpcomingEntry[], today: string): DueLine | null {
  if (!entries.length) return null
  const sorted = sortUpcoming(entries, today)
  const first = sorted.find((e) => !e.dueText || e.overdue) ?? sorted[0]
  const { what, of } = dueNames(first)
  return {
    text: `${first.itself || !of ? what : `${what} · ${of}`}, ${dueWhen(first, today)}`,
    more: sorted.length > 1 ? `y ${sorted.length - 1} más` : null,
    attention: sorted.some((e) => daysBetween(today, e.date) <= ATTENTION_DAYS),
  }
}

export interface DueGroup {
  key: 'overdue' | 'month' | 'later'
  title: string
  entries: UpcomingEntry[]
}

/** «Lo que vence» en grupos: lo vencido, lo de este mes y lo demás. Solo los que tienen algo. */
export function dueGroups(entries: UpcomingEntry[], today: string): DueGroup[] {
  const month = today.slice(0, 7)
  const groups: DueGroup[] = [
    { key: 'overdue', title: 'Vencido', entries: [] },
    { key: 'month', title: 'Este mes', entries: [] },
    { key: 'later', title: 'Más adelante', entries: [] },
  ]
  for (const e of sortUpcoming(entries, today)) groups[isOverdue(e, today) ? 0 : e.date.slice(0, 7) === month ? 1 : 2].entries.push(e)
  return groups.filter((g) => g.entries.length > 0)
}
