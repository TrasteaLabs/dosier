import { describe, expect, it } from 'vitest'
import type { UpcomingEntry } from '../../core/modules/types'
import { dueGroups, dueLine, dueNames, dueWhen, sortUpcoming } from './hero'

const TODAY = '2026-12-03'
const entry = (key: string, date: string, title = 'Coche', extra: Partial<UpcomingEntry> = {}): UpcomingEntry => ({
  key,
  date,
  title,
  kind: 'ITV',
  icon: 'directions_car',
  to: `/x/${key}`,
  ...extra,
})
const doc = (key: string, date: string, title: string, kind = 'Identificación') => entry(key, date, title, { kind, itself: true })
/** Por kilómetros: la fecha es la que se calcula, o hoy si ya toca. */
const km = (key: string, date: string, left: number) =>
  entry(key, date, 'Coche', { kind: 'Cambio de aceite', dueText: left > 0 ? `faltan ${left} km` : 'ya toca', overdue: left <= 0 })

describe('la línea de vencimientos de Inicio', () => {
  it('nada que venza: no hay línea', () => {
    expect(dueLine([], TODAY)).toBeNull()
  })

  it('una cosa: su nombre y cuándo, sin segunda línea', () => {
    expect(dueLine([doc('a', '2026-12-04', 'Documento de identidad')], TODAY)).toEqual({ text: 'Documento de identidad, vence mañana', more: null, attention: true })
    expect(dueLine([entry('a', TODAY)], TODAY)?.text).toBe('ITV · Coche, vence hoy')
  })

  it('el año, solo si no es el actual', () => {
    expect(dueLine([entry('a', '2026-12-31')], TODAY)?.text).toBe('ITV · Coche, vence el 31 dic')
    expect(dueLine([entry('a', '2027-03-14')], TODAY)).toMatchObject({ text: 'ITV · Coche, vence el 14 mar 2027', attention: false })
  })

  it('varias: nombra la más próxima y cuenta las demás', () => {
    const two = [entry('b', '2027-03-15'), doc('a', '2026-12-04', 'Documento de identidad')]
    expect(dueLine(two, TODAY)).toMatchObject({ text: 'Documento de identidad, vence mañana', more: 'y 1 más' })
    const seven = [...two, ...['c', 'd', 'e', 'f', 'g'].map((k) => entry(k, '2027-02-01'))]
    expect(dueLine(seven, TODAY)).toMatchObject({ text: 'Documento de identidad, vence mañana', more: 'y 6 más' })
  })

  it('dos el mismo día: siempre la misma, por título y clave', () => {
    const a = entry('a', '2026-12-20', 'Moto')
    const b = entry('b', '2026-12-20', 'Coche')
    const c = entry('c', '2026-12-20', 'Moto')
    expect(sortUpcoming([c, a, b], TODAY).map((e) => e.key)).toEqual(['b', 'a', 'c'])
    expect(dueLine([c, a, b], TODAY)?.text).toBe(dueLine([b, c, a], TODAY)?.text)
  })

  it('lo vencido va primero', () => {
    expect(dueLine([entry('a', '2026-12-04'), entry('v', '2026-11-30', 'Moto')], TODAY)).toMatchObject({ text: 'ITV · Moto, venció el 30 nov', more: 'y 1 más' })
    expect(dueLine([entry('v', '2026-12-02')], TODAY)?.text).toBe('ITV · Coche, venció ayer')
    expect(dueLine([entry('v', '2025-12-02')], TODAY)?.text).toBe('ITV · Coche, venció el 2 dic 2025')
  })

  it('por kilómetros, encabeza si ya toca; si faltan, se cuenta', () => {
    expect(dueLine([km('k', TODAY, 0), entry('a', '2026-12-04')], TODAY)).toMatchObject({ text: 'Cambio de aceite · Coche, ya toca', more: 'y 1 más' })
    expect(dueLine([km('k', '2026-12-21', 600), entry('a', '2027-02-14')], TODAY)).toMatchObject({
      text: 'ITV · Coche, vence el 14 feb 2027',
      more: 'y 1 más',
      attention: true,
    })
  })

  it('si solo hay algo por kilómetros, se nombra aunque falten: la línea es la entrada a la lista', () => {
    expect(dueLine([km('k', '2026-12-21', 600)], TODAY)).toMatchObject({ text: 'Cambio de aceite · Coche, faltan 600 km', more: null })
  })

  it('el punto cálido, a 30 días o menos', () => {
    expect(dueLine([entry('a', '2027-01-02')], TODAY)?.attention).toBe(true)
    expect(dueLine([entry('a', '2027-01-03')], TODAY)?.attention).toBe(false)
  })
})

describe('«Lo que vence»', () => {
  it('en grupos, solo los que tienen algo', () => {
    expect(dueGroups([], TODAY)).toEqual([])
    expect(dueGroups([entry('a', '2027-01-01')], TODAY).map((g) => g.title)).toEqual(['Más adelante'])
    const all = dueGroups([entry('a', '2027-01-01'), entry('b', '2026-12-31'), entry('v', '2026-12-02'), entry('h', TODAY)], TODAY)
    expect(all.map((g) => [g.title, g.entries.map((e) => e.key)])).toEqual([
      ['Vencido', ['v']],
      ['Este mes', ['h', 'b']],
      ['Más adelante', ['a']],
    ])
  })

  it('por kilómetros: no va por delante de lo que vence antes, salvo que ya toque', () => {
    const [month] = dueGroups([km('k', '2026-12-21', 600), entry('a', '2026-12-10')], TODAY)
    expect(month.entries.map((e) => e.key)).toEqual(['a', 'k'])
    expect(dueGroups([km('k', TODAY, 0), entry('a', TODAY)], TODAY).map((g) => [g.key, g.entries[0].key])).toEqual([
      ['overdue', 'k'],
      ['month', 'a'],
    ])
  })

  it('primero qué vence y después de qué es', () => {
    expect(dueNames(entry('a', TODAY))).toEqual({ what: 'ITV', of: 'Coche' })
    expect(dueNames(doc('a', TODAY, 'Seguro de casa', 'Seguro'))).toEqual({ what: 'Seguro de casa', of: 'Seguro' })
    expect(dueNames(doc('a', TODAY, 'Contrato', 'Contrato'))).toEqual({ what: 'Contrato', of: null })
    expect(dueWhen(km('k', '2026-12-21', 600), TODAY)).toBe('faltan 600 km')
  })
})
