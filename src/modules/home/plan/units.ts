import type { Source } from './types.ts'

const m2 = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false })
const m1 = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const cm = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1, useGrouping: false })

/** 3420 → «3,42». */
export const meters = (mm: number) => m2.format(mm / 1000)
/** Para editar, sin redondear: 3425 → «3,425». */
export const metersInput = (mm: number) => (mm % 10 ? (mm / 1000).toFixed(3).replace('.', ',') : meters(mm))
export const centimeters = (mm: number) => cm.format(mm / 10)
/** En mm² → «9,6 m²». */
export const area = (mm2: number) => `${m1.format(mm2 / 1e6)} m²`

/** Una medida con su marca, que se entiende sin color: «3,42» con metro, «≈ 3,40» estimada, «¿2,50?» supuesta. */
export function marked(mm: number, source: Source): string {
  const v = meters(mm)
  return source === 'measured' ? v : source === 'estimated' ? `≈ ${v}` : `¿${v}?`
}

/** Lo mismo, para el lector de pantalla. */
export function spoken(mm: number, source: Source): string {
  return `${meters(mm)} metros, ${source === 'measured' ? 'con metro' : source === 'estimated' ? 'estimado' : 'supuesto'}`
}

export type Parsed =
  | { kind: 'ok'; mm: number }
  /** Seguramente son centímetros o milímetros: se pregunta. */
  | { kind: 'suggest'; mm: number }
  | { kind: 'empty' }
  | { kind: 'bad' }

/** Más de esto sin decimales no son metros. */
const MAX_WHOLE_METERS = 30

/** «3,42», «3.42», «3,42 m», «342 cm»: a milímetros. «342» a secas no se da por bueno: se propone 3,42. */
export function parseMeters(text: string): Parsed {
  const t = text.trim().toLowerCase().replace(/\s+/g, '')
  if (!t) return { kind: 'empty' }
  const match = /^(\d+)(?:[.,](\d{1,3}))?(m|cm|mm)?$/.exec(t)
  if (!match) return { kind: 'bad' }
  const [, whole, decimals, unit] = match
  const value = Number(`${whole}.${decimals ?? 0}`)
  if (unit === 'cm') return { kind: 'ok', mm: Math.round(value * 10) }
  if (unit === 'mm') return { kind: 'ok', mm: Math.round(value) }
  if (!unit && decimals === undefined && value > MAX_WHOLE_METERS) return { kind: 'suggest', mm: value >= 1000 ? value : value * 10 }
  return { kind: 'ok', mm: Math.round(value * 1000) }
}

/** Lo escrito en un campo de metros: su medida o qué decirle a quien lo escribió. */
export function readMeters(text: string, { min, max }: { min: number; max: number }): { mm: number } | { error: string } {
  const p = parseMeters(text)
  if (p.kind === 'empty') return { error: 'Escribe cuánto mide' }
  if (p.kind === 'bad') return { error: 'Escribe los metros, por ejemplo 3,42' }
  if (p.kind === 'suggest') return { error: `Si son ${meters(p.mm)} m, toca la propuesta de abajo` }
  if (p.mm < min || p.mm > max) return { error: `Tiene que estar entre ${meters(min)} y ${meters(max)} m` }
  return { mm: p.mm }
}

/** Centímetros, con signo: «10», «-5», «7,5». null si no se entiende. */
export function parseCentimeters(text: string): number | null {
  const t = text.trim().replace(/\s*cm$/i, '').replace('−', '-').replace(',', '.')
  return /^-?\d+(\.\d)?$/.test(t) ? Math.round(Number(t) * 10) : null
}
