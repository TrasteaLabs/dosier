import { describe, expect, it } from 'vitest'
import { rgbToHsl, sceneColorFromPixels } from './photoTint'

const pixels = (...rgba: number[][]) => rgba.flat()

describe('el color de la escena sale de la foto', () => {
  it('es el color medio, llevado a un tono medio', () => {
    // Una foto roja oscura: sale roja, con luminosidad media.
    expect(sceneColorFromPixels(pixels([120, 10, 10, 255], [100, 0, 0, 255]))).toBe('hsl(0 60% 50%)')
  })

  it('una foto casi sin color sigue siendo gris; una apagada gana algo de color', () => {
    expect(sceneColorFromPixels(pixels([128, 128, 128, 255]))).toBe('hsl(0 0% 50%)')
    const [, s] = rgbToHsl(110, 120, 100)
    expect(s).toBeLessThan(0.3)
    expect(sceneColorFromPixels(pixels([110, 120, 100, 255]))).toBe('hsl(90 30% 50%)')
  })

  it('no cuenta lo transparente; sin nada opaco, no hay color', () => {
    expect(sceneColorFromPixels(pixels([0, 0, 255, 0], [0, 200, 0, 255]))).toBe('hsl(120 60% 50%)')
    expect(sceneColorFromPixels(pixels([255, 0, 0, 10]))).toBeNull()
    expect(sceneColorFromPixels([])).toBeNull()
  })
})
