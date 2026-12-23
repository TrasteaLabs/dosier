import { describe, expect, it } from 'vitest'
import { area, marked, metersInput, parseCentimeters, parseMeters, readMeters } from './units'

const mm = (t: string) => {
  const p = parseMeters(t)
  return p.kind === 'ok' ? p.mm : p.kind === 'suggest' ? `¿${p.mm}?` : p.kind
}

describe('lo que se teclea con el metro en la mano', () => {
  it('coma o punto, con o sin unidad', () => {
    expect(['3,42', '3.42', ' 3,4 m', '3,425', '4', '0,8', '342 cm', '3420mm', '30'].map(mm)).toEqual([3420, 3420, 3400, 3425, 4000, 800, 3420, 3420, 30_000])
  })
  it('sin decimales y demasiado grande para ser metros, se pregunta', () => {
    expect(['342', '31', '80', '3420', '999'].map(mm)).toEqual(['¿3420?', '¿310?', '¿800?', '¿3420?', '¿9990?'])
  })
  it('lo que no se entiende', () => {
    expect(['', '  ', 'abc', '3,4,2', '-3', '1.234,5', '3,4215', '3 m 42'].map(mm)).toEqual(['empty', 'empty', 'bad', 'bad', 'bad', 'bad', 'bad', 'bad'])
  })
  it('centímetros con signo', () => {
    expect(['10', '-5', '−5', '7,5', '10 cm', '', 'x', '1,25'].map(parseCentimeters)).toEqual([100, -50, -50, 75, 100, null, null, null])
  })
})

it('cada marca se distingue sin color, y lo que se edita no se redondea', () => {
  expect([marked(3420, 'measured'), marked(3400, 'estimated'), marked(2500, 'assumed')]).toEqual(['3,42', '≈ 3,40', '¿2,50?'])
  expect([metersInput(3425), metersInput(3420)]).toEqual(['3,425', '3,42'])
  expect(mm(metersInput(3425))).toBe(3425)
  expect(area(9_640_000)).toBe('9,6 m²')
})

it('lo que no vale en un campo dice por qué', () => {
  const room = { min: 100, max: 100_000 }
  expect(readMeters('3,42', room)).toEqual({ mm: 3420 })
  expect(readMeters('342', room)).toEqual({ error: 'Si son 3,42 m, toca la propuesta de abajo' })
  expect(readMeters('', room)).toEqual({ error: 'Escribe cuánto mide' })
  expect(readMeters('tres', room)).toEqual({ error: 'Escribe los metros, por ejemplo 3,42' })
  expect(readMeters('0,05', room)).toEqual({ error: 'Tiene que estar entre 0,10 y 100,00 m' })
})
