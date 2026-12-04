import { describe, expect, it } from 'vitest'
import type { UpcomingEntry } from '../../core/modules/types'
import { dueLine, sortUpcoming } from './hero'

const TODAY = '2026-12-03'
const entry = (key: string, date: string, title = key): UpcomingEntry => ({ key, date, title, kind: 'ITV', icon: 'directions_car', to: `/x/${key}` })

describe('la línea de vencimientos de Inicio', () => {
  it('nada que venza: no hay línea', () => {
    expect(dueLine([], TODAY)).toBeNull()
  })

  it('una cosa: su fecha exacta', () => {
    expect(dueLine([entry('a', '2027-03-14')], TODAY)).toEqual({ text: '1 cosa vence el 14 mar', attention: false, count: 1 })
    expect(dueLine([entry('a', TODAY)], TODAY)).toMatchObject({ text: '1 cosa vence hoy', attention: true })
  })

  it('varias: cuántas y hasta cuándo', () => {
    const l = dueLine([entry('b', '2026-12-31'), entry('a', '2026-12-10')], TODAY)
    expect(l).toEqual({ text: '2 cosas vencen hasta el 31 dic', attention: true, count: 2 })
  })

  it('lo ya vencido se cuenta aparte', () => {
    expect(dueLine([entry('v', '2026-11-30'), entry('a', '2027-02-01')], TODAY)?.text).toBe('1 cosa vence el 1 feb · 1 ya vencida')
    expect(dueLine([entry('v', '2026-11-30')], TODAY)?.text).toBe('1 cosa ya ha vencido')
    expect(dueLine([entry('v', '2026-11-30'), entry('w', '2026-10-01')], TODAY)?.text).toBe('2 cosas ya han vencido')
    expect(dueLine([entry('v', '2026-11-30'), entry('w', '2026-10-01'), entry('a', '2026-12-04')], TODAY)?.text).toBe('1 cosa vence el 4 dic · 2 ya vencidas')
  })

  it('lo que toca por kilómetros se cuenta aparte, sin fecha, y pide atención', () => {
    const km = { ...entry('aceite', TODAY), dueText: 'a los 90.000 km · faltan 500 km' }
    expect(dueLine([km], TODAY)).toEqual({ text: '1 cosa toca por kilómetros', attention: true, count: 1 })
    expect(dueLine([km, { ...km, key: 'frenos' }], TODAY)?.text).toBe('2 cosas tocan por kilómetros')
    expect(dueLine([km, entry('a', '2027-03-14')], TODAY)?.text).toBe('1 cosa vence el 14 mar · 1 por kilómetros')
    expect(dueLine([km, entry('v', '2026-11-30')], TODAY)?.text).toBe('1 cosa ya ha vencido · 1 por kilómetros')
  })

  it('salen todos los vencimientos, también los lejanos (cada módulo decide su antelación)', () => {
    const all = [entry('itv', '2027-03-01'), entry('seguro', '2026-12-20'), entry('garantia', '2027-01-30'), entry('vencido', '2026-01-01')]
    expect(dueLine(all, TODAY)?.count).toBe(4)
  })

  it('el punto cálido, a 30 días o menos', () => {
    expect(dueLine([entry('a', '2027-01-02')], TODAY)?.attention).toBe(true)
    expect(dueLine([entry('a', '2027-01-03')], TODAY)?.attention).toBe(false)
  })

  it('dos el mismo día: siempre el mismo orden, por título y clave', () => {
    const a = entry('a', '2026-12-20', 'Seguro del coche')
    const b = entry('b', '2026-12-20', 'ITV de la moto')
    const c = entry('c', '2026-12-20', 'Seguro del coche')
    expect(sortUpcoming([c, a, b]).map((e) => e.key)).toEqual(['b', 'a', 'c'])
  })
})
