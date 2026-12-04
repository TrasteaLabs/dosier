import { describe, expect, it } from 'vitest'
import { DEMO_UPDATES, demoUpdateView } from '../../core/update/demoUpdate'
import { sinceText, updateCard, updateSummary } from './UpdatesScreen'

const NOW = 1_000_000_000_000

describe('Ajustes › Actualizaciones', () => {
  it('cada estado de la demo tiene su tarjeta, y los de fallo dicen la causa', () => {
    for (const s of DEMO_UPDATES) {
      const card = updateCard(demoUpdateView(s, NOW), NOW)
      expect(card.title, s).not.toBe('')
      expect(updateSummary(demoUpdateView(s, NOW)), s).not.toBe('')
    }
    const notFound = updateCard(demoUpdateView('sin-repositorio', NOW), NOW)
    expect(notFound.text).toMatch(/no encuentra el repositorio/)
    expect(notFound.text).toMatch(/hace 3 h/)
    expect(notFound.action).toBe('check')
    expect(updateCard(demoUpdateView('sin-conexion', NOW), NOW).title).toBe('Sin conexión')
    expect(updateCard(demoUpdateView('sin-versiones', NOW), NOW).title).toBe('Aún no hay versiones publicadas')
    expect(updateCard(demoUpdateView('limite', NOW), NOW).text).toMatch(/prueba más tarde/)
    expect(updateCard(demoUpdateView('fallo-fichero', NOW), NOW).title).toBe('No está firmada por Dosier')
  })

  it('lo que se ofrece y lo que se pulsa', () => {
    expect(updateCard(demoUpdateView('hay-nueva', NOW), NOW)).toMatchObject({ title: 'Hay una versión nueva: 0.7.0', action: 'download' })
    expect(updateCard(demoUpdateView('beta', NOW), NOW).title).toBe('Hay una beta nueva: 0.7.0 beta 2')
    expect(updateCard(demoUpdateView('al-dia', NOW), NOW)).toMatchObject({ title: 'Al día', action: 'check' })
    expect(updateCard(demoUpdateView('navegador', NOW), NOW).action).toBeUndefined()
    expect(updateSummary(demoUpdateView('hay-nueva', NOW))).toBe('Hay una versión nueva: 0.7.0')
  })

  it('cuánto hace', () => {
    expect(sinceText(NOW - 30_000, NOW)).toBe('hace un momento')
    expect(sinceText(NOW - 5 * 60_000, NOW)).toBe('hace 5 min')
    expect(sinceText(NOW - 3 * 3_600_000, NOW)).toBe('hace 3 h')
    expect(sinceText(NOW - 30 * 3_600_000, NOW)).toBe('hace 1 día')
    expect(sinceText(NOW - 72 * 3_600_000, NOW)).toBe('hace 3 días')
    // El reloj hacia atrás no da tiempos negativos.
    expect(sinceText(NOW + 60_000, NOW)).toBe('hace un momento')
  })
})
