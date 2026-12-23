import { expect, it } from 'vitest'
import { parseCssColor } from './cssColor'

it('lee el color que calcula el navegador, con y sin transparencia', () => {
  expect(parseCssColor('rgb(255, 0, 51)')).toEqual([1, 0, 0.2])
  expect(parseCssColor('rgba(0, 255, 0, 0.5)')).toEqual([0, 1, 0])
  expect(parseCssColor('color(srgb 0.25 0.5 1)')).toEqual([0.25, 0.5, 1])
  expect(parseCssColor('')).toEqual([0, 0, 0])
})
