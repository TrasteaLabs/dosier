import { expect, it } from 'vitest'
import { clampView, FIT, fitted, MAX_ZOOM, zoomAt } from './zoom'

const stage = { width: 400, height: 800 }

it('al acercar, el punto bajo los dedos no se mueve', () => {
  const p = { x: 100, y: -50 }
  const v = zoomAt(FIT, p, 2)
  // El punto de la foto que estaba en p sigue en p.
  expect({ x: v.x + p.x * 2, y: v.y + p.y * 2 }).toEqual(p)
  expect(zoomAt(v, p, 1)).toEqual(FIT)
})

it('ni menos que entera ni más del tope', () => {
  expect(zoomAt(FIT, { x: 0, y: 0 }, 0.3).scale).toBe(1)
  expect(zoomAt(FIT, { x: 0, y: 0 }, 50).scale).toBe(MAX_ZOOM)
})

it('la foto no se va más allá de su borde, y si cabe se queda en el centro', () => {
  const photo = { width: 1000, height: 1000 }
  expect(fitted(photo, stage)).toEqual({ width: 400, height: 400 })
  // Al doble: 800 de lado. A lo ancho sobran 400 (200 por lado); a lo alto cabe justa.
  expect(clampView({ scale: 2, x: 999, y: 999 }, photo, stage)).toEqual({ scale: 2, x: 200, y: 0 })
  expect(clampView({ scale: 1, x: 30, y: 30 }, photo, stage)).toEqual(FIT)
})
