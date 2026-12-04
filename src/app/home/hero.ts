import type { UpcomingEntry } from '../../core/modules/types'
import { formatDayMonth } from '../../core/format'
import { daysBetween } from '../../core/util'

/**
 * Los vencimientos en Inicio (encargo 002): una línea discreta que abre la lista, no un
 * protagonista con cifra grande. Salen todos los que dan los módulos (cada uno decide con
 * cuánta antelación avisa).
 */

/** Lo que vence en estos días o menos «pide tu atención»: lleva el punto cálido (igual en las listas de cada módulo). */
export const ATTENTION_DAYS = 30

/**
 * Lo que vence, en el orden en que importa: primero lo ya vencido (lo más antiguo antes), luego lo más cercano. Dos el
 * mismo día, por título y luego por clave, para que el orden no cambie de una vez a otra.
 */
export function sortUpcoming(entries: UpcomingEntry[]): UpcomingEntry[] {
  return [...entries].sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title, 'es') || a.key.localeCompare(b.key))
}

export interface DueLine {
  text: string
  /** Algo vence en 30 días o menos, o ya venció: lleva el punto cálido. */
  attention: boolean
  count: number
}

/** «2 cosas vencen hasta el 31 dic» · «1 cosa vence el 14 mar · 1 ya vencida». null si no vence nada. */
export function dueLine(entries: UpcomingEntry[], today: string): DueLine | null {
  if (!entries.length) return null
  const sorted = sortUpcoming(entries)
  // Lo que vence por kilómetros no tiene fecha: se cuenta aparte.
  const byUse = sorted.filter((e) => e.dueText).length
  const dated = sorted.filter((e) => !e.dueText)
  const overdue = dated.filter((e) => e.date < today).length
  const coming = dated.filter((e) => e.date >= today)
  const parts: string[] = []
  if (coming.length === 1) {
    const d = coming[0].date
    parts.push(d === today ? '1 cosa vence hoy' : `1 cosa vence el ${formatDayMonth(d)}`)
  } else if (coming.length > 1) {
    parts.push(`${coming.length} cosas vencen hasta el ${formatDayMonth(coming[coming.length - 1].date)}`)
  }
  if (overdue) parts.push(coming.length ? `${overdue} ya ${overdue === 1 ? 'vencida' : 'vencidas'}` : `${overdue === 1 ? '1 cosa ya ha vencido' : `${overdue} cosas ya han vencido`}`)
  if (byUse) parts.push(parts.length ? `${byUse} por kilómetros` : byUse === 1 ? '1 cosa toca por kilómetros' : `${byUse} cosas tocan por kilómetros`)
  return {
    text: parts.join(' · '),
    attention: sorted.some((e) => daysBetween(today, e.date) <= ATTENTION_DAYS),
    count: sorted.length,
  }
}
