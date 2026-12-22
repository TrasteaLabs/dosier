import { describe, expect, it } from 'vitest'
import { formatDate, formatMoney, moneyInput, parseMoney, relativeDays, remaining, remainingText } from './format'

describe('formato', () => {
  it('fechas en español sin puntos de abreviatura', () => {
    expect(formatDate('2024-11-15')).toBe('15 nov 2024')
  })
  it('dinero', () => {
    expect(formatMoney(54900).replace(/\s/g, ' ')).toBe('549,00 €')
    expect(moneyInput(54990)).toBe('549,90')
    expect(moneyInput(null)).toBe('')
  })
  it('interpreta importes escritos de varias formas', () => {
    expect(parseMoney('549,90')).toBe(54990)
    expect(parseMoney('549.90')).toBe(54990)
    expect(parseMoney('1.299,00 €')).toBe(129900)
    expect(parseMoney('1.299')).toBe(129900)
    expect(parseMoney('549')).toBe(54900)
    expect(parseMoney('')).toBeNull()
    expect(parseMoney('abc')).toBeNull()
    expect(parseMoney('12,345')).toBeNull()
  })
  it('fechas relativas', () => {
    const today = '2026-10-04'
    expect(relativeDays('2026-10-04', today)).toBe('hoy')
    expect(relativeDays('2026-10-05', today)).toBe('mañana')
    expect(relativeDays('2026-10-27', today)).toBe('en 23 días')
    expect(relativeDays('2027-01-03', today)).toBe('en 3 meses')
    expect(relativeDays('2026-09-30', today)).toBe('hace 4 días')
    expect(relativeDays('2030-10-04', today)).toBe('en 4 años')
  })
  it('tiempo restante de garantía', () => {
    expect(remaining('2027-11-15', '2026-10-04')).toBe('13 meses')
    expect(remaining('2026-10-24', '2026-10-04')).toBe('20 días')
    expect(remaining('2026-10-01', '2026-10-04')).toBe('vencida')
    expect(remainingText('2026-10-24', '2026-10-04')).toBe('quedan 20 días')
    expect(remainingText('2026-10-05', '2026-10-04')).toBe('queda 1 día')
    expect(remainingText('2026-10-04', '2026-10-04')).toBe('vence hoy')
    expect(remainingText('2028-03-01', '2028-02-28')).toBe('quedan 2 días')
  })
})
