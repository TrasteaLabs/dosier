import { describe, expect, it } from 'vitest'
import { screenMotion } from './screenMotion'

const TOP = ['/', '/documentos', '/hogar', '/ajustes']

describe('el paso entre pantallas', () => {
  it('al abrir la app, nada se mueve', () => {
    expect(screenMotion(null, '/', 'POP', TOP)).toBeNull()
  })
  it('entre pestañas, fade through (también con atrás)', () => {
    expect(screenMotion('/', '/documentos', 'REPLACE', TOP)).toBe('tab')
    expect(screenMotion('/documentos', '/', 'POP', TOP)).toBe('tab')
  })
  it('hacia dentro, el eje X; volver, al revés', () => {
    expect(screenMotion('/documentos', '/documentos/carpeta/1', 'PUSH', TOP)).toBe('forward')
    expect(screenMotion('/documentos/carpeta/1', '/documentos', 'POP', TOP)).toBe('back')
    expect(screenMotion('/documentos/carpeta/1', '/documentos/doc/2', 'REPLACE', TOP)).toBe('forward')
  })
  it('la misma ruta no se anima', () => {
    expect(screenMotion('/buscar', '/buscar', 'REPLACE', TOP)).toBeNull()
  })
})
