export const newId = (): string => crypto.randomUUID()

export const nowIso = (): string => new Date().toISOString()

/** Fecha local de hoy como `YYYY-MM-DD`. */
export function todayIso(now: Date = new Date()): string {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** El día, en hora local, de una marca ISO en UTC (`created_at` y compañía). */
export const localDay = (iso: string): string => todayIso(new Date(iso))

/** Suma días a una fecha `YYYY-MM-DD` (sin problemas de zona horaria). */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + days))
  return dt.toISOString().slice(0, 10)
}

/** Suma años a una fecha `YYYY-MM-DD`. El 29 de febrero pasa al 28 si el año no es bisiesto. */
export function addYears(date: string, years: number): string {
  const [y, m, d] = date.split('-').map(Number)
  const ty = y + years
  const lastDay = new Date(Date.UTC(ty, m, 0)).getUTCDate()
  return `${ty}-${String(m).padStart(2, '0')}-${String(Math.min(d, lastDay)).padStart(2, '0')}`
}

/** Días enteros de `from` a `to` (negativo si `to` es anterior). */
export function daysBetween(from: string, to: string): number {
  const toUtc = (s: string) => {
    const [y, m, d] = s.split('-').map(Number)
    return Date.UTC(y, m - 1, d)
  }
  return Math.round((toUtc(to) - toUtc(from)) / 86_400_000)
}

/** Lo que vence en estos días o menos «pide tu atención»: el tono cálido de Inicio y de las listas. */
export const ATTENTION_DAYS = 30

/** Minúsculas y sin tildes, para buscar sin que importen los acentos. */
export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

/** Divide una búsqueda en términos normalizados. */
export function searchTerms(query: string): string[] {
  return normalizeText(query).split(' ').filter(Boolean)
}

/** Escapa `%`, `_` y `\` para usar un término dentro de un LIKE con `ESCAPE '\'`. */
export function likeEscape(term: string): string {
  return term.replace(/[\\%_]/g, (c) => `\\${c}`)
}

export const toBool = (v: unknown): boolean => v === 1 || v === true || v === '1'

export function parseJson<T>(value: unknown, fallback: T): T {
  if (typeof value !== 'string' || value === '') return fallback
  try {
    return JSON.parse(value) as T
  } catch {
    return fallback
  }
}
