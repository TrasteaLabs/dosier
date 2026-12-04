import { describe, expect, it } from 'vitest'
import { addDays, addYears, daysBetween, likeEscape, normalizeText, searchTerms, todayIso } from './util'

describe('fechas', () => {
  it('suma años respetando el 29 de febrero', () => {
    expect(addYears('2024-11-15', 3)).toBe('2027-11-15')
    expect(addYears('2024-02-29', 1)).toBe('2025-02-28')
    expect(addYears('2024-02-29', 4)).toBe('2028-02-29')
  })
  it('suma días cruzando meses y años', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })
  it('cuenta días entre fechas, también hacia atrás', () => {
    expect(daysBetween('2026-10-04', '2026-10-27')).toBe(23)
    expect(daysBetween('2026-10-04', '2026-10-01')).toBe(-3)
    // Cambio de hora en España (último domingo de octubre): no debe descuadrar.
    expect(daysBetween('2026-10-24', '2026-10-26')).toBe(2)
  })
  it('da la fecha local de hoy', () => {
    expect(todayIso(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
  })
})

describe('texto', () => {
  it('normaliza tildes, mayúsculas y espacios', () => {
    expect(normalizeText('  Climatización   SALÓN ')).toBe('climatizacion salon')
    expect(searchTerms('Lavavajillas  Bosch')).toEqual(['lavavajillas', 'bosch'])
    expect(searchTerms('   ')).toEqual([])
  })
  it('escapa comodines de LIKE', () => {
    expect(likeEscape('50%_off\\')).toBe('50\\%\\_off\\\\')
  })
})
